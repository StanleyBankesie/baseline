"""
Passive Liveness & Anti-Spoofing Module.
Powered by Silent-Face-Anti-Spoofing MiniFASNetV2 (Apache 2.0 License) via ONNX Runtime,
combined with multi-frame temporal micro-motion and pixel-difference consistency checks.

Security Note:
Ordinary RGB cameras have inherent physical limitations against high-end 3D silicone masks
or ultra-high-DPI calibrated displays. Passive liveness significantly raises the barrier
against printed photos, phone/tablet replays, and video replays, and is evaluated as an
independent security gate alongside recognition and quality.
"""

import os
from typing import List, Dict, Any, Optional
import cv2
import numpy as np
import onnxruntime as ort


class PassiveLivenessDetector:
    def __init__(
        self,
        model_path: str,
        scale: float = 2.7,
        default_threshold: float = 0.70,
        providers: Optional[List[str]] = None,
        intra_threads: int = 2,
    ):
        if not os.path.isfile(model_path):
            raise FileNotFoundError(f"MiniFASNetV2 anti-spoofing model not found: {model_path}")

        self.model_path = model_path
        self.scale = float(scale)
        self.default_threshold = float(default_threshold)

        opts = ort.SessionOptions()
        opts.intra_op_num_threads = intra_threads
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL

        self.session = ort.InferenceSession(
            self.model_path,
            sess_options=opts,
            providers=providers or ["CPUExecutionProvider"],
        )
        self.input_name = self.session.get_inputs()[0].name
        self.input_shape = self.session.get_inputs()[0].shape  # [1, 3, 80, 80]
        self.output_name = self.session.get_outputs()[0].name

    def _crop_scaled(self, image_bgr: np.ndarray, bbox: list) -> np.ndarray:
        src_h, src_w = image_bgr.shape[:2]
        x, y, w, h = bbox
        bw = max(1, w)
        bh = max(1, h)

        # Constrain scale so we never introduce artificial black borders
        effective_scale = min((src_h - 1) / bh, (src_w - 1) / bw, self.scale)
        new_w = bw * effective_scale
        new_h = bh * effective_scale
        cx = x + bw / 2.0
        cy = y + bh / 2.0

        x1 = max(0, int(cx - new_w / 2.0))
        y1 = max(0, int(cy - new_h / 2.0))
        x2 = min(src_w - 1, int(cx + new_w / 2.0))
        y2 = min(src_h - 1, int(cy + new_h / 2.0))

        crop = image_bgr[y1 : y2 + 1, x1 : x2 + 1]
        if crop.size == 0:
            crop = image_bgr[max(0, y) : min(src_h, y + bh), max(0, x) : min(src_w, x + bw)]
        return crop

    def _preprocess(self, crop_bgr: np.ndarray) -> np.ndarray:
        target_h = self.input_shape[2] if len(self.input_shape) >= 4 and isinstance(self.input_shape[2], int) else 80
        target_w = self.input_shape[3] if len(self.input_shape) >= 4 and isinstance(self.input_shape[3], int) else 80

        crop_rgb = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2RGB)
        resized = cv2.resize(crop_rgb, (target_w, target_h), interpolation=cv2.INTER_LINEAR)
        blob = resized.astype(np.float32)
        blob = np.transpose(blob, (2, 0, 1))
        return np.expand_dims(blob, axis=0)

    def evaluate_frame(self, image_bgr: np.ndarray, bbox: list, threshold: Optional[float] = None) -> Dict[str, Any]:
        cutoff = float(threshold if threshold is not None else self.default_threshold)
        crop = self._crop_scaled(image_bgr, bbox)
        blob = self._preprocess(crop)

        raw = self.session.run([self.output_name], {self.input_name: blob})[0][0]
        exp_v = np.exp(raw - np.max(raw))
        probs = exp_v / np.sum(exp_v)

        # MiniFASNetV2 3-class convention: 0 = print/paper, 1 = genuine live face, 2 = screen/replay
        if len(probs) >= 3:
            print_score = float(probs[0])
            real_score = float(probs[1])
            screen_score = float(probs[2])
            spoof_score = print_score + screen_score
            dominant_class = int(np.argmax(probs))
            spoof_indicator = None
            if dominant_class == 0:
                spoof_indicator = "PRINTED_PHOTO_SUSPECTED"
            elif dominant_class == 2:
                spoof_indicator = "SCREEN_REPLAY_SUSPECTED"
        else:
            real_score = float(probs[-1])
            spoof_score = 1.0 - real_score
            dominant_class = 1 if real_score >= cutoff else 0
            spoof_indicator = None if dominant_class == 1 else "SPOOF_SUSPECTED"

        passed = bool(dominant_class == 1 and real_score >= cutoff)

        return {
            "passed": passed,
            "real_score": round(real_score, 4),
            "spoof_score": round(spoof_score, 4),
            "threshold": round(cutoff, 4),
            "spoof_indicator": spoof_indicator,
        }

    def evaluate_sequence(
        self,
        frames_data: List[Dict[str, Any]],
        threshold: Optional[float] = None,
    ) -> Dict[str, Any]:
        """
        Evaluates passive anti-spoofing across a short on-demand sequence of frames (1..6).
        Combines MiniFASNetV2 scores with static-frame replay detection.
        """
        cutoff = float(threshold if threshold is not None else self.default_threshold)
        if not frames_data:
            return {
                "liveness_passed": False,
                "avg_real_score": 0.0,
                "min_real_score": 0.0,
                "threshold": cutoff,
                "frames_evaluated": 0,
                "micro_motion_passed": False,
                "consistency_passed": False,
                "spoof_indicator": "NO_FRAMES",
                "reasons": ["No frames provided for liveness evaluation."],
                "frame_results": [],
            }

        frame_results = []
        real_scores = []
        spoof_indicators = []
        crops_gray = []

        for item in frames_data:
            img = item["image_bgr"]
            bbox = item["bbox"]
            res = self.evaluate_frame(img, bbox, threshold=cutoff)
            frame_results.append(res)
            real_scores.append(res["real_score"])
            if res["spoof_indicator"]:
                spoof_indicators.append(res["spoof_indicator"])

            # Downsampled grayscale crop for exact-frame replay detection
            x, y, w, h = bbox
            crop = img[max(0, y) : min(img.shape[0], y + h), max(0, x) : min(img.shape[1], x + w)]
            if crop.size > 0:
                crops_gray.append(cv2.resize(cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY), (64, 64)))

        avg_real = float(np.mean(real_scores))
        min_real = float(np.min(real_scores))

        # Check for identical static-image replay across multi-frame bursts
        micro_motion_passed = True
        if len(crops_gray) >= 2:
            diffs = [
                float(np.mean(np.abs(crops_gray[i].astype(np.float32) - crops_gray[i - 1].astype(np.float32))))
                for i in range(1, len(crops_gray))
            ]
            max_pixel_diff = max(diffs) if diffs else 0.0
            # Exact byte-for-byte or static JPEG replay yields near-zero pixel delta (< 0.15)
            if max_pixel_diff < 0.15:
                micro_motion_passed = False

        # Consistency: at least majority of frames must pass individual threshold
        passed_frames = sum(1 for r in frame_results if r["passed"])
        consistency_passed = passed_frames >= max(1, (len(frame_results) + 1) // 2)

        liveness_passed = bool(
            avg_real >= cutoff
            and consistency_passed
            and micro_motion_passed
        )

        reasons = []
        spoof_indicator = spoof_indicators[0] if spoof_indicators else None
        if not micro_motion_passed:
            spoof_indicator = "STATIC_FRAME_REPLAY"
            reasons.append("Identical static image sequence detected. Please present a live face.")
        if avg_real < cutoff or not consistency_passed:
            if not spoof_indicator:
                spoof_indicator = "LOW_LIVENESS_CONFIDENCE"
            reasons.append("Liveness verification failed. Please ensure you are in front of the camera in good lighting.")

        return {
            "liveness_passed": liveness_passed,
            "avg_real_score": round(avg_real, 4),
            "min_real_score": round(min_real, 4),
            "threshold": round(cutoff, 4),
            "frames_evaluated": len(frame_results),
            "micro_motion_passed": bool(micro_motion_passed),
            "consistency_passed": bool(consistency_passed),
            "spoof_indicator": None if liveness_passed else spoof_indicator,
            "reasons": reasons,
            "frame_results": frame_results,
        }
