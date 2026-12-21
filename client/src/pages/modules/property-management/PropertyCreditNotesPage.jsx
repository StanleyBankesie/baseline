import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, FileMinus, Plus, X } from "lucide-react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";

export default function PropertyCreditNotesPage() {
  const navigate = useNavigate();
  const [notes, setNotes] = useState([]);
  const [properties, setProperties] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    property_id: "",
    tenant_id: "",
    bill_id: "",
    reason_type: "CONCESSION",
    amount: "",
    credit_date: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, pRes, tRes, bRes] = await Promise.all([
        api.get("/property-management/pm/credit-notes").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/service-bills").catch(() => ({ data: { items: [] } })),
      ]);
      setNotes(cRes.data?.data || []);
      setProperties(pRes.data?.data || []);
      setTenants(tRes.data?.data || []);
      setBills(bRes.data?.items || bRes.data?.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await api.post("/property-management/pm/credit-notes", form);
      toast.success("Credit note posted");
      setShowModal(false);
      setForm({ property_id: "", tenant_id: "", bill_id: "", reason_type: "CONCESSION", amount: "", credit_date: new Date().toISOString().slice(0, 10), notes: "" });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to post credit note");
    }
  };

  const totalCredited = notes.filter((n) => n.status === "POSTED").reduce((s, n) => s + Number(n.amount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate("/property-management")} className="btn btn-secondary btn-sm">
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileMinus className="w-6 h-6 text-rose-500" /> Credit Notes &amp; Rent Concessions
            </h1>
            <p className="text-xs text-slate-500">Issue rent-free adjustments, concessions, and write-offs directly against tenant bills.</p>
          </div>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="btn btn-primary btn-sm gap-1">
          <Plus size={14} /> Issue Credit Note
        </button>
      </div>

      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-3" gapClass="gap-4">
        {[
          { label: "Total Credit Notes", val: notes.length },
          { label: "Posted Credits", val: totalCredited.toLocaleString() },
          { label: "Rent-Free / Concessions", val: notes.filter((n) => n.reason_type === "RENT_FREE" || n.reason_type === "CONCESSION").length },
        ].map((s) => (
          <div key={s.label} className="card p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-smoky-card">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{s.label}</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{s.val}</p>
          </div>
        ))}
      </MobileMovingCarousel>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
        <table className="table w-full text-xs">
          <thead>
            <tr>
              <th>Credit Note #</th>
              <th>Date</th>
              <th>Property</th>
              <th>Tenant</th>
              <th>Linked Bill</th>
              <th>Reason</th>
              <th className="text-right">Amount</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="text-center py-8 text-slate-400">Loading...</td></tr>
            ) : notes.length === 0 ? (
              <tr><td colSpan={8} className="text-center py-8 text-slate-400">No credit notes issued.</td></tr>
            ) : (
              notes.map((n) => (
                <tr key={n.id}>
                  <td className="font-mono font-bold">{n.credit_note_no}</td>
                  <td className="font-mono">{String(n.credit_date).slice(0, 10)}</td>
                  <td>{n.property_name || "—"}</td>
                  <td className="font-semibold">{n.tenant_name || "—"}</td>
                  <td className="font-mono">{n.bill_no || "—"}</td>
                  <td><span className="badge badge-xs">{n.reason_type}</span></td>
                  <td className="text-right font-mono font-bold text-rose-600">{Number(n.amount || 0).toLocaleString()}</td>
                  <td><span className="badge badge-xs">{n.status}</span></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-3 border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">Issue Tenant Credit Note</h3>
              <button type="button" onClick={() => setShowModal(false)}><X size={18} /></button>
            </div>
            <select required className="input w-full text-xs" value={form.property_id} onChange={(e) => setForm((f) => ({ ...f, property_id: e.target.value }))}>
              <option value="">-- Select Property * --</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
            </select>
            <select required className="input w-full text-xs" value={form.tenant_id} onChange={(e) => setForm((f) => ({ ...f, tenant_id: e.target.value }))}>
              <option value="">-- Select Tenant * --</option>
              {tenants.filter((t) => !form.property_id || String(t.property_id) === String(form.property_id)).map((t) => <option key={t.id} value={t.id}>{t.tenant_name}</option>)}
            </select>
            <select className="input w-full text-xs" value={form.bill_id} onChange={(e) => setForm((f) => ({ ...f, bill_id: e.target.value }))}>
              <option value="">-- Apply to Open Bill (Optional) --</option>
              {bills.filter((b) => Number(b.balance_due || 0) > 0 && (!form.tenant_id || String(b.tenant_id) === String(form.tenant_id))).map((b) => (
                <option key={b.id} value={b.id}>{b.bill_no} (Due: {Number(b.balance_due).toLocaleString()})</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <select className="input w-full text-xs" value={form.reason_type} onChange={(e) => setForm((f) => ({ ...f, reason_type: e.target.value }))}>
                <option value="CONCESSION">Rent Concession</option>
                <option value="RENT_FREE">Rent-Free Period</option>
                <option value="BILLING_ADJUSTMENT">Billing Adjustment</option>
                <option value="WRITE_OFF">Bad Debt Write-Off</option>
                <option value="DAMAGE_WAIVER">Damage Waiver</option>
              </select>
              <input type="number" step="0.01" required placeholder="Amount *" className="input w-full text-xs" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
            </div>
            <input type="date" className="input w-full text-xs" value={form.credit_date} onChange={(e) => setForm((f) => ({ ...f, credit_date: e.target.value }))} />
            <textarea rows={2} placeholder="Notes / Justification" className="input w-full text-xs" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary btn-sm">Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm">Post Credit Note</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
