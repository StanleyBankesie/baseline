import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Search,
  Trash2,
  Wrench,
  AlertTriangle,
} from "lucide-react";
import { toast } from "react-toastify";
import { api } from "../../../api/client.js";

const DEFAULT_CHECKLIST = [
  { area: "Reception / Living", item: "Walls, Ceiling & Paint", condition: "GOOD", notes: "", repair_cost: 0, charge_to: "TENANT" },
  { area: "Reception / Living", item: "Flooring & Skirting", condition: "GOOD", notes: "", repair_cost: 0, charge_to: "TENANT" },
  { area: "Kitchen / Pantry", item: "Cabinets, Countertops & Sink", condition: "GOOD", notes: "", repair_cost: 0, charge_to: "TENANT" },
  { area: "Bathrooms", item: "Sanitary Ware, Taps & Tiles", condition: "GOOD", notes: "", repair_cost: 0, charge_to: "TENANT" },
  { area: "Electrical", item: "Switches, Sockets & Lighting", condition: "GOOD", notes: "", repair_cost: 0, charge_to: "OWNER" },
  { area: "HVAC / Plumbing", item: "AC Units, Piping & Drainage", condition: "GOOD", notes: "", repair_cost: 0, charge_to: "OWNER" },
  { area: "Doors & Windows", item: "Locks, Keys, Glass & Frames", condition: "GOOD", notes: "", repair_cost: 0, charge_to: "TENANT" },
];

