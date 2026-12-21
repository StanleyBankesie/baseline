import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, KeyRound, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";

export default function PropertyKeysParkingPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [properties, setProperties] = useState([]);
  const [spaces, setSpaces] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    property_id: "",
    space_id: "",
    tenant_id: "",
    item_type: "KEY",
    item_code: "",
    description: "",
    holder_name: "",
    issued_date: new Date().toISOString().slice(0, 10),
    deposit_amount: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [kRes, pRes, sRes, tRes] = await Promise.all([
        api.get("/property-management/pm/keys-access").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/spaces").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
      ]);
      setItems(kRes.data?.data || []);
      setProperties(pRes.data?.data || []);
      setSpaces(sRes.data?.data || []);
      setTenants(tRes.data?.data || []);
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
      await api.post("/property-management/pm/keys-access", form);
      toast.success("Key / Access item saved");
      setShowModal(false);
      setForm({ property_id: "", space_id: "", tenant_id: "", item_type: "KEY", item_code: "", description: "", holder_name: "", issued_date: new Date().toISOString().slice(0, 10), deposit_amount: "" });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save item");
    }
  };

  const handleReturn = async (item) => {
    await api.put(`/property-management/pm/keys-access/${item.id}`, {
      ...item,
      status: "RETURNED",
      returned_date: new Date().toISOString().slice(0, 10),
    });
    toast.success("Marked as returned");
    loadData();
  };

  const handleDelete = async (id) => {
    await api.delete(`/property-management/pm/keys-access/${id}`);
    toast.success("Removed");
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate("/property-management")} className="btn btn-secondary btn-sm">
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-6 h-6 text-emerald-500" /> Keys, Parking &amp; Access Passes
            </h1>
            <p className="text-xs text-slate-500">Track unit keys, RFID access cards, remote gates, and allocated tenant parking bays.</p>
          </div>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="btn btn-primary btn-sm gap-1">
          <Plus size={14} /> Issue / Register Item
        </button>
      </div>

      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-3" gapClass="gap-4">
        {[
          { label: "Total Registered", val: items.length },
          { label: "Currently Issued", val: items.filter((i) => i.status === "ISSUED").length },
          { label: "Available / Returned", val: items.filter((i) => i.status === "AVAILABLE" || i.status === "RETURNED").length },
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
              <th>Code</th>
              <th>Type</th>
              <th>Property / Unit</th>
              <th>Holder / Tenant</th>
              <th>Issued Date</th>
              <th>Status</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="text-center py-8 text-slate-400">Loading...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-8 text-slate-400">No keys or parking bays registered.</td></tr>
            ) : (
              items.map((item) => (
                <tr key={item.id}>
                  <td className="font-mono font-bold">{item.item_code}</td>
                  <td><span className="badge badge-xs">{item.item_type}</span></td>
                  <td>{item.property_name} {item.space_name ? `• ${item.space_name}` : ""}</td>
                  <td>{item.tenant_name || item.holder_name || "—"}</td>
                  <td className="font-mono">{item.issued_date ? String(item.issued_date).slice(0, 10) : "—"}</td>
                  <td><span className="badge badge-xs">{item.status}</span></td>
                  <td className="text-right space-x-1">
                    {item.status === "ISSUED" && (
                      <button type="button" onClick={() => handleReturn(item)} className="btn btn-outline btn-xs gap-1">
                        <RotateCcw size={12} /> Return
                      </button>
                    )}
                    <button type="button" onClick={() => handleDelete(item.id)} className="btn btn-ghost btn-xs text-rose-500">
                      <Trash2 size={13} />
                    </button>
                  </td>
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
              <h3 className="font-bold text-base">Register / Issue Key or Parking Bay</h3>
              <button type="button" onClick={() => setShowModal(false)}><X size={18} /></button>
            </div>
            <select required className="input w-full text-xs" value={form.property_id} onChange={(e) => setForm((f) => ({ ...f, property_id: e.target.value }))}>
              <option value="">-- Select Property --</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <select className="input w-full text-xs" value={form.item_type} onChange={(e) => setForm((f) => ({ ...f, item_type: e.target.value }))}>
                <option value="KEY">Unit Key</option>
                <option value="ACCESS_CARD">Access Card / Fob</option>
                <option value="PARKING_BAY">Parking Bay</option>
                <option value="REMOTE_GATE">Gate Remote</option>
              </select>
              <input required placeholder="Code (e.g. KEY-101 / P-12)" className="input w-full text-xs" value={form.item_code} onChange={(e) => setForm((f) => ({ ...f, item_code: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select className="input w-full text-xs" value={form.space_id} onChange={(e) => setForm((f) => ({ ...f, space_id: e.target.value }))}>
                <option value="">-- Unit (Optional) --</option>
                {spaces.filter((s) => !form.property_id || String(s.property_id) === String(form.property_id)).map((s) => <option key={s.id} value={s.id}>{s.space_name}</option>)}
              </select>
              <select className="input w-full text-xs" value={form.tenant_id} onChange={(e) => setForm((f) => ({ ...f, tenant_id: e.target.value }))}>
                <option value="">-- Tenant (Optional) --</option>
                {tenants.filter((t) => !form.property_id || String(t.property_id) === String(form.property_id)).map((t) => <option key={t.id} value={t.id}>{t.tenant_name}</option>)}
              </select>
            </div>
            <input placeholder="Holder Name (if non-tenant)" className="input w-full text-xs" value={form.holder_name} onChange={(e) => setForm((f) => ({ ...f, holder_name: e.target.value }))} />
            <input placeholder="Description / Notes" className="input w-full text-xs" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary btn-sm">Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
