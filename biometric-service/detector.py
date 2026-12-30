"""
Face Detection Module powered by OpenCV Zoo YuNet (MIT License).
Extracts face bounding boxes, 5-point facial landmarks, and detection confidence scores.
"""

import os
from typing import List, Dict, Any
import cv2
import numpy as np


class YuNetFaceDetector:
    def __init__(
        self,
        model_path: str,
        score_threshold: float = 0.75,
        nms_threshold: float = 0.3,
        top_k: int = 10,
    ):
        if not os.path.isfile(model_path):
            raise FileNotFoundError(f"YuNet face detection model not found: {model_path}")

        self.model_path = model_path
        self.score_threshold = float(score_threshold)
        self.nms_threshold = float(nms_threshold)
        self.top_k = int(top_k)

        self._detector = cv2.FaceDetectorYN.create(
            model=self.model_path,
            config="",
            input_size=(320, 320),
            score_threshold=self.score_threshold,
            nms_threshold=self.nms_threshold,
            top_k=self.top_k,
        )

    def detect(self, image_bgr: np.ndarray) -> List[Dict[str, Any]]:
        """
        Detects faces in a BGR image.
        Returns faces sorted by bounding box area descending.
        Each entry contains: bbox [x, y, w, h], landmarks [(x, y) x 5], score (float).
        """
        if image_bgr is None or image_bgr.size == 0:
            return []

        h, w = image_bgr.shape[:2]
        self._detector.setInputSize((w, h))
        _, raw_faces = self._detector.detect(image_bgr)

        if raw_faces is None or len(raw_faces) == 0:
            return []

        results: List[Dict[str, Any]] = []
        for row in raw_faces:
            score = float(row[14])
            if score < self.score_threshold:
                continue

            x = max(0, int(round(row[0])))
            y = max(0, int(round(row[1])))
            bw = max(1, int(round(row[2])))
            bh = max(1, int(round(row[3])))

            # Clamp box within image bounds
            bw = min(bw, w - x)
            bh = min(bh, h - y)
            if bw <= 0 or bh <= 0:
                continue

            landmarks = [
                (float(row[4]), float(row[5])),   # right eye
                (float(row[6]), float(row[7])),   # left eye
                (float(row[8]), float(row[9])),   # nose tip
                (float(row[10]), float(row[11])), # right mouth corner
                (float(row[12]), float(row[13])), # left mouth corner
            ]

            results.append(
                {
                    "bbox": [x, y, bw, bh],
                    "landmarks": landmarks,
                    "score": round(score, 4),
                    "raw_row": row,
                }
            )

        results.sort(key=lambda f: f["bbox"][2] * f["bbox"][3], reverse=True)
        return results