const fmtNum = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function PropertyInspectionsPage() {
  const [loading, setLoading] = useState(true);
  const [inspections, setInspections] = useState([]);
  const [properties, setProperties] = useState([]);
  const [spaces, setSpaces] = useState([]);
  const [tenants, setTenants] = useState([]);

  const [propertyFilter, setPropertyFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    property_id: "",
    space_id: "",
    tenant_id: "",
    inspection_type: "MOVE_IN",
    scheduled_date: new Date().toISOString().slice(0, 10),
    inspector_name: "",
    tenant_present: true,
    overall_condition: "GOOD",
    summary_notes: "",
    checklist_items: DEFAULT_CHECKLIST.map((x) => ({ ...x })),
  });

  const [activeInsp, setActiveInsp] = useState(null);
  const [completeOpts, setCompleteOpts] = useState({
    overall_condition: "GOOD",
    summary_notes: "",
    deduct_from_deposit: false,
    create_work_order: false,
    checklist_items: [],
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [iRes, pRes, sRes, tRes] = await Promise.all([
        api.get("/facilities/pm/inspections").catch(() => ({ data: { data: [] } })),
        api.get("/facilities/properties").catch(() => ({ data: { data: [] } })),
        api.get("/facilities/spaces").catch(() => ({ data: { data: [] } })),
        api.get("/facilities/space/tenants").catch(() => ({ data: { data: [] } })),
      ]);
      setInspections(iRes.data?.data || []);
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

  const filteredSpaces = useMemo(
    () => spaces.filter((s) => !form.property_id || String(s.property_id) === String(form.property_id)),
    [spaces, form.property_id]
  );

  const filteredTenants = useMemo(
    () => tenants.filter((t) => !form.property_id || String(t.property_id) === String(form.property_id)),
    [tenants, form.property_id]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inspections.filter((i) => {
      if (propertyFilter !== "ALL" && String(i.property_id) !== String(propertyFilter)) return false;
      if (typeFilter !== "ALL" && i.inspection_type !== typeFilter) return false;
      if (statusFilter !== "ALL" && i.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(i.inspection_no || "").toLowerCase().includes(q) ||
        String(i.property_name || "").toLowerCase().includes(q) ||
        String(i.tenant_name || "").toLowerCase().includes(q) ||
        String(i.inspector_name || "").toLowerCase().includes(q)
      );
    });
  }, [inspections, propertyFilter, typeFilter, statusFilter, search]);

  const stats = useMemo(() => {
    const scheduled = inspections.filter((i) => i.status === "SCHEDULED" || i.status === "IN_PROGRESS").length;
    const completed = inspections.filter((i) => i.status === "COMPLETED" || i.status === "SIGNED_OFF").length;
    const totalDamage = inspections.reduce((s, i) => s + Number(i.total_damage_cost || 0), 0);
    return { total: inspections.length, scheduled, completed, totalDamage };
  }, [inspections]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.property_id) return toast.warn("Please select a property");
    setSaving(true);
    try {
      await api.post("/facilities/pm/inspections", form);
      toast.success("Inspection scheduled");
      setShowCreate(false);
      setForm({
        property_id: "",
        space_id: "",
        tenant_id: "",
        inspection_type: "MOVE_IN",
        scheduled_date: new Date().toISOString().slice(0, 10),
        inspector_name: "",
        tenant_present: true,
        overall_condition: "GOOD",
        summary_notes: "",
        checklist_items: DEFAULT_CHECKLIST.map((x) => ({ ...x })),
      });
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to create inspection");
    } finally {
      setSaving(false);
    }
  };

  const openConductModal = (insp) => {
    let items = [];
    try {
      items = JSON.parse(insp.checklist_items_json || "[]");
    } catch {
      items = [];
    }
    if (!Array.isArray(items) || items.length === 0) {
      items = DEFAULT_CHECKLIST.map((x) => ({ ...x }));
    }
    setActiveInsp(insp);
    setCompleteOpts({
      overall_condition: insp.overall_condition || "GOOD",
      summary_notes: insp.summary_notes || "",
      deduct_from_deposit: insp.inspection_type === "MOVE_OUT",
      create_work_order: false,
      checklist_items: items,
    });
  };

  const handleComplete = async (e) => {
    e.preventDefault();
    if (!activeInsp) return;
    setSaving(true);
    try {
      const res = await api.post(`/facilities/pm/inspections/${activeInsp.id}/complete`, completeOpts);
      toast.success(
        `Inspection completed${res.data?.ticket_no ? ` • Ticket ${res.data.ticket_no} created` : ""}${
          res.data?.deposit_deduction_id ? " • Deposit deduction recorded" : ""
        }`
      );
      setActiveInsp(null);
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to complete inspection");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this inspection record?")) return;
    try {
      await api.delete(`/facilities/pm/inspections/${id}`);
      toast.success("Inspection deleted");
      loadAll();
    } catch {
      toast.error("Failed to delete inspection");
    }
  };

  const updateChecklistItem = (setter, idx, field, val) => {
    setter((prev) => ({
      ...prev,
      checklist_items: prev.checklist_items.map((it, i) => (i === idx ? { ...it, [field]: val } : it)),
    }));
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
              <ClipboardCheck className="w-6 h-6 text-indigo-600" />
              Property & Unit Inspections
            </h1>
            <p className="text-sm text-slate-500">
              Move-in, move-out, and routine condition reports with automatic damage deductions & work orders
            </p>
          </div>
        </div>
        <button type="button" onClick={() => setShowCreate(true)} className="btn btn-primary btn-sm gap-1.5">
          <Plus className="w-4 h-4" /> Schedule Inspection
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-500 uppercase">Total Inspections</p>
          <p className="text-2xl font-bold mt-1">{stats.total}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-amber-600 uppercase">Scheduled / Open</p>
          <p className="text-2xl font-bold mt-1">{stats.scheduled}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-emerald-600 uppercase">Completed</p>
          <p className="text-2xl font-bold mt-1">{stats.completed}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-rose-600 uppercase">Assessed Damages</p>
          <p className="text-2xl font-bold mt-1">{fmtNum(stats.totalDamage)}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            className="input input-bordered input-sm w-full pl-9"
            placeholder="Search inspection #, property, tenant, inspector..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="select select-bordered select-sm" value={propertyFilter} onChange={(e) => setPropertyFilter(e.target.value)}>
          <option value="ALL">All Properties</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>{p.property_name}</option>
          ))}
        </select>
        <select className="select select-bordered select-sm" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="ALL">All Types</option>
          <option value="MOVE_IN">Move-In</option>
          <option value="MOVE_OUT">Move-Out</option>
          <option value="ROUTINE">Routine</option>
          <option value="PRE_LEASE">Pre-Lease</option>
          <option value="HANDOVER">Handover</option>
        </select>
        <select className="select select-bordered select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All Statuses</option>
          <option value="SCHEDULED">Scheduled</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table table-sm w-full">
            <thead>
              <tr>
                <th>Inspection #</th>
                <th>Type</th>
                <th>Property / Unit</th>
                <th>Tenant</th>
                <th>Scheduled</th>
                <th>Condition</th>
                <th>Damage Cost</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} className="text-center py-8 text-slate-400">Loading inspections...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-8 text-slate-400">No inspections found. Schedule one to get started.</td></tr>
              ) : (
                filtered.map((i) => (
                  <tr key={i.id}>
                    <td className="font-mono text-xs font-semibold">{i.inspection_no}</td>
                    <td><span className="badge badge-outline badge-xs">{i.inspection_type}</span></td>
                    <td>
                      <div className="font-medium text-sm">{i.property_name || "—"}</div>
                      {i.space_name && <div className="text-xs text-slate-500">{i.space_name}</div>}
                    </td>
                    <td className="text-sm">{i.tenant_name || "—"}</td>
                    <td className="text-xs">{i.scheduled_date ? String(i.scheduled_date).slice(0, 10) : "—"}</td>
                    <td>
                      <span className={`badge badge-xs ${i.overall_condition === "POOR" || i.overall_condition === "CRITICAL" ? "badge-error" : "badge-ghost"}`}>
                        {i.overall_condition}
                      </span>
                    </td>
                    <td className="font-semibold text-sm">{fmtNum(i.total_damage_cost)}</td>
                    <td>
                      <span className={`badge badge-xs ${i.status === "COMPLETED" ? "badge-success" : "badge-warning"}`}>
                        {i.status}
                      </span>
                    </td>
                    <td className="text-right space-x-1">
                      <button type="button" onClick={() => openConductModal(i)} className="btn btn-xs btn-primary">
                        {i.status === "COMPLETED" ? "View" : "Conduct / Complete"}
                      </button>
                      <button type="button" onClick={() => handleDelete(i.id)} className="btn btn-xs btn-ghost text-rose-600">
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

      {/* Create Inspection Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <h2 className="text-lg font-bold">Schedule Property / Unit Inspection</h2>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Property *</label>
                  <select className="select select-bordered select-sm w-full" value={form.property_id} onChange={(e) => setForm({ ...form, property_id: e.target.value, space_id: "", tenant_id: "" })} required>
                    <option value="">Select Property</option>
                    {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Unit / Space</label>
                  <select className="select select-bordered select-sm w-full" value={form.space_id} onChange={(e) => setForm({ ...form, space_id: e.target.value })}>
                    <option value="">Whole Property / General</option>
                    {filteredSpaces.map((s) => <option key={s.id} value={s.id}>{s.space_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Tenant (Optional)</label>
                  <select className="select select-bordered select-sm w-full" value={form.tenant_id} onChange={(e) => setForm({ ...form, tenant_id: e.target.value })}>
                    <option value="">No Tenant Linked</option>
                    {filteredTenants.map((t) => <option key={t.id} value={t.id}>{t.tenant_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Inspection Type</label>
                  <select className="select select-bordered select-sm w-full" value={form.inspection_type} onChange={(e) => setForm({ ...form, inspection_type: e.target.value })}>
                    <option value="MOVE_IN">Move-In Inspection</option>
                    <option value="MOVE_OUT">Move-Out Inspection</option>
                    <option value="ROUTINE">Routine Inspection</option>
                    <option value="PRE_LEASE">Pre-Lease Inspection</option>
                    <option value="HANDOVER">Handover Inspection</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Scheduled Date *</label>
                  <input type="date" className="input input-bordered input-sm w-full" value={form.scheduled_date} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })} required />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Inspector Name</label>
                  <input className="input input-bordered input-sm w-full" placeholder="Inspector / Agent" value={form.inspector_name} onChange={(e) => setForm({ ...form, inspector_name: e.target.value })} />
                </div>
              </div>

              <div className="border rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-500">Condition Checklist Template</span>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, checklist_items: [...f.checklist_items, { area: "General", item: "New Item", condition: "GOOD", notes: "", repair_cost: 0, charge_to: "TENANT" }] }))}
                    className="btn btn-xs btn-outline"
                  >
                    + Add Item
                  </button>
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {form.checklist_items.map((it, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center text-xs">
                      <input className="input input-bordered input-xs col-span-3" value={it.area} onChange={(e) => updateChecklistItem(setForm, idx, "area", e.target.value)} />
                      <input className="input input-bordered input-xs col-span-4" value={it.item} onChange={(e) => updateChecklistItem(setForm, idx, "item", e.target.value)} />
                      <select className="select select-bordered select-xs col-span-2" value={it.condition} onChange={(e) => updateChecklistItem(setForm, idx, "condition", e.target.value)}>
                        <option value="GOOD">GOOD</option>
                        <option value="FAIR">FAIR</option>
                        <option value="DAMAGED">DAMAGED</option>
                        <option value="MISSING">MISSING</option>
                      </select>
                      <input type="number" className="input input-bordered input-xs col-span-2" placeholder="Cost" value={it.repair_cost} onChange={(e) => updateChecklistItem(setForm, idx, "repair_cost", e.target.value)} />
                      <button type="button" onClick={() => setForm((f) => ({ ...f, checklist_items: f.checklist_items.filter((_, i) => i !== idx) }))} className="btn btn-xs btn-ghost text-rose-500 col-span-1">×</button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="btn btn-ghost btn-sm">Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
                  {saving ? "Saving..." : "Schedule Inspection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Conduct / Complete Modal */}
      {activeInsp && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold">{activeInsp.inspection_no} — {activeInsp.inspection_type}</h2>
                <p className="text-xs text-slate-500">{activeInsp.property_name} {activeInsp.space_name ? `/ ${activeInsp.space_name}` : ""} {activeInsp.tenant_name ? `• Tenant: ${activeInsp.tenant_name}` : ""}</p>
              </div>
              <span className="badge badge-sm">{activeInsp.status}</span>
            </div>

            <form onSubmit={handleComplete} className="space-y-4">
              <div className="overflow-x-auto border rounded-xl">
                <table className="table table-xs w-full">
                  <thead>
                    <tr>
                      <th>Area</th>
                      <th>Item</th>
                      <th>Condition</th>
                      <th>Charge To</th>
                      <th>Repair Cost</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {completeOpts.checklist_items.map((it, idx) => (
                      <tr key={idx}>
                        <td>{it.area}</td>
                        <td className="font-medium">{it.item}</td>
                        <td>
                          <select className="select select-bordered select-xs" value={it.condition} onChange={(e) => updateChecklistItem(setCompleteOpts, idx, "condition", e.target.value)}>
                            <option value="GOOD">GOOD</option>
                            <option value="FAIR">FAIR</option>
                            <option value="DAMAGED">DAMAGED</option>
                            <option value="MISSING">MISSING</option>
                          </select>
                        </td>
                        <td>
                          <select className="select select-bordered select-xs" value={it.charge_to || "TENANT"} onChange={(e) => updateChecklistItem(setCompleteOpts, idx, "charge_to", e.target.value)}>
                            <option value="TENANT">TENANT</option>
                            <option value="OWNER">OWNER</option>
                            <option value="PROPERTY">PROPERTY</option>
                          </select>
                        </td>
                        <td>
                          <input type="number" className="input input-bordered input-xs w-24" value={it.repair_cost || 0} onChange={(e) => updateChecklistItem(setCompleteOpts, idx, "repair_cost", e.target.value)} />
                        </td>
                        <td>
                          <input className="input input-bordered input-xs w-full" placeholder="Observations..." value={it.notes || ""} onChange={(e) => updateChecklistItem(setCompleteOpts, idx, "notes", e.target.value)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold block mb-1">Overall Condition</label>
                  <select className="select select-bordered select-sm w-full" value={completeOpts.overall_condition} onChange={(e) => setCompleteOpts({ ...completeOpts, overall_condition: e.target.value })}>
                    <option value="EXCELLENT">EXCELLENT</option>
                    <option value="GOOD">GOOD</option>
                    <option value="FAIR">FAIR</option>
                    <option value="POOR">POOR</option>
                    <option value="CRITICAL">CRITICAL</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Summary Notes</label>
                  <input className="input input-bordered input-sm w-full" value={completeOpts.summary_notes} onChange={(e) => setCompleteOpts({ ...completeOpts, summary_notes: e.target.value })} />
                </div>
              </div>

              {activeInsp.status !== "COMPLETED" && (
                <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl flex flex-wrap gap-6 items-center">
                  {activeInsp.tenant_id && (
                    <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input type="checkbox" className="checkbox checkbox-xs checkbox-primary" checked={completeOpts.deduct_from_deposit} onChange={(e) => setCompleteOpts({ ...completeOpts, deduct_from_deposit: e.target.checked })} />
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                      Auto-deduct tenant damages from Security Deposit
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input type="checkbox" className="checkbox checkbox-xs checkbox-primary" checked={completeOpts.create_work_order} onChange={(e) => setCompleteOpts({ ...completeOpts, create_work_order: e.target.checked })} />
                    <Wrench className="w-3.5 h-3.5 text-indigo-500" />
                    Auto-create Maintenance Work Order for damaged items
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setActiveInsp(null)} className="btn btn-ghost btn-sm">Close</button>
                {activeInsp.status !== "COMPLETED" && (
                  <button type="submit" disabled={saving} className="btn btn-primary btn-sm gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    {saving ? "Completing..." : "Complete & Sign Off"}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
