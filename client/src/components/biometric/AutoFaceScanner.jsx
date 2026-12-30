import React, { useState, useRef, useEffect, useCallback } from "react";
import { useLocation } from "react-router-dom";
import {
  Camera,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  SwitchCamera,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/api/client.js";
import {
  acquireCameraStream,
  stopAllCameraStreams,
  getCameraGeneration,
} from "@/utils/cameraManager.js";

/**
 * On-Demand Automatic Biometric Face Scanner (Biometric Attendance 2.0).
 *
 * Strictly enforces:
 * - Automatic camera activation on session start (prefers front camera on Android).
 * - NO continuous scanning or background monitoring.
 * - Automatic face detection -> short multi-frame burst capture -> immediate camera stop & release.
 * - Zero manual capture button clicks, zero blink/head-turn gestures.
 * - Full camera error handling (permission denied, not found, in use, disconnected).
 */
export default function AutoFaceScanner({
  sessionType = "VERIFICATION", // 'ENROLLMENT' | 'VERIFICATION'
  targetEmployeeId = null,
  deviceToken = "",
  autoStart = true,
  active = true,
  onCaptured, // async ({ frames, sessionUuid, nonce }) => void
  processingLabel = "Identifying employee...",
}) {
  const location = useLocation();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const pollTimerRef = useRef(null);
  const timeoutTimerRef = useRef(null);
  const sessionActiveRef = useRef(false);
  const capturingRef = useRef(false);
  const mountedRef = useRef(true);
  const runIdRef = useRef(0);
  const initialPathRef = useRef(location.pathname);

  const [cameras, setCameras] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [phase, setPhase] = useState("IDLE");
  // Phases: IDLE | INITIALIZING | POSITIONING | FACE_DETECTED | CAPTURING | ANALYZING | DONE | ERROR
  const [statusText, setStatusText] = useState("Initialising camera...");
  const [guidance, setGuidance] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [progress, setProgress] = useState(0);

  const stopEverything = useCallback(() => {
    runIdRef.current += 1;
    sessionActiveRef.current = false;
    capturingRef.current = false;
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (timeoutTimerRef.current) {
      clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }
    streamRef.current = null;
    stopAllCameraStreams();
    if (videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {}
      videoRef.current.srcObject = null;
    }
  }, []);

  const grabFrameBase64 = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth) return null;
    const canvas = document.createElement("canvas");
    const targetW = Math.min(640, video.videoWidth);
    const scale = targetW / video.videoWidth;
    canvas.width = targetW;
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.88);
  }, []);

  const enumerateVideoInputs = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const vids = all.filter((d) => d.kind === "videoinput");
      setCameras(vids);
    } catch {}
  }, []);

  const startSession = useCallback(
    async (overrideDeviceId = null) => {
      stopEverything();
      const myRunId = runIdRef.current;
      if (!mountedRef.current) return;
      setErrorMessage("");
      setGuidance("");
      setProgress(0);
      setPhase("INITIALIZING");
      setStatusText("Initialising camera...");

      if (!navigator.mediaDevices?.getUserMedia) {
        setPhase("ERROR");
        setErrorMessage("Camera unavailable: Your browser does not support camera access (HTTPS required).");
        return;
      }

      const devId = overrideDeviceId ?? selectedDeviceId;
      let stream = null;
      let camGen = 0;
      try {
        const videoConstraint = devId
          ? { deviceId: { exact: devId }, width: { ideal: 640 }, height: { ideal: 480 } }
          : { facingMode: { ideal: "user" }, width: { ideal: 640 }, height: { ideal: 480 } };

        const acquired = await acquireCameraStream({ video: videoConstraint, audio: false });
        if (!acquired) return; // Teardown happened while getUserMedia was resolving
        stream = acquired.stream;
        camGen = acquired.generation;
      } catch (err) {
        if (!mountedRef.current || runIdRef.current !== myRunId) return;
        let msg = "Camera unavailable. Please check your camera connection and try again.";
        if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
          msg = "Camera permission denied. Please allow camera access in your browser settings and retry.";
        } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
          msg = "No camera found on this device. Please connect a webcam and retry.";
        } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
          msg = "Camera is already in use by another application. Close the other app and retry.";
        }
        setPhase("ERROR");
        setErrorMessage(msg);
        return;
      }

      // Guard against unmount/navigation while getUserMedia was resolving
      if (!mountedRef.current || runIdRef.current !== myRunId || getCameraGeneration() !== camGen || document.hidden) {
        stopAllCameraStreams();
        return;
      }

      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          if (sessionActiveRef.current && mountedRef.current) {
            stopEverything();
            setPhase("ERROR");
            setErrorMessage("Camera disconnected during scan. Please reconnect and try again.");
          }
        };
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      if (!mountedRef.current || runIdRef.current !== myRunId) {
        stopEverything();
        return;
      }

      await enumerateVideoInputs();

      // Open server-side anti-replay scan session
      const headers = deviceToken ? { "X-Device-Token": deviceToken } : {};
      let sessionMeta = {
        session_uuid: null,
        nonce: null,
        expires_in_seconds: 20,
        capture_frame_count: 4,
        capture_interval_ms: 220,
      };
      try {
        const res = await api.post(
          "/hr/biometrics/sessions/start",
          { session_type: sessionType, target_employee_id: targetEmployeeId },
          { headers }
        );
        if (res.data?.session) {
          sessionMeta = { ...sessionMeta, ...res.data.session };
        }
      } catch (err) {
        if (!mountedRef.current || runIdRef.current !== myRunId) {
          stopEverything();
          return;
        }
        stopEverything();
        setPhase("ERROR");
        setErrorMessage(
          err.response?.data?.message || "Could not start biometric scan session. Please try again."
        );
        return;
      }

      // Guard again after async session start
      if (!mountedRef.current || runIdRef.current !== myRunId || document.hidden) {
        stopEverything();
        return;
      }

      sessionActiveRef.current = true;
      setPhase("POSITIONING");
      setStatusText("Position your face within the camera frame");

      // Enforce hard session timeout (no continuous scanning!)
      const timeoutMs = Math.max(10, Number(sessionMeta.expires_in_seconds || 20)) * 1000;
      timeoutTimerRef.current = setTimeout(() => {
        if (!sessionActiveRef.current || capturingRef.current) return;
        stopEverything();
        setPhase("ERROR");
        setErrorMessage("Processing timeout: No suitable face detected in time. Please try again.");
      }, timeoutMs);

      // Lightweight polling to detect when a single face is properly framed
      let busyDetecting = false;
      pollTimerRef.current = setInterval(async () => {
        if (!sessionActiveRef.current || capturingRef.current || busyDetecting) return;
        const probe = grabFrameBase64();
        if (!probe) return;

        busyDetecting = true;
        try {
          const detRes = await api.post(
            "/hr/biometrics/sessions/detect",
            { frame: probe },
            { headers }
          );
          if (!sessionActiveRef.current || capturingRef.current) return;

          const d = detRes.data || {};
          if (!d.face_detected) {
            setPhase("POSITIONING");
            setStatusText("Position your face within the camera frame");
            setGuidance("No face detected");
          } else if (d.multiple_faces) {
            setPhase("POSITIONING");
            setStatusText("Multiple faces detected — only one person please");
            setGuidance("Ensure only one person is in front of the camera");
          } else if (!d.ready_for_capture) {
            setPhase("FACE_DETECTED");
            setStatusText("Face detected — assessing image quality");
            setGuidance(d.guidance || "Hold still and look toward the camera");
          } else {
            // Face is detected & well-framed: automatically capture short multi-frame burst!
            capturingRef.current = true;
            if (pollTimerRef.current) {
              clearInterval(pollTimerRef.current);
              pollTimerRef.current = null;
            }
            if (timeoutTimerRef.current) {
              clearTimeout(timeoutTimerRef.current);
              timeoutTimerRef.current = null;
            }

            setPhase("CAPTURING");
            setStatusText("Face detected — verifying liveness...");
            setGuidance("Hold still for a moment");

            const frameCount = Math.max(2, Math.min(6, Number(sessionMeta.capture_frame_count || 4)));
            const intervalMs = Math.max(120, Number(sessionMeta.capture_interval_ms || 220));
            const captured = [probe];
            setProgress(Math.round((1 / frameCount) * 100));

            for (let i = 1; i < frameCount; i++) {
              await new Promise((r) => setTimeout(r, intervalMs));
              if (!sessionActiveRef.current) return;
              const f = grabFrameBase64();
              if (f) captured.push(f);
              setProgress(Math.round(((i + 1) / frameCount) * 100));
            }

            // Immediately stop & release camera BEFORE waiting for server inference!
            stopEverything();
            setPhase("ANALYZING");
            setStatusText(processingLabel);
            setGuidance("Verifying liveness & facial identity...");

            if (onCaptured) {
              await onCaptured({
                frames: captured,
                sessionUuid: sessionMeta.session_uuid,
                nonce: sessionMeta.nonce,
              });
            }
            setPhase("DONE");
          }
        } catch (err) {
          // Transient detection error — continue until timeout unless service is offline
          if (err.response?.status === 503 || err.response?.status === 401) {
            stopEverything();
            setPhase("ERROR");
            setErrorMessage(err.response?.data?.message || "Biometric service unavailable.");
          }
        } finally {
          busyDetecting = false;
        }
      }, 450);
    },
    [
      deviceToken,
      enumerateVideoInputs,
      grabFrameBase64,
      onCaptured,
      processingLabel,
      selectedDeviceId,
      sessionType,
      stopEverything,
      targetEmployeeId,
    ]
  );

  // Track mount lifecycle and immediately release camera on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopEverything();
    };
  }, [stopEverything]);

  // Immediately deactivate camera if user switches tabs, navigates away, or closes page
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopEverything();
        if (mountedRef.current) {
          setPhase("ERROR");
          setErrorMessage("Camera deactivated because you left this page. Click Try Again to resume.");
        }
      }
    };
    const handlePageLeave = () => {
      stopEverything();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageLeave);
    window.addEventListener("beforeunload", handlePageLeave);
    window.addEventListener("popstate", handlePageLeave);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageLeave);
      window.removeEventListener("beforeunload", handlePageLeave);
      window.removeEventListener("popstate", handlePageLeave);
    };
  }, [stopEverything]);

  // Immediately deactivate camera if React Router path changes
  useEffect(() => {
    if (location.pathname !== initialPathRef.current) {
      stopEverything();
    }
  }, [location.pathname, stopEverything]);

  useEffect(() => {
    if (active && autoStart && !document.hidden) {
      startSession();
    } else if (!active) {
      stopEverything();
    }
    return () => {
      stopEverything();
    };
  }, [active, autoStart]);

  const handleCameraSwitch = (newDeviceId) => {
    setSelectedDeviceId(newDeviceId);
    if (active) {
      startSession(newDeviceId);
    }
  };

  const borderColor =
    phase === "CAPTURING" || phase === "FACE_DETECTED"
      ? "border-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.45)]"
      : phase === "ERROR"
      ? "border-rose-500"
      : "border-white/60";

  return (
    <div className="space-y-3">
      {/* Camera Viewport */}
      <div className="relative w-full aspect-[4/3] max-h-[380px] bg-slate-950 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`w-full h-full object-cover scale-x-[-1] ${
            phase === "ANALYZING" || phase === "DONE" || phase === "ERROR" ? "opacity-25" : "opacity-100"
          }`}
        />

        {/* Face Positioning Oval Overlay */}
        {(phase === "POSITIONING" || phase === "FACE_DETECTED" || phase === "CAPTURING") && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div
              className={`w-48 h-60 sm:w-56 sm:h-72 rounded-[50%] border-2 border-dashed transition-all duration-300 ${borderColor}`}
            />
          </div>
        )}

        {/* Top Bar: Camera Switcher & Passive Liveness Badge */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/75 text-white text-[11px] font-medium backdrop-blur">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            On-Demand Passive Liveness
          </span>

          {cameras.length > 1 && (phase === "POSITIONING" || phase === "FACE_DETECTED") && (
            <div className="flex items-center gap-1 bg-slate-900/75 text-white rounded-lg px-2 py-1 text-[11px] backdrop-blur">
              <SwitchCamera className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <select
                aria-label="Select camera"
                value={selectedDeviceId}
                onChange={(e) => handleCameraSwitch(e.target.value)}
                className="bg-transparent text-white text-[11px] focus:outline-none max-w-[140px]"
              >
                {cameras.map((cam, idx) => (
                  <option key={cam.deviceId} value={cam.deviceId} className="text-slate-900">
                    {cam.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Progress Bar During Multi-Frame Capture */}
        {phase === "CAPTURING" && (
          <div className="absolute bottom-14 left-6 right-6">
            <div className="h-1.5 bg-slate-800/80 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Analyzing / Initializing Center Overlay */}
        {(phase === "INITIALIZING" || phase === "ANALYZING") && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/60 text-white p-4 text-center">
            <Loader2 className="w-9 h-9 text-emerald-400 animate-spin mb-2" />
            <p className="text-sm font-semibold">{statusText}</p>
            {guidance && <p className="text-xs text-slate-300 mt-1">{guidance}</p>}
          </div>
        )}

        {/* Error Overlay */}
        {phase === "ERROR" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/85 text-white p-6 text-center">
            <AlertTriangle className="w-10 h-10 text-rose-400 mb-2" />
            <p className="text-sm font-semibold text-rose-200">{errorMessage}</p>
            <button
              type="button"
              onClick={() => startSession()}
              className="mt-4 btn-primary text-xs px-4 py-2 flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Try Again
            </button>
          </div>
        )}

        {/* Bottom Status Bar */}
        {phase !== "ERROR" && phase !== "ANALYZING" && phase !== "INITIALIZING" && (
          <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950/90 to-transparent px-4 py-3 text-center">
            <p className="text-xs sm:text-sm font-semibold text-white">{statusText}</p>
            {guidance && <p className="text-[11px] text-emerald-300 mt-0.5">{guidance}</p>}
          </div>
        )}
      </div>

      {/* Manual Retry Control when Done */}
      {phase === "DONE" && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => startSession()}
            className="btn-secondary text-xs flex items-center gap-1.5 px-4 py-2"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Scan Again
          </button>
        </div>
      )}
    </div>
  );
}
