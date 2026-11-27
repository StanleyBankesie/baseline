import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { api } from "api/client";
import { ArrowLeft, BarChart2, AlertCircle, FileText, DollarSign } from "lucide-react";

const REPORT_TYPES = [
  { key: "register", label: "Sales Issue Notes Register" },
  { key: "awaiting-so", label: "Awaiting Sales Orders" },
  { key: "awaiting-invoice", label: "Awaiting Invoices" },
  { key: "ageing", label: "Outstanding SIN Ageing" },
  { key: "reversed", label: "Reversed Sales Issue Notes" },
];

export default function SalesIssueDashboardPage() {
  const [data, setData] = useState(null);
  const [reportType, setReportType] = useState("register");
  const [reportItems, setReportItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const res = await api.get("/sales/issue-notes/dashboard");
      setData(res.data);
    } catch {
      toast.error("Failed to load SIN Control Dashboard");
    } finally {
      setLoading(false);
    }
  };

  const loadReport = async (type) => {
    try {
      const res = await api.get("/sales/issue-notes/reports", { params: { type } });
      setReportItems(res.data?.items || []);
    } catch {}
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  useEffect(() => {
    loadReport(reportType);
  }, [reportType]);

  const s = data?.summary || {};

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/sales/issue-notes" className="btn btn-secondary btn-sm gap-1.5">
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BarChart2 className="w-6 h-6 text-[#0e3646] dark:text-emerald-400" />
              Sales Issue Control Dashboard & Reports
            </h1>
            <p className="text-sm text-slate-500">
              Real-time reconciliation metrics for goods issued before formal Sales Orders.
            </p>
          </div>
        </div>
        <Link to="/sales/pending-documentation" className="btn btn-primary btn-sm">
          View Pending Documentation
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <div className="text-xs text-gray-500">Posted Customer SINs</div>
          <div className="text-2xl font-bold mt-1">{s.total_posted_sins || 0}</div>
          <div className="text-xs text-gray-400 mt-1">
            Expected Value: GH₵{Number(s.total_expected_value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <div className="text-xs text-gray-500">Value Awaiting SO Conversion</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">
            GH₵{Number(s.value_awaiting_so || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <div className="text-xs text-gray-400 mt-1">Partially Converted: {s.partially_converted_count || 0}</div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <div className="text-xs text-gray-500">Value Awaiting Invoicing</div>
          <div className="text-2xl font-bold text-blue-600 mt-1">
            GH₵{Number(s.value_awaiting_invoice || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <div className="text-xs text-gray-400 mt-1">Partially Invoiced: {s.partially_invoiced_count || 0}</div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <div className="text-xs text-gray-500">Overdue SINs</div>
          <div className="text-2xl font-bold text-red-600 mt-1">{s.overdue_count || 0}</div>
          <div className="text-xs text-gray-400 mt-1">Exceeding 3 days outstanding</div>
        </div>
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { title: "By Warehouse", rows: data?.by_warehouse || [] },
          { title: "By Warehouse Officer", rows: data?.by_officer || [] },
          { title: "By Authorizing Manager", rows: data?.by_manager || [] },
        ].map((grp) => (
          <div key={grp.title} className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
            <h3 className="text-sm font-bold mb-3">{grp.title}</h3>
            {grp.rows.length === 0 ? (
              <p className="text-xs text-gray-400">No data yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {grp.rows.map((r) => (
                  <div key={r.name} className="flex justify-between">
                    <span>{r.name} ({r.count})</span>
                    <span className="font-mono font-semibold">GH₵{Number(r.value || 0).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Reports Section */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <FileText className="w-4 h-4" /> SIN Audit & Reconciliation Reports
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {REPORT_TYPES.map((rt) => (
              <button
                key={rt.key}
                type="button"
                onClick={() => setReportType(rt.key)}
                className={`btn btn-xs ${reportType === rt.key ? "btn-primary" : "btn-outline"}`}
              >
                {rt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="table table-compact w-full text-xs">
            <thead>
              <tr>
                <th>SIN #</th>
                <th>Issue Date</th>
                <th>Customer</th>
                <th>Warehouse</th>
                <th className="text-right">Qty Issued</th>
                <th className="text-right">Converted SO</th>
                <th className="text-right">Invoiced</th>
                <th className="text-right">Days</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {reportItems.length === 0 ? (
                <tr>
                  <td colSpan="9" className="text-center py-6 text-gray-400">No records in this report.</td>
                </tr>
              ) : (
                reportItems.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link to={`/sales/issue-notes/${r.id}`} className="text-blue-600 font-mono font-semibold hover:underline">
                        {r.sin_no}
                      </Link>
                    </td>
                    <td>{String(r.issue_date || "").slice(0, 10)}</td>
                    <td>{r.customer_name || "-"}</td>
                    <td>{r.warehouse_name || "-"}</td>
                    <td className="text-right font-mono">{Number(r.total_qty_issued || 0)}</td>
                    <td className="text-right font-mono">{Number(r.total_qty_converted_so || 0)}</td>
                    <td className="text-right font-mono">{Number(r.total_qty_invoiced || 0)}</td>
                    <td className="text-right font-mono">{r.days_outstanding || 0}d</td>
                    <td>{String(r.derived_status || r.status).replace(/_/g, " ")}</td>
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
