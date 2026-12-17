import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Plus, Search, Trash2, Wrench } from "lucide-react";
import { toast } from "react-toastify";
import { api } from "../../../api/client.js";

const fmtNum = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function PropertyMaintenancePage() {
  const [loading, setLoading] = useState(true);
  const [tickets, setTickets] = useState([]);
  const [properties, setProperties] = useState([]);
  const [spaces, setSpaces] = useState([]);
  const [tenants, setTenants] = useState([]);

  const [propertyFilter, setPropertyFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    property_id: "",
    space_id: "",
    tenant_id: "",
    service_category: "PLUMBING",
    priority: "MEDIUM",
    subject: "",
    description: "",
    charge_to: "OWNER",
    estimated_cost: "",
    vendor_name: "",
    preferred_access_time: "",
  });

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    status: "TRIAGED",
    priority: "MEDIUM",
    assigned_to_name: "",
    vendor_name: "",
    charge_to: "OWNER",
    estimated_cost: "",
    actual_cost: "",
    resolution_notes: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, pRes, sRes, tRes] = await Promise.all([
        api.get("/facilities/pm/maintenance-requests").catch(() => ({ data: { data: [] } })),
        api.get("/facilities/properties").catch(() => ({ data: { data: [] } })),
        api.get("/facilities/spaces").catch(() => ({ data: { data: [] } })),
        api.get("/facilities/space/tenants").catch(() => ({ data: { data: [] } })),
      ]);
      setTickets(mRes.data?.data || []);
      setProperties(pRes.data?.data || []);
      setSpaces(sRes.data?.data || []);
      setTenants(tRes.data?.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (propertyFilter !== "ALL" && String(t.property_id) !== String(propertyFilter)) return false;
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (priorityFilter !== "ALL" && t.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        String(t.ticket_no || "").toLowerCase().includes(q) ||
        String(t.subject || "").toLowerCase().includes(q) ||
        String(t.property_name || "").toLowerCase().includes(q) ||
        String(t.tenant_name || t.requester_name || "").toLowerCase().includes(q)
      );
    });
  }, [tickets, propertyFilter, statusFilter, priorityFilter, search]);

  const stats = useMemo(() => {
    const open = tickets.filter((t) => !["RESOLVED", "CLOSED"].includes(t.status)).length;
    const inProgress = tickets.filter((t) => t.status === "IN_PROGRESS" || t.status === "ASSIGNED").length;
    const urgent = tickets.filter((t) => ["HIGH", "CRITICAL", "EMERGENCY"].includes(t.priority) && !["RESOLVED", "CLOSED"].includes(t.status)).length;
    const totalCost = tickets.reduce((s, t) => s + Number(t.actual_cost || t.estimated_cost || 0), 0);
    return { open, inProgress, urgent, totalCost };
  }, [tickets]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.property_id || !form.subject.trim()) return toast.warn("Property and subject are required");
    setSaving(true);
    try {
      await api.post("/facilities/pm/maintenance-requests", form);
      toast.success("Maintenance request logged");
      setShowCreate(false);
      setForm({
        property_id: "",
        space_id: "",
        tenant_id: "",
        service_category: "PLUMBING",
        priority: "MEDIUM",
        subject: "",
        description: "",
        charge_to: "OWNER",
        estimated_cost: "",
        vendor_name: "",
        preferred_access_time: "",
      });
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to create request");
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (t) => {
    setEditTarget(t);
    setEditForm({
      status: t.status || "NEW",
      priority: t.priority || "MEDIUM",
      assigned_to_name: t.assigned_to_name || "",
      vendor_name: t.vendor_name || "",
      charge_to: t.charge_to || "OWNER",
      estimated_cost: t.estimated_cost ?? "",
      actual_cost: t.actual_cost ?? "",
      resolution_notes: t.resolution_notes || "",
    });
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await api.put(`/facilities/pm/maintenance-requests/${editTarget.id}`, editForm);
      toast.success("Work order updated");
      setEditTarget(null);
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update work order");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this maintenance request?")) return;
    try {
      await api.delete(`/facilities/pm/maintenance-requests/${id}`);
      toast.success("Deleted");
      loadAll();
    } catch {
      toast.error("Failed to delete");
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/property-management" className="btn btn-secondary btn-sm gap-1.5">
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Wrench className="w-6 h-6 text-indigo-600" />
              Tenant Maintenance & Work Orders
            </h1>
            <p className="text-sm text-slate-500">
              Log tenant/property repair requests, assign vendors, track costs, and allocate chargebacks (Owner / Tenant / Property)
            </p>
          </div>
        </div>
        <button type="button" onClick={() => setShowCreate(true)} className="btn btn-primary btn-sm gap-1.5">
          <Plus className="w-4 h-4" /> New Maintenance Request
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-amber-600 uppercase">Open Requests</p>
          <p className="text-2xl font-bold mt-1">{stats.open}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-indigo-600 uppercase">Assigned / In Progress</p>
          <p className="text-2xl font-bold mt-1">{stats.inProgress}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-rose-600 uppercase">High / Emergency</p>
          <p className="text-2xl font-bold mt-1">{stats.urgent}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-500 uppercase">Est. / Actual Cost</p>
          <p className="text-2xl font-bold mt-1">{fmtNum(stats.totalCost)}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input className="input input-bordered input-sm w-full pl-9" placeholder="Search ticket #, subject, property, tenant..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="select select-bordered select-sm" value={propertyFilter} onChange={(e) => setPropertyFilter(e.target.value)}>
          <option value="ALL">All Properties</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
        </select>
        <select className="select select-bordered select-sm" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="ALL">All Priorities</option>
          <option value="LOW">Low</option>
          <option value="MEDIUM">Medium</option>
          <option value="HIGH">High</option>
          <option value="CRITICAL">Critical</option>
          <option value="EMERGENCY">Emergency</option>
        </select>
        <select className="select select-bordered select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All Statuses</option>
          <option value="NEW">New</option>
          <option value="TRIAGED">Triaged</option>
          <option value="ASSIGNED">Assigned</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="PENDING_PARTS">Pending Parts</option>
          <option value="RESOLVED">Resolved</option>
          <option value="CLOSED">Closed</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table table-sm w-full">
            <thead>
              <tr>
                <th>Ticket #</th>
                <th>Property / Unit</th>
                <th>Subject & Category</th>
                <th>Priority</th>
                <th>Charge To</th>
                <th>Vendor / Assignee</th>
                <th>Cost (Est/Act)</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} className="text-center py-8 text-slate-400">Loading maintenance requests...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-8 text-slate-400">No maintenance requests found.</td></tr>
              ) : (
                filtered.map((t) => (
                  <tr key={t.id}>
                    <td className="font-mono text-xs font-semibold">{t.ticket_no}</td>
                    <td>
                      <div className="font-medium text-sm">{t.property_name || "—"}</div>
                      <div className="text-xs text-slate-500">{t.space_name || t.tenant_name || t.requester_name || "—"}</div>
                    </td>
                    <td>
                      <div className="font-medium text-sm">{t.subject}</div>
                      <div className="text-xs text-slate-500">{t.service_category}</div>
                    </td>
                    <td>
                      <span className={`badge badge-xs ${["CRITICAL", "EMERGENCY", "HIGH"].includes(t.priority) ? "badge-error" : "badge-ghost"}`}>
                        {t.priority}
                      </span>
                    </td>
                    <td><span className="badge badge-outline badge-xs">{t.charge_to || "OWNER"}</span></td>
                    <td className="text-xs">{t.vendor_name || t.assigned_to_name || "Unassigned"}</td>
                    <td className="text-xs font-medium">{fmtNum(t.actual_cost || t.estimated_cost)}</td>
                    <td>
                      <span className={`badge badge-xs ${["RESOLVED", "CLOSED"].includes(t.status) ? "badge-success" : "badge-warning"}`}>
                        {t.status}
                      </span>
                    </td>
                    <td className="text-right space-x-1">
                      <button type="button" onClick={() => openEdit(t)} className="btn btn-xs btn-primary">Manage</button>
                      <button type="button" onClick={() => handleDelete(t.id)} className="btn btn-xs btn-ghost text-rose-600">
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

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 space-y-4">
            <h2 className="text-lg font-bold">New Property Maintenance Request</h2>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Property *</label>
                  <select className="select select-bordered select-sm w-full" value={form.property_id} onChange={(e) => setForm({ ...form, property_id: e.target.value })} required>
                    <option value="">Select Property</option>
                    {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Unit / Space</label>
                  <select className="select select-bordered select-sm w-full" value={form.space_id} onChange={(e) => setForm({ ...form, space_id: e.target.value })}>
                    <option value="">Common Area / General</option>
                    {spaces.filter((s) => !form.property_id || String(s.property_id) === String(form.property_id)).map((s) => <option key={s.id} value={s.id}>{s.space_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Tenant</label>
                  <select className="select select-bordered select-sm w-full" value={form.tenant_id} onChange={(e) => setForm({ ...form, tenant_id: e.target.value })}>
                    <option value="">None / Landlord</option>
                    {tenants.filter((t) => !form.property_id || String(t.property_id) === String(form.property_id)).map((t) => <option key={t.id} value={t.id}>{t.tenant_name}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Category</label>
                  <select className="select select-bordered select-sm w-full" value={form.service_category} onChange={(e) => setForm({ ...form, service_category: e.target.value })}>
                    <option value="PLUMBING">Plumbing</option>
                    <option value="ELECTRICAL">Electrical</option>
                    <option value="HVAC">HVAC / AC</option>
                    <option value="STRUCTURAL">Structural / Roof</option>
                    <option value="APPLIANCE">Appliances</option>
                    <option value="GENERAL_MAINTENANCE">General Maintenance</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Priority</label>
                  <select className="select select-bordered select-sm w-full" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                    <option value="EMERGENCY">Emergency</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Charge To</label>
                  <select className="select select-bordered select-sm w-full" value={form.charge_to} onChange={(e) => setForm({ ...form, charge_to: e.target.value })}>
                    <option value="OWNER">Owner</option>
                    <option value="TENANT">Tenant (Damage/Misuse)</option>
                    <option value="PROPERTY">Property / Service Charge</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Subject *</label>
                <input className="input input-bordered input-sm w-full" placeholder="e.g. Leaking pipe in Unit 4B" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Description</label>
                <textarea className="textarea textarea-bordered textarea-sm w-full" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Vendor / Technician</label>
                  <input className="input input-bordered input-sm w-full" value={form.vendor_name} onChange={(e) => setForm({ ...form, vendor_name: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Estimated Cost</label>
                  <input type="number" className="input input-bordered input-sm w-full" value={form.estimated_cost} onChange={(e) => setForm({ ...form, estimated_cost: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Access Time</label>
                  <input className="input input-bordered input-sm w-full" placeholder="e.g. Weekdays 9am-4pm" value={form.preferred_access_time} onChange={(e) => setForm({ ...form, preferred_access_time: e.target.value })} />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="btn btn-ghost btn-sm">Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-primary btn-sm">{saving ? "Saving..." : "Submit Request"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage / Update Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 space-y-4">
            <h2 className="text-lg font-bold">Manage {editTarget.ticket_no}</h2>
            <p className="text-xs text-slate-500">{editTarget.subject} — {editTarget.property_name}</p>
            <form onSubmit={handleUpdate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Status</label>
                  <select className="select select-bordered select-sm w-full" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                    <option value="NEW">New</option>
                    <option value="TRIAGED">Triaged</option>
                    <option value="ASSIGNED">Assigned</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="PENDING_PARTS">Pending Parts</option>
                    <option value="RESOLVED">Resolved</option>
                    <option value="CLOSED">Closed</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Charge To</label>
                  <select className="select select-bordered select-sm w-full" value={editForm.charge_to} onChange={(e) => setEditForm({ ...editForm, charge_to: e.target.value })}>
                    <option value="OWNER">Owner</option>
                    <option value="TENANT">Tenant</option>
                    <option value="PROPERTY">Property / CAM</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Assigned Technician</label>
                  <input className="input input-bordered input-sm w-full" value={editForm.assigned_to_name} onChange={(e) => setEditForm({ ...editForm, assigned_to_name: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Vendor</label>
                  <input className="input input-bordered input-sm w-full" value={editForm.vendor_name} onChange={(e) => setEditForm({ ...editForm, vendor_name: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Estimated Cost</label>
                  <input type="number" className="input input-bordered input-sm w-full" value={editForm.estimated_cost} onChange={(e) => setEditForm({ ...editForm, estimated_cost: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Actual Cost</label>
                  <input type="number" className="input input-bordered input-sm w-full" value={editForm.actual_cost} onChange={(e) => setEditForm({ ...editForm, actual_cost: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Resolution Notes</label>
                <textarea className="textarea textarea-bordered textarea-sm w-full" rows={2} value={editForm.resolution_notes} onChange={(e) => setEditForm({ ...editForm, resolution_notes: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditTarget(null)} className="btn btn-ghost btn-sm">Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-primary btn-sm">{saving ? "Updating..." : "Save Changes"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
