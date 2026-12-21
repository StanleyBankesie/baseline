import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Plus, Search, ShieldCheck } from "lucide-react";
import { toast } from "react-toastify";
import { api } from "../../../api/client.js";

const fmtNum = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function SecurityDepositsPage() {
  const [loading, setLoading] = useState(true);
  const [deposits, setDeposits] = useState([]);
  const [properties, setProperties] = useState([]);
  const [tenants, setTenants] = useState([]);

  const [propertyFilter, setPropertyFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState("BALANCES"); // BALANCES | LEDGER

  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    property_id: "",
    tenant_id: "",
    space_id: "",
    txn_type: "RECEIVED",
    amount: "",
    txn_date: new Date().toISOString().slice(0, 10),
    reference_no: "",
    reason: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, pRes, tRes] = await Promise.all([
        api.get("/property-management/pm/security-deposits").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
      ]);
      setDeposits(dRes.data?.data || []);
      setProperties(pRes.data?.data || []);
      setTenants(tRes.data?.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const stats = useMemo(() => {
    let received = 0;
    let deducted = 0;
    let refunded = 0;
    deposits.forEach((d) => {
      const amt = Number(d.amount || 0);
      if (d.txn_type === "RECEIVED" || d.txn_type === "TRANSFER") received += amt;
      else if (d.txn_type === "DEDUCTION") deducted += amt;
      else if (d.txn_type === "REFUND") refunded += amt;
    });
    return {
      received,
      deducted,
      refunded,
      held: Math.max(0, received - deducted - refunded),
    };
  }, [deposits]);

  const tenantBalances = useMemo(() => {
    const map = {};
    deposits.forEach((d) => {
      const key = `${d.tenant_id}`;
      if (!map[key]) {
        map[key] = {
          tenant_id: d.tenant_id,
          tenant_name: d.tenant_name || `Tenant #${d.tenant_id}`,
          property_id: d.property_id,
          property_name: d.property_name || "—",
          received: 0,
          deducted: 0,
          refunded: 0,
        };
      }
      const amt = Number(d.amount || 0);
      if (d.txn_type === "RECEIVED" || d.txn_type === "TRANSFER") map[key].received += amt;
      else if (d.txn_type === "DEDUCTION") map[key].deducted += amt;
      else if (d.txn_type === "REFUND") map[key].refunded += amt;
    });
    const q = search.trim().toLowerCase();
    return Object.values(map)
      .map((r) => ({ ...r, balance: Math.max(0, r.received - r.deducted - r.refunded) }))
      .filter((r) => {
        if (propertyFilter !== "ALL" && String(r.property_id) !== String(propertyFilter)) return false;
        if (!q) return true;
        return r.tenant_name.toLowerCase().includes(q) || r.property_name.toLowerCase().includes(q);
      });
  }, [deposits, propertyFilter, search]);

  const filteredLedger = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deposits.filter((d) => {
      if (propertyFilter !== "ALL" && String(d.property_id) !== String(propertyFilter)) return false;
      if (typeFilter !== "ALL" && d.txn_type !== typeFilter) return false;
      if (!q) return true;
      return (
        String(d.tenant_name || "").toLowerCase().includes(q) ||
        String(d.property_name || "").toLowerCase().includes(q) ||
        String(d.reference_no || "").toLowerCase().includes(q) ||
        String(d.reason || "").toLowerCase().includes(q)
      );
    });
  }, [deposits, propertyFilter, typeFilter, search]);

  const handleRecord = async (e) => {
    e.preventDefault();
    if (!form.property_id || !form.tenant_id || !form.amount) {
      return toast.warn("Property, tenant, and amount are required");
    }
    setSaving(true);
    try {
      await api.post("/property-management/pm/security-deposits", form);
      toast.success("Deposit transaction recorded");
      setShowModal(false);
      setForm({
        property_id: "",
        tenant_id: "",
        space_id: "",
        txn_type: "RECEIVED",
        amount: "",
        txn_date: new Date().toISOString().slice(0, 10),
        reference_no: "",
        reason: "",
      });
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to record deposit transaction");
    } finally {
      setSaving(false);
    }
  };

  const openQuickAction = (row, txnType) => {
    setForm({
      property_id: String(row.property_id || ""),
      tenant_id: String(row.tenant_id || ""),
      space_id: "",
      txn_type: txnType,
      amount: String(row.balance || ""),
      txn_date: new Date().toISOString().slice(0, 10),
      reference_no: "",
      reason: txnType === "REFUND" ? "End-of-lease security deposit refund" : "Damage / arrears deduction",
    });
    setShowModal(true);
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
              <ShieldCheck className="w-6 h-6 text-indigo-600" />
              Security Deposits & Escrow Ledger
            </h1>
            <p className="text-sm text-slate-500">
              Track held tenant deposits, damage deductions, and end-of-lease refunds across your portfolio
            </p>
          </div>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="btn btn-primary btn-sm gap-1.5">
          <Plus className="w-4 h-4" /> Record Deposit Txn
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-indigo-600 uppercase">Net Held in Escrow</p>
          <p className="text-2xl font-bold mt-1">{fmtNum(stats.held)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-emerald-600 uppercase">Total Received</p>
          <p className="text-2xl font-bold mt-1">{fmtNum(stats.received)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-amber-600 uppercase">Total Deductions</p>
          <p className="text-2xl font-bold mt-1">{fmtNum(stats.deducted)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-500 uppercase">Total Refunded</p>
          <p className="text-2xl font-bold mt-1">{fmtNum(stats.refunded)}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-3 items-center flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input className="input input-bordered input-sm w-full pl-9" placeholder="Search tenant, property, reference..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="select select-bordered select-sm" value={propertyFilter} onChange={(e) => setPropertyFilter(e.target.value)}>
            <option value="ALL">All Properties</option>
            {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
          </select>
          {viewMode === "LEDGER" && (
            <select className="select select-bordered select-sm" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="ALL">All Types</option>
              <option value="RECEIVED">Received</option>
              <option value="DEDUCTION">Deduction</option>
              <option value="REFUND">Refund</option>
              <option value="TRANSFER">Transfer</option>
            </select>
          )}
        </div>
        <div className="join">
          <button type="button" onClick={() => setViewMode("BALANCES")} className={`btn btn-xs join-item ${viewMode === "BALANCES" ? "btn-primary" : "btn-outline"}`}>
            Tenant Balances
          </button>
          <button type="button" onClick={() => setViewMode("LEDGER")} className={`btn btn-xs join-item ${viewMode === "LEDGER" ? "btn-primary" : "btn-outline"}`}>
            Full Ledger
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          {viewMode === "BALANCES" ? (
            <table className="table table-sm w-full">
              <thead>
                <tr>
                  <th>Tenant</th>
                  <th>Property</th>
                  <th className="text-right">Received</th>
                  <th className="text-right">Deducted</th>
                  <th className="text-right">Refunded</th>
                  <th className="text-right">Held Balance</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={7} className="text-center py-8 text-slate-400">Loading deposit balances...</td></tr>
                ) : tenantBalances.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-8 text-slate-400">No security deposit records found.</td></tr>
                ) : (
                  tenantBalances.map((r) => (
                    <tr key={r.tenant_id}>
                      <td className="font-medium">{r.tenant_name}</td>
                      <td className="text-sm text-slate-500">{r.property_name}</td>
                      <td className="text-right text-emerald-600 font-medium">{fmtNum(r.received)}</td>
                      <td className="text-right text-amber-600">{fmtNum(r.deducted)}</td>
                      <td className="text-right text-slate-500">{fmtNum(r.refunded)}</td>
                      <td className="text-right font-bold">{fmtNum(r.balance)}</td>
                      <td className="text-right space-x-1">
                        {r.balance > 0 && (
                          <>
                            <button type="button" onClick={() => openQuickAction(r, "DEDUCTION")} className="btn btn-xs btn-outline btn-warning">Deduct</button>
                            <button type="button" onClick={() => openQuickAction(r, "REFUND")} className="btn btn-xs btn-outline btn-success">Refund</button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="table table-sm w-full">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Tenant</th>
                  <th>Property</th>
                  <th>Type</th>
                  <th className="text-right">Amount</th>
                  <th>Reference</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={7} className="text-center py-8 text-slate-400">Loading ledger...</td></tr>
                ) : filteredLedger.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-8 text-slate-400">No transactions found.</td></tr>
                ) : (
                  filteredLedger.map((d) => (
                    <tr key={d.id}>
                      <td className="text-xs">{d.txn_date ? String(d.txn_date).slice(0, 10) : "—"}</td>
                      <td className="font-medium">{d.tenant_name || "—"}</td>
                      <td className="text-xs text-slate-500">{d.property_name || "—"}</td>
                      <td>
                        <span className={`badge badge-xs ${d.txn_type === "RECEIVED" ? "badge-success" : d.txn_type === "DEDUCTION" ? "badge-warning" : "badge-info"}`}>
                          {d.txn_type}
                        </span>
                      </td>
                      <td className="text-right font-semibold">{fmtNum(d.amount)}</td>
                      <td className="font-mono text-xs">{d.reference_no || "—"}</td>
                      <td className="text-xs max-w-xs truncate">{d.reason || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <h2 className="text-lg font-bold">Record Security Deposit Transaction</h2>
            <form onSubmit={handleRecord} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Property *</label>
                  <select className="select select-bordered select-sm w-full" value={form.property_id} onChange={(e) => setForm({ ...form, property_id: e.target.value })} required>
                    <option value="">Select Property</option>
                    {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Tenant *</label>
                  <select className="select select-bordered select-sm w-full" value={form.tenant_id} onChange={(e) => setForm({ ...form, tenant_id: e.target.value })} required>
                    <option value="">Select Tenant</option>
                    {tenants.filter((t) => !form.property_id || String(t.property_id) === String(form.property_id)).map((t) => <option key={t.id} value={t.id}>{t.tenant_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Transaction Type</label>
                  <select className="select select-bordered select-sm w-full" value={form.txn_type} onChange={(e) => setForm({ ...form, txn_type: e.target.value })}>
                    <option value="RECEIVED">Received (Escrow In)</option>
                    <option value="DEDUCTION">Deduction (Damage/Arrears)</option>
                    <option value="REFUND">Refund to Tenant</option>
                    <option value="TRANSFER">Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Amount *</label>
                  <input type="number" step="0.01" className="input input-bordered input-sm w-full" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Date</label>
                  <input type="date" className="input input-bordered input-sm w-full" value={form.txn_date} onChange={(e) => setForm({ ...form, txn_date: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Reference No</label>
                  <input className="input input-bordered input-sm w-full" placeholder="Receipt / Bank Ref" value={form.reference_no} onChange={(e) => setForm({ ...form, reference_no: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Reason / Notes</label>
                <input className="input input-bordered input-sm w-full" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-ghost btn-sm">Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-primary btn-sm">{saving ? "Saving..." : "Record Transaction"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
