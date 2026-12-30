"""
Comprehensive Functional, Security & Performance Benchmark Tests for OmniSuite Biometric Attendance 2.0 AI Service.
"""

import base64
import hashlib
import hmac
import os
import sys
import time
import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

# Configure test secrets before importing app
os.environ["BIOMETRIC_SERVICE_API_KEY"] = "test-service-key-64chars-0123456789abcdef0123456789abcdef"
os.environ["BIOMETRIC_HMAC_SECRET"] = "test-hmac-secret-64chars-fedcba9876543210fedcba9876543210"
os.environ["BIOMETRIC_ENV"] = "test"

SERVICE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if SERVICE_DIR not in sys.path:
    sys.path.insert(0, SERVICE_DIR)

import main  # noqa: E402
from quality import QualityAssessor  # noqa: E402


def encode_img_b64(img: np.ndarray) -> str:
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def sign_headers(body_bytes: bytes, request_id: str = "req-test-1", ts: int = None) -> dict:
    ts_val = str(ts if ts is not None else int(time.time()))
    payload = f"{ts_val}.{request_id}.".encode("utf-8") + body_bytes
    sig = hmac.new(
        os.environ["BIOMETRIC_HMAC_SECRET"].encode("utf-8"),
        payload,
        hashlib.sha256,
    ).hexdigest()
    return {
        "Content-Type": "application/json",
        "X-Service-Key": os.environ["BIOMETRIC_SERVICE_API_KEY"],
        "X-Request-Id": request_id,
        "X-Request-Timestamp": ts_val,
        "X-Request-Signature": sig,
    }


@pytest.fixture(scope="module")
def client():
    with TestClient(main.app) as c:
        yield c


def test_health_and_commercial_models(client):
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["ready"] is True
    assert data["vector_dimension"] == 128
    assert data["models"]["detector"]["loaded"] is True
    assert data["models"]["detector"]["license"] == "MIT"
    assert data["models"]["recognizer"]["loaded"] is True
    assert data["models"]["recognizer"]["license"] == "Apache-2.0"
    assert data["models"]["liveness"]["loaded"] is True
    assert data["models"]["liveness"]["license"] == "Apache-2.0"


def test_security_rejects_unauthenticated_and_replayed_requests(client):
    blank = encode_img_b64(np.zeros((240, 320, 3), dtype=np.uint8))
    raw_body = f'{{"frame": "{blank}"}}'.encode("utf-8")

    # 1. Missing X-Service-Key -> 401
    r1 = client.post("/api/v2/detect", content=raw_body, headers={"Content-Type": "application/json"})
    assert r1.status_code == 401

    # 2. Invalid HMAC signature -> 401
    bad_headers = sign_headers(raw_body)
    bad_headers["X-Request-Signature"] = "0" * 64
    r2 = client.post("/api/v2/detect", content=raw_body, headers=bad_headers)
    assert r2.status_code == 401

    # 3. Stale timestamp replay (5 minutes old) -> 401
    stale_headers = sign_headers(raw_body, ts=int(time.time()) - 300)
    r3 = client.post("/api/v2/detect", content=raw_body, headers=stale_headers)
    assert r3.status_code == 401

    # 4. Valid signed request -> 200 (no face detected)
    good_headers = sign_headers(raw_body)
    r4 = client.post("/api/v2/detect", content=raw_body, headers=good_headers)
    assert r4.status_code == 200
    assert r4.json()["face_detected"] is False


def test_enroll_and_verify_reject_no_face(client):
    blank = encode_img_b64(np.full((320, 320, 3), 120, dtype=np.uint8))
    body_enr = f'{{"frames": ["{blank}"]}}'.encode("utf-8")
    r_enr = client.post("/api/v2/enroll", content=body_enr, headers=sign_headers(body_enr, "req-enr-1"))
    assert r_enr.status_code == 200
    assert r_enr.json()["success"] is False
    assert r_enr.json()["code"] == "NO_FACE"

    body_ver = f'{{"frames": ["{blank}"], "return_embedding": true}}'.encode("utf-8")
    r_ver = client.post("/api/v2/verify", content=body_ver, headers=sign_headers(body_ver, "req-ver-1"))
    assert r_ver.status_code == 200
    assert r_ver.json()["verified"] is False
    assert r_ver.json()["code"] == "NO_FACE"


