import React, { useCallback, useEffect, useState } from "react";
import { Building2, ClipboardCheck, DollarSign, FileText, Plus, ShieldCheck, Trash2, TrendingUp, Users, Wrench, X } from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";

const fmtNum = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function PropertyProfileModal({ property, onClose, onRefresh }) {
  const [tab, setTab] = useState("overview");
  const [ownerships, setOwnerships] = useState([]);
  const [ownersList, setOwnersList] = useState([]);
  const [valuations, setValuations] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [propTenants, setPropTenants] = useState([]);
  const [propBills, setPropBills] = useState([]);
  const [propTickets, setPropTickets] = useState([]);
  const [propInspections, setPropInspections] = useState([]);
  const [maintForm, setMaintForm] = useState({ subject: "", priority: "MEDIUM", description: "" });

  const [ownForm, setOwnForm] = useState({
    owner_id: "",
    ownership_pct: "100",
    management_fee_type: "PERCENTAGE",
    management_fee_value: "10",
    agreement_ref: "",
    is_primary: true,
  });

  const [valForm, setValForm] = useState({
    valuation_date: new Date().toISOString().slice(0, 10),
    market_value: "",
    book_value: "",
    valuer_name: "",
    valuation_method: "COMPARABLE_MARKET",
    notes: "",
  });

  const [docForm, setDocForm] = useState({
    category: "TITLE_DEED",
    title: "",
    file_url: "",
    expiry_date: "",
  });

  const loadProfileData = useCallback(async () => {
    if (!property?.id) return;
    const [oRes, allOwnRes, vRes, dRes, tRes, bRes, tkRes, insRes] = await Promise.all([
      api.get(`/property-management/pm/properties/${property.id}/ownerships`).catch(() => ({ data: { data: [] } })),
      api.get("/property-management/pm/owners").catch(() => ({ data: { data: [] } })),
      api.get(`/property-management/pm/properties/${property.id}/valuations`).catch(() => ({ data: { data: [] } })),
      api.get(`/property-management/pm/documents?entity_type=PROPERTY&entity_id=${property.id}`).catch(() => ({ data: { data: [] } })),
      api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
      api.get("/property-management/service-bills").catch(() => ({ data: { items: [] } })),
      api.get("/property-management/pm/maintenance-requests").catch(() => ({ data: { data: [] } })),
      api.get("/property-management/pm/inspections").catch(() => ({ data: { data: [] } })),
    ]);
    setOwnerships(oRes.data?.data || []);
    setOwnersList(allOwnRes.data?.data || []);
    setValuations(vRes.data?.data || []);
    setDocuments(dRes.data?.data || []);
    setPropTenants((tRes.data?.data || []).filter((x) => String(x.property_id) === String(property.id)));
    const billsArr = bRes.data?.items || bRes.data?.data || [];
    setPropBills(billsArr.filter((x) => String(x.property_id) === String(property.id)));
    setPropTickets((tkRes.data?.data || []).filter((x) => String(x.property_id) === String(property.id)));
    setPropInspections((insRes.data?.data || []).filter((x) => String(x.property_id) === String(property.id)));
  }, [property?.id]);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  if (!property) return null;

  const handleAddOwnership = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/property-management/pm/properties/${property.id}/ownerships`, ownForm);
      toast.success("Owner assigned to property");
      setOwnForm((f) => ({ ...f, owner_id: "", agreement_ref: "" }));
      loadProfileData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to assign owner");
    }
  };

  const handleDeleteOwnership = async (id) => {
    await api.delete(`/property-management/pm/ownerships/${id}`);
    toast.success("Ownership removed");
    loadProfileData();
  };

  const handleAddValuation = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/property-management/pm/properties/${property.id}/valuations`, valForm);
      toast.success("Valuation recorded");
      setValForm((f) => ({ ...f, market_value: "", book_value: "", valuer_name: "", notes: "" }));
      loadProfileData();
      onRefresh?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to record valuation");
    }
  };

  const handleAddDocument = async (e) => {
    e.preventDefault();
    try {
      await api.post("/property-management/pm/documents", {
        ...docForm,
        entity_type: "PROPERTY",
        entity_id: property.id,
      });
      toast.success("Document attached");
      setDocForm({ category: "TITLE_DEED", title: "", file_url: "", expiry_date: "" });
      loadProfileData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to attach document");
    }
  };

  const handleDeleteDoc = async (id) => {
    await api.delete(`/property-management/pm/documents/${id}`);
    toast.success("Document deleted");
    loadProfileData();
  };

  const handleCreateMaintRequest = async (e) => {
    e.preventDefault();
    try {
      await api.post("/property-management/pm/maintenance-requests", {
        ...maintForm,
        property_id: property.id,
      });
      toast.success("Maintenance request submitted to FM/Maintenance");
      setMaintForm({ subject: "", priority: "MEDIUM", description: "" });
      loadProfileData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to submit maintenance request");
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex justify-center items-start p-4 sm:p-8">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-600">
              <Building2 size={20} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                {property.property_name}
              </h3>
              <p className="text-xs text-slate-500 font-mono">
                {property.property_code} • {property.property_type} • {property.ownership_mode || "OWNER_MANAGED"}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 pt-3 border-b border-slate-200 dark:border-slate-800 flex gap-2 overflow-x-auto">
          {[
            { key: "overview", label: "Overview & Insurance", icon: ShieldCheck },
            { key: "ownership", label: `Co-Ownership (${ownerships.length})`, icon: Users },
            { key: "tenants", label: `Tenants & Leases (${propTenants.length})`, icon: Users },
            { key: "financials", label: `Financials (${propBills.length})`, icon: DollarSign },
            { key: "maintenance", label: `Maintenance (${propTickets.length})`, icon: Wrench },
            { key: "inspections", label: `Inspections (${propInspections.length})`, icon: ClipboardCheck },
            { key: "valuations", label: `Valuations (${valuations.length})`, icon: TrendingUp },
            { key: "documents", label: `Documents (${documents.length})`, icon: FileText },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3 py-2 text-xs font-bold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap ${
                  tab === t.key
                    ? "border-cyan-600 text-cyan-600"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon size={13} /> {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-6 max-h-[68vh] overflow-y-auto space-y-5 text-sm">
          {tab === "overview" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-xs font-bold uppercase text-slate-400">Property Classification & Location</div>
                <div><strong>Portfolio Group:</strong> {property.portfolio_group || "General"}</div>
                <div><strong>Hierarchy Mode:</strong> {property.has_hierarchy === 0 ? "Standalone Property" : "Multi-Tier (Building/Zone/Unit)"}</div>
                <div><strong>Address:</strong> {[property.address, property.city, property.country].filter(Boolean).join(", ") || "—"}</div>
                <div><strong>GPS:</strong> {property.gps_lat && property.gps_lng ? `${property.gps_lat}, ${property.gps_lng}` : "—"}</div>
                <div><strong>Total Area:</strong> {property.total_area_sqm ? `${fmtNum(property.total_area_sqm)} m²` : "—"}</div>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-xs font-bold uppercase text-slate-400">Financials & Insurance</div>
                <div><strong>Acquisition Date:</strong> {property.acquisition_date ? String(property.acquisition_date).slice(0, 10) : "—"}</div>
                <div><strong>Acquisition Cost:</strong> {fmtNum(property.acquisition_cost)}</div>
                <div><strong>Book Value:</strong> {fmtNum(property.book_value)}</div>
                <div><strong>Market Valuation:</strong> {fmtNum(property.market_valuation)}</div>
                <div><strong>Insurance:</strong> {property.insurance_provider ? `${property.insurance_provider} (#${property.insurance_policy_no || "—"})` : "—"}</div>
                <div><strong>Insurance Expiry:</strong> {property.insurance_expiry ? String(property.insurance_expiry).slice(0, 10) : "—"}</div>
              </div>
            </div>
          )}

          {tab === "ownership" && (
            <div className="space-y-4">
              <form onSubmit={handleAddOwnership} className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold mb-1">Owner *</label>
                  <select
                    required
                    className="select select-bordered select-xs w-full"
                    value={ownForm.owner_id}
                    onChange={(e) => setOwnForm((f) => ({ ...f, owner_id: e.target.value }))}
                  >
                    <option value="">Select Owner...</option>
                    {ownersList.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.owner_name} ({o.owner_type})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Ownership %</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    step="0.01"
                    className="input input-bordered input-xs w-full"
                    value={ownForm.ownership_pct}
                    onChange={(e) => setOwnForm((f) => ({ ...f, ownership_pct: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Mgmt Fee %</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    className="input input-bordered input-xs w-full"
                    value={ownForm.management_fee_value}
                    onChange={(e) => setOwnForm((f) => ({ ...f, management_fee_value: e.target.value }))}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-xs gap-1">
                  <Plus size={12} /> Assign
                </button>
              </form>

              <table className="table table-xs w-full">
                <thead>
                  <tr>
                    <th>Owner</th>
                    <th>Type</th>
                    <th className="text-right">Share %</th>
                    <th className="text-right">Mgmt Fee</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {ownerships.length === 0 ? (
                    <tr><td colSpan={5} className="text-center py-4 text-slate-400">No owners assigned.</td></tr>
                  ) : (
                    ownerships.map((o) => (
                      <tr key={o.id}>
                        <td className="font-semibold">{o.owner_name}</td>
                        <td>{o.owner_type}</td>
                        <td className="text-right font-mono">{o.ownership_pct}%</td>
                        <td className="text-right font-mono">{o.management_fee_value}% ({o.management_fee_type})</td>
                        <td className="text-right">
                          <button type="button" onClick={() => handleDeleteOwnership(o.id)} className="text-rose-500">
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === "tenants" && (
            <table className="table table-xs w-full">
              <thead>
                <tr><th>Tenant</th><th>Lease Ref</th><th>Unit / Space</th><th>End Date</th><th className="text-right">Monthly Rent</th><th>Status</th></tr>
              </thead>
              <tbody>
                {propTenants.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-4 text-slate-400">No tenants assigned to this property.</td></tr>
                ) : (
                  propTenants.map((t) => (
                    <tr key={t.id}>
                      <td className="font-semibold">{t.tenant_name}</td>
                      <td className="font-mono">{t.lease_ref || "—"}</td>
                      <td>{t.occupied_rooms_or_units || "—"}</td>
                      <td className="font-mono">{t.lease_end_date ? String(t.lease_end_date).slice(0, 10) : "—"}</td>
                      <td className="text-right font-mono">{fmtNum(t.monthly_rent || t.monthly_service_charge)}</td>
                      <td><span className="badge badge-xs">{t.occupancy_status}</span></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "financials" && (
            <table className="table table-xs w-full">
              <thead>
                <tr><th>Bill No</th><th>Date</th><th>Category</th><th className="text-right">Total</th><th className="text-right">Paid</th><th className="text-right">Balance</th><th>Status</th></tr>
              </thead>
              <tbody>
                {propBills.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-4 text-slate-400">No bills recorded for this property.</td></tr>
                ) : (
                  propBills.map((b) => (
                    <tr key={b.id}>
                      <td className="font-mono">{b.bill_no}</td>
                      <td className="font-mono">{b.bill_date ? String(b.bill_date).slice(0, 10) : "—"}</td>
                      <td><span className="badge badge-xs">{b.bill_category || "SERVICE"}</span></td>
                      <td className="text-right font-mono">{fmtNum(b.total_amount)}</td>
                      <td className="text-right font-mono text-emerald-600">{fmtNum(b.paid_amount)}</td>
                      <td className="text-right font-mono text-rose-600">{fmtNum(b.balance_due)}</td>
                      <td>{b.payment_status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "maintenance" && (
            <div className="space-y-4">
              <form onSubmit={handleCreateMaintRequest} className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold mb-1">Issue / Request Subject *</label>
                  <input required className="input input-bordered input-xs w-full" value={maintForm.subject} onChange={(e) => setMaintForm((f) => ({ ...f, subject: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Priority</label>
                  <select className="select select-bordered select-xs w-full" value={maintForm.priority} onChange={(e) => setMaintForm((f) => ({ ...f, priority: e.target.value }))}>
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
                <button type="submit" className="btn btn-primary btn-xs">Submit Request</button>
              </form>
              <table className="table table-xs w-full">
                <thead><tr><th>Ticket No</th><th>Subject</th><th>Priority</th><th>Status</th></tr></thead>
                <tbody>
                  {propTickets.length === 0 ? (
                    <tr><td colSpan={4} className="text-center py-4 text-slate-400">No maintenance tickets for this property.</td></tr>
                  ) : (
                    propTickets.map((tk) => (
                      <tr key={tk.id}>
                        <td className="font-mono">{tk.ticket_no}</td>
                        <td className="font-semibold">{tk.subject}</td>
                        <td><span className="badge badge-xs">{tk.priority}</span></td>
                        <td>{tk.status}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === "inspections" && (
            <table className="table table-xs w-full">
              <thead><tr><th>Run No</th><th>Type</th><th>Scheduled</th><th>Score</th><th>Result</th><th>Status</th></tr></thead>
              <tbody>
                {propInspections.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-4 text-slate-400">No inspection runs recorded for this property.</td></tr>
                ) : (
                  propInspections.map((ins) => (
                    <tr key={ins.id}>
                      <td className="font-mono">{ins.inspection_no || ins.run_no || `#${ins.id}`}</td>
                      <td>{ins.inspection_type}</td>
                      <td className="font-mono">{(ins.scheduled_date || ins.inspection_date) ? String(ins.scheduled_date || ins.inspection_date).slice(0, 10) : "—"}</td>
                      <td className="font-mono">{ins.overall_score_pct != null ? `${ins.overall_score_pct}%` : (ins.condition_rating || "—")}</td>
                      <td>{ins.pass_fail_result || ins.overall_result || "—"}</td>
                      <td><span className="badge badge-xs">{ins.status}</span></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "valuations" && (
            <div className="space-y-4">
              <form onSubmit={handleAddValuation} className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 items-end">
                <div>
                  <label className="block text-[11px] font-bold mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    className="input input-bordered input-xs w-full"
                    value={valForm.valuation_date}
                    onChange={(e) => setValForm((f) => ({ ...f, valuation_date: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Market Value *</label>
                  <input
                    type="number"
                    required
                    className="input input-bordered input-xs w-full"
                    value={valForm.market_value}
                    onChange={(e) => setValForm((f) => ({ ...f, market_value: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Book Value</label>
                  <input
                    type="number"
                    className="input input-bordered input-xs w-full"
                    value={valForm.book_value}
                    onChange={(e) => setValForm((f) => ({ ...f, book_value: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Valuer</label>
                  <input
                    className="input input-bordered input-xs w-full"
                    value={valForm.valuer_name}
                    onChange={(e) => setValForm((f) => ({ ...f, valuer_name: e.target.value }))}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-xs gap-1">
                  <Plus size={12} /> Record
                </button>
              </form>

              <table className="table table-xs w-full">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th className="text-right">Market Value</th>
                    <th className="text-right">Book Value</th>
                    <th>Valuer</th>
                    <th>Method</th>
                  </tr>
                </thead>
                <tbody>
                  {valuations.length === 0 ? (
                    <tr><td colSpan={5} className="text-center py-4 text-slate-400">No valuation history recorded.</td></tr>
                  ) : (
                    valuations.map((v) => (
                      <tr key={v.id}>
                        <td className="font-mono">{String(v.valuation_date).slice(0, 10)}</td>
                        <td className="text-right font-mono font-bold">{fmtNum(v.market_value)}</td>
                        <td className="text-right font-mono">{v.book_value != null ? fmtNum(v.book_value) : "—"}</td>
                        <td>{v.valuer_name || "—"}</td>
                        <td>{v.valuation_method || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === "documents" && (
            <div className="space-y-4">
              <form onSubmit={handleAddDocument} className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 items-end">
                <div>
                  <label className="block text-[11px] font-bold mb-1">Category</label>
                  <select
                    className="select select-bordered select-xs w-full"
                    value={docForm.category}
                    onChange={(e) => setDocForm((f) => ({ ...f, category: e.target.value }))}
                  >
                    <option value="TITLE_DEED">Title Deed</option>
                    <option value="INSURANCE">Insurance Policy</option>
                    <option value="PERMIT">Regulatory Permit</option>
                    <option value="FLOOR_PLAN">Floor Plan</option>
                    <option value="PHOTO">Property Photo</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Title *</label>
                  <input
                    required
                    className="input input-bordered input-xs w-full"
                    value={docForm.title}
                    onChange={(e) => setDocForm((f) => ({ ...f, title: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Document URL *</label>
                  <input
                    required
                    placeholder="/uploads/..."
                    className="input input-bordered input-xs w-full"
                    value={docForm.file_url}
                    onChange={(e) => setDocForm((f) => ({ ...f, file_url: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Expiry Date</label>
                  <input
                    type="date"
                    className="input input-bordered input-xs w-full"
                    value={docForm.expiry_date}
                    onChange={(e) => setDocForm((f) => ({ ...f, expiry_date: e.target.value }))}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-xs gap-1">
                  <Plus size={12} /> Attach
                </button>
              </form>

              <table className="table table-xs w-full">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Title</th>
                    <th>Expiry</th>
                    <th>Link</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.length === 0 ? (
                    <tr><td colSpan={5} className="text-center py-4 text-slate-400">No documents attached.</td></tr>
                  ) : (
                    documents.map((d) => (
                      <tr key={d.id}>
                        <td><span className="badge badge-xs">{d.category}</span></td>
                        <td className="font-semibold">{d.title}</td>
                        <td className="font-mono">{d.expiry_date ? String(d.expiry_date).slice(0, 10) : "—"}</td>
                        <td>
                          <a href={d.file_url} target="_blank" rel="noreferrer" className="text-cyan-600 hover:underline">
                            Open
                          </a>
                        </td>
                        <td className="text-right">
                          <button type="button" onClick={() => handleDeleteDoc(d.id)} className="text-rose-500">
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
