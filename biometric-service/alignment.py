"""
Face Alignment Module using 5-point Umeyama similarity transform.
Aligns detected faces to the canonical 112x112 reference coordinates expected by SFace.
"""

import cv2
import numpy as np


# Standard 5-point reference landmarks for 112x112 face recognition alignment
# Order: [right_eye, left_eye, nose_tip, right_mouth_corner, left_mouth_corner]
REFERENCE_LANDMARKS_112 = np.array(
    [
        [38.2946, 51.6963],
        [73.5318, 51.5014],
        [56.0252, 71.7366],
        [41.5493, 92.3655],
        [70.7299, 92.2041],
    ],
    dtype=np.float32,
)


def align_face_112(image_bgr: np.ndarray, landmarks: list, output_size=(112, 112)) -> np.ndarray:
    """
    Applies a 2D similarity transform (rotation + uniform scale + translation)
    to align the 5 facial landmarks onto the canonical 112x112 template.
    """
    if image_bgr is None or image_bgr.size == 0:
        raise ValueError("Empty image supplied to face alignment")
    if not landmarks or len(landmarks) < 5:
        raise ValueError("5 facial landmarks are required for alignment")

    src = np.array(landmarks[:5], dtype=np.float32)
    dst = REFERENCE_LANDMARKS_112.copy()

    if output_size != (112, 112):
        dst[:, 0] *= output_size[0] / 112.0
        dst[:, 1] *= output_size[1] / 112.0

    matrix, _ = cv2.estimateAffinePartial2D(src, dst, method=cv2.LMEDS)
    if matrix is None:
        raise ValueError("Failed to compute similarity alignment transform")

    aligned = cv2.warpAffine(
        image_bgr,
        matrix,
        output_size,
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(0, 0, 0),
    )
    return aligned
