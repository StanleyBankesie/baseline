import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import tenantApi from "../api/client.js";
import { toast } from "react-toastify";
import { Receipt, Wallet, Clock, AlertCircle, CheckCircle2 } from "lucide-react";

const fmt = (n) => Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function DashboardPage() {
  const [stats, setStats] = useState({
    total_bills: 0,
    total_billed: 0,
    total_paid: 0,
    total_outstanding: 0,
    overdue_count: 0,
  });
  const [recentBills, setRecentBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const token = localStorage.getItem("tenant_portal_token");

  useEffect(() => {
    const load = async () => {
      try {
        const [dashRes, billsRes] = await Promise.all([
          tenantApi.dashboard(token),
          tenantApi.listBills(token),
        ]);
        setStats(dashRes.data.stats || dashRes.data);
        setRecentBills(Array.isArray(billsRes.data.bills) ? billsRes.data.bills : billsRes.data || []);
      } catch (err) {
        toast.error("Failed to load dashboard");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [token]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-2">
          <div className="w-8 h-8 border-2 border-brand-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sm text-slate-500">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Dashboard</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Manage your rent bills and payments.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-6">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Total Bills</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{stats.total_bills}</p>
        </div>
        <div className="card p-6">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Total Billed</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">₵{fmt(stats.total_billed)}</p>
        </div>
        <div className="card p-6">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Total Paid</p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">₵{fmt(stats.total_paid)}</p>
        </div>
        <div className="card p-6">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Outstanding Balance</p>
          <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">₵{fmt(stats.total_outstanding)}</p>
        </div>
      </div>

      <div className="card">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Receipt size={20} /> Recent Bills
          </h2>
          <Link
            to="/bills"
            className="text-sm text-brand-600 dark:text-brand-400 hover:underline font-medium"
          >
            View all bills
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr>
                <th className="text-left text-xs font-semibold text-slate-500 uppercase">Bill No</th>
                <th className="text-left text-xs font-semibold text-slate-500 uppercase">Category</th>
                <th className="text-right text-xs font-semibold text-slate-500 uppercase">Amount</th>
                <th className="text-right text-xs font-semibold text-slate-500 uppercase">Balance</th>
                <th className="text-center text-xs font-semibold text-slate-500 uppercase">Status</th>
                <th className="text-right text-xs font-semibold text-slate-500 uppercase">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {recentBills.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-500">
                    No bills found.
                  </td>
                </tr>
              ) : (
                recentBills.slice(0, 5).map((bill) => (
                  <tr key={bill.id}>
                    <td className="text-xs font-mono font-semibold">{bill.bill_no || `#${bill.id}`}</td>
                    <td className="text-xs text-slate-600 dark:text-slate-400 capitalize">
                      {bill.bill_category || "Rent"}
                    </td>
                    <td className="text-right text-xs font-mono">₵{fmt(bill.total_amount)}</td>
                    <td className="text-right text-xs font-mono font-semibold text-rose-600">
                      ₵{fmt(bill.balance_due)}
                    </td>
                    <td className="text-center">
                      <span
                        className={`badge ${bill.payment_status === "PAID" ? "badge-success" : "badge-error"}`}
                      >
                        {bill.payment_status || "UNPAID"}
                      </span>
                    </td>
                    <td className="text-right">
                      <a
                        href={`/bills/${bill.id}`}
                        className="text-sm text-brand-600 dark:text-brand-400 hover:underline"
                      >
                        Pay
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
