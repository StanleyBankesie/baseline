# OmniSuite Biometric Attendance 2.0 — Selected AI Models & Commercial Licensing

All pretrained models used by OmniSuite Biometric Attendance 2.0 have been audited for commercial deployment rights. The previous non-commercial InsightFace `buffalo_sc` (`det_500m.onnx` and `w600k_mbf.onnx`) weights have been **completely removed**.

| Role | Model | File | Version | Code & Weights License | Commercial Deployment | Attribution |
|---|---|---|---|---|---|---|
| Face Detection & 5-Point Landmarks | OpenCV Zoo YuNet | `face_detection_yunet_2023mar.onnx` | `2023mar` | **MIT License** | Permitted (royalty-free) | OpenCV Zoo / Shiqi Yu et al. |
| Face Recognition (128-D Embedding) | OpenCV Zoo SFace | `face_recognition_sface_2021dec.onnx` | `2021dec` | **Apache License 2.0** | Permitted (royalty-free) | OpenCV Zoo / Shenzhen Institute of AI & Robotics for Society (AIRS) |
| Passive Anti-Spoofing / Liveness | Silent-Face-Anti-Spoofing MiniFASNetV2 | `MiniFASNetV2.onnx` | `v2 (2.7_80x80)` | **Apache License 2.0** | Permitted (royalty-free) | Minivision AI |

## Compliance Obligations
1. Retain the MIT and Apache 2.0 license texts and copyright notices in distributions.
2. No warranty is provided by upstream model authors; Stanness Technologies is responsible for threshold calibration and Ghana Data Protection Act, 2012 (Act 843) compliance.
3. All model paths and versions are centralized in `config.py` so models can be upgraded or swapped cleanly without changing application logic.

## Passive Liveness Limitations (Ordinary RGB Cameras)
MiniFASNetV2 combined with multi-frame temporal micro-motion checks strongly defends against printed photographs, phone/tablet screen displays, and static image replays. However, ordinary RGB webcams lack infrared/depth sensors and cannot guarantee 100% immunity against hyper-realistic 3D masks or studio-calibrated ultra-high-DPI displays. Organizations must combine passive liveness with:
- Registered branch devices (server-issued credentials),
- Configurable liveness & recognition thresholds,
- Auditable verification/liveness logs and exception review workflows.
