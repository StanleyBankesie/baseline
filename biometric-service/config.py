"""
Centralized configuration for OmniSuite Biometric Attendance 2.0 AI Service.
All paths, thresholds, and secrets are loaded from environment variables.
"""

import os
from dataclasses import dataclass, field
from typing import List


BASE_DIR = os.path.dirname(os.path.abspath(__file__))


@dataclass(frozen=True)
class ServiceConfig:
    # Server
    host: str = os.getenv("BIOMETRIC_HOST", "127.0.0.1")
    port: int = int(os.getenv("BIOMETRIC_PORT", "5050"))
    environment: str = os.getenv("BIOMETRIC_ENV", "development").lower()
    log_level: str = os.getenv("BIOMETRIC_LOG_LEVEL", "info").lower()

    # Service-to-service authentication
    api_key: str = os.getenv("BIOMETRIC_SERVICE_API_KEY", "")
    hmac_secret: str = os.getenv("BIOMETRIC_HMAC_SECRET", "")
    max_clock_skew_seconds: int = int(os.getenv("BIOMETRIC_MAX_CLOCK_SKEW_SEC", "120"))

    # Model paths (centralized, never hardcoded in modules)
    model_dir: str = os.getenv("BIOMETRIC_MODEL_DIR", os.path.join(BASE_DIR, "models"))
    yunet_model_file: str = os.getenv("YUNET_MODEL_FILE", "face_detection_yunet_2023mar.onnx")
    sface_model_file: str = os.getenv("SFACE_MODEL_FILE", "face_recognition_sface_2021dec.onnx")
    liveness_model_file: str = os.getenv("LIVENESS_MODEL_FILE", "MiniFASNetV2.onnx")
    model_version: str = os.getenv("BIOMETRIC_MODEL_VERSION", "sface_2021dec_v2")

    # Inference runtime
    onnx_providers: List[str] = field(
        default_factory=lambda: [
            p.strip()
            for p in os.getenv("ONNX_EXECUTION_PROVIDERS", "CPUExecutionProvider").split(",")
            if p.strip()
        ]
    )
    onnx_intra_threads: int = int(os.getenv("ONNX_INTRA_THREADS", "2"))

    # Input & session safety limits
    max_image_dimension: int = int(os.getenv("BIOMETRIC_MAX_IMAGE_DIM", "720"))
    max_frames_per_request: int = int(os.getenv("BIOMETRIC_MAX_FRAMES", "8"))
    max_payload_bytes_per_frame: int = int(os.getenv("BIOMETRIC_MAX_FRAME_BYTES", str(2 * 1024 * 1024)))

    # Default biometric thresholds (overridable per-request by Node.js company settings)
    default_det_score_threshold: float = float(os.getenv("DEFAULT_DET_SCORE_THRESHOLD", "0.75"))
    default_recognition_threshold: float = float(os.getenv("DEFAULT_RECOGNITION_THRESHOLD", "0.40"))
    default_liveness_threshold: float = float(os.getenv("DEFAULT_LIVENESS_THRESHOLD", "0.70"))
    default_min_face_size_px: int = int(os.getenv("DEFAULT_MIN_FACE_SIZE_PX", "90"))
    default_min_blur_variance: float = float(os.getenv("DEFAULT_MIN_BLUR_VARIANCE", "35.0"))
    default_min_quality_score: float = float(os.getenv("DEFAULT_MIN_QUALITY_SCORE", "50.0"))

    # Optional Redis for distributed replay nonce tracking
    redis_url: str = os.getenv("REDIS_URL", "")

    @property
    def yunet_path(self) -> str:
        return os.path.join(self.model_dir, self.yunet_model_file)

    @property
    def sface_path(self) -> str:
        return os.path.join(self.model_dir, self.sface_model_file)

    @property
    def liveness_path(self) -> str:
        return os.path.join(self.model_dir, self.liveness_model_file)


config = ServiceConfig()
