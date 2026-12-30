import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Sliders,
  ShieldCheck,
  Save,
  Clock,
  Sparkles,
  ChevronLeft,
  Lock,
} from "lucide-react";
import { api } from "@/api/client.js";
import { toast } from "react-toastify";

export default function BiometricSettingsPage() {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [settings, setSettings] = useState({
    recognition_threshold: 0.4,
    liveness_threshold: 0.7,
    min_quality_score: 50,
    min_face_size_px: 90,
    min_blur_variance: 35,
    require_liveness: 1,
    capture_frame_count: 4,
    capture_interval_ms: 220,
    session_timeout_seconds: 20,
    max_retry_attempts: 3,
    processing_timeout_ms: 15000,
    require_consent: 1,
    prevent_duplicate_enrollment: 1,
    allow_re_enrollment: 1,
    auto_detect_event_type: 1,
    duplicate_window_minutes: 5,
    clock_in_grace_minutes: 15,
    require_active_shift: 0,
    enforce_geofence: 0,
    geofence_policy: "FLAG_AND_NOTIFY",
    default_geofence_radius_m: 150,
    template_retention_days: 365,
    log_retention_days: 365,
    auto_revoke_on_termination: 1,
  });

  useEffect(() => {
    setLoading(true);
    api
      .get("/hr/biometrics/settings")
      .then((res) => {
        if (res.data?.settings) {
          setSettings((prev) => ({
            ...prev,
            ...res.data.settings,
            recognition_threshold: Number(res.data.settings.recognition_threshold ?? 0.4),
            liveness_threshold: Number(res.data.settings.liveness_threshold ?? 0.7),
          }));
        }
      })
      .catch(() => toast.error("Failed to load biometric settings"))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put("/hr/biometrics/settings", settings);
      toast.success("Biometric Attendance 2.0 settings saved.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 max-w-5xl mx-auto space-y-4">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
        <Link
          to="/human-resources"
          className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 mb-0.5"
        >
          <ChevronLeft className="w-3.5 h-3.5" /> Back to Human Resources
        </Link>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Sliders className="w-5 h-5 text-emerald-600" /> Biometric Attendance 2.0 Configuration
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Configure recognition confidence, passive liveness thresholds, on-demand scan session limits, and Act 843 retention rules.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6 text-xs">
        {/* Recognition & Quality */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Sparkles className="w-4 h-4 text-emerald-600" /> Recognition &amp; Image Quality Thresholds
          </h2>

          <div>
            <div className="flex justify-between mb-1">
              <label className="font-medium">
                Recognition Confidence Threshold (SFace Cosine):{" "}
                <strong className="font-mono text-emerald-600">{Number(settings.recognition_threshold).toFixed(3)}</strong>
              </label>
              <span className="text-slate-400">Recommended: 0.380 – 0.450</span>
            </div>
            <input
              type="range"
              min="0.300"
              max="0.700"
              step="0.005"
              value={settings.recognition_threshold}
              onChange={(e) => setSettings({ ...settings, recognition_threshold: parseFloat(e.target.value) })}
              className="w-full accent-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div>
              <label className="block font-medium mb-1">Min Quality Score (0–100)</label>
              <input
                type="number"
                min="20"
                max="95"
                className="input w-full font-mono"
                value={settings.min_quality_score}
                onChange={(e) => setSettings({ ...settings, min_quality_score: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Min Face Size (px)</label>
              <input
                type="number"
                min="60"
                max="240"
                className="input w-full font-mono"
                value={settings.min_face_size_px}
                onChange={(e) => setSettings({ ...settings, min_face_size_px: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Min Sharpness (Blur Variance)</label>
              <input
                type="number"
                min="15"
                max="150"
                className="input w-full font-mono"
                value={settings.min_blur_variance}
                onChange={(e) => setSettings({ ...settings, min_blur_variance: Number(e.target.value) })}
              />
            </div>
          </div>
        </div>

        {/* Passive Liveness & Session Controls */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Passive Liveness &amp; On-Demand Scan Session
          </h2>

          <div>
            <div className="flex justify-between mb-1">
              <label className="font-medium">
                Passive Liveness Threshold (MiniFASNetV2):{" "}
                <strong className="font-mono text-emerald-600">{Number(settings.liveness_threshold).toFixed(3)}</strong>
              </label>
              <span className="text-slate-400">Default: 0.700</span>
            </div>
            <input
              type="range"
              min="0.550"
              max="0.950"
              step="0.01"
              value={settings.liveness_threshold}
              onChange={(e) => setSettings({ ...settings, liveness_threshold: parseFloat(e.target.value) })}
              className="w-full accent-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block font-medium mb-1">Frames Per Scan</label>
              <input
                type="number"
                min="2"
                max="6"
                className="input w-full font-mono"
                value={settings.capture_frame_count}
                onChange={(e) => setSettings({ ...settings, capture_frame_count: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Session Timeout (s)</label>
              <input
                type="number"
                min="10"
                max="60"
                className="input w-full font-mono"
                value={settings.session_timeout_seconds}
                onChange={(e) => setSettings({ ...settings, session_timeout_seconds: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Retry Limit</label>
              <input
                type="number"
                min="1"
                max="10"
                className="input w-full font-mono"
                value={settings.max_retry_attempts}
                onChange={(e) => setSettings({ ...settings, max_retry_attempts: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">AI Timeout (ms)</label>
              <input
                type="number"
                min="5000"
                max="30000"
                step="1000"
                className="input w-full font-mono"
                value={settings.processing_timeout_ms}
                onChange={(e) => setSettings({ ...settings, processing_timeout_ms: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.require_liveness)}
                onChange={(e) => setSettings({ ...settings, require_liveness: e.target.checked ? 1 : 0 })}
              />
              <span className="font-medium">Require Passive Anti-Spoofing (Recommended)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.prevent_duplicate_enrollment)}
                onChange={(e) => setSettings({ ...settings, prevent_duplicate_enrollment: e.target.checked ? 1 : 0 })}
              />
              <span className="font-medium">Block Cross-Employee Duplicate Enrollment</span>
            </label>
          </div>
        </div>

        {/* Attendance Rules & Privacy */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Clock className="w-4 h-4 text-emerald-600" /> Attendance Policy &amp; Data Protection (Act 843)
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block font-medium mb-1">Duplicate Cooldown (min)</label>
              <input
                type="number"
                min="1"
                max="60"
                className="input w-full font-mono"
                value={settings.duplicate_window_minutes}
                onChange={(e) => setSettings({ ...settings, duplicate_window_minutes: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Clock-In Grace (min)</label>
              <input
                type="number"
                min="0"
                max="120"
                className="input w-full font-mono"
                value={settings.clock_in_grace_minutes}
                onChange={(e) => setSettings({ ...settings, clock_in_grace_minutes: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Template Retention (days)</label>
              <input
                type="number"
                min="30"
                max="3650"
                className="input w-full font-mono"
                value={settings.template_retention_days}
                onChange={(e) => setSettings({ ...settings, template_retention_days: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Log Retention (days)</label>
              <input
                type="number"
                min="30"
                max="3650"
                className="input w-full font-mono"
                value={settings.log_retention_days}
                onChange={(e) => setSettings({ ...settings, log_retention_days: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.require_consent)}
                onChange={(e) => setSettings({ ...settings, require_consent: e.target.checked ? 1 : 0 })}
              />
              <span className="font-medium">Require Act 843 Consent</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.require_active_shift)}
                onChange={(e) => setSettings({ ...settings, require_active_shift: e.target.checked ? 1 : 0 })}
              />
              <span className="font-medium">Require Active Shift Schedule</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.enforce_geofence)}
                onChange={(e) => setSettings({ ...settings, enforce_geofence: e.target.checked ? 1 : 0 })}
              />
              <span className="font-medium">Optional GPS Geofence (Mobile)</span>
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || loading}
            className="btn-primary text-xs px-6 py-2.5 inline-flex items-center gap-2"
          >
            <Save className="w-4 h-4" /> {saving ? "Saving..." : "Save Configuration"}
          </button>
        </div>
      </form>
    </div>
  );
}
