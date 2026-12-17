import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import tenantApi from "../api/client.js";
import { toast } from "react-toastify";
import { Receipt, Wallet, ArrowLeft, Clock, CheckCircle2 } from "lucide-react";

const fmt = (n) => Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function BillDetailPage() {
  const { billId } = useParams();
  const navigate = useNavigate();
  const [bill, setBill] = useState(null);
  const [loading, setLoading] = useState(true);
  const token = localStorage.getItem("tenant_portal_token");

  useEffect(() => {
    tenantApi
      .getBill(billId, token)
      .then((res) => {
        const data = res.data || {};
        setBill(data.bill ? { ...data.bill, items: data.items || [] } : data);
      })
      .catch(() => toast.error("Failed to load bill"))
      .finally(() => setLoading(false));
  }, [billId, token]);

  const handlePay = () => {
    navigate(`/bills/${billId}/pay`);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">Loading bill...</p>
      </div>
    );
  }

  if (!bill) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">Bill not found.</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-2">
        <ArrowLeft size={18} className="text-slate-400 hover:text-slate-600 cursor-pointer" onClick={() => navigate("/bills")} />
        <Link to="/bills" className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
          Back to Bills
        </Link>
      </div>

      <div className="card p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {bill.bill_no || `#${bill.id}`}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {bill.bill_category || "Rent"} Bill • {bill.billing_period || ""}
            </p>
          </div>
          <span
            className={`badge ${
              bill.payment_status === "PAID" ? "badge-success" : "badge-error"
            }`}
          >
            {bill.payment_status || "UNPAID"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <p className="text-xs font-semibold text-slate-500 uppercase">Total Amount</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">₵{fmt(bill.total_amount)}</p>
          </div>
          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <p className="text-xs font-semibold text-slate-500 uppercase">Amount Paid</p>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              ₵{fmt(bill.paid_amount)}
            </p>
          </div>
          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <p className="text-xs font-semibold text-slate-500 uppercase">Balance Due</p>
            <p className="text-2xl font-bold text-rose-600 dark:text-rose-400">
              ₵{fmt(bill.balance_due)}
            </p>
          </div>
          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <p className="text-xs font-semibold text-slate-500 uppercase">Due Date</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">
              {bill.due_date ? String(bill.due_date).slice(0, 10) : "—"}
            </p>
          </div>
        </div>

        {bill.items?.length > 0 && (
          <div className="mb-6 border-t border-slate-200 pt-5 dark:border-slate-800">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Services billed</h3>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {bill.items.map((item, index) => (
                <li key={`${item.item_seq || index}-${item.description}`} className="flex items-start justify-between gap-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{item.description}</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {fmt(item.quantity)} {item.uom || "service"} × ₵{fmt(item.unit_price)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                    ₵{fmt(item.total_amount)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}

        {bill.notes && (
          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <p className="text-xs font-semibold text-slate-500 uppercase mb-1">Notes</p>
            <p className="text-sm text-slate-700 dark:text-slate-300">{bill.notes}</p>
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          {Number(bill.balance_due || 0) > 0 ? (
            <button
              onClick={handlePay}
              className="btn-primary w-full"
            >
              <Wallet size={20} className="mr-2" /> Pay Now with Paystack
            </button>
          ) : (
            <button disabled className="btn-primary w-full opacity-60">
              <CheckCircle2 size={20} className="mr-2" /> Fully Paid
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
