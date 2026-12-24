import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { api } from "api/client";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";
import {
  ArrowLeft,
  BarChart2,
  FileText,
  Clock,
  Receipt,
  AlertTriangle,
} from "lucide-react";

const REPORT_TYPES = [
  { key: "register", label: "Register" },
  { key: "awaiting-so", label: "Awaiting SO" },
  { key: "awaiting-invoice", label: "Awaiting Invoice" },
  { key: "ageing", label: "Ageing" },
  { key: "reversed", label: "Reversed" },
];

const fmtMoney = (n) =>
  `GH₵${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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
      toast.error("Failed to load Sales Issue Control Report");
    } finally {
      setLoading(false);
    }
  };

  const loadReport = async (type) => {
    try {
      const res = await api.get("/sales/issue-notes/reports", {
        params: { type },
      });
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

  const kpiCards = [
    {
      label: "Posted SINs",
      val: s.total_posted_sins || 0,
      sub: fmtMoney(s.total_expected_value),
      icon: <FileText size={20} className="stroke-[2.5]" />,
      color: "bg-brand-900 dark:bg-brand-700 text-white",
    },
    {
      label: "Awaiting SO",
      val: fmtMoney(s.value_awaiting_so),
      sub: `${s.partially_converted_count || 0} partial`,
      icon: <Clock size={20} className="stroke-[2.5]" />,
      color: "bg-amber-500 text-white",
    },
    {
      label: "Awaiting Invoice",
      val: fmtMoney(s.value_awaiting_invoice),
      sub: `${s.partially_invoiced_count || 0} partial`,
      icon: <Receipt size={20} className="stroke-[2.5]" />,
      color: "bg-sky-600 dark:bg-sky-500 text-white",
    },
    {
      label: "Overdue (>3d)",
      val: s.overdue_count || 0,
      sub: "Exceeding 3 days",
      icon: <AlertTriangle size={20} className="stroke-[2.5]" />,
      color: "bg-rose-600 text-white",
    },
  ];

  return (
    <div className="w-full">
      <div className="card p-6 space-y-5">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => window.history.back()}
              className="btn btn-secondary inline-flex items-center gap-1.5"
            >
              <ArrowLeft size={16} /> Back
            </button>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <BarChart2
                  size={24}
                  className="text-brand-900 dark:text-brand-400"
                />
                Sales Issue Control Report
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Reconciliation status for Sales Issue Notes awaiting Sales Orders or Invoices
              </p>
            </div>
          </div>
          <Link
            to="/sales/pending-documentation"
            className="btn btn-primary btn-sm"
          >
            Pending Documentation
          </Link>
        </div>

        {/* Application-Approved Page KPI Cards */}
        <MobileMovingCarousel
          data-page-carousel
          gridColsClass="md:grid-cols-4"
          gapClass="gap-4"
        >
          {kpiCards.map((stat, i) => (
            <div
              key={i}
              className="card p-5 flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  {stat.label}
                </p>
                <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1 truncate">
                  {stat.val}
                </p>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {stat.sub}
                </p>
              </div>
              <div
                className={`p-3 rounded-full text-white ${stat.color} shadow-sm shrink-0`}
              >
                {stat.icon}
              </div>
            </div>
          ))}
        </MobileMovingCarousel>

        {/* Report Tabs & Table */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <FileText size={16} /> SIN Reconciliation Report
            </h2>
            <div className="inline-flex flex-wrap rounded-xl bg-slate-100 dark:bg-slate-800 p-1 gap-1 text-xs">
              {REPORT_TYPES.map((rt) => (
                <button
                  key={rt.key}
                  type="button"
                  onClick={() => setReportType(rt.key)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                    reportType === rt.key
                      ? "bg-[#0E3646] text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {rt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="table table-zebra w-full text-xs">
              <thead>
                <tr>
                  <th>SIN #</th>
                  <th>Issue Date</th>
                  <th>Customer</th>
                  <th>Warehouse</th>
                  <th className="text-right">Issued</th>
                  <th className="text-right">To SO</th>
                  <th className="text-right">Invoiced</th>
                  <th className="text-right">Days</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading && reportItems.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-8 text-slate-400">
                      Loading...
                    </td>
                  </tr>
                ) : reportItems.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-8 text-slate-400">
                      No records in this report.
                    </td>
                  </tr>
                ) : (
                  reportItems.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link
                          to={`/sales/issue-notes/${r.id}`}
                          className="text-brand-900 dark:text-sky-400 font-mono font-semibold hover:underline"
                        >
                          {r.sin_no}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap">
                        {String(r.issue_date || "").slice(0, 10)}
                      </td>
                      <td>{r.customer_name || "-"}</td>
                      <td>{r.warehouse_name || "-"}</td>
                      <td className="text-right font-mono">
                        {Number(r.total_qty_issued || 0)}
                      </td>
                      <td className="text-right font-mono">
                        {Number(r.total_qty_converted_so || 0)}
                      </td>
                      <td className="text-right font-mono">
                        {Number(r.total_qty_invoiced || 0)}
                      </td>
                      <td className="text-right font-mono">
                        {r.days_outstanding || 0}d
                      </td>
                      <td>
                        <span className="badge badge-sm badge-info">
                          {String(r.derived_status || r.status).replace(/_/g, " ")}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
