/**
 * @fileoverview MonthlySalesTrendReportPage component.
 * Provides functionality for MonthlySalesTrendReportPage.
 */

import React, { useEffect, useState } from "react";
import { ArrowLeft, FileBarChart2 } from "lucide-react";
import useSort from "@/hooks/useSort.js";
import SortableHeader from "@/components/SortableHeader.jsx";
import { Link } from "react-router-dom";
import { api } from "api/client";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function MonthlySalesTrendReportPage() {
  const [pollingCounter, setPollingCounter] = React.useState(0);
  React.useEffect(() => {
    const __pollId = setInterval(() => setPollingCounter(c => c + 1), 15000);
    return () => clearInterval(__pollId);
  }, [pollingCounter]);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");

  async function run() {
    try {
      setLoading(true);
      setError("");
      const res = await api.get("/sales/reports/monthly-sales-trend", {
        params: { from: from || null, to: to || null },
      });
      setItems(Array.isArray(res?.data?.items) ? res.data.items : []);
    } catch (e) {
      setError(e?.response?.data?.message || "Failed to load report");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    run();
  }, [from, to, pollingCounter]);

  function growthPercent(cur, prev) {
    if (!prev) return 0;
    return Math.round(((cur - prev) * 100) / prev);
  }

  const rows = items
    .map((r) => ({
      month_start: r.month_start,
      total_invoices: Number(r.total_invoices || 0),
      total_revenue: Number(r.total_revenue || 0),
      total_discounts: Number(r.total_discounts || 0),
    }))
    .sort((a, b) => new Date(a.month_start) - new Date(b.month_start))
    .map((r, idx, arr) => {
      const prev = idx > 0 ? arr[idx - 1] : null;
      const g = prev ? growthPercent(r.total_revenue, prev.total_revenue) : 0;
      return { ...r, growth_percent: g };
    });


  const { sorted: sorted_items, sortKey, sortDir, toggle } = useSort(items, "id", "desc");

  return (
    <div className="space-y-4">
      {/* Canonical Report Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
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
              <FileBarChart2 size={24} className="text-brand-900 dark:text-brand-400" />
              Monthly Sales Trend
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              Executive overview of monthly performance
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          </div>
      </div>

      <div className="card">
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div>
              <label className="label">From</label>
              <AntDateTimeInput className="input w-full" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label className="label">To</label>
              <AntDateTimeInput className="input w-full" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
          {error ? <div className="text-red-600 text-sm mb-3">{error}</div> : null}
          <div className="overflow-x-auto">
            <table className="table w-full">
              <thead>
                <tr>
                  <SortableHeader label="Month" sortKey="month" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Total Invoices" sortKey="total_invoices" currentKey={sortKey} direction={sortDir} onToggle={toggle} className="text-right" />
                  <SortableHeader label="Total Revenue" sortKey="total_revenue" currentKey={sortKey} direction={sortDir} onToggle={toggle} className="text-right" />
                  <SortableHeader label="Total Discounts" sortKey="total_discounts" currentKey={sortKey} direction={sortDir} onToggle={toggle} className="text-right" />
                  <SortableHeader label="Growth %" sortKey="growth_" currentKey={sortKey} direction={sortDir} onToggle={toggle} className="text-right" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="font-medium">
                      {r.month_start
                        ? new Date(r.month_start).toLocaleDateString(undefined, {
                            year: "numeric",
                            month: "short",
                          })
                        : "-"}
                    </td>
                    <td className="text-right">{r.total_invoices}</td>
                    <td className="text-right">
                      {r.total_revenue.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td className="text-right">
                      {r.total_discounts.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td className="text-right">{r.growth_percent}%</td>
                  </tr>
                ))}
                {!rows.length && !loading ? (
                  <tr>
                    <td colSpan="5" className="text-center py-8 text-slate-500">
                      No records
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
        </div>
      </div>
      </div>
    </div>
  );
}