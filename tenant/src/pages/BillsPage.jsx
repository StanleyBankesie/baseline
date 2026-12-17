import React, { useEffect, useState } from "react";
import tenantApi from "../api/client.js";
import { toast } from "react-toastify";
import { Receipt, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

const fmt = (n) => Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function BillsPage() {
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const token = localStorage.getItem("tenant_portal_token");

  useEffect(() => {
    tenantApi
      .listBills(token)
      .then((res) => {
        setBills(Array.isArray(res.data.bills) ? res.data.bills : res.data || []);
      })
      .catch(() => toast.error("Failed to load bills"))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">Loading bills...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Receipt size={22} /> My Bills
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            View and pay your rent and service bills
          </p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr>
                <th className="text-left text-xs font-semibold text-slate-500 uppercase">Bill No</th>
                <th className="text-left text-xs font-semibold text-slate-500 uppercase">Category</th>
                <th className="text-left text-xs font-semibold text-slate-500 uppercase">Billing Period</th>
                <th className="text-right text-xs font-semibold text-slate-500 uppercase">Due Date</th>
                <th className="text-right text-xs font-semibold text-slate-500 uppercase">Total</th>
                <th className="text-right text-xs font-semibold text-slate-500 uppercase">Paid</th>
                <th className="text-right text-xs font-semibold text-slate-500 uppercase">Balance</th>
                <th className="text-center text-xs font-semibold text-slate-500 uppercase">Status</th>
                <th className="text-right text-xs font-semibold text-slate-500 uppercase">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {bills.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-500">
                    No bills found.
                  </td>
                </tr>
              ) : (
                bills.map((bill) => (
                  <tr key={bill.id}>
                    <td className="text-xs font-mono font-semibold">{bill.bill_no || `#${bill.id}`}</td>
                    <td className="text-xs text-slate-600 dark:text-slate-400 capitalize">
                      {bill.bill_category || "Rent"}
                    </td>
                    <td className="text-xs text-slate-600 dark:text-slate-400">
                      {bill.billing_period || "—"}
                    </td>
                    <td className="text-right text-xs font-mono">
                      {bill.due_date ? String(bill.due_date).slice(0, 10) : "—"}
                    </td>
                    <td className="text-right text-xs font-mono">₵{fmt(bill.total_amount)}</td>
                    <td className="text-right text-xs font-mono text-emerald-600">
                      ₵{fmt(bill.paid_amount)}
                    </td>
                    <td className="text-right text-xs font-mono font-semibold text-rose-600">
                      ₵{fmt(bill.balance_due)}
                    </td>
                    <td className="text-center">
                      <span
                        className={`badge ${
                          bill.payment_status === "PAID"
                            ? "badge-success"
                            : bill.payment_status === "PARTIALLY_PAID"
                              ? "badge-info"
                              : "badge-error"
                        }`}
                      >
                        {bill.payment_status || "UNPAID"}
                      </span>
                    </td>
                    <td className="text-right">
                      <Link
                        to={`/bills/${bill.id}`}
                        className="btn-primary btn-sm"
                      >
                        Pay Bill
                      </Link>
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
