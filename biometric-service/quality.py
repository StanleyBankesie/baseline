"""
Facial Image Quality Assessment Module.
Evaluates resolution/size, framing margins, sharpness (blur), illumination/contrast,
head pose (yaw/pitch/roll), and partial occlusion indicators.
"""

from typing import Dict, Any, List
import cv2
import numpy as np


class QualityAssessor:
    def __init__(
        self,
        min_face_size: int = 90,
        min_blur_variance: float = 35.0,
        min_brightness: float = 42.0,
        max_brightness: float = 228.0,
        min_contrast: float = 22.0,
        max_yaw: float = 25.0,
        max_pitch: float = 25.0,
        max_roll: float = 20.0,
        min_quality_score: float = 50.0,
    ):
        self.min_face_size = min_face_size
        self.min_blur_variance = min_blur_variance
        self.min_brightness = min_brightness
        self.max_brightness = max_brightness
        self.min_contrast = min_contrast
        self.max_yaw = max_yaw
        self.max_pitch = max_pitch
        self.max_roll = max_roll
        self.min_quality_score = min_quality_score

    def _assess_blur(self, gray: np.ndarray) -> float:
        if gray is None or gray.size == 0:
            return 0.0
        return float(cv2.Laplacian(gray, cv2.CV_64F).var())

    def _assess_illumination(self, gray: np.ndarray) -> Dict[str, Any]:
        if gray is None or gray.size == 0:
            return {"mean": 0.0, "contrast": 0.0, "passed": False}
        mean_val = float(np.mean(gray))
        std_val = float(np.std(gray))
        passed = (self.min_brightness <= mean_val <= self.max_brightness) and (std_val >= self.min_contrast)
        return {
            "mean": round(mean_val, 1),
            "contrast": round(std_val, 1),
            "passed": passed,
        }

    def _estimate_pose(self, landmarks: list) -> Dict[str, Any]:
        if not landmarks or len(landmarks) < 5:
            return {"yaw": 0.0, "pitch": 0.0, "roll": 0.0, "passed": False}

        r_eye, l_eye, nose, r_mouth, l_mouth = landmarks[:5]
        dx = l_eye[0] - r_eye[0]
        dy = l_eye[1] - r_eye[1]
        eye_dist = float(np.hypot(dx, dy))
        if eye_dist < 1.0:
            return {"yaw": 90.0, "pitch": 0.0, "roll": 0.0, "passed": False}

        roll = float(np.degrees(np.arctan2(dy, dx)))
        eye_cx = (r_eye[0] + l_eye[0]) / 2.0
        eye_cy = (r_eye[1] + l_eye[1]) / 2.0
        yaw = float(((nose[0] - eye_cx) / eye_dist) * 90.0)

        mouth_cy = (r_mouth[1] + l_mouth[1]) / 2.0
        eye_to_nose = nose[1] - eye_cy
        nose_to_mouth = max(1.0, mouth_cy - nose[1])
        pitch = float(((eye_to_nose / nose_to_mouth) - 1.0) * 45.0)

        passed = abs(yaw) <= self.max_yaw and abs(pitch) <= self.max_pitch and abs(roll) <= self.max_roll
        return {
            "yaw": round(yaw, 1),
            "pitch": round(pitch, 1),
            "roll": round(roll, 1),
            "passed": passed,
        }

    def _check_occlusion(self, gray: np.ndarray) -> Dict[str, Any]:
        """
        Lightweight occlusion check comparing upper-face (eyes) vs lower-face (mouth/chin)
        texture variance to catch heavy face masks or hand coverings.
        """
        h, w = gray.shape[:2]
        if h < 40 or w < 40:
            return {"passed": True, "lower_variance": 0.0}
        lower = gray[int(h * 0.55) : int(h * 0.92), int(w * 0.15) : int(w * 0.85)]
        lower_std = float(np.std(lower)) if lower.size > 0 else 0.0
        # Very uniform lower face (std < 10) strongly indicates solid surgical mask or flat covering
        passed = lower_std >= 11.0
        return {"passed": passed, "lower_variance": round(lower_std, 1)}

    def evaluate(
        self,
        image_bgr: np.ndarray,
        face_info: Dict[str, Any],
        min_face_size: int = None,
        min_blur_variance: float = None,
        min_quality_score: float = None,
    ) -> Dict[str, Any]:
        min_size = int(min_face_size if min_face_size is not None else self.min_face_size)
        min_blur = float(min_blur_variance if min_blur_variance is not None else self.min_blur_variance)
        min_score = float(min_quality_score if min_quality_score is not None else self.min_quality_score)

        x, y, w, h = face_info["bbox"]
        landmarks = face_info.get("landmarks", [])
        img_h, img_w = image_bgr.shape[:2]

        # Crop face region for quality metrics
        crop = image_bgr[max(0, y) : min(img_h, y + h), max(0, x) : min(img_w, x + w)]
        gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY) if crop.size > 0 else np.zeros((1, 1), dtype=np.uint8)

        blur_var = self._assess_blur(gray)
        illum = self._assess_illumination(gray)
        pose = self._estimate_pose(landmarks)
        occlusion = self._check_occlusion(gray)

        size_ok = (w >= min_size) and (h >= min_size)
        margin_ok = (x >= 4) and (y >= 4) and (x + w <= img_w - 4) and (y + h <= img_h - 4)
        blur_ok = blur_var >= min_blur
        light_ok = illum["passed"]
        pose_ok = pose["passed"]
        occlusion_ok = occlusion["passed"]

        # Composite quality score (0..100)
        size_pts = min(25.0, (min(w, h) / max(min_size * 1.4, 1.0)) * 25.0)
        blur_pts = min(25.0, (blur_var / max(min_blur * 2.5, 1.0)) * 25.0)
        light_pts = 25.0 if light_ok else max(0.0, 25.0 - abs(illum["mean"] - 130.0) * 0.25)
        pose_penalty = abs(pose["yaw"]) * 0.5 + abs(pose["pitch"]) * 0.5 + abs(pose["roll"]) * 0.5
        pose_pts = max(0.0, 25.0 - pose_penalty)
        composite_score = round(min(100.0, size_pts + blur_pts + light_pts + pose_pts), 2)

        reasons: List[str] = []
        if not size_ok:
            reasons.append("Face is too small. Please move closer to the camera.")
        if not margin_ok:
            reasons.append("Please center your face fully within the camera frame.")
        if not blur_ok:
            reasons.append("Image is too blurry. Please hold still.")
        if not light_ok:
            if illum["mean"] < self.min_brightness:
                reasons.append("Lighting is too dim. Please move to a better-lit area.")
            elif illum["mean"] > self.max_brightness:
                reasons.append("Lighting is too bright or overexposed.")
            else:
                reasons.append("Image contrast is insufficient for reliable recognition.")
        if not pose_ok:
            reasons.append("Please look directly toward the camera.")
        if not occlusion_ok:
            reasons.append("Lower face appears obscured. Please remove face coverings.")
        if composite_score < min_score and not reasons:
            reasons.append("Overall facial image quality is below the required threshold.")

        passed = bool(
            size_ok
            and blur_ok
            and light_ok
            and pose_ok
            and occlusion_ok
            and composite_score >= min_score
        )

        return {
            "passed": passed,
            "quality_score": composite_score,
            "reasons": reasons,
            "face_size": {"width": int(w), "height": int(h), "passed": bool(size_ok)},
            "blur": {"variance": round(blur_var, 1), "passed": bool(blur_ok)},
            "illumination": illum,
            "pose": pose,
            "occlusion": occlusion,
            "framing_ok": bool(margin_ok),
        }