def test_quality_assessor_rejects_blur_dark_and_small_faces():
    qa = QualityAssessor()
    dark_img = np.full((480, 640, 3), 15, dtype=np.uint8)
    face_info = {
        "bbox": [200, 150, 60, 60],  # too small (< 90px)
        "landmarks": [(215, 170), (245, 170), (230, 185), (220, 198), (240, 198)],
    }
    res = qa.evaluate(dark_img, face_info)
    assert res["passed"] is False
    assert res["face_size"]["passed"] is False
    assert res["illumination"]["passed"] is False
    assert len(res["reasons"]) >= 2


def test_passive_liveness_detects_static_frame_replay(client):
    # Submitting identical static frames must fail micro-motion replay check
    img = np.random.randint(60, 200, (480, 640, 3), dtype=np.uint8)
    frames = [
        {"image_bgr": img, "bbox": [200, 120, 180, 200], "landmarks": []},
        {"image_bgr": img.copy(), "bbox": [200, 120, 180, 200], "landmarks": []},
        {"image_bgr": img.copy(), "bbox": [200, 120, 180, 200], "landmarks": []},
    ]
    res = main.state.liveness.evaluate_sequence(frames, threshold=0.70)
    assert res["micro_motion_passed"] is False
    assert res["liveness_passed"] is False
    assert res["spoof_indicator"] == "STATIC_FRAME_REPLAY"


def test_sface_extraction_matching_and_cpu_benchmark(client):
    # Benchmark real ONNX Runtime CPU inference across YuNet, SFace, MiniFASNetV2, and 1,000-employee 1:N match
    rng = np.random.default_rng(42)
    sample_img = rng.integers(50, 210, size=(480, 640, 3), dtype=np.uint8)
    sample_landmarks = [(260.0, 190.0), (340.0, 190.0), (300.0, 235.0), (270.0, 280.0), (330.0, 280.0)]
    sample_bbox = [220, 140, 160, 190]

    # 1. YuNet detection latency
    t0 = time.perf_counter()
    main.state.detector.detect(sample_img)
    det_ms = (time.perf_counter() - t0) * 1000.0

    # 2. SFace 128-D embedding extraction latency
    t1 = time.perf_counter()
    emb = main.state.recognizer.extract_embedding(sample_img, sample_landmarks)
    rec_ms = (time.perf_counter() - t1) * 1000.0
    assert emb.shape == (128,)
    assert abs(float(np.linalg.norm(emb)) - 1.0) < 1e-4

    # 3. MiniFASNetV2 single-frame liveness latency
    t2 = time.perf_counter()
    live = main.state.liveness.evaluate_frame(sample_img, sample_bbox, threshold=0.70)
    live_ms = (time.perf_counter() - t2) * 1000.0
    assert "real_score" in live

    # 4. 1:N Matching benchmark across 1,000 enrolled employees
    candidates = []
    for emp_id in range(1, 1001):
        v = rng.standard_normal(128).astype(np.float32)
        v /= np.linalg.norm(v)
        candidates.append({"employee_id": emp_id, "embedding": v.tolist()})
    # Insert matching employee at index 500
    candidates[500]["embedding"] = emb.tolist()

    t3 = time.perf_counter()
    match_res = main.state.recognizer.match_1_to_N(emb, candidates, threshold=0.40)
    match_ms = (time.perf_counter() - t3) * 1000.0

    assert match_res["matched"] is True
    assert match_res["best_match"]["employee_id"] == 501
    assert match_res["top_score"] >= 0.99

    # Reject unknown probe (orthogonal vector)
    unknown = -emb
    no_match = main.state.recognizer.match_1_to_N(unknown, candidates, threshold=0.40)
    assert no_match["matched"] is False
    assert no_match["best_match"] is None

    print(
        f"\n[BENCHMARK CPU] YuNet={det_ms:.1f}ms | SFace={rec_ms:.1f}ms | "
        f"MiniFASNetV2={live_ms:.1f}ms | 1:N(1000 emps)={match_ms:.2f}ms"
    )
