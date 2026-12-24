/**
 * @fileoverview DebtorsBalanceReportPage component.
 * Provides functionality for DebtorsBalanceReportPage.
 */

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, FileBarChart2 } from "lucide-react";
import useSort from "@/hooks/useSort.js";
import SortableHeader from "@/components/SortableHeader.jsx";
import { toast } from "react-toastify";
import { Link } from "react-router-dom";
import { api } from "api/client";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function DebtorsBalanceReportPage() {
  const [pollingCounter, setPollingCounter] = React.useState(0);
  React.useEffect(() => {
    const __pollId = setInterval(() => setPollingCounter(c => c + 1), 15000);
    return () => clearInterval(__pollId);
  }, [pollingCounter]);

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const totals = useMemo(() => {
    const opening = items.reduce((s, r) => s + Number(r.opening || 0), 0);
    const invoiced = items.reduce((s, r) => s + Number(r.invoiced || 0), 0);
    const received = items.reduce((s, r) => s + Number(r.received || 0), 0);
    const outstanding = items.reduce(
      (s, r) => s + Number(r.outstanding || 0),
      0,
    );
    return { opening, invoiced, received, outstanding };
  }, [items]);

  async function run() {
    try {
      setLoading(true);
      const res = await api.get("/sales/reports/debtors-balance", {
        params: { from: from || undefined, to: to || undefined },
      });
      setItems(res.data?.items || []);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to load report");
    } finally {
      setLoading(false);
    }
  }

  function exportCSV() {
    const headers = [
      "Customer",
      "Opening",
      "Invoiced",
      "Received",
      "Outstanding",
    ];
    const rows = (Array.isArray(items) ? items : []).map((r) => [
      r.customer_name || "-",
      Number(r.opening || 0).toFixed(2),
      Number(r.invoiced || 0).toFixed(2),
      Number(r.received || 0).toFixed(2),
      Number(r.outstanding || 0).toFixed(2),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "customers_debt.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportExcel() {
    const rows = (Array.isArray(items) ? items : []).map((r) => ({
      customer: r.customer_name || "-",
      opening: Number(r.opening || 0),
      invoiced: Number(r.invoiced || 0),
      received: Number(r.received || 0),
      outstanding: Number(r.outstanding || 0),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "DebtorsBalance");
    XLSX.writeFile(wb, "customers-debt.xlsx");
  }

  function exportPDF() {
    const doc = new jsPDF("p", "mm", "a4");
    let y = 15;
    doc.setFontSize(14);
    doc.text("Customer's Debt", 10, y);
    y += 8;
    doc.setFontSize(10);
    const headers = [
      "Customer",
      "Opening",
      "Invoiced",
      "Received",
      "Outstanding",
    ];
    doc.text(headers[0], 10, y);
    doc.text(headers[1], 80, y);
    doc.text(headers[2], 110, y);
    doc.text(headers[3], 140, y);
    doc.text(headers[4], 190, y, { align: "right" });
    y += 4;
    doc.line(10, y, 200, y);
    y += 5;
    (Array.isArray(items) ? items : []).forEach((r) => {
      if (y > 270) {
        doc.addPage();
        y = 15;
      }
      const cust = String(r.customer_name || "-");
      const opening = Number(r.opening || 0).toFixed(2);
      const invoiced = Number(r.invoiced || 0).toFixed(2);
      const received = Number(r.received || 0).toFixed(2);
      const outstanding = Number(r.outstanding || 0).toFixed(2);
      doc.text(cust.slice(0, 60), 10, y);
      doc.text(opening, 80, y);
      doc.text(invoiced, 110, y);
      doc.text(received, 140, y);
      doc.text(outstanding, 190, y, { align: "right" });
      y += 5;
    });
    doc.save("customers-debt.pdf");
  }
  useEffect(() => {
    run();
  }, [from, to, pollingCounter]);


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
              Customer's Debt
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              Customer balances and outstanding debt within the selected period
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
              type="button"
              className="btn btn-secondary"
              onClick={exportCSV}
              disabled={loading || items.length === 0}
            >
              Export CSV
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={exportExcel}
              disabled={loading || items.length === 0}
            >
              Export Excel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={exportPDF}
              disabled={loading || items.length === 0}
            >
              Export PDF
            </button>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div>
              <label className="label">From Date</label>
              <AntDateTimeInput
                className="input w-full"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div>
              <label className="label">To Date</label>
              <AntDateTimeInput
                className="input w-full"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setFrom("");
                  setTo("");
                }}
                disabled={loading}
              >
                Clear
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="table w-full">
              <thead>
                <tr>
                  <SortableHeader label="Customer" sortKey="customer_name" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Opening" sortKey="opening" currentKey={sortKey} direction={sortDir} onToggle={toggle} className="text-right" />
                  <SortableHeader label="Invoiced" sortKey="invoiced" currentKey={sortKey} direction={sortDir} onToggle={toggle} className="text-right" />
                  <SortableHeader label="Received" sortKey="received" currentKey={sortKey} direction={sortDir} onToggle={toggle} className="text-right" />
                  <SortableHeader label="Outstanding" sortKey="outstanding" currentKey={sortKey} direction={sortDir} onToggle={toggle} className="text-right" />
                </tr>
              </thead>
              <tbody>
                {sorted_items.map((r, idx) => (
                  <tr key={r.id || idx}>
                    <td className="font-medium">{r.customer_name || "-"}</td>
                    <td className="text-right">
                      {Number(r.opening || 0).toLocaleString()}
                    </td>
                    <td className="text-right">
                      {Number(r.invoiced || 0).toLocaleString()}
                    </td>
                    <td className="text-right">
                      {Number(r.received || 0).toLocaleString()}
                    </td>
                    <td className="text-right">
                      {Number(r.outstanding || 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="text-right font-medium">Totals</td>
                  <td className="text-right font-medium">
                    {totals.opening.toLocaleString()}
                  </td>
                  <td className="text-right font-medium">
                    {totals.invoiced.toLocaleString()}
                  </td>
                  <td className="text-right font-medium">
                    {totals.received.toLocaleString()}
                  </td>
                  <td className="text-right font-medium">
                    {totals.outstanding.toLocaleString()}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {items.length === 0 && !loading ? (
            <div className="text-center py-10">No rows.</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
