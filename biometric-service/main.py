"""
OmniSuite Biometric Attendance 2.0 — Dedicated Python AI Microservice.

Architecture:
- Face Detection: OpenCV Zoo YuNet (MIT License)
- Face Alignment: 5-Point Umeyama Similarity Transform (112x112)
- Face Recognition: OpenCV Zoo SFace 128-D ONNX Runtime (Apache 2.0 License)
- Passive Liveness: Silent-Face-Anti-Spoofing MiniFASNetV2 ONNX Runtime (Apache 2.0 License)

Security:
- Strictly internal service called by Node.js ERP backend.
- Protected by X-Service-Key and optional HMAC-SHA256 replay-protected signatures.
- Processes all images in memory; never stores facial photographs on disk.
- Never writes directly to the MySQL HR database.
"""

import base64
import gc
import logging
import time
from contextlib import asynccontextmanager
from typing import List, Optional, Dict, Any

import cv2
import numpy as np
from fastapi import FastAPI, Depends, HTTPException, Request, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from auth import verify_service_auth
from config import config
from detector import YuNetFaceDetector
from enrollment import run_enrollment_pipeline
from liveness import PassiveLivenessDetector
from models_manager import ensure_models_present, MODEL_MANIFEST
from quality import QualityAssessor
from recognizer import SFaceRecognizer
from verification import run_verification_pipeline

