import React, { useState } from "react";
import Modal from "@/components/Modal";
import { Camera, CheckCircle2, AlertTriangle, RefreshCw, ShieldCheck } from "lucide-react";
import { api } from "@/api/client.js";
import { toast } from "react-toastify";
import AutoFaceScanner from "@/components/biometric/AutoFaceScanner";

/**
 * OmniSuite Biometric Attendance 2.0 — Automatic On-Demand Face Capture Modal.
 * Used by EmployeeForm (enrollment) and TimesheetView (1:1 verification).
 * Never exposes or stores raw facial descriptors in React state.
 */
export default function FaceCaptureModal({
  open,
  onClose,
  onCapture,
  mode = "register", // 'register' | 'verify'
  employeeId,
  employeeName = "Employee",
  replaceExisting = false,
}) {
  const [consentGiven, setConsentGiven] = useState(mode !== "register");
  const [scannerStarted, setScannerStarted] = useState(mode !== "register");
  const [result, setResult] = useState(null);
  const [cycle, setCycle] = useState(1);

  const resetAndClose = () => {
    setResult(null);
    setScannerStarted(mode !== "register");
    setConsentGiven(mode !== "register");
    onClose();
  };

  const handleFramesCaptured = async ({ frames, sessionUuid, nonce }) => {
    let geo = {};
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      try {
        const pos = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            timeout: 4000,
            enableHighAccuracy: true,
            maximumAge: 30000,
          })
        );
        geo = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          gps_accuracy: pos.coords.accuracy,
        };
      } catch {}
    }

    try {
      if (mode === "register") {
        if (!employeeId) {
          toast.error("Save the employee profile first before enrolling biometrics.");
          setResult({ success: false, message: "Employee record must be saved before enrollment." });
          return;
        }
        const res = await api.post("/hr/biometrics/enrollments", {
          employee_id: employeeId,
          frames,
          consent_given: consentGiven,
          replace_existing: replaceExisting,
          reason: replaceExisting ? "Re-enrolled via Employee Profile" : "Initial enrollment via Employee Profile",
          session_uuid: sessionUuid,
          nonce,
          ...geo,
        });
        setResult({ success: true, message: res.data?.message || "Registration successful." });
        toast.success(res.data?.message || "Biometric enrollment completed.");
        if (onCapture) {
          onCapture({ success: true, enrolled_at: res.data?.enrolled_at, alreadyEnrolled: true });
        }
      } else {
        const res = await api.post("/hr/biometrics/verify", {
          frames,
          mode: "VERIFY_ONLY",
          target_employee_id: employeeId || null,
          session_uuid: sessionUuid,
          nonce,
        });
        setResult({
          success: true,
          message: res.data?.message || "Identity verified.",
          confidence: res.data?.confidence_percent,
        });
        if (onCapture) {
          onCapture({
            verified: true,
            confidence: res.data?.confidence_percent || 95,
            employee: res.data?.employee,
          });
        }
      }
    } catch (err) {
      const msg = err.response?.data?.message || "Biometric scan failed. Please try again.";
      setResult({ success: false, message: msg });
      toast.error(msg);
      if (mode === "verify" && onCapture) {
        onCapture({ verified: false, confidence: 0 });
      }
    }
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title={mode === "register" ? "Automatic Facial Enrollment" : "Automatic Facial Verification"}
      subtitle={
        mode === "register"
          ? `Register encrypted biometric template for ${employeeName}`
          : `Verify live identity for ${employeeName}`
      }
      icon={<Camera className="text-emerald-600 w-5 h-5" />}
      maxWidth="max-w-xl"
      showFooter={false}
    >
      <div className="space-y-4">
        {mode === "register" && !scannerStarted && !result && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Ghana Data Protection Act, 2012 (Act 843) Notice
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                An encrypted mathematical facial template will be generated for attendance verification. No raw facial photographs are stored.
              </p>
              <label className="flex items-start gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  className="mt-0.5 rounded text-emerald-600"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Employee has consented to biometric enrollment.
                </span>
              </label>
            </div>

            <button
              type="button"
              disabled={!consentGiven}
              onClick={() => setScannerStarted(true)}
              className="btn-primary w-full text-xs py-2.5 disabled:opacity-50"
            >
              Activate Camera &amp; Start Automatic Scan
            </button>
          </div>
        )}

        {open && scannerStarted && !result && (
          <AutoFaceScanner
            key={cycle}
            sessionType={mode === "register" ? "ENROLLMENT" : "VERIFICATION"}
            targetEmployeeId={employeeId || null}
            autoStart={true}
            active={open && scannerStarted && !result}
            processingLabel={mode === "register" ? "Encrypting biometric template..." : "Verifying identity..."}
            onCaptured={handleFramesCaptured}
          />
        )}

        {result && (
          <div
            className={`p-5 rounded-xl border text-center space-y-3 ${
              result.success
                ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800"
            }`}
          >
            {result.success ? (
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            ) : (
              <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
            )}
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {result.success ? "Completed Successfully" : "Verification Failed"}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">{result.message}</p>
            <div className="flex items-center justify-center gap-2 pt-2">
              {!result.success && (
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setCycle((c) => c + 1);
                    setScannerStarted(true);
                  }}
                  className="btn-primary text-xs px-4 py-2 inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Try Again
                </button>
              )}
              <button type="button" onClick={resetAndClose} className="btn-secondary text-xs px-4 py-2">
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
