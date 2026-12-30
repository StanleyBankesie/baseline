"""
Commercially Licensed ONNX Model Registry & Downloader for OmniSuite Biometric Attendance 2.0.

Selected Models (All verified commercially permitted):
1. Face Detection: OpenCV Zoo YuNet (face_detection_yunet_2023mar.onnx) — MIT License
2. Face Recognition: OpenCV Zoo SFace (face_recognition_sface_2021dec.onnx) — Apache 2.0 License
3. Passive Liveness: Silent-Face-Anti-Spoofing MiniFASNetV2 (MiniFASNetV2.onnx) — Apache 2.0 License
"""

import os
import urllib.request
from typing import Dict, Any

from config import config


MODEL_MANIFEST: Dict[str, Dict[str, str]] = {
    "yunet": {
        "name": "OpenCV Zoo YuNet Face Detector",
        "filename": config.yunet_model_file,
        "version": "2023mar",
        "license": "MIT",
        "commercial_use": "Permitted",
        "url": "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx",
    },
    "sface": {
        "name": "OpenCV Zoo SFace Facial Recognizer (128-D)",
        "filename": config.sface_model_file,
        "version": "2021dec",
        "license": "Apache-2.0",
        "commercial_use": "Permitted",
        "url": "https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx",
    },
    "liveness": {
        "name": "Silent-Face-Anti-Spoofing MiniFASNetV2",
        "filename": config.liveness_model_file,
        "version": "v2",
        "license": "Apache-2.0",
        "commercial_use": "Permitted",
        "url": "https://github.com/minivision-ai/Silent-Face-Anti-Spoofing/raw/master/resources/anti_spoof_models/2.7_80x80_MiniFASNetV2.pth",
    },
}


def ensure_models_present(download_missing: bool = True) -> Dict[str, Any]:
    """Ensures all required ONNX models exist in config.model_dir."""
    os.makedirs(config.model_dir, exist_ok=True)
    status: Dict[str, Any] = {}

    for key, meta in MODEL_MANIFEST.items():
        path = os.path.join(config.model_dir, meta["filename"])
        exists = os.path.isfile(path) and os.path.getsize(path) > 10_000

        if not exists and download_missing and meta["url"].endswith(".onnx"):
            print(f"[MODEL-MGR] Downloading {meta['name']} ({meta['license']}) -> {path}")
            urllib.request.urlretrieve(meta["url"], path)
            exists = os.path.isfile(path) and os.path.getsize(path) > 10_000

        status[key] = {
            "name": meta["name"],
            "filename": meta["filename"],
            "version": meta["version"],
            "license": meta["license"],
            "commercial_use": meta["commercial_use"],
            "present": exists,
            "size_bytes": os.path.getsize(path) if exists else 0,
        }

    return status


if __name__ == "__main__":
    result = ensure_models_present(download_missing=True)
    for k, v in result.items():
        print(f"  [{k}] {v['name']} | license={v['license']} | present={v['present']} | bytes={v['size_bytes']}")
