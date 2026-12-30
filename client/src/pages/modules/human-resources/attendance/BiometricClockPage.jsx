import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Clock,
  ChevronLeft,
  Settings,
  UserPlus,
  Building2,
  Briefcase,
  KeyRound,
  ShieldCheck,
  MapPin,
} from "lucide-react";
import { api } from "@/api/client.js";
import AutoFaceScanner from "@/components/biometric/AutoFaceScanner";

/**
 * OmniSuite Biometric Attendance 2.0 — Automatic On-Demand Verification Page.
 *
 * - Activates camera automatically when opened.
 * - Detects face, captures short multi-frame burst, stops & releases camera immediately.
 * - Evaluates passive liveness and facial recognition independently on the server.
 * - Displays clean Attendance Result screen and waits for user to proceed to next employee.
 * - NO continuous scanning or background camera monitoring.
 */
export default function BiometricClockPage() {
  const [mode, setMode] = useState("AUTO"); // AUTO | CLOCK_IN | CLOCK_OUT
  const [serviceHealth, setServiceHealth] = useState({ online: true, checked: false });
  const [scanCycle, setScanCycle] = useState(1);
  const [scannerActive, setScannerActive] = useState(true);
  const [result, setResult] = useState(null);
  const [errorResult, setErrorResult] = useState(null);
  const [now, setNow] = useState(new Date());

  // Optional device token for dedicated shared terminals (kept in sessionStorage only, never biometric data)
  const [deviceToken, setDeviceToken] = useState(() => sessionStorage.getItem("omnisuite_bio_device_token") || "");
  const [showDeviceInput, setShowDeviceInput] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    api
      .get("/hr/biometrics/health")
      .then((res) => setServiceHealth({ online: Boolean(res.data?.service?.online), checked: true }))
      .catch(() => setServiceHealth({ online: false, checked: true }));
  }, []);

  // Proactively acquire employee GPS location on page open so it is ready immediately on verification
  const [geoState, setGeoState] = useState({ status: "acquiring", latitude: null, longitude: null, gps_accuracy: null });

  const acquireLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoState({ status: "unavailable", latitude: null, longitude: null, gps_accuracy: null });
      return Promise.resolve({});
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            gps_accuracy: pos.coords.accuracy,
          };
          setGeoState({ status: "ready", ...coords });
          resolve(coords);
        },
        () => {
          setGeoState((prev) => (prev.latitude != null ? prev : { status: "denied", latitude: null, longitude: null, gps_accuracy: null }));
          resolve({});
        },
        { timeout: 6000, enableHighAccuracy: true, maximumAge: 30000 }
      );
    });
  }, []);

  useEffect(() => {
    acquireLocation();
  }, [acquireLocation]);

  const handleFramesCaptured = useCallback(
    async ({ frames, sessionUuid, nonce }) => {
      setScannerActive(false);
      setErrorResult(null);

      // Use already-acquired GPS coordinates or attempt a quick fresh lookup
      let geo =
        geoState.latitude != null && geoState.longitude != null
          ? { latitude: geoState.latitude, longitude: geoState.longitude, gps_accuracy: geoState.gps_accuracy }
          : await acquireLocation();

      try {
        const headers = deviceToken ? { "X-Device-Token": deviceToken } : {};
        const res = await api.post(
          "/hr/biometrics/verify",
          {
            frames,
            mode,
            session_uuid: sessionUuid,
            nonce,
            ...geo,
          },
          { headers }
        );
        setResult(res.data);
      } catch (err) {
        const d = err.response?.data || {};
        setErrorResult({
          code: d.code || "VERIFICATION_FAILED",
          message: d.message || "Verification failed. Please try again.",
          employee: d.employee || null,
        });
      }
    },
    [acquireLocation, deviceToken, geoState.gps_accuracy, geoState.latitude, geoState.longitude, mode]
  );

  const handleNextScan = () => {
    setResult(null);
    setErrorResult(null);
    setScanCycle((c) => c + 1);
    setScannerActive(true);
  };

  const saveDeviceToken = (val) => {
    setDeviceToken(val);
    if (val) sessionStorage.setItem("omnisuite_bio_device_token", val);
    else sessionStorage.removeItem("omnisuite_bio_device_token");
  };

  return (
    <div className="p-4 max-w-4xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <Link
            to="/human-resources"
            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 mb-0.5"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Back to Human Resources
          </Link>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Camera className="w-5 h-5 text-emerald-600" /> Biometric Facial Attendance
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {now.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })} •{" "}
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
              {now.toLocaleTimeString()}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowDeviceInput((v) => !v)}
            className="btn-secondary text-xs px-3 py-2 flex items-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" /> {deviceToken ? "Device Linked" : "Link Device"}
          </button>
          <Link to="/human-resources/biometric-enrollment" className="btn-secondary text-xs px-3 py-2 flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5" /> Enrollment
          </Link>
          <Link to="/human-resources/biometric-settings" className="btn-secondary text-xs px-3 py-2 flex items-center gap-1.5">
            <Settings className="w-3.5 h-3.5" /> Settings
          </Link>
        </div>
      </div>

      {/* Service Health Warning */}
      {serviceHealth.checked && !serviceHealth.online && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Biometric recognition service is currently unreachable. Please contact your system administrator or use an alternative attendance method.
        </div>
      )}

      {/* Optional Terminal Device Token Bar */}
      {showDeviceInput && (
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 items-center text-xs">
          <input
            type="password"
            placeholder="Paste server-issued device token (biodev_...)"
            className="input flex-1 w-full text-xs font-mono"
            value={deviceToken}
            onChange={(e) => saveDeviceToken(e.target.value)}
          />
          <button type="button" onClick={() => setShowDeviceInput(false)} className="btn-primary text-xs px-4 py-2">
            Done
          </button>
        </div>
      )}

      {/* Event Mode Selector */}
      <div className="flex items-center justify-center gap-2">
        {[
          { id: "AUTO", label: "Auto Clock-In / Out" },
          { id: "CLOCK_IN", label: "Clock In" },
          { id: "CLOCK_OUT", label: "Clock Out" },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setMode(opt.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              mode === opt.id
                ? "bg-[#0E3646] text-white shadow-sm"
                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Main Scanner OR Result Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        {!result && !errorResult ? (
          <AutoFaceScanner
            key={scanCycle}
            sessionType="VERIFICATION"
            deviceToken={deviceToken}
            autoStart={true}
            active={scannerActive}
            processingLabel="Identifying employee and recording attendance..."
            onCaptured={handleFramesCaptured}
          />
        ) : result ? (
          /* Success Result Screen */
          <div className="py-6 text-center space-y-5">
            <div className="flex flex-col items-center gap-3">
              {result.employee?.picture_url ? (
                <img
                  src={result.employee.picture_url}
                  alt={result.employee.name}
                  className="w-24 h-24 rounded-full object-cover border-4 border-emerald-500 shadow-md"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-emerald-100 dark:bg-emerald-950/50 flex items-center justify-center">
                  <CheckCircle2 className="w-11 h-11 text-emerald-600" />
                </div>
              )}

              <div>
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {result.event_type === "CLOCK_OUT" ? "Clock-Out Recorded" : "Clock-In Recorded"}
                </span>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
                  {result.employee?.name}
                </h2>
                <p className="text-xs font-mono text-slate-500">{result.employee?.emp_code}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl mx-auto text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div className="text-slate-400 flex items-center justify-center gap-1 mb-1">
                  <Briefcase className="w-3.5 h-3.5" /> Department
                </div>
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  {result.employee?.department || "—"}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div className="text-slate-400 flex items-center justify-center gap-1 mb-1">
                  <MapPin className="w-3.5 h-3.5" /> Location
                </div>
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  {result.location?.name || result.employee?.branch || "Recorded"}
                </div>
                {result.location?.latitude != null && result.location?.longitude != null && (
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                    {Number(result.location.latitude).toFixed(5)}, {Number(result.location.longitude).toFixed(5)}
                  </div>
                )}
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div className="text-slate-400 flex items-center justify-center gap-1 mb-1">
                  <Clock className="w-3.5 h-3.5" /> Recorded Time
                </div>
                <div className="font-semibold font-mono text-slate-800 dark:text-slate-100">
                  {result.recorded_time}
                </div>
              </div>
            </div>

            <p className="text-sm text-emerald-700 dark:text-emerald-400 font-medium">{result.message}</p>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleNextScan}
                className="btn-primary text-xs px-6 py-2.5 inline-flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4" /> Next Employee
              </button>
            </div>
          </div>
        ) : (
          /* Failure Result Screen */
          <div className="py-8 text-center space-y-4">
            <AlertTriangle className="w-12 h-12 text-rose-500 mx-auto" />
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Verification Unsuccessful</h2>
              <p className="text-sm text-rose-600 dark:text-rose-400 mt-1 max-w-md mx-auto">
                {errorResult?.message}
              </p>
              {errorResult?.employee && (
                <p className="text-xs text-slate-500 mt-1">
                  Employee: {errorResult.employee.name} ({errorResult.employee.emp_code})
                </p>
              )}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleNextScan}
                className="btn-primary text-xs px-6 py-2.5 inline-flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4" /> Try Again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
