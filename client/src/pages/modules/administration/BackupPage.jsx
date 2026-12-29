import React, { useState, useEffect } from "react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";
import { useAuth } from "../../../auth/AuthContext.jsx";
import { Link, useNavigate } from "react-router-dom";
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  Cloud,
  RefreshCw,
  Save,
  ArrowLeft,
  ChevronRight,
  Play,
  Database,
  Link2,
  Unlink,
  Copy,
} from "lucide-react";

const DAYS_OF_WEEK = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
];

export default function BackupPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingGdrive, setTestingGdrive] = useState(false);
  const [gdriveTestResult, setGdriveTestResult] = useState(null);
  const [connectingGdrive, setConnectingGdrive] = useState(false);
  const [testingS3, setTestingS3] = useState(false);
  const [s3TestResult, setS3TestResult] = useState(null);
  const [testingB2, setTestingB2] = useState(false);
  const [b2TestResult, setB2TestResult] = useState(null);
  const [runningBackupMode, setRunningBackupMode] = useState(null);
  const [manualBackupResult, setManualBackupResult] = useState(null);
  const [activeProvider, setActiveProvider] = useState("gdrive");
  const [superAdminId, setSuperAdminId] = useState(1);
  const [settings, setSettings] = useState({
    s3: { bucket: "", region: "", endpoint: "", access_key: "", secret_key: "", has_secret: false },
    gdrive: {
      auth_mode: "oauth",
      oauth_client_id: "",
      oauth_client_secret: "",
      has_oauth_client_secret: false,
      oauth_refresh_token: "",
      has_oauth_refresh_token: false,
      oauth_email: "",
      folder_id: "",
    },
    b2: { bucket: "", endpoint: "", access_key: "", secret_key: "", has_secret: false },
    schedule: {
      enabled: true,
      frequency: "DAILY",
      time: "00:00",
      day: 0,
      retention_days: 7,
      mode: "BOTH",
      last_run_at: "",
      last_status: "",
      last_message: "",
    },
  });

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const adminRes = await api.get("/licenses/super-admin").catch(() => null);
        if (adminRes?.data?.superAdminId && mounted) {
          setSuperAdminId(adminRes.data.superAdminId);
        }

        setLoading(true);
        const res = await api.get("/admin/settings/backups");
        const d = res?.data?.data;
        if (d && mounted) {
          setSettings({
            s3: { ...d.s3, secret_key: "" },
            gdrive: {
              auth_mode: "oauth",
              oauth_client_id: d.gdrive?.oauth_client_id || "",
              oauth_client_secret: "",
              has_oauth_client_secret: !!d.gdrive?.has_oauth_client_secret,
              oauth_refresh_token: "",
              has_oauth_refresh_token: !!d.gdrive?.has_oauth_refresh_token,
              oauth_email: d.gdrive?.oauth_email || "",
              folder_id: d.gdrive?.folder_id || "",
            },
            b2: { ...d.b2, secret_key: "" },
            schedule: {
              enabled: d.schedule?.enabled ?? true,
              frequency: d.schedule?.frequency || "DAILY",
              time: d.schedule?.time || "00:00",
              day: d.schedule?.day ?? 0,
              retention_days: d.schedule?.retention_days ?? 7,
              mode: d.schedule?.mode || "BOTH",
              last_run_at: d.schedule?.last_run_at || "",
              last_status: d.schedule?.last_status || "",
              last_message: d.schedule?.last_message || "",
            },
          });
        }
      } catch (err) {
        toast.error("Failed to load backup settings");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onMessage = (event) => {
      const data = event?.data;
      if (!data || data.type !== "GDRIVE_OAUTH_RESULT") return;
      setConnectingGdrive(false);
      if (data.ok) {
        setSettings((prev) => ({
          ...prev,
          gdrive: {
            ...prev.gdrive,
            auth_mode: "oauth",
            oauth_client_secret: "",
            oauth_refresh_token: "",
            has_oauth_client_secret: true,
            has_oauth_refresh_token: true,
            oauth_email: data.email || prev.gdrive.oauth_email,
          },
        }));
        const msg = data.email
          ? `Connected Google Drive as ${data.email}.`
          : "Google Drive OAuth connected successfully.";
        setGdriveTestResult({ ok: true, message: msg });
        toast.success(msg);
      } else {
        const errMsg = data.error || "Google Drive OAuth authorization failed.";
        setGdriveTestResult({ ok: false, message: errMsg });
        toast.error(errMsg);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const gdriveRedirectUri = (() => {
    const base = String(api?.defaults?.baseURL || "/api").replace(/\/+$/, "");
    if (/^https?:\/\//i.test(base)) {
      return `${base}/backups/gdrive/oauth/callback`;
    }
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const prefix = base.startsWith("/") ? base : `/${base}`;
    return `${origin}${prefix}/backups/gdrive/oauth/callback`;
  })();

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.post("/admin/settings/backups", settings);
      toast.success("Backup settings saved successfully");
      setSettings((prev) => ({
        ...prev,
        s3: {
          ...prev.s3,
          secret_key: "",
          has_secret: prev.s3.has_secret || !!prev.s3.secret_key.trim(),
        },
        gdrive: {
          ...prev.gdrive,
          oauth_client_secret: "",
          oauth_refresh_token: "",
          has_oauth_client_secret:
            prev.gdrive.has_oauth_client_secret ||
            !!prev.gdrive.oauth_client_secret.trim(),
          has_oauth_refresh_token:
            prev.gdrive.has_oauth_refresh_token ||
            !!prev.gdrive.oauth_refresh_token.trim(),
        },
        b2: {
          ...prev.b2,
          secret_key: "",
          has_secret: prev.b2.has_secret || !!prev.b2.secret_key.trim(),
        },
      }));
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || "Failed to save backup settings");
    } finally {
      setSaving(false);
    }
  };

  const handleTestS3 = async () => {
    try {
      setTestingS3(true);
      setS3TestResult(null);
      const res = await api.post("/backups/test-s3", {
        bucket: settings.s3.bucket,
        region: settings.s3.region,
        endpoint: settings.s3.endpoint,
        access_key: settings.s3.access_key,
        secret_key: settings.s3.secret_key,
      });
      const data = res?.data || {};
      const baseMsg = data.bucket
        ? `Connected to AWS S3 bucket "${data.bucket}" (region: ${data.region || "us-east-1"}) with write access.`
        : "AWS S3 connection verified successfully.";
      const msg = data.warning ? `${baseMsg} ${data.warning}` : baseMsg;
      setS3TestResult({ ok: true, message: msg });
      toast.success(msg);
    } catch (err) {
      const details =
        err?.response?.data?.details ||
        err?.response?.data?.error ||
        err.message ||
        "AWS S3 connection test failed";
      setS3TestResult({ ok: false, message: details });
      toast.error(details);
    } finally {
      setTestingS3(false);
    }
  };

  const handleTestB2 = async () => {
    try {
      setTestingB2(true);
      setB2TestResult(null);
      const res = await api.post("/backups/test-b2", {
        bucket: settings.b2.bucket,
        endpoint: settings.b2.endpoint,
        access_key: settings.b2.access_key,
        secret_key: settings.b2.secret_key,
      });
      const data = res?.data || {};
      const baseMsg = data.bucket
        ? `Connected to Backblaze B2 bucket "${data.bucket}" (${data.endpoint || data.region || "B2"}) with write access.`
        : "Backblaze B2 connection verified successfully.";
      const msg = data.warning ? `${baseMsg} ${data.warning}` : baseMsg;
      setB2TestResult({ ok: true, message: msg });
      toast.success(msg);
    } catch (err) {
      const details =
        err?.response?.data?.details ||
        err?.response?.data?.error ||
        err.message ||
        "Backblaze B2 connection test failed";
      setB2TestResult({ ok: false, message: details });
      toast.error(details);
    } finally {
      setTestingB2(false);
    }
  };

  const handleConnectGoogleDrive = async () => {
    try {
      setConnectingGdrive(true);
      setGdriveTestResult(null);
      const res = await api.post("/backups/gdrive/oauth/url", {
        client_id: settings.gdrive.oauth_client_id,
        client_secret: settings.gdrive.oauth_client_secret,
        redirect_uri: gdriveRedirectUri,
      });
      const authUrl = res?.data?.authUrl;
      if (!authUrl) {
        throw new Error("Could not generate Google OAuth authorization URL.");
      }
      const width = 560;
      const height = 680;
      const left = window.screenX + Math.max(0, (window.outerWidth - width) / 2);
      const top = window.screenY + Math.max(0, (window.outerHeight - height) / 2);
      const popup = window.open(
        authUrl,
        "gdrive_oauth_popup",
        `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`,
      );
      if (!popup) {
        setConnectingGdrive(false);
        toast.error("Popup was blocked by your browser. Please allow popups for this site and try again.");
        return;
      }
      const poll = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(poll);
          setConnectingGdrive(false);
        }
      }, 600);
    } catch (err) {
      setConnectingGdrive(false);
      const details =
        err?.response?.data?.error ||
        err?.response?.data?.details ||
        err.message ||
        "Failed to start Google Drive OAuth flow";
      setGdriveTestResult({ ok: false, message: details });
      toast.error(details);
    }
  };

  const handleDisconnectGoogleDrive = async () => {
    try {
      await api.post("/backups/gdrive/oauth/disconnect");
      setSettings((prev) => ({
        ...prev,
        gdrive: {
          ...prev.gdrive,
          oauth_refresh_token: "",
          has_oauth_refresh_token: false,
          oauth_email: "",
        },
      }));
      setGdriveTestResult(null);
      toast.info("Google Drive OAuth account disconnected.");
    } catch (err) {
      toast.error(err?.response?.data?.error || err.message || "Failed to disconnect Google Drive");
    }
  };

  const handleCopyRedirectUri = async () => {
    try {
      await navigator.clipboard.writeText(gdriveRedirectUri);
      toast.success("Redirect URI copied to clipboard");
    } catch {
      toast.info(gdriveRedirectUri);
    }
  };

  const handleTestGoogleDrive = async () => {
    try {
      setTestingGdrive(true);
      setGdriveTestResult(null);
      const res = await api.post("/backups/test-gdrive", {
        auth_mode: "oauth",
        oauth_client_id: settings.gdrive.oauth_client_id,
        oauth_client_secret: settings.gdrive.oauth_client_secret,
        oauth_refresh_token: settings.gdrive.oauth_refresh_token,
        folder_id: settings.gdrive.folder_id,
      });
      const data = res?.data || {};
      const acctSuffix = data.accountEmail ? ` as ${data.accountEmail}` : "";
      const msg = data.folderName
        ? `Connected to Google Drive folder "${data.folderName}" (${data.folderId})${acctSuffix} — upload & delete verified.`
        : "Google Drive connection verified successfully.";
      setGdriveTestResult({ ok: true, message: msg });
      toast.success(msg);
    } catch (err) {
      const details =
        err?.response?.data?.details ||
        err?.response?.data?.error ||
        err.message ||
        "Google Drive connection test failed";
      setGdriveTestResult({ ok: false, message: details });
      toast.error(details);
    } finally {
      setTestingGdrive(false);
    }
  };

  const handleManualBackup = async (mode) => {
    const localOnly = mode === "LOCAL_ONLY";
    const cloudOnly = mode === "CLOUD_ONLY";
    try {
      setRunningBackupMode(mode);
      setManualBackupResult(null);
      const label =
        mode === "LOCAL_ONLY"
          ? "local"
          : mode === "CLOUD_ONLY"
            ? "cloud"
            : "local + cloud";
      toast.info(`Running manual ${label} backup... This may take a moment.`);
      const res = await api.post(
        "/backups/trigger",
        { localOnly, cloudOnly },
        { timeout: 10 * 60 * 1000 },
      );
      const data = res?.data || {};
      const providers = data.providers || [];
      const files = data.files || [];
      const warnings = data.warnings || [];
      const providerSummary =
        providers.length > 0 ? providers.join(", ") : "Local Only";
      const fileSummary = files.length > 0 ? files.join(", ") : "Database archive";

      if (warnings.length > 0) {
        const msg = `Backup completed (${providerSummary}) — ${fileSummary}. Warnings: ${warnings.join(" | ")}`;
        setManualBackupResult({ status: "warning", message: msg });
        toast.warning(msg);
      } else {
        const msg = `Manual backup completed (${providerSummary}) — ${fileSummary}.`;
        setManualBackupResult({ status: "success", message: msg });
        toast.success(msg);
      }
    } catch (err) {
      const details =
        err?.response?.data?.details ||
        err?.response?.data?.error ||
        err.message ||
        "Manual backup failed";
      setManualBackupResult({ status: "error", message: details });
      toast.error(details);
    } finally {
      setRunningBackupMode(null);
    }
  };

  const handleChange = (section, field, value) => {
    setSettings((prev) => ({
      ...prev,
      [section]: { ...prev[section], [field]: value },
    }));
  };

  if (Number(user?.id) !== Number(superAdminId)) {
    return (
      <div className="p-8 text-center">
        <h2 className="text-2xl font-bold text-red-600 mb-4">Access Denied</h2>
        <p className="text-slate-600 dark:text-slate-400">
          You do not have permission to view the Backup Settings page.
        </p>
      </div>
    );
  }

  const isGdriveReady =
    !!settings.gdrive.has_oauth_refresh_token && !!settings.gdrive.folder_id;
  const isB2Ready = !!settings.b2.bucket && !!settings.b2.access_key;
  const isS3Ready = !!settings.s3.bucket && !!settings.s3.access_key;

  const renderTestBanner = (result) =>
    result ? (
      <div
        className={`mb-3 px-3 py-2 rounded-md text-xs flex items-start gap-2 border ${
          result.ok
            ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-800"
            : "bg-red-50 text-red-800 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800"
        }`}
      >
        {result.ok ? (
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        )}
        <span>{result.message}</span>
      </div>
    ) : null;

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-8">
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium pt-1"
      >
        <Link
          to="/system-configuration"
          className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
        >
          System Configuration
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-800 dark:text-slate-200 font-semibold">
          Backup Settings
        </span>
      </nav>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white dark:bg-slate-900 px-4 py-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/70 border border-brand-100 dark:border-brand-900 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Backup Settings
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure automated database backup schedules and cloud storage destinations
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate("/system-configuration")}
          className="btn-secondary h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
      </div>

      {loading ? (
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-500 text-sm">
          Loading backup settings...
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          {/* Manual Backup */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#0E3646] dark:text-sky-400" />
                <h3 className="text-sm font-semibold text-slate-800 dark:text-white">
                  Manual Backup
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate("/system-configuration/backup-management")}
                  className="btn-secondary text-xs"
                >
                  Manage Backups
                </button>
                <button
                  type="button"
                  onClick={() => handleManualBackup("LOCAL_ONLY")}
                  disabled={!!runningBackupMode}
                  className="btn-secondary flex items-center gap-1.5 text-xs"
                >
                  {runningBackupMode === "LOCAL_ONLY" ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <HardDrive className="w-3.5 h-3.5" />
                  )}
                  {runningBackupMode === "LOCAL_ONLY" ? "Backing up..." : "Local"}
                </button>
                <button
                  type="button"
                  onClick={() => handleManualBackup("CLOUD_ONLY")}
                  disabled={!!runningBackupMode}
                  className="btn-secondary flex items-center gap-1.5 text-xs"
                >
                  {runningBackupMode === "CLOUD_ONLY" ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5" />
                  )}
                  {runningBackupMode === "CLOUD_ONLY" ? "Uploading..." : "Cloud"}
                </button>
                <button
                  type="button"
                  onClick={() => handleManualBackup("BOTH")}
                  disabled={!!runningBackupMode}
                  className="btn-primary flex items-center gap-1.5 text-xs"
                >
                  {runningBackupMode === "BOTH" ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  {runningBackupMode === "BOTH" ? "Running..." : "Local + Cloud"}
                </button>
              </div>
            </div>

            {manualBackupResult && (
              <div
                className={`mt-3 px-3 py-2 rounded-md text-xs flex items-start gap-2 border ${
                  manualBackupResult.status === "success"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-800"
                    : manualBackupResult.status === "warning"
                      ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-800"
                      : "bg-red-50 text-red-800 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800"
                }`}
              >
                {manualBackupResult.status === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{manualBackupResult.message}</span>
              </div>
            )}
          </div>

          {/* Schedule & Retention */}
          <div className="bg-white dark:bg-slate-800 p-4 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0E3646] dark:text-sky-400" />
                <h3 className="text-sm font-semibold text-slate-800 dark:text-white">
                  Schedule &amp; Retention
                </h3>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-[#0E3646]"
                  checked={!!settings.schedule.enabled}
                  onChange={(e) =>
                    handleChange("schedule", "enabled", e.target.checked)
                  }
                />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {settings.schedule.enabled ? "Enabled" : "Disabled"}
                </span>
              </label>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Frequency
                </label>
                <select
                  className="select w-full text-sm"
                  value={settings.schedule.frequency}
                  disabled={!settings.schedule.enabled}
                  onChange={(e) =>
                    handleChange("schedule", "frequency", e.target.value)
                  }
                >
                  <option value="DAILY">Daily</option>
                  <option value="WEEKLY">Weekly</option>
                  <option value="MONTHLY">Monthly</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Time (24h)
                </label>
                <input
                  type="time"
                  className="input w-full text-sm"
                  value={settings.schedule.time}
                  disabled={!settings.schedule.enabled}
                  onChange={(e) =>
                    handleChange("schedule", "time", e.target.value)
                  }
                />
              </div>

              {settings.schedule.frequency === "WEEKLY" && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Day of Week
                  </label>
                  <select
                    className="select w-full text-sm"
                    value={settings.schedule.day}
                    disabled={!settings.schedule.enabled}
                    onChange={(e) =>
                      handleChange("schedule", "day", Number(e.target.value))
                    }
                  >
                    {DAYS_OF_WEEK.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {settings.schedule.frequency === "MONTHLY" && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Day (1–28)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    className="input w-full text-sm"
                    value={Math.min(28, Math.max(1, Number(settings.schedule.day) || 1))}
                    disabled={!settings.schedule.enabled}
                    onChange={(e) =>
                      handleChange("schedule", "day", Number(e.target.value))
                    }
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Retention (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  className="input w-full text-sm"
                  value={settings.schedule.retention_days}
                  onChange={(e) =>
                    handleChange(
                      "schedule",
                      "retention_days",
                      Math.max(1, Number(e.target.value) || 7),
                    )
                  }
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Destination
                </label>
                <select
                  className="select w-full text-sm"
                  value={settings.schedule.mode}
                  disabled={!settings.schedule.enabled}
                  onChange={(e) =>
                    handleChange("schedule", "mode", e.target.value)
                  }
                >
                  <option value="BOTH">Local + Cloud</option>
                  <option value="CLOUD_ONLY">Cloud Only</option>
                  <option value="LOCAL_ONLY">Local Only</option>
                </select>
              </div>
            </div>
          </div>

          {/* Cloud Storage Providers (Tabbed) */}
          <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-1">
                {[
                  { id: "gdrive", label: "Google Drive", ready: isGdriveReady },
                  { id: "b2", label: "Backblaze B2", ready: isB2Ready },
                  { id: "s3", label: "AWS S3", ready: isS3Ready },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveProvider(tab.id)}
                    className={`px-3 py-2 text-xs font-medium border-b-2 -mb-px flex items-center gap-1.5 transition ${
                      activeProvider === tab.id
                        ? "border-[#0E3646] text-[#0E3646] dark:border-sky-400 dark:text-sky-400"
                        : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        tab.ready ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                      }`}
                    />
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="pb-2">
                {activeProvider === "gdrive" && (
                  <button
                    type="button"
                    onClick={handleTestGoogleDrive}
                    disabled={testingGdrive}
                    className="btn-secondary flex items-center gap-1.5 text-xs"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testingGdrive ? "animate-spin" : ""}`} />
                    {testingGdrive ? "Testing..." : "Test Connection"}
                  </button>
                )}
                {activeProvider === "b2" && (
                  <button
                    type="button"
                    onClick={handleTestB2}
                    disabled={testingB2}
                    className="btn-secondary flex items-center gap-1.5 text-xs"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testingB2 ? "animate-spin" : ""}`} />
                    {testingB2 ? "Testing..." : "Test Connection"}
                  </button>
                )}
                {activeProvider === "s3" && (
                  <button
                    type="button"
                    onClick={handleTestS3}
                    disabled={testingS3}
                    className="btn-secondary flex items-center gap-1.5 text-xs"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testingS3 ? "animate-spin" : ""}`} />
                    {testingS3 ? "Testing..." : "Test Connection"}
                  </button>
                )}
              </div>
            </div>

            <div className="p-4">
              {activeProvider === "gdrive" && (
                <>
                  {renderTestBanner(gdriveTestResult)}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        OAuth Client ID
                      </label>
                      <input
                        type="text"
                        className="input w-full text-sm"
                        value={settings.gdrive.oauth_client_id}
                        onChange={(e) =>
                          handleChange("gdrive", "oauth_client_id", e.target.value)
                        }
                        placeholder="1234567890-xxxx.apps.googleusercontent.com"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        OAuth Client Secret{" "}
                        {settings.gdrive.has_oauth_client_secret && (
                          <span className="text-emerald-600">(Saved)</span>
                        )}
                      </label>
                      <input
                        type="password"
                        className="input w-full text-sm"
                        value={settings.gdrive.oauth_client_secret}
                        onChange={(e) =>
                          handleChange("gdrive", "oauth_client_secret", e.target.value)
                        }
                        placeholder={
                          settings.gdrive.has_oauth_client_secret
                            ? "Leave blank to keep existing"
                            : "GOCSPX-..."
                        }
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Folder ID or URL
                      </label>
                      <input
                        type="text"
                        className="input w-full text-sm"
                        value={settings.gdrive.folder_id}
                        onChange={(e) =>
                          handleChange("gdrive", "folder_id", e.target.value)
                        }
                        placeholder="Folder ID or https://drive.google.com/drive/folders/..."
                      />
                    </div>
                    <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="text-xs">
                        {settings.gdrive.has_oauth_refresh_token ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            Connected
                            {settings.gdrive.oauth_email
                              ? ` (${settings.gdrive.oauth_email})`
                              : ""}
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            Not connected
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleConnectGoogleDrive}
                          disabled={connectingGdrive}
                          className="btn-primary flex items-center gap-1.5 text-xs"
                        >
                          {connectingGdrive ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Link2 className="w-3.5 h-3.5" />
                          )}
                          {connectingGdrive
                            ? "Waiting..."
                            : settings.gdrive.has_oauth_refresh_token
                              ? "Reconnect"
                              : "Connect Google Drive"}
                        </button>
                        {settings.gdrive.has_oauth_refresh_token && (
                          <button
                            type="button"
                            onClick={handleDisconnectGoogleDrive}
                            className="btn-secondary flex items-center gap-1.5 text-xs"
                          >
                            <Unlink className="w-3.5 h-3.5" />
                            Disconnect
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="md:col-span-2 flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                      <span className="text-[11px] text-slate-500 shrink-0">
                        Redirect URI:
                      </span>
                      <code className="flex-1 text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
                        {gdriveRedirectUri}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyRedirectUri}
                        className="btn-secondary px-2 py-1 text-[11px] flex items-center gap-1 shrink-0"
                      >
                        <Copy className="w-3 h-3" />
                        Copy
                      </button>
                    </div>
                  </div>
                </>
              )}

              {activeProvider === "b2" && (
                <>
                  {renderTestBanner(b2TestResult)}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Bucket Name
                      </label>
                      <input
                        type="text"
                        className="input w-full text-sm"
                        value={settings.b2.bucket}
                        onChange={(e) => handleChange("b2", "bucket", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Endpoint
                      </label>
                      <input
                        type="text"
                        className="input w-full text-sm"
                        value={settings.b2.endpoint}
                        onChange={(e) => handleChange("b2", "endpoint", e.target.value)}
                        placeholder="https://s3.us-east-005.backblazeb2.com"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Application Key ID
                      </label>
                      <input
                        type="text"
                        className="input w-full text-sm"
                        value={settings.b2.access_key}
                        onChange={(e) => handleChange("b2", "access_key", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Application Key{" "}
                        {settings.b2.has_secret && (
                          <span className="text-emerald-600">(Saved)</span>
                        )}
                      </label>
                      <input
                        type="password"
                        className="input w-full text-sm"
                        value={settings.b2.secret_key}
                        onChange={(e) => handleChange("b2", "secret_key", e.target.value)}
                        placeholder={settings.b2.has_secret ? "Leave blank to keep existing" : ""}
                      />
                    </div>
                  </div>
                </>
              )}

              {activeProvider === "s3" && (
                <>
                  {renderTestBanner(s3TestResult)}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Bucket Name
                      </label>
                      <input
                        type="text"
                        className="input w-full text-sm"
                        value={settings.s3.bucket}
                        onChange={(e) => handleChange("s3", "bucket", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Region
                      </label>
                      <input
                        type="text"
                        className="input w-full text-sm"
                        value={settings.s3.region}
                        onChange={(e) => handleChange("s3", "region", e.target.value)}
                        placeholder="us-east-1"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Access Key ID
                      </label>
                      <input
                        type="text"
                        className="input w-full text-sm"
                        value={settings.s3.access_key}
                        onChange={(e) => handleChange("s3", "access_key", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Secret Access Key{" "}
                        {settings.s3.has_secret && (
                          <span className="text-emerald-600">(Saved)</span>
                        )}
                      </label>
                      <input
                        type="password"
                        className="input w-full text-sm"
                        value={settings.s3.secret_key}
                        onChange={(e) => handleChange("s3", "secret_key", e.target.value)}
                        placeholder={settings.s3.has_secret ? "Leave blank to keep existing" : ""}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Endpoint (Optional)
                      </label>
                      <input
                        type="text"
                        className="input w-full text-sm"
                        value={settings.s3.endpoint}
                        onChange={(e) => handleChange("s3", "endpoint", e.target.value)}
                        placeholder="Leave blank for standard AWS S3"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary flex items-center gap-2 text-sm"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
