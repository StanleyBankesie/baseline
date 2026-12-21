import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BellRing, Mail, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { api } from "api/client";

export default function TenantNoticesAlertsSection() {
  const [loading, setLoading] = useState(true);
  const [comms, setComms] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [properties, setProperties] = useState([]);
  const [alerts, setAlerts] = useState(null);
  const [checkingAlerts, setCheckingAlerts] = useState(false);

  const [typeFilter, setTypeFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    tenant_id: "",
    property_id: "",
    comm_type: "NOTICE",
    subject: "",
    message: "",
    status: "SENT",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, tRes, pRes] = await Promise.all([
        api.get("/property-management/pm/communications").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
      ]);
      setComms(cRes.data?.data || []);
      setTenants(tRes.data?.data || []);
      setProperties(pRes.data?.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  const runAlertChecks = useCallback(async () => {
    setCheckingAlerts(true);
    try {
      const res = await api.post("/property-management/pm/notifications/run-checks", {});
      setAlerts(res.data?.alerts || null);
    } catch {
      toast.error("Failed to run portfolio alert checks");
    } finally {
      setCheckingAlerts(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
    runAlertChecks();
  }, [loadAll, runAlertChecks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return comms.filter((c) => {
      if (typeFilter !== "ALL" && c.comm_type !== typeFilter) return false;
      if (!q) return true;
      return (
        String(c.subject || "").toLowerCase().includes(q) ||
        String(c.tenant_name || "").toLowerCase().includes(q) ||
        String(c.property_name || "").toLowerCase().includes(q)
      );
    });
  }, [comms, typeFilter, search]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.tenant_id || !form.subject.trim()) return toast.warn("Tenant and subject are required");
    setSaving(true);
    try {
      await api.post("/property-management/pm/communications", form);
      toast.success("Notice / communication logged");
      setShowModal(false);
      setForm({ tenant_id: "", property_id: "", comm_type: "NOTICE", subject: "", message: "", status: "SENT" });
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to log communication");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id, nextStatus) => {
    try {
      await api.put(`/property-management/pm/communications/${id}`, { status: nextStatus });
      toast.success("Status updated");
      loadAll();
    } catch {
      toast.error("Failed to update status");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this communication record?")) return;
    try {
      await api.delete(`/property-management/pm/communications/${id}`);
      toast.success("Deleted");
      loadAll();
    } catch {
      toast.error("Failed to delete");
    }
  };

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="card-header bg-brand text-white rounded-t-lg flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Mail className="w-5 h-5" />
              Tenant Notices, Disputes &amp; Alerts
            </h2>
            <p className="text-xs text-white/80 mt-0.5">
              Issue lease notices, arrears reminders, track tenant disputes, and run automated portfolio expiry checks
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={runAlertChecks} disabled={checkingAlerts} className="btn btn-sm bg-white/15 hover:bg-white/25 text-white border-0 gap-1.5">
              <BellRing className="w-4 h-4" /> {checkingAlerts ? "Checking..." : "Run Portfolio Checks"}
            </button>
            <button type="button" onClick={() => setShowModal(true)} className="btn btn-sm bg-white text-slate-900 hover:bg-slate-100 border-0 gap-1.5">
              <Plus className="w-4 h-4" /> Log Notice / Message
            </button>
          </div>
        </div>

        <div className="card-body space-y-5">
          {alerts && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4 rounded-xl">
                <p className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase">Expiring Leases</p>
                <p className="text-2xl font-bold mt-1">{alerts.expiringLeasesCount || 0}</p>
                <p className="text-xs text-slate-500 mt-1">
                  {alerts.expiringLeases?.slice(0, 2).map((l) => l.tenant_name).join(", ") || "No leases expiring soon"}
                </p>
              </div>
              <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 p-4 rounded-xl">
                <p className="text-xs font-bold text-rose-700 dark:text-rose-400 uppercase">Overdue Bills</p>
                <p className="text-2xl font-bold mt-1">{alerts.overdueBillsCount || 0}</p>
                <p className="text-xs text-slate-500 mt-1">
                  {alerts.overdueBills?.slice(0, 2).map((b) => `${b.bill_no} (${b.client_name})`).join(", ") || "All bills current"}
                </p>
              </div>
              <div className="bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 p-4 rounded-xl">
                <p className="text-xs font-bold text-indigo-700 dark:text-indigo-400 uppercase">Expiring Insurance</p>
                <p className="text-2xl font-bold mt-1">{alerts.expiringInsuranceCount || 0}</p>
                <p className="text-xs text-slate-500 mt-1">
                  {alerts.expiringInsurance?.slice(0, 2).map((p) => p.property_name).join(", ") || "All policies active"}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input className="input input-bordered input-sm w-full pl-9" placeholder="Search subject, tenant, property..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="select select-bordered select-sm" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="ALL">All Types</option>
              <option value="NOTICE">Notice</option>
              <option value="REMINDER">Reminder</option>
              <option value="COMPLAINT">Complaint</option>
              <option value="DISPUTE">Dispute</option>
              <option value="GENERAL">General</option>
            </select>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="table table-sm w-full">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Tenant / Property</th>
                  <th>Subject &amp; Details</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} className="text-center py-8 text-slate-400">Loading communications...</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-8 text-slate-400">No communications or notices logged.</td></tr>
                ) : (
                  filtered.map((c) => (
                    <tr key={c.id}>
                      <td className="text-xs whitespace-nowrap">{c.created_at ? String(c.created_at).slice(0, 10) : "—"}</td>
                      <td><span className="badge badge-outline badge-xs">{c.comm_type}</span></td>
                      <td>
                        <div className="font-medium text-sm">{c.tenant_name || "—"}</div>
                        <div className="text-xs text-slate-500">{c.property_name || "—"}</div>
                      </td>
                      <td>
                        <div className="font-medium text-sm">{c.subject}</div>
                        {c.message && <div className="text-xs text-slate-500 max-w-md truncate">{c.message}</div>}
                      </td>
                      <td>
                        <select
                          className="select select-bordered select-xs"
                          value={c.status}
                          onChange={(e) => handleStatusChange(c.id, e.target.value)}
                        >
                          <option value="OPEN">OPEN</option>
                          <option value="IN_PROGRESS">IN_PROGRESS</option>
                          <option value="SENT">SENT</option>
                          <option value="RESOLVED">RESOLVED</option>
                        </select>
                      </td>
                      <td className="text-right">
                        <button type="button" onClick={() => handleDelete(c.id)} className="btn btn-xs btn-ghost text-rose-600">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <h2 className="text-lg font-bold">Log Tenant Notice / Communication</h2>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Tenant *</label>
                  <select
                    className="select select-bordered select-sm w-full"
                    value={form.tenant_id}
                    onChange={(e) => {
                      const t = tenants.find((x) => String(x.id) === e.target.value);
                      setForm({ ...form, tenant_id: e.target.value, property_id: t?.property_id ? String(t.property_id) : form.property_id });
                    }}
                    required
                  >
                    <option value="">Select Tenant</option>
                    {tenants.map((t) => <option key={t.id} value={t.id}>{t.tenant_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Property</label>
                  <select className="select select-bordered select-sm w-full" value={form.property_id} onChange={(e) => setForm({ ...form, property_id: e.target.value })}>
                    <option value="">Select Property</option>
                    {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Type</label>
                  <select className="select select-bordered select-sm w-full" value={form.comm_type} onChange={(e) => setForm({ ...form, comm_type: e.target.value })}>
                    <option value="NOTICE">Official Notice</option>
                    <option value="REMINDER">Arrears / Payment Reminder</option>
                    <option value="COMPLAINT">Tenant Complaint</option>
                    <option value="DISPUTE">Dispute</option>
                    <option value="GENERAL">General</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Status</label>
                  <select className="select select-bordered select-sm w-full" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="SENT">SENT</option>
                    <option value="OPEN">OPEN</option>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                    <option value="RESOLVED">RESOLVED</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Subject *</label>
                <input className="input input-bordered input-sm w-full" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Message / Details</label>
                <textarea className="textarea textarea-bordered textarea-sm w-full" rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-ghost btn-sm">Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-primary btn-sm">{saving ? "Saving..." : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
