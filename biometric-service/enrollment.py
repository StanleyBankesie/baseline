"""
Enrollment Pipeline Module.
Processes a short on-demand sequence of frames for employee facial enrollment:
1. Face detection (strictly 1 face per frame)
2. Image quality assessment
3. Independent passive liveness evaluation
4. Aligned 128-D SFace embedding extraction & multi-frame fusion
"""

import time
from typing import List, Dict, Any
import numpy as np

from detector import YuNetFaceDetector
from quality import QualityAssessor
from liveness import PassiveLivenessDetector
from recognizer import SFaceRecognizer


def run_enrollment_pipeline(
    images_bgr: List[np.ndarray],
    detector: YuNetFaceDetector,
    quality_assessor: QualityAssessor,
    liveness_detector: PassiveLivenessDetector,
    recognizer: SFaceRecognizer,
    *,
    require_liveness: bool = True,
    liveness_threshold: float = 0.70,
    min_face_size: int = 90,
    min_blur_variance: float = 35.0,
    min_quality_score: float = 50.0,
) -> Dict[str, Any]:
    t0 = time.perf_counter()

    if not images_bgr:
        return {
            "success": False,
            "code": "NO_FRAMES",
            "message": "No camera frames were received for enrollment.",
        }

    detected_frames = []
    quality_failures = []
    multiple_faces_seen = False

    for img in images_bgr:
        faces = detector.detect(img)
        if not faces:
            continue
        if len(faces) > 1:
            multiple_faces_seen = True
            continue

        face = faces[0]
        q = quality_assessor.evaluate(
            img,
            face,
            min_face_size=min_face_size,
            min_blur_variance=min_blur_variance,
            min_quality_score=min_quality_score,
        )
        if not q["passed"]:
            quality_failures.append(q)
            continue

        detected_frames.append({"image_bgr": img, "face": face, "quality": q})

    if multiple_faces_seen and not detected_frames:
        return {
            "success": False,
            "code": "MULTIPLE_FACES",
            "message": "Multiple faces detected. Only the employee being enrolled should be in the camera frame.",
            "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
        }

    if not detected_frames:
        if quality_failures:
            best_fail = max(quality_failures, key=lambda q: q["quality_score"])
            return {
                "success": False,
                "code": "POOR_QUALITY",
                "quality_passed": False,
                "quality": best_fail,
                "message": best_fail["reasons"][0] if best_fail["reasons"] else "Image quality is insufficient.",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            }
        return {
            "success": False,
            "code": "NO_FACE",
            "message": "No face detected. Please position your face clearly inside the frame.",
            "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
        }

    # Independent Decision 1: Passive Liveness
    liveness_inputs = [
        {"image_bgr": item["image_bgr"], "bbox": item["face"]["bbox"], "landmarks": item["face"]["landmarks"]}
        for item in detected_frames
    ]
    liveness_res = liveness_detector.evaluate_sequence(liveness_inputs, threshold=liveness_threshold)

    if require_liveness and not liveness_res["liveness_passed"]:
        return {
            "success": False,
            "code": "LIVENESS_FAILED",
            "quality_passed": True,
            "liveness_passed": False,
            "liveness": liveness_res,
            "message": liveness_res["reasons"][0] if liveness_res["reasons"] else "Liveness verification failed.",
            "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
        }

    # Extract & fuse 128-D embeddings across all valid frames
    embeddings = []
    for item in detected_frames:
        emb = recognizer.extract_embedding(item["image_bgr"], item["face"]["landmarks"])
        embeddings.append(emb)

    fused = recognizer.fuse_embeddings(embeddings)
    avg_quality = round(float(np.mean([item["quality"]["quality_score"] for item in detected_frames])), 2)

    return {
        "success": True,
        "code": "ENROLLED",
        "face_detected": True,
        "frames_analyzed": len(detected_frames),
        "quality_passed": True,
        "quality_score": avg_quality,
        "quality": detected_frames[0]["quality"],
        "liveness_passed": bool(liveness_res["liveness_passed"]),
        "liveness": liveness_res,
        "vector_dim": int(fused.size),
        "embedding": [round(float(x), 6) for x in fused.tolist()],
        "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
    }