logging.basicConfig(
    level=getattr(logging, config.log_level.upper(), logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("omnisuite-biometric-v2")


class ModelState:
    detector: Optional[YuNetFaceDetector] = None
    recognizer: Optional[SFaceRecognizer] = None
    liveness: Optional[PassiveLivenessDetector] = None
    quality: Optional[QualityAssessor] = None
    started_at: float = 0.0
    ready: bool = False
    model_status: Dict[str, Any] = {}


state = ModelState()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting OmniSuite Biometric Attendance 2.0 AI Service...")
    state.started_at = time.time()
    state.model_status = ensure_models_present(download_missing=True)

    state.detector = YuNetFaceDetector(
        model_path=config.yunet_path,
        score_threshold=config.default_det_score_threshold,
    )
    state.recognizer = SFaceRecognizer(
        model_path=config.sface_path,
        default_threshold=config.default_recognition_threshold,
        providers=config.onnx_providers,
        intra_threads=config.onnx_intra_threads,
    )
    state.liveness = PassiveLivenessDetector(
        model_path=config.liveness_path,
        default_threshold=config.default_liveness_threshold,
        providers=config.onnx_providers,
        intra_threads=config.onnx_intra_threads,
    )
    state.quality = QualityAssessor(
        min_face_size=config.default_min_face_size_px,
        min_blur_variance=config.default_min_blur_variance,
        min_quality_score=config.default_min_quality_score,
    )
    state.ready = True
    logger.info("All commercially licensed ONNX models loaded successfully.")
    yield
    state.ready = False
    logger.info("Shutting down OmniSuite Biometric Attendance 2.0 AI Service.")


app = FastAPI(
    title="OmniSuite Biometric Attendance 2.0 AI Service",
    version="2.0.0",
    docs_url="/docs" if config.environment != "production" else None,
    redoc_url=None,
    lifespan=lifespan,
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled biometric inference error")
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "success": False,
            "code": "INTERNAL_ERROR",
            "message": "Biometric processing encountered an internal error.",
        },
    )


def decode_frame(b64_str: str) -> np.ndarray:
    if not b64_str:
        raise HTTPException(status_code=400, detail="Empty image frame.")
    if "," in b64_str:
        b64_str = b64_str.split(",", 1)[1]
    if len(b64_str) > config.max_payload_bytes_per_frame * 2:
        raise HTTPException(status_code=413, detail="Image frame exceeds maximum allowed size.")
    try:
        raw = base64.b64decode(b64_str)
        arr = np.frombuffer(raw, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 image frame.")
    if img is None or img.size == 0:
        raise HTTPException(status_code=400, detail="Could not decode image frame.")

    # Downscale overly large frames to keep CPU latency fast and memory bounded
    h, w = img.shape[:2]
    max_dim = config.max_image_dimension
    if max(h, w) > max_dim:
        scale = max_dim / float(max(h, w))
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    return img


# ---- Request Schemas ----

class DetectRequest(BaseModel):
    frame: str = Field(..., description="Single base64 JPEG/PNG frame for quick face presence check")
    min_face_size: int = Field(default=config.default_min_face_size_px, ge=40, le=400)


class EnrollRequest(BaseModel):
    frames: List[str] = Field(..., min_length=1, max_length=8)
    require_liveness: bool = True
    liveness_threshold: float = Field(default=config.default_liveness_threshold, ge=0.3, le=0.99)
    min_face_size: int = Field(default=config.default_min_face_size_px, ge=40, le=400)
    min_blur_variance: float = Field(default=config.default_min_blur_variance, ge=5.0, le=500.0)
    min_quality_score: float = Field(default=config.default_min_quality_score, ge=10.0, le=100.0)


class CandidateTemplate(BaseModel):
    employee_id: int
    enrollment_id: Optional[int] = None
    embedding: List[float]


class VerifyRequest(BaseModel):
    frames: List[str] = Field(..., min_length=1, max_length=8)
    candidates: Optional[List[CandidateTemplate]] = None
    return_embedding: bool = False
    recognition_threshold: float = Field(default=config.default_recognition_threshold, ge=0.2, le=0.95)
    require_liveness: bool = True
    liveness_threshold: float = Field(default=config.default_liveness_threshold, ge=0.3, le=0.99)
    min_face_size: int = Field(default=config.default_min_face_size_px, ge=40, le=400)
    min_blur_variance: float = Field(default=config.default_min_blur_variance, ge=5.0, le=500.0)
    min_quality_score: float = Field(default=config.default_min_quality_score, ge=10.0, le=100.0)


class LivenessCheckRequest(BaseModel):
    frames: List[str] = Field(..., min_length=1, max_length=8)
    liveness_threshold: float = Field(default=config.default_liveness_threshold, ge=0.3, le=0.99)


# ---- Endpoints ----

@app.get("/health")
def health():
    return {
        "status": "healthy" if state.ready else "initializing",
        "ready": state.ready,
        "service": "omnisuite-biometric-v2",
        "version": "2.0.0",
        "model_version": config.model_version,
        "vector_dimension": 128,
        "providers": config.onnx_providers,
        "models": {
            "detector": {
                "loaded": state.detector is not None,
                "name": MODEL_MANIFEST["yunet"]["name"],
                "license": MODEL_MANIFEST["yunet"]["license"],
            },
            "recognizer": {
                "loaded": state.recognizer is not None,
                "name": MODEL_MANIFEST["sface"]["name"],
                "license": MODEL_MANIFEST["sface"]["license"],
            },
            "liveness": {
                "loaded": state.liveness is not None,
                "name": MODEL_MANIFEST["liveness"]["name"],
                "license": MODEL_MANIFEST["liveness"]["license"],
            },
            "quality": {"loaded": state.quality is not None},
        },
        "uptime_seconds": round(time.time() - state.started_at, 1) if state.started_at else 0.0,
    }


@app.get("/ready")
def readiness():
    if not state.ready:
        raise HTTPException(status_code=503, detail="Models are still loading.")
    return {"ready": True}


@app.post("/api/v2/detect")
def detect_endpoint(payload: DetectRequest, request_id: str = Depends(verify_service_auth)):
    if not state.ready:
        raise HTTPException(status_code=503, detail="Biometric service initializing.")
    img = decode_frame(payload.frame)
    try:
        faces = state.detector.detect(img)
        if not faces:
            return {"request_id": request_id, "face_detected": False, "face_count": 0, "ready_for_capture": False}
        if len(faces) > 1:
            return {"request_id": request_id, "face_detected": True, "face_count": len(faces), "multiple_faces": True, "ready_for_capture": False}

        face = faces[0]
        q = state.quality.evaluate(img, face, min_face_size=payload.min_face_size)
        return {
            "request_id": request_id,
            "face_detected": True,
            "face_count": 1,
            "multiple_faces": False,
            "bbox": face["bbox"],
            "det_score": face["score"],
            "ready_for_capture": bool(q["passed"]),
            "quality_score": q["quality_score"],
            "guidance": q["reasons"][0] if q["reasons"] else "Face positioned well.",
        }
    finally:
        del img


@app.post("/api/v2/enroll")
def enroll_endpoint(payload: EnrollRequest, request_id: str = Depends(verify_service_auth)):
    if not state.ready:
        raise HTTPException(status_code=503, detail="Biometric service initializing.")
    if len(payload.frames) > config.max_frames_per_request:
        raise HTTPException(status_code=400, detail="Too many frames supplied.")

    images = [decode_frame(f) for f in payload.frames]
    try:
        result = run_enrollment_pipeline(
            images,
            state.detector,
            state.quality,
            state.liveness,
            state.recognizer,
            require_liveness=payload.require_liveness,
            liveness_threshold=payload.liveness_threshold,
            min_face_size=payload.min_face_size,
            min_blur_variance=payload.min_blur_variance,
            min_quality_score=payload.min_quality_score,
        )
        result["request_id"] = request_id
        result["model_name"] = "opencv_zoo_sface"
        result["model_version"] = config.model_version
        return result
    finally:
        images.clear()
        gc.collect()


@app.post("/api/v2/verify")
def verify_endpoint(payload: VerifyRequest, request_id: str = Depends(verify_service_auth)):
    if not state.ready:
        raise HTTPException(status_code=503, detail="Biometric service initializing.")
    if len(payload.frames) > config.max_frames_per_request:
        raise HTTPException(status_code=400, detail="Too many frames supplied.")

    images = [decode_frame(f) for f in payload.frames]
    try:
        candidate_dicts = (
            [c.model_dump() for c in payload.candidates]
            if payload.candidates is not None
            else None
        )
        result = run_verification_pipeline(
            images,
            state.detector,
            state.quality,
            state.liveness,
            state.recognizer,
            candidates=candidate_dicts,
            recognition_threshold=payload.recognition_threshold,
            require_liveness=payload.require_liveness,
            liveness_threshold=payload.liveness_threshold,
            min_face_size=payload.min_face_size,
            min_blur_variance=payload.min_blur_variance,
            min_quality_score=payload.min_quality_score,
            return_embedding=payload.return_embedding,
        )
        result["request_id"] = request_id
        result["model_version"] = config.model_version
        return result
    finally:
        images.clear()
        gc.collect()


@app.post("/api/v2/liveness")
def liveness_endpoint(payload: LivenessCheckRequest, request_id: str = Depends(verify_service_auth)):
    if not state.ready:
        raise HTTPException(status_code=503, detail="Biometric service initializing.")

    images = [decode_frame(f) for f in payload.frames]
    try:
        frames_data = []
        for img in images:
            faces = state.detector.detect(img)
            if len(faces) == 1:
                frames_data.append(
                    {
                        "image_bgr": img,
                        "bbox": faces[0]["bbox"],
                        "landmarks": faces[0]["landmarks"],
                    }
                )
        if not frames_data:
            return {
                "request_id": request_id,
                "liveness_passed": False,
                "avg_real_score": 0.0,
                "reasons": ["No single face detected across submitted frames."],
            }
        res = state.liveness.evaluate_sequence(frames_data, threshold=payload.liveness_threshold)
        res["request_id"] = request_id
        return res
    finally:
        images.clear()
        gc.collect()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host=config.host,
        port=config.port,
        reload=False,
        log_level=config.log_level,
    )
