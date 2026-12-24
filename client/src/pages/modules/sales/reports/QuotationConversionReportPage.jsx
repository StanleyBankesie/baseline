/**
 * @fileoverview QuotationConversionReportPage component.
 * Provides functionality for QuotationConversionReportPage.
 */

import React, { useEffect, useState } from "react";
import { ArrowLeft, FileBarChart2 } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "api/client";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function QuotationConversionReportPage() {
  const [pollingCounter, setPollingCounter] = React.useState(0);
  React.useEffect(() => {
    const __pollId = setInterval(() => setPollingCounter(c => c + 1), 15000);
    return () => clearInterval(__pollId);
  }, [pollingCounter]);

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [metrics, setMetrics] = useState({
    total_quotations: 0,
    converted_quotations: 0,
    conversion_rate_percent: 0,
    average_conversion_time_days: null,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    try {
      setLoading(true);
      setError("");
      const res = await api.get("/sales/reports/quotation-conversion", {
        params: { from: from || null, to: to || null },
      });
      setMetrics(res?.data?.metrics || metrics);
    } catch (e) {
      setError(e?.response?.data?.message || "Failed to load report");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    run();
  }, [from, to, pollingCounter]);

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
              Quotation Conversion
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              Measure sales effectiveness
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          </div>
      </div>

      <div className="card">
        <div className="card-body">
          {error ? <div className="text-red-600 text-sm mb-3">{error}</div> : null}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="label">From</label>
              <AntDateTimeInput
                className="input w-full"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div>
              <label className="label">To</label>
              <AntDateTimeInput
                className="input w-full"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded border">
              <div className="text-xs text-slate-500">Total Quotations</div>
              <div className="text-2xl font-bold">
                {metrics.total_quotations || 0}
              </div>
            </div>
            <div className="p-4 rounded border">
              <div className="text-xs text-slate-500">Converted Quotations</div>
              <div className="text-2xl font-bold">
                {metrics.converted_quotations || 0}
              </div>
            </div>
            <div className="p-4 rounded border">
              <div className="text-xs text-slate-500">Conversion Rate</div>
              <div className="text-2xl font-bold">
                {(metrics.conversion_rate_percent || 0) + "%"}
              </div>
            </div>
            <div className="p-4 rounded border">
              <div className="text-xs text-slate-500">Avg Conversion Time</div>
              <div className="text-2xl font-bold">
                {metrics.average_conversion_time_days == null
                  ? "—"
                  : metrics.average_conversion_time_days + " days"}
              </div>
            </div>
        </div>
      </div>
      </div>
    </div>
  );
}