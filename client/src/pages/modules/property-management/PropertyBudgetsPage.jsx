import React, { useState, useEffect, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowLeft, BarChart2, Plus, ExternalLink, X } from "lucide-react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";

export default function PropertyBudgetsPage() {
  const navigate = useNavigate();
  const [budgets, setBudgets] = useState([]);
  const [properties, setProperties] = useState([]);
  const [fiscalYears, setFiscalYears] = useState([]);
  const [costCenters, setCostCenters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    property_id: "",
    fiscal_year_id: "",
    cost_center_id: "",
    budget_name: "",
    budget_type: "OPEX",
    total_budget: "",
    start_date: "",
    end_date: "",
    description: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, pRes, fyRes, ccRes] = await Promise.all([
        api.get("/property-management/pm/budgets").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
        api.get("/finance/fiscal-years").catch(() => ({ data: { items: [] } })),
        api.get("/finance/cost-centers").catch(() => ({ data: { items: [] } })),
      ]);
      setBudgets(bRes.data?.data || []);
      setProperties(pRes.data?.data || []);
      setFiscalYears(fyRes.data?.items || fyRes.data?.data || []);
      setCostCenters(ccRes.data?.items || ccRes.data?.data || []);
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
      await api.post("/property-management/pm/budgets", form);
      toast.success("Property budget created in Finance Budget Ledger");
      setShowModal(false);
      setForm({ property_id: "", fiscal_year_id: "", cost_center_id: "", budget_name: "", budget_type: "OPEX", total_budget: "", start_date: "", end_date: "", description: "" });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to create property budget");
    }
  };

  const totalBudget = budgets.reduce((s, b) => s + Number(b.allocated_total || 0), 0);
  const totalActual = budgets.reduce((s, b) => s + Number(b.actual_spent || 0), 0);
  const totalVariance = totalBudget - totalActual;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate("/property-management")} className="btn btn-secondary btn-sm">
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart2 className="w-6 h-6 text-emerald-600" /> Property OpEx / CapEx Budgets &amp; Variance
            </h1>
            <p className="text-xs text-slate-500">Aligned directly with Finance General Ledger budgets (`fin_budgets`) and cost centers.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Link to="/finance/reports/budget-vs-actual" className="btn btn-outline btn-sm gap-1">
            <ExternalLink size={14} /> Finance Budget vs Actual
          </Link>
          <button type="button" onClick={() => setShowModal(true)} className="btn btn-primary btn-sm gap-1">
            <Plus size={14} /> New Property Budget
          </button>
        </div>
      </div>

      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-3" gapClass="gap-4">
        {[
          { label: "Total Allocated Budget", val: totalBudget.toLocaleString() },
          { label: "Actual Property Spend", val: totalActual.toLocaleString() },
          { label: "Remaining Variance", val: totalVariance.toLocaleString() },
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
              <th>Budget Code</th>
              <th>Budget Name</th>
              <th>Property</th>
              <th>Type</th>
              <th>Fiscal Year</th>
              <th>Cost Center</th>
              <th className="text-right">Allocated</th>
              <th className="text-right">Actual</th>
              <th className="text-right">Variance</th>
              <th className="text-right">Util %</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={10} className="text-center py-8 text-slate-400">Loading...</td></tr>
            ) : budgets.length === 0 ? (
              <tr><td colSpan={10} className="text-center py-8 text-slate-400">No property budgets configured yet.</td></tr>
            ) : (
              budgets.map((b) => (
                <tr key={b.id}>
                  <td className="font-mono font-bold">{b.budget_code}</td>
                  <td className="font-semibold">{b.budget_name}</td>
                  <td>{b.property_name || `Property #${b.property_id}`}</td>
                  <td><span className="badge badge-xs">{b.budget_type}</span></td>
                  <td>{b.fiscal_year_code || b.fiscal_year_id}</td>
                  <td>{b.cost_center_name || "—"}</td>
                  <td className="text-right font-mono">{Number(b.allocated_total || 0).toLocaleString()}</td>
                  <td className="text-right font-mono text-amber-600">{Number(b.actual_spent || 0).toLocaleString()}</td>
                  <td className={`text-right font-mono font-bold ${Number(b.variance) < 0 ? "text-rose-600" : "text-emerald-600"}`}>
                    {Number(b.variance || 0).toLocaleString()}
                  </td>
                  <td className="text-right font-mono">{b.utilization_pct}%</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 space-y-3 border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">Create Property Budget (Finance-Linked)</h3>
              <button type="button" onClick={() => setShowModal(false)}><X size={18} /></button>
            </div>
            <select required className="input w-full text-xs" value={form.property_id} onChange={(e) => setForm((f) => ({ ...f, property_id: e.target.value }))}>
              <option value="">-- Select Property * --</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <select required className="input w-full text-xs" value={form.fiscal_year_id} onChange={(e) => setForm((f) => ({ ...f, fiscal_year_id: e.target.value }))}>
                <option value="">-- Fiscal Year * --</option>
                {fiscalYears.map((fy) => <option key={fy.id} value={fy.id}>{fy.code || fy.name}</option>)}
              </select>
              <select className="input w-full text-xs" value={form.cost_center_id} onChange={(e) => setForm((f) => ({ ...f, cost_center_id: e.target.value }))}>
                <option value="">-- Cost Center (Optional) --</option>
                {costCenters.map((cc) => <option key={cc.id} value={cc.id}>{cc.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input required placeholder="Budget Name *" className="input w-full text-xs" value={form.budget_name} onChange={(e) => setForm((f) => ({ ...f, budget_name: e.target.value }))} />
              <select className="input w-full text-xs" value={form.budget_type} onChange={(e) => setForm((f) => ({ ...f, budget_type: e.target.value }))}>
                <option value="OPEX">OpEx (Operating)</option>
                <option value="CAPEX">CapEx (Capital)</option>
              </select>
            </div>
            <input type="number" step="0.01" required placeholder="Total Allocated Amount *" className="input w-full text-xs" value={form.total_budget} onChange={(e) => setForm((f) => ({ ...f, total_budget: e.target.value }))} />
            <div className="grid grid-cols-2 gap-3">
              <input type="date" className="input w-full text-xs" value={form.start_date} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} />
              <input type="date" className="input w-full text-xs" value={form.end_date} onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary btn-sm">Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm">Save Budget</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
