/**
 * @fileoverview CancelledOrdersReportPage component.
 * Provides functionality for CancelledOrdersReportPage.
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
export default function CancelledOrdersReportPage() {
  const [pollingCounter, setPollingCounter] = React.useState(0);
  React.useEffect(() => {
    const __pollId = setInterval(() => setPollingCounter(c => c + 1), 15000);
    return () => clearInterval(__pollId);
  }, [pollingCounter]);

  const [items, setItems] = useState([]);

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [customers, setCustomers] = useState([]);

  async function loadFilters() {
    try {
      const res = await api.get("/sales/customers");
      setCustomers(res.data?.items || []);
    } catch {}
  }

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    try {
      setLoading(true);
      setError("");
      const res = await api.get("/sales/reports/cancelled-orders", { params: { from: from || null, to: to || null, customerId: customerId || null } });
      setItems(Array.isArray(res?.data?.items) ? res.data.items : []);
    } catch (e) {
      setError(e?.response?.data?.message || "Failed to load report");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    run();
  }, [pollingCounter]);


  const { sorted: sorted_items, sortKey, sortDir, toggle } = useSort(items, "date", "desc");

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
              Cancelled / Rejected Orders
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              Identify revenue loss
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          </div>
      </div>

      <div className="card">
        <div className="card-body">
          {error ? <div className="text-red-600 text-sm mb-3">{error}</div> : null}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div>
              <label className="label">From</label>
              <AntDateTimeInput type="date" className="input w-full" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label className="label">To</label>
              <AntDateTimeInput type="date" className="input w-full" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div>
              <label className="label">Customer</label>
              <select className="input w-full" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">All</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id}>{c.customer_name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="table w-full">
              <thead>
                <tr>
                  <SortableHeader label="Order No" sortKey="order_no" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Customer" sortKey="customer_name" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Reason" sortKey="reason" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Cancelled By" sortKey="cancelled_by" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Date" sortKey="date" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                </tr>
              </thead>
              <tbody>
                {sorted_items.map((r, i) => (
                  <tr key={i}>
                    <td className="font-medium">{r.order_no}</td>
                    <td>{r.customer}</td>
                    <td>{r.cancellation_reason || "-"}</td>
                    <td>{r.cancelled_by || "-"}</td>
                    <td>{r.date ? new Date(r.date).toLocaleDateString() : "-"}</td>
                  </tr>
                ))}
                {!items.length && !loading ? (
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