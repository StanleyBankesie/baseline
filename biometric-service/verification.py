"""
Verification & 1:N Identification Pipeline Module.
Evaluates Quality, Passive Liveness, and Identity Recognition as strictly independent decisions.
Both Liveness and Recognition MUST pass before verification succeeds.
"""

import time
from typing import List, Dict, Any, Optional
import numpy as np

from detector import YuNetFaceDetector
from quality import QualityAssessor
from liveness import PassiveLivenessDetector
from recognizer import SFaceRecognizer


def run_verification_pipeline(
    images_bgr: List[np.ndarray],
    detector: YuNetFaceDetector,
    quality_assessor: QualityAssessor,
    liveness_detector: PassiveLivenessDetector,
    recognizer: SFaceRecognizer,
    *,
    candidates: Optional[List[Dict[str, Any]]] = None,
    recognition_threshold: float = 0.40,
    require_liveness: bool = True,
    liveness_threshold: float = 0.70,
    min_face_size: int = 90,
    min_blur_variance: float = 35.0,
    min_quality_score: float = 50.0,
    return_embedding: bool = False,
) -> Dict[str, Any]:
    t0 = time.perf_counter()

    if not images_bgr:
        return {
            "success": False,
            "verified": False,
            "code": "NO_FRAMES",
            "message": "No camera frames were received.",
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
            "verified": False,
            "code": "MULTIPLE_FACES",
            "quality_passed": False,
            "liveness_passed": False,
            "recognition_passed": False,
            "message": "Multiple faces detected. Please ensure only one person is in front of the camera.",
            "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
        }

    if not detected_frames:
        if quality_failures:
            best_fail = max(quality_failures, key=lambda q: q["quality_score"])
            return {
                "success": False,
                "verified": False,
                "code": "POOR_QUALITY",
                "quality_passed": False,
                "liveness_passed": False,
                "recognition_passed": False,
                "quality": best_fail,
                "message": best_fail["reasons"][0] if best_fail["reasons"] else "Poor image quality.",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            }
        return {
            "success": False,
            "verified": False,
            "code": "NO_FACE",
            "quality_passed": False,
            "liveness_passed": False,
            "recognition_passed": False,
            "message": "No face detected. Please position your face within the frame.",
            "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
        }

    avg_quality = round(float(np.mean([item["quality"]["quality_score"] for item in detected_frames])), 2)

    # INDEPENDENT DECISION 1: Passive Liveness
    liveness_inputs = [
        {"image_bgr": item["image_bgr"], "bbox": item["face"]["bbox"], "landmarks": item["face"]["landmarks"]}
        for item in detected_frames
    ]
    liveness_res = liveness_detector.evaluate_sequence(liveness_inputs, threshold=liveness_threshold)
    liveness_passed = bool(liveness_res["liveness_passed"])

    if require_liveness and not liveness_passed:
        return {
            "success": False,
            "verified": False,
            "code": "LIVENESS_FAILED",
            "frames_analyzed": len(detected_frames),
            "quality_passed": True,
            "quality_score": avg_quality,
            "liveness_passed": False,
            "liveness": liveness_res,
            "recognition_passed": False,
            "message": liveness_res["reasons"][0] if liveness_res["reasons"] else "Liveness verification failed.",
            "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
        }

    # INDEPENDENT DECISION 2: Facial Embedding Extraction & (optional) 1:N Matching
    embeddings = [
        recognizer.extract_embedding(item["image_bgr"], item["face"]["landmarks"])
        for item in detected_frames
    ]
    fused_probe = recognizer.fuse_embeddings(embeddings)

    result: Dict[str, Any] = {
        "success": True,
        "frames_analyzed": len(detected_frames),
        "quality_passed": True,
        "quality_score": avg_quality,
        "quality": detected_frames[0]["quality"],
        "liveness_passed": liveness_passed,
        "liveness": liveness_res,
        "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
    }

    if return_embedding:
        result["embedding"] = [round(float(x), 6) for x in fused_probe.tolist()]
        result["vector_dim"] = int(fused_probe.size)

    if candidates is not None:
        match_res = recognizer.match_1_to_N(
            fused_probe,
            candidates,
            threshold=recognition_threshold,
        )
        recognition_passed = bool(match_res["matched"])
        verified = bool(recognition_passed and (liveness_passed if require_liveness else True))
        result.update(
            {
                "verified": verified,
                "recognition_passed": recognition_passed,
                "code": "VERIFIED" if verified else "NOT_RECOGNIZED",
                "best_match": match_res["best_match"] if verified else None,
                "similarity": match_res["top_score"],
                "second_score": match_res["second_score"],
                "threshold": match_res["threshold"],
                "message": "Verification successful." if verified else "Employee not recognized.",
            }
        )
    else:
        result.update(
            {
                "verified": bool(liveness_passed if require_liveness else True),
                "recognition_passed": None,
                "code": "EMBEDDING_EXTRACTED",
                "message": "Probe embedding extracted and liveness verified.",
            }
        )

    return result
