import React, { useState, useEffect } from "react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";
import { useAuth } from "../../../auth/AuthContext.jsx";
import { useNavigate } from "react-router-dom";
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  Cloud,
  RefreshCw,
  Save,
  ArrowLeft,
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
  const [superAdminId, setSuperAdminId] = useState(1);
  const [settings, setSettings] = useState({
    s3: { bucket: "", region: "", endpoint: "", access_key: "", secret_key: "", has_secret: false },
    gdrive: { client_email: "", folder_id: "", private_key: "", has_private_key: false },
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
            gdrive: { ...d.gdrive, private_key: "" },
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
          private_key: "",
          has_private_key: prev.gdrive.has_private_key || !!prev.gdrive.private_key.trim(),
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

  const handleTestGoogleDrive = async () => {
    try {
      setTestingGdrive(true);
      setGdriveTestResult(null);
      const res = await api.post("/backups/test-gdrive", {
        client_email: settings.gdrive.client_email,
        folder_id: settings.gdrive.folder_id,
        private_key: settings.gdrive.private_key,
      });
      const data = res?.data || {};
      const msg = data.folderName
        ? `Connected to Google Drive folder "${data.folderName}" (${data.folderId}) with write access.`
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

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white">
            Backup Settings
          </h1>
          <p className="text-slate-500 text-sm">
            Configure automated backup schedules, retention policies, and cloud storage integrations.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            navigate("/administration?section=System%20Health%20%26%20Settings")
          }
          className="btn-secondary flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Menu
        </button>
      </div>

      {loading ? (
        <div className="text-slate-500 text-sm">Loading backup settings...</div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {/* Automated Backup Schedule & Retention */}
          <div className="bg-white dark:bg-slate-800 p-6 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#0E3646] dark:text-sky-400" />
                <div>
                  <h3 className="text-lg font-medium text-slate-800 dark:text-white">
                    Automated Backup Schedule &amp; Retention
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Defaults to every day at 12:00 AM with 7-day automatic cleanup across Google Drive, Backblaze B2, AWS S3, and local storage.
                  </p>
                </div>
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
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {settings.schedule.enabled ? "Auto Backup Enabled" : "Auto Backup Disabled"}
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Frequency
                </label>
                <select
                  className="select w-full"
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
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Backup Time (24h)
                </label>
                <input
                  type="time"
                  className="input w-full"
                  value={settings.schedule.time}
                  disabled={!settings.schedule.enabled}
                  onChange={(e) =>
                    handleChange("schedule", "time", e.target.value)
                  }
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Default: 00:00 (12:00 AM)
                </p>
              </div>

              {settings.schedule.frequency === "WEEKLY" && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Day of Week
                  </label>
                  <select
                    className="select w-full"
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
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Day of Month (1–28)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    className="input w-full"
                    value={Math.min(28, Math.max(1, Number(settings.schedule.day) || 1))}
                    disabled={!settings.schedule.enabled}
                    onChange={(e) =>
                      handleChange("schedule", "day", Number(e.target.value))
                    }
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Retention (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  className="input w-full"
                  value={settings.schedule.retention_days}
                  onChange={(e) =>
                    handleChange(
                      "schedule",
                      "retention_days",
                      Math.max(1, Number(e.target.value) || 7),
                    )
                  }
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Auto-delete backups older than {settings.schedule.retention_days || 7} day(s)
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Backup Destination
                </label>
                <select
                  className="select w-full"
                  value={settings.schedule.mode}
                  disabled={!settings.schedule.enabled}
                  onChange={(e) =>
                    handleChange("schedule", "mode", e.target.value)
                  }
                >
                  <option value="BOTH">Local + Cloud Storage</option>
                  <option value="CLOUD_ONLY">Cloud Storage Only</option>
                  <option value="LOCAL_ONLY">Local Server Only</option>
                </select>
              </div>
            </div>

            {settings.schedule.last_run_at && (
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-700 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                {settings.schedule.last_status === "SUCCESS" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span>
                  <strong>Last Scheduled Run:</strong>{" "}
                  {new Date(settings.schedule.last_run_at).toLocaleString()} (
                  {settings.schedule.last_status || "UNKNOWN"})
                </span>
                {settings.schedule.last_message && (
                  <span className="text-slate-500 dark:text-slate-400">
                    — {settings.schedule.last_message}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* AWS S3 Configuration */}
          <div className="bg-white dark:bg-slate-800 p-6 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Cloud className="w-5 h-5 text-slate-600 dark:text-slate-300" />
              <h3 className="text-lg font-medium text-slate-800 dark:text-white">
                AWS S3 Configuration
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Bucket Name
                </label>
                <input
                  type="text"
                  className="input w-full"
                  value={settings.s3.bucket}
                  onChange={(e) => handleChange("s3", "bucket", e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Region
                </label>
                <input
                  type="text"
                  className="input w-full"
                  value={settings.s3.region}
                  onChange={(e) => handleChange("s3", "region", e.target.value)}
                  placeholder="e.g. us-east-1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Endpoint (Optional)
                </label>
                <input
                  type="text"
                  className="input w-full"
                  value={settings.s3.endpoint}
                  onChange={(e) => handleChange("s3", "endpoint", e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Access Key ID
                </label>
                <input
                  type="text"
                  className="input w-full"
                  value={settings.s3.access_key}
                  onChange={(e) => handleChange("s3", "access_key", e.target.value)}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Secret Access Key{" "}
                  {settings.s3.has_secret && (
                    <span className="text-emerald-600 text-xs">(Saved)</span>
                  )}
                </label>
                <input
                  type="password"
                  className="input w-full"
                  value={settings.s3.secret_key}
                  onChange={(e) => handleChange("s3", "secret_key", e.target.value)}
                  placeholder={settings.s3.has_secret ? "Leave blank to keep existing" : ""}
                />
              </div>
            </div>
          </div>

          {/* Google Drive Configuration */}
          <div className="bg-white dark:bg-slate-800 p-6 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                <div>
                  <h3 className="text-lg font-medium text-slate-800 dark:text-white">
                    Google Drive Configuration
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Share the target Google Drive folder with your Service Account email as <strong>Editor</strong>. Backups older than {settings.schedule.retention_days || 7} day(s) are automatically deleted from Drive.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleTestGoogleDrive}
                disabled={testingGdrive}
                className="btn-secondary flex items-center gap-1.5 text-sm"
              >
                <RefreshCw className={`w-4 h-4 ${testingGdrive ? "animate-spin" : ""}`} />
                {testingGdrive ? "Testing..." : "Test Connection"}
              </button>
            </div>

            {gdriveTestResult && (
              <div
                className={`mb-4 p-3 rounded-md text-xs flex items-start gap-2 border ${
                  gdriveTestResult.ok
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-800"
                    : "bg-red-50 text-red-800 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800"
                }`}
              >
                {gdriveTestResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{gdriveTestResult.message}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Client Email
                </label>
                <input
                  type="email"
                  className="input w-full"
                  value={settings.gdrive.client_email}
                  onChange={(e) =>
                    handleChange("gdrive", "client_email", e.target.value)
                  }
                  placeholder="service-account@project-id.iam.gserviceaccount.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Folder ID (or full Google Drive folder URL)
                </label>
                <input
                  type="text"
                  className="input w-full"
                  value={settings.gdrive.folder_id}
                  onChange={(e) =>
                    handleChange("gdrive", "folder_id", e.target.value)
                  }
                  placeholder="e.g. 1AbCdEfGhIjKlMnOpQrStUvWxYz or https://drive.google.com/drive/folders/..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Private Key (or full Service Account JSON){" "}
                  {settings.gdrive.has_private_key && (
                    <span className="text-emerald-600 text-xs">(Saved)</span>
                  )}
                </label>
                <textarea
                  className="input w-full font-mono text-xs"
                  rows="3"
                  value={settings.gdrive.private_key}
                  onChange={(e) =>
                    handleChange("gdrive", "private_key", e.target.value)
                  }
                  placeholder={
                    settings.gdrive.has_private_key
                      ? "Leave blank to keep existing"
                      : "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
                  }
                ></textarea>
              </div>
            </div>
          </div>

          {/* Backblaze B2 Configuration */}
          <div className="bg-white dark:bg-slate-800 p-6 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Cloud className="w-5 h-5 text-slate-600 dark:text-slate-300" />
              <h3 className="text-lg font-medium text-slate-800 dark:text-white">
                Backblaze B2 Configuration
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Bucket Name
                </label>
                <input
                  type="text"
                  className="input w-full"
                  value={settings.b2.bucket}
                  onChange={(e) => handleChange("b2", "bucket", e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Endpoint
                </label>
                <input
                  type="text"
                  className="input w-full"
                  value={settings.b2.endpoint}
                  onChange={(e) => handleChange("b2", "endpoint", e.target.value)}
                  placeholder="e.g. https://s3.us-west-004.backblazeb2.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Application Key ID
                </label>
                <input
                  type="text"
                  className="input w-full"
                  value={settings.b2.access_key}
                  onChange={(e) => handleChange("b2", "access_key", e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Application Key{" "}
                  {settings.b2.has_secret && (
                    <span className="text-emerald-600 text-xs">(Saved)</span>
                  )}
                </label>
                <input
                  type="password"
                  className="input w-full"
                  value={settings.b2.secret_key}
                  onChange={(e) => handleChange("b2", "secret_key", e.target.value)}
                  placeholder={settings.b2.has_secret ? "Leave blank to keep existing" : ""}
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Backup Settings"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
