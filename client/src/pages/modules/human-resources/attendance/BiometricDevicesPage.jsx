import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Laptop,
  Plus,
  Trash2,
  Copy,
  Check,
  HardDrive,
  ChevronLeft,
  ShieldAlert,
  Ban,
  CheckCircle2,
} from "lucide-react";
import { api } from "@/api/client.js";
import { toast } from "react-toastify";
import Modal from "@/components/Modal";

export default function BiometricDevicesPage() {
  const [devices, setDevices] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [issuedToken, setIssuedToken] = useState(null);
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState({
    device_name: "",
    device_type: "LAPTOP_WEBCAM",
    branch_id: "",
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [devRes, branchRes] = await Promise.all([
        api.get("/hr/biometrics/devices"),
        api.get("/admin/branches").catch(() => ({ data: { items: [] } })),
      ]);
      setDevices(devRes.data?.items || []);
      setBranches(branchRes.data?.items || branchRes.data?.data || []);
    } catch {
      toast.error("Failed to load registered biometric devices");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post("/hr/biometrics/devices", form);
      toast.success("Biometric device registered.");
      setShowModal(false);
      setIssuedToken({
        device_name: form.device_name,
        device_code: res.data?.device_code,
        device_token: res.data?.device_token,
      });
      setForm({ device_name: "", device_type: "LAPTOP_WEBCAM", branch_id: "" });
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to register device");
    }
  };

  const handleToggleStatus = async (dev, nextStatus) => {
    try {
      await api.patch(`/hr/biometrics/devices/${dev.id}`, {
        status: nextStatus,
        reason: `Status changed to ${nextStatus} by administrator`,
      });
      toast.success(`Device ${nextStatus.toLowerCase()}.`);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update device status");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Remove this registered biometric device permanently?")) return;
    try {
      await api.delete(`/hr/biometrics/devices/${id}`);
      toast.success("Device removed.");
      loadData();
    } catch {
      toast.error("Failed to remove device");
    }
  };

  const copyToken = (token) => {
    navigator.clipboard.writeText(token);
    setCopied(true);
    toast.info("Device token copied to clipboard");
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <Link
            to="/human-resources"
            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 mb-0.5"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Back to Human Resources
          </Link>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Laptop className="w-5 h-5 text-emerald-600" /> Registered Biometric Devices
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage authorized Android phones, USB webcams, and laptop/tablet terminals bound to company branches.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/human-resources/biometric-clock" className="btn-secondary text-xs px-3 py-2">
            Open Verification Page
          </Link>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="btn-primary text-xs flex items-center gap-1.5 px-4 py-2"
          >
            <Plus className="w-4 h-4" /> Register Device
          </button>
        </div>
      </div>

      {/* One-time Token Banner */}
      {issuedToken && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" /> Save Device Credential for {issuedToken.device_name} ({issuedToken.device_code})
            </span>
            <button type="button" onClick={() => setIssuedToken(null)} className="text-slate-500 hover:text-slate-800">
              Dismiss
            </button>
          </div>
          <p className="text-amber-700 dark:text-amber-300">
            This server-issued device token is stored hashed on the server and will NOT be displayed again.
          </p>
          <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-amber-200 font-mono">
            <span className="flex-1 break-all">{issuedToken.device_token}</span>
            <button
              type="button"
              onClick={() => copyToken(issuedToken.device_token)}
              className="btn-primary text-xs px-3 py-1.5 inline-flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}

      {/* Devices Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-800/60 uppercase font-semibold text-[10px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">Device &amp; Code</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Assigned Branch</th>
                <th className="px-4 py-3">Credential Prefix</th>
                <th className="px-4 py-3">Last Activity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">Loading devices...</td>
                </tr>
              ) : devices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No registered biometric devices yet. Click "Register Device" to provision a terminal.
                  </td>
                </tr>
              ) : (
                devices.map((dev) => (
                  <tr key={dev.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{dev.device_name}</div>
                      <div className="text-[10px] font-mono text-emerald-600">{dev.device_code}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800">
                        {dev.device_type}
                      </span>
                    </td>
                    <td className="px-4 py-3">{dev.branch_name || "Unassigned"}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{dev.token_prefix}</td>
                    <td className="px-4 py-3 text-[11px]">
                      {dev.last_activity_at ? new Date(dev.last_activity_at).toLocaleString() : "Never"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          dev.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700"
                            : dev.status === "SUSPENDED"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {dev.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {dev.status === "ACTIVE" ? (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(dev, "SUSPENDED")}
                            className="p-1.5 rounded text-amber-600 hover:bg-amber-50"
                            title="Suspend device"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(dev, "ACTIVE")}
                            className="p-1.5 rounded text-emerald-600 hover:bg-emerald-50"
                            title="Activate device"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(dev.id)}
                          className="p-1.5 rounded text-rose-500 hover:bg-rose-50"
                          title="Delete device"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Register Modal */}
      {showModal && (
        <Modal
          open={showModal}
          onClose={() => setShowModal(false)}
          title="Register Biometric Device"
          subtitle="Issue cryptographic terminal credentials bound to a branch"
          icon={<HardDrive className="text-emerald-600 w-5 h-5" />}
          maxWidth="max-w-md"
          showFooter={false}
        >
          <form onSubmit={handleCreate} className="space-y-4 text-xs">
            <div>
              <label className="block font-medium mb-1">Device Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Accra HQ Reception Tablet"
                className="input w-full"
                value={form.device_name}
                onChange={(e) => setForm({ ...form, device_name: e.target.value })}
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Camera / Device Type</label>
              <select
                className="input w-full"
                value={form.device_type}
                onChange={(e) => setForm({ ...form, device_type: e.target.value })}
              >
                <option value="ANDROID_PHONE">Android Phone Camera</option>
                <option value="USB_WEBCAM">USB Webcam Terminal</option>
                <option value="LAPTOP_WEBCAM">Built-in Laptop / Desktop Webcam</option>
                <option value="TABLET_KIOSK">Shared Tablet Terminal</option>
                <option value="DESKTOP_TERMINAL">Desktop Attendance Station</option>
              </select>
            </div>

            <div>
              <label className="block font-medium mb-1">Assigned Branch</label>
              <select
                className="input w-full"
                value={form.branch_id}
                onChange={(e) => setForm({ ...form, branch_id: e.target.value })}
              >
                <option value="">-- Select Branch --</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="btn-secondary text-xs px-4 py-2">
                Cancel
              </button>
              <button type="submit" className="btn-primary text-xs px-4 py-2">
                Register &amp; Issue Token
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
