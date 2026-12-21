import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Plus, Receipt, Search, Split, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { api } from "../../../api/client.js";

const fmtNum = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function PropertyExpensesPage() {
  const [loading, setLoading] = useState(true);
  const [expenses, setExpenses] = useState([]);
  const [properties, setProperties] = useState([]);
  const [tenants, setTenants] = useState([]);

  const [propertyFilter, setPropertyFilter] = useState("ALL");
  const [catFilter, setCatFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    property_id: "",
    category: "MAINTENANCE",
    vendor_name: "",
    description: "",
    expense_date: new Date().toISOString().slice(0, 10),
    amount: "",
    recoverable_from_tenants: false,
    allocation_method: "BY_AREA",
    target_tenant_id: "",
    reference_no: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [eRes, pRes, tRes] = await Promise.all([
        api.get("/property-management/pm/expenses").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
      ]);
      setExpenses(eRes.data?.data || []);
      setProperties(pRes.data?.data || []);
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
    return expenses.filter((e) => {
      if (propertyFilter !== "ALL" && String(e.property_id) !== String(propertyFilter)) return false;
      if (catFilter !== "ALL" && e.category !== catFilter) return false;
      if (!q) return true;
      return (
        String(e.expense_no || "").toLowerCase().includes(q) ||
        String(e.description || "").toLowerCase().includes(q) ||
        String(e.property_name || "").toLowerCase().includes(q) ||
        String(e.vendor_name || "").toLowerCase().includes(q)
      );
    });
  }, [expenses, propertyFilter, catFilter, search]);

  const stats = useMemo(() => {
    const total = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const recoverable = expenses.filter((e) => e.recoverable_from_tenants).reduce((s, e) => s + Number(e.amount || 0), 0);
    const recovered = expenses.filter((e) => e.billed_to_tenants).reduce((s, e) => s + Number(e.amount || 0), 0);
    return { total, recoverable, recovered, ownerBorne: total - recovered };
  }, [expenses]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.property_id || !form.description.trim() || !form.amount) {
      return toast.warn("Property, description, and amount are required");
    }
    setSaving(true);
    try {
      await api.post("/property-management/pm/expenses", form);
      toast.success("Property expense recorded");
      setShowModal(false);
      setForm({
        property_id: "",
        category: "MAINTENANCE",
        vendor_name: "",
        description: "",
        expense_date: new Date().toISOString().slice(0, 10),
        amount: "",
        recoverable_from_tenants: false,
        allocation_method: "BY_AREA",
        target_tenant_id: "",
        reference_no: "",
      });
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save expense");
    } finally {
      setSaving(false);
    }
  };

  const handleRecover = async (exp) => {
    if (!window.confirm(`Allocate and bill ${fmtNum(exp.amount)} (${exp.expense_no}) to active tenants using ${exp.allocation_method}?`)) return;
    try {
      const res = await api.post(`/property-management/pm/expenses/${exp.id}/recover`, {});
      toast.success(`CAM Recovery generated ${res.data?.bills_created || 0} tenant bill(s)`);
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to recover expense");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this expense record?")) return;
    try {
      await api.delete(`/property-management/pm/expenses/${id}`);
      toast.success("Expense deleted");
      loadAll();
    } catch {
      toast.error("Failed to delete expense");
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
              <Receipt className="w-6 h-6 text-indigo-600" />
              Property Expenses & CAM Recovery
            </h1>
            <p className="text-sm text-slate-500">
              Record property operating expenses and allocate recoverable CAM/utility costs to tenants
            </p>
          </div>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="btn btn-primary btn-sm gap-1.5">
          <Plus className="w-4 h-4" /> Log Property Expense
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-500 uppercase">Total Expenses</p>
          <p className="text-2xl font-bold mt-1">{fmtNum(stats.total)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-indigo-600 uppercase">Recoverable CAM</p>
          <p className="text-2xl font-bold mt-1">{fmtNum(stats.recoverable)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-emerald-600 uppercase">Recovered via Bills</p>
          <p className="text-2xl font-bold mt-1">{fmtNum(stats.recovered)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-amber-600 uppercase">Owner-Borne Net</p>
          <p className="text-2xl font-bold mt-1">{fmtNum(stats.ownerBorne)}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input className="input input-bordered input-sm w-full pl-9" placeholder="Search expense #, description, vendor..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="select select-bordered select-sm" value={propertyFilter} onChange={(e) => setPropertyFilter(e.target.value)}>
          <option value="ALL">All Properties</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
        </select>
        <select className="select select-bordered select-sm" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
          <option value="ALL">All Categories</option>
          <option value="MAINTENANCE">Maintenance</option>
          <option value="UTILITIES">Utilities</option>
          <option value="INSURANCE">Insurance</option>
          <option value="MUNICIPAL_TAX">Municipal Tax / Rates</option>
          <option value="SECURITY">Security</option>
          <option value="CLEANING">Cleaning / Janitorial</option>
          <option value="CAPEX">CapEx</option>
          <option value="OTHER">Other</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table table-sm w-full">
            <thead>
              <tr>
                <th>Expense #</th>
                <th>Date</th>
                <th>Property</th>
                <th>Category & Description</th>
                <th>Vendor</th>
                <th className="text-right">Amount</th>
                <th>Recovery</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="text-center py-8 text-slate-400">Loading expenses...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-8 text-slate-400">No property expenses recorded.</td></tr>
              ) : (
                filtered.map((e) => (
                  <tr key={e.id}>
                    <td className="font-mono text-xs font-semibold">{e.expense_no}</td>
                    <td className="text-xs">{e.expense_date ? String(e.expense_date).slice(0, 10) : "—"}</td>
                    <td className="font-medium text-sm">{e.property_name || "—"}</td>
                    <td>
                      <div className="font-medium text-sm">{e.description}</div>
                      <div className="text-xs text-slate-500">{e.category}</div>
                    </td>
                    <td className="text-xs">{e.vendor_name || "—"}</td>
                    <td className="text-right font-semibold">{fmtNum(e.amount)}</td>
                    <td>
                      {e.billed_to_tenants ? (
                        <span className="badge badge-success badge-xs">RECOVERED</span>
                      ) : e.recoverable_from_tenants ? (
                        <span className="badge badge-warning badge-xs">{e.allocation_method}</span>
                      ) : (
                        <span className="badge badge-ghost badge-xs">OWNER</span>
                      )}
                    </td>
                    <td className="text-right space-x-1">
                      {e.recoverable_from_tenants && !e.billed_to_tenants && (
                        <button type="button" onClick={() => handleRecover(e)} className="btn btn-xs btn-primary gap-1">
                          <Split className="w-3 h-3" /> Bill Tenants
                        </button>
                      )}
                      <button type="button" onClick={() => handleDelete(e.id)} className="btn btn-xs btn-ghost text-rose-600">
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

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 space-y-4">
            <h2 className="text-lg font-bold">Log Property Operating Expense</h2>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Property *</label>
                  <select className="select select-bordered select-sm w-full" value={form.property_id} onChange={(e) => setForm({ ...form, property_id: e.target.value })} required>
                    <option value="">Select Property</option>
                    {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Category</label>
                  <select className="select select-bordered select-sm w-full" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    <option value="MAINTENANCE">Maintenance</option>
                    <option value="UTILITIES">Utilities</option>
                    <option value="INSURANCE">Insurance</option>
                    <option value="MUNICIPAL_TAX">Municipal Tax / Rates</option>
                    <option value="SECURITY">Security</option>
                    <option value="CLEANING">Cleaning / Janitorial</option>
                    <option value="CAPEX">CapEx</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Expense Date</label>
                  <input type="date" className="input input-bordered input-sm w-full" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Amount *</label>
                  <input type="number" step="0.01" className="input input-bordered input-sm w-full" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Vendor / Payee</label>
                  <input className="input input-bordered input-sm w-full" value={form.vendor_name} onChange={(e) => setForm({ ...form, vendor_name: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Reference No</label>
                  <input className="input input-bordered input-sm w-full" value={form.reference_no} onChange={(e) => setForm({ ...form, reference_no: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Description *</label>
                <input className="input input-bordered input-sm w-full" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl space-y-2">
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input type="checkbox" className="checkbox checkbox-xs checkbox-primary" checked={form.recoverable_from_tenants} onChange={(e) => setForm({ ...form, recoverable_from_tenants: e.target.checked })} />
                  Recoverable from Tenants (CAM / Utility Chargeback)
                </label>
                {form.recoverable_from_tenants && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="text-xs font-semibold block mb-1">Allocation Method</label>
                      <select className="select select-bordered select-xs w-full" value={form.allocation_method} onChange={(e) => setForm({ ...form, allocation_method: e.target.value })}>
                        <option value="BY_AREA">Pro-rata by Floor Area (sq.m)</option>
                        <option value="EQUAL">Equal Split Across Active Tenants</option>
                        <option value="DIRECT_TENANT">Direct to Specific Tenant</option>
                      </select>
                    </div>
                    {form.allocation_method === "DIRECT_TENANT" && (
                      <div>
                        <label className="text-xs font-semibold block mb-1">Target Tenant</label>
                        <select className="select select-bordered select-xs w-full" value={form.target_tenant_id} onChange={(e) => setForm({ ...form, target_tenant_id: e.target.value })}>
                          <option value="">Select Tenant</option>
                          {tenants.filter((t) => !form.property_id || String(t.property_id) === String(form.property_id)).map((t) => <option key={t.id} value={t.id}>{t.tenant_name}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-ghost btn-sm">Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-primary btn-sm">{saving ? "Saving..." : "Save Expense"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
