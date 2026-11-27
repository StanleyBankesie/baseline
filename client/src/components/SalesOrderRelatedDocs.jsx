import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client.js";
import { useSalesProcessFlow, SALES_FLOW_LABELS } from "../hooks/useSalesProcessFlow.js";
import { FileText, Truck, Receipt, PackageCheck } from "lucide-react";

export default function SalesOrderRelatedDocs({ orderId }) {
  const { salesFlow } = useSalesProcessFlow();
  const [recon, setRecon] = useState(null);

  useEffect(() => {
    if (!orderId) return;
    let cancelled = false;
    api
      .get(`/sales/orders/${orderId}/reconciliation`)
      .then((res) => {
        if (!cancelled) setRecon(res.data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  if (!orderId || !recon) return null;

  const { order, lines = [], related_documents = {} } = recon;
  const sins = related_documents.sales_issue_notes || [];
  const deliveries = related_documents.deliveries || [];
  const invoices = related_documents.invoices || [];
  const hasOutstandingDelivery = lines.some((l) => Number(l.outstanding_to_deliver) > 0);
  const hasOutstandingInvoice = lines.some((l) => Number(l.outstanding_to_invoice) > 0);

  return (
    <div className="mt-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-5 space-y-4 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Related Documents & Quantity Reconciliation
          </h3>
          <p className="text-xs text-slate-500">
            Active Process: {SALES_FLOW_LABELS[salesFlow] || salesFlow}
            {Number(order?.pre_issued_from_sin) === 1 && " • Pre-Issued via SIN (No duplicate stock deduction)"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasOutstandingDelivery && Number(order?.pre_issued_from_sin) !== 1 && (
            <Link
              to={`/sales/delivery/new?sales_order_id=${orderId}`}
              className="btn btn-xs btn-warning inline-flex items-center gap-1"
            >
              <Truck className="w-3.5 h-3.5" /> Create Delivery
            </Link>
          )}
          {hasOutstandingInvoice && (
            <Link
              to={`/sales/invoices/new?sales_order_id=${orderId}`}
              className="btn btn-xs btn-primary inline-flex items-center gap-1"
            >
              <Receipt className="w-3.5 h-3.5" /> Create Invoice
            </Link>
          )}
        </div>
      </div>

      {/* Linked Documents */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1">
            <PackageCheck className="w-3.5 h-3.5" /> Sales Issue Notes ({sins.length})
          </div>
          {sins.length === 0 ? (
            <span className="text-slate-400">None</span>
          ) : (
            sins.map((s) => (
              <div key={s.id}>
                <Link to={`/sales/issue-notes/${s.id}`} className="text-blue-600 hover:underline font-mono">
                  {s.sin_no}
                </Link>{" "}
                <span className="text-slate-400">({s.status})</span>
              </div>
            ))
          )}
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1">
            <Truck className="w-3.5 h-3.5" /> Deliveries ({deliveries.length})
          </div>
          {deliveries.length === 0 ? (
            <span className="text-slate-400">None</span>
          ) : (
            deliveries.map((d) => (
              <div key={d.id}>
                <Link to={`/sales/delivery/${d.id}?mode=view`} className="text-blue-600 hover:underline font-mono">
                  {d.delivery_no}
                </Link>{" "}
                <span className="text-slate-400">
                  ({d.status}{Number(d.pre_issued_from_sin) === 1 ? ", Pre-Issued" : ""})
                </span>
              </div>
            ))
          )}
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1">
            <FileText className="w-3.5 h-3.5" /> Invoices ({invoices.length})
          </div>
          {invoices.length === 0 ? (
            <span className="text-slate-400">None</span>
          ) : (
            invoices.map((i) => (
              <div key={i.id}>
                <Link to={`/sales/invoices/${i.id}?mode=view`} className="text-emerald-600 hover:underline font-mono">
                  {i.invoice_no}
                </Link>{" "}
                <span className="text-slate-400">({i.status})</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Quantity Reconciliation Table */}
      {lines.length > 0 && (
        <div className="overflow-x-auto border rounded-lg border-slate-200 dark:border-slate-700">
          <table className="table table-compact w-full text-xs">
            <thead>
              <tr>
                <th>Item</th>
                <th className="text-right">Ordered</th>
                <th className="text-right">SIN Issued</th>
                <th className="text-right">Delivered</th>
                <th className="text-right">Invoiced</th>
                <th className="text-right">Outst. Delivery</th>
                <th className="text-right">Outst. Invoice</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.order_line_id}>
                  <td>{l.item_code} - {l.item_name}</td>
                  <td className="text-right font-mono">{l.ordered_qty}</td>
                  <td className="text-right font-mono">{l.sin_issued_qty}</td>
                  <td className="text-right font-mono">{l.delivered_qty}</td>
                  <td className="text-right font-mono">{l.invoiced_qty}</td>
                  <td className="text-right font-mono font-semibold text-amber-600">{l.outstanding_to_deliver}</td>
                  <td className="text-right font-mono font-semibold text-blue-600">{l.outstanding_to_invoice}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
