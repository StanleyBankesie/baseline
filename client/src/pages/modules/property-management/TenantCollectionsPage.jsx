import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowLeft, CheckCircle, Clock, Search, Wallet } from "lucide-react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";

const fmtNum = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function TenantCollectionsPage() {
  const [loading, setLoading] = useState(true);
  const [bills, setBills] = useState([]);
  const [search, setSearch] = useState("");
  const [bucketFilter, setBucketFilter] = useState("ALL");
  const [payTarget, setPayTarget] = useState(null);
  const [payForm, setPayForm] = useState({ amount: "", payment_method: "BANK_TRANSFER", reference_no: "", notes: "" });
  const [paying, setPaying] = useState(false);

  const loadBills = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get("/facilities/service-bills").catch(() => ({ data: { items: [] } }));
      setBills(Array.isArray(res.data?.items) ? res.data.items : res.data?.data || []);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBills();
    const intervalId = setInterval(() => loadBills({ silent: true }), 30000);
    const onFocus = () => loadBills({ silent: true });
    window.addEventListener("focus", onFocus);
    const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setPaying(true);
    try {
      await api.post(`/facilities/pm/bills/${payTarget.id}/record-payment`, payForm);
      toast.success("Payment recorded and allocated");
      setPayTarget(null);
      loadBills({ silent: true });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to record payment");
    } finally {
      setPaying(false);
    }
  };

  const handleApplyLateFee = async (bill) => {
    if (!window.confirm(`Apply configured late payment fee to ${bill.bill_no}?`)) return;
    try {
      const res = await api.post(`/facilities/pm/bills/${bill.id}/apply-late-fee`, {});
      toast.success(`Late fee of ${fmtNum(res.data?.late_fee_added)} applied`);
      loadBills({ silent: true });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to apply late fee");
    }
  };

  return () => {
      clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
    };
  }, [loadBills]);

  const enrichedBills = useMemo(() => {
    const now = new Date();
    return bills.map((b) => {
      const total = Number(b.total_amount || b.amount || 0);
      const paid = Number(b.paid_amount || 0);
      const balance = Math.max(0, total - paid);
      const dueRaw = b.due_date || b.bill_date || b.created_at;
      const due = dueRaw ? new Date(dueRaw) : null;
      let daysOverdue = 0;
      if (due && !Number.isNaN(due.getTime()) && balance > 0) {
        daysOverdue = Math.max(0, Math.floor((now.getTime() - due.getTime()) / 86400000));
      }
      let bucket = "PAID";
      if (balance > 0) {
        if (daysOverdue === 0) bucket = "CURRENT";
        else if (daysOverdue <= 30) bucket = "1_30";
        else if (daysOverdue <= 60) bucket = "31_60";
        else if (daysOverdue <= 90) bucket = "61_90";
        else bucket = "90_PLUS";
      }
      return {
        ...b,
        total,
        paid,
        balance,
        daysOverdue,
        bucket,
      };
    });
  }, [bills]);

  const summary = useMemo(() => {
    const totalBilled = enrichedBills.reduce((s, b) => s + b.total, 0);
    const totalCollected = enrichedBills.reduce((s, b) => s + b.paid, 0);
    const totalOutstanding = enrichedBills.reduce((s, b) => s + b.balance, 0);
    const overdueCount = enrichedBills.filter((b) => b.balance > 0 && b.daysOverdue > 0).length;
    const collectionRate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;
    return { totalBilled, totalCollected, totalOutstanding, overdueCount, collectionRate };
  }, [enrichedBills]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedBills.filter((b) => {
      if (bucketFilter === "OPEN" && b.balance <= 0) return false;
      if (bucketFilter !== "ALL" && bucketFilter !== "OPEN" && b.bucket !== bucketFilter) return false;
      if (!q) return true;
      const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setPaying(true);
    try {
      await api.post(`/facilities/pm/bills/${payTarget.id}/record-payment`, payForm);
      toast.success("Payment recorded and allocated");
      setPayTarget(null);
      loadBills({ silent: true });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to record payment");
    } finally {
      setPaying(false);
    }
  };

  const handleApplyLateFee = async (bill) => {
    if (!window.confirm(`Apply configured late payment fee to ${bill.bill_no}?`)) return;
    try {
      const res = await api.post(`/facilities/pm/bills/${bill.id}/apply-late-fee`, {});
      toast.success(`Late fee of ${fmtNum(res.data?.late_fee_added)} applied`);
      loadBills({ silent: true });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to apply late fee");
    }
  };

  return (
        String(b.bill_no || "").toLowerCase().includes(q) ||
        String(b.customer_name || b.tenant_name || b.client_name || "").toLowerCase().includes(q) ||
        String(b.property_name || "").toLowerCase().includes(q)
      );
    });
  }, [enrichedBills, search, bucketFilter]);

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setPaying(true);
    try {
      await api.post(`/facilities/pm/bills/${payTarget.id}/record-payment`, payForm);
      toast.success("Payment recorded and allocated");
      setPayTarget(null);
      loadBills({ silent: true });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to record payment");
    } finally {
      setPaying(false);
    }
  };

  const handleApplyLateFee = async (bill) => {
    if (!window.confirm(`Apply configured late payment fee to ${bill.bill_no}?`)) return;
    try {
      const res = await api.post(`/facilities/pm/bills/${bill.id}/apply-late-fee`, {});
      toast.success(`Late fee of ${fmtNum(res.data?.late_fee_added)} applied`);
      loadBills({ silent: true });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to apply late fee");
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/property-management" className="btn btn-secondary btn-sm gap-1.5" title="Back to Property Management">
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Tenant Arrears & Collections
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Aging analysis, overdue service bills, and collection performance across properties.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/property-management/servicebilling/new" className="btn btn-primary btn-sm">
            New Service Bill
          </Link>
        </div>
      </div>

      {/* Application Default Page Cards */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">
        {[
          {
            label: "Total Billed",
            val: fmtNum(summary.totalBilled),
            icon: <Wallet size={20} className="stroke-[2.5]" />,
            color: "bg-sky-600 dark:bg-sky-500 text-white",
          },
          {
            label: `Collected (${summary.collectionRate}%)`,
            val: fmtNum(summary.totalCollected),
            icon: <CheckCircle size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
          },
          {
            label: "Outstanding Arrears",
            val: fmtNum(summary.totalOutstanding),
            icon: <AlertCircle size={20} className="stroke-[2.5]" />,
            color: "bg-rose-600 text-white",
          },
          {
            label: "Overdue Bills",
            val: summary.overdueCount,
            icon: <Clock size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500 text-white",
          },
        ].map((stat, i) => (
          <div
            key={i}
            className="card p-6 min-h-[160px] flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {stat.label}
              </p>
              <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
                {stat.val}
              </p>
            </div>
            <div className={`p-3 rounded-full text-white ${stat.color} shadow-sm`}>
              {stat.icon}
            </div>
          </div>
        ))}
      </MobileMovingCarousel>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            className="input input-bordered input-sm w-full pl-9"
            placeholder="Search bill no, client/tenant, or property..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="select select-bordered select-sm"
          value={bucketFilter}
          onChange={(e) => setBucketFilter(e.target.value)}
        >
          <option value="ALL">All Bills</option>
          <option value="OPEN">All Unpaid</option>
          <option value="CURRENT">Current (Not Overdue)</option>
          <option value="1_30">1–30 Days Overdue</option>
          <option value="31_60">31–60 Days Overdue</option>
          <option value="61_90">61–90 Days Overdue</option>
          <option value="90_PLUS">90+ Days Overdue</option>
          <option value="PAID">Fully Paid</option>
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table table-sm w-full">
            <thead>
              <tr>
                <th>Bill No</th>
                <th>Client / Tenant</th>
                <th>Property</th>
                <th>Due Date</th>
                <th>Aging</th>
                <th className="text-right">Total</th>
                <th className="text-right">Paid</th>
                <th className="text-right">Balance</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-slate-500">
                    {loading ? "Loading service bills..." : "No matching bills found."}
                  </td>
                </tr>
              ) : (
                filtered.map((b) => (
                  <tr key={b.id}>
                    <td className="font-mono text-xs font-semibold">{b.bill_no || `#${b.id}`}</td>
                    <td className="font-medium text-slate-900 dark:text-white">
                      {b.customer_name || b.tenant_name || b.client_name || "—"}
                    </td>
                    <td className="text-xs text-slate-500">{b.property_name || "—"}</td>
                    <td className="text-xs font-mono">
                      {b.due_date ? String(b.due_date).slice(0, 10) : b.bill_date ? String(b.bill_date).slice(0, 10) : "—"}
                    </td>
                    <td>
                      {b.balance <= 0 ? (
                        <span className="badge badge-success badge-xs">Paid</span>
                      ) : b.daysOverdue === 0 ? (
                        <span className="badge badge-info badge-xs">Current</span>
                      ) : (
                        <span className="badge badge-error badge-xs">{b.daysOverdue}d overdue</span>
                      )}
                    </td>
                    <td className="text-right font-mono">{fmtNum(b.total)}</td>
                    <td className="text-right font-mono text-emerald-600">{fmtNum(b.paid)}</td>
                    <td className="text-right font-mono font-semibold text-rose-600">{fmtNum(b.balance)}</td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {b.balance > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setPayTarget(b);
                                setPayForm({ amount: String(b.balance), payment_method: "BANK_TRANSFER", reference_no: "", notes: "" });
                              }}
                              className="btn btn-xs btn-primary"
                            >
                              Collect
                            </button>
                            {b.daysOverdue > 0 && (
                              <button
                                type="button"
                                onClick={() => handleApplyLateFee(b)}
                                className="btn btn-xs btn-warning"
                                title="Apply Late Payment Fee"
                              >
                                +Late Fee
                              </button>
                            )}
                          </>
                        )}
                        <Link to={`/property-management/servicebilling/${b.id}`} className="btn btn-xs btn-outline">
                          Open
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {payTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-700 p-6 space-y-4">
            <h3 className="text-base font-bold">Record Rent / Service Payment — {payTarget.bill_no}</h3>
            <form onSubmit={handleRecordPayment} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Amount (Balance: {fmtNum(payTarget.balance)}) *</label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  className="input input-bordered input-sm w-full"
                  value={payForm.amount}
                  onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Payment Method</label>
                <select
                  className="select select-bordered select-sm w-full"
                  value={payForm.payment_method}
                  onChange={(e) => setPayForm((f) => ({ ...f, payment_method: e.target.value }))}
                >
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="MOBILE_MONEY">Mobile Money</option>
                  <option value="CASH">Cash</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="CARD">Card</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Reference No</label>
                <input
                  className="input input-bordered input-sm w-full"
                  value={payForm.reference_no}
                  onChange={(e) => setPayForm((f) => ({ ...f, reference_no: e.target.value }))}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayTarget(null)} className="btn btn-ghost btn-sm">Cancel</button>
                <button type="submit" disabled={paying} className="btn btn-primary btn-sm">
                  {paying ? "Recording..." : "Save Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
