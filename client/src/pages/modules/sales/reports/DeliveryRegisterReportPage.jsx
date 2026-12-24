/**
 * @fileoverview Dispatch Report page (DeliveryRegisterReportPage).
 * Lists dispatches with period (From/To) and Customer filters, plus PDF and Excel downloads.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  FileText,
  Package,
  Truck,
  Users,
  Layers,
  RotateCcw,
} from "lucide-react";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import useSort from "@/hooks/useSort.js";
import SortableHeader from "@/components/SortableHeader.jsx";
import MobileMovingCarousel from "@/components/MobileMovingCarousel.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";
import { api } from "api/client";

export default function DeliveryRegisterReportPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [customers, setCustomers] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get("/sales/customers", {
          params: { active: "true" },
        });
        setCustomers(Array.isArray(res.data?.items) ? res.data.items : []);
      } catch {
        setCustomers([]);
      }
    })();
  }, []);

  async function run() {
    try {
      setLoading(true);
      const res = await api.get("/sales/reports/delivery-register", {
        params: {
          from: from || undefined,
          to: to || undefined,
          customer_id: customerId || undefined,
        },
      });
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to load dispatch report");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    run();
  }, [from, to, customerId]);

  const selectedCustomerName = useMemo(() => {
    if (!customerId) return "All Customers";
    const match = customers.find((c) => String(c.id) === String(customerId));
    return match ? match.customer_name : "Selected Customer";
  }, [customers, customerId]);

  const summary = useMemo(() => {
    const uniqueDispatches = new Set(items.map((r) => r.id).filter(Boolean)).size;
    const uniqueCustomers = new Set(
      items.map((r) => r.customer_id || r.customer_name).filter(Boolean),
    ).size;
    const totalQty = items.reduce((acc, r) => acc + Number(r.qty || 0), 0);
    return {
      uniqueDispatches,
      lineItems: items.length,
      totalQty,
      uniqueCustomers,
    };
  }, [items]);

  const { sorted: sortedItems, sortKey, sortDir, toggle } = useSort(
    items,
    "delivery_date",
    "desc",
  );

  function formatDate(d) {
    if (!d) return "-";
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return String(d).slice(0, 10);
    return dt.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function getSourceDoc(r) {
    if (r.invoice_no) return `INV: ${r.invoice_no}`;
    if (r.order_no) return `SO: ${r.order_no}`;
    return "-";
  }

  function exportExcel() {
    const rows = sortedItems.map((r) => ({
      "Dispatch Date": formatDate(r.delivery_date),
      "Dispatch No": r.delivery_no || "-",
      Customer: r.customer_name || "-",
      "Source Document": getSourceDoc(r),
      Warehouse: r.warehouse_name || "-",
      Item: r.item_name || r.item_code || "-",
      Quantity: Number(r.qty || 0),
      Status: r.status || "DELIVERED",
      "Created By": r.created_by_name || "-",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [
      { wch: 14 },
      { wch: 16 },
      { wch: 26 },
      { wch: 18 },
      { wch: 18 },
      { wch: 28 },
      { wch: 12 },
      { wch: 12 },
      { wch: 16 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "DispatchReport");
    const periodSuffix = from || to ? `_${from || "start"}_to_${to || "end"}` : "";
    XLSX.writeFile(wb, `dispatch-report${periodSuffix}.xlsx`);
  }

  function exportPDF() {
    const doc = new jsPDF("l", "mm", "a4");
    const pageW = doc.internal.pageSize.getWidth();
    let y = 14;

    doc.setFontSize(16);
    doc.setFont(undefined, "bold");
    doc.text("Dispatch Report", 12, y);
    y += 6;

    doc.setFontSize(9.5);
    doc.setFont(undefined, "normal");
    const periodText =
      from || to ? `${from || "Beginning"} to ${to || "Today"}` : "All Dates";
    doc.text(
      `Period: ${periodText}   |   Customer: ${selectedCustomerName}   |   Generated: ${new Date().toLocaleDateString()}`,
      12,
      y,
    );
    y += 6;
    doc.text(
      `Dispatches: ${summary.uniqueDispatches}   |   Line Items: ${summary.lineItems}   |   Total Quantity: ${summary.totalQty.toLocaleString()}`,
      12,
      y,
    );
    y += 5;

    const cols = [
      { label: "Date", x: 12 },
      { label: "Dispatch No", x: 38 },
      { label: "Customer", x: 74 },
      { label: "Source Doc", x: 132 },
      { label: "Warehouse", x: 170 },
      { label: "Item", x: 205 },
      { label: "Qty", x: pageW - 12, align: "right" },
    ];

    const drawHeader = () => {
      doc.setFillColor(14, 54, 70);
      doc.rect(10, y, pageW - 20, 7, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont(undefined, "bold");
      doc.setFontSize(9);
      cols.forEach((c) => {
        doc.text(c.label, c.x, y + 4.8, c.align ? { align: c.align } : undefined);
      });
      doc.setTextColor(20, 20, 20);
      doc.setFont(undefined, "normal");
      y += 11;
    };

    drawHeader();

    sortedItems.forEach((r) => {
      if (y > 192) {
        doc.addPage();
        y = 14;
        drawHeader();
      }
      doc.setFontSize(8.5);
      doc.text(formatDate(r.delivery_date), cols[0].x, y);
      doc.text(String(r.delivery_no || "-").slice(0, 18), cols[1].x, y);
      doc.text(String(r.customer_name || "-").slice(0, 30), cols[2].x, y);
      doc.text(getSourceDoc(r).slice(0, 20), cols[3].x, y);
      doc.text(String(r.warehouse_name || "-").slice(0, 18), cols[4].x, y);
      doc.text(String(r.item_name || r.item_code || "-").slice(0, 32), cols[5].x, y);
      doc.text(Number(r.qty || 0).toFixed(2), cols[6].x, y, { align: "right" });
      y += 5.5;
    });

    y += 2;
    doc.line(10, y, pageW - 10, y);
    y += 5;
    doc.setFont(undefined, "bold");
    doc.setFontSize(9.5);
    doc.text("Total Quantity:", 220, y);
    doc.text(summary.totalQty.toFixed(2), pageW - 12, y, { align: "right" });

    const periodSuffix = from || to ? `_${from || "start"}_to_${to || "end"}` : "";
    doc.save(`dispatch-report${periodSuffix}.pdf`);
  }

  return (
    <div className="space-y-4">
      {/* Canonical Report Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            to="/sales?section=Reports"
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={16} /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Truck size={24} className="text-brand-900 dark:text-brand-400" />
              Dispatch Report
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              Filter dispatches by period and customer, and download as Excel or PDF
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            className="btn btn-secondary inline-flex items-center gap-2"
            onClick={exportExcel}
            disabled={loading || items.length === 0}
          >
            <FileSpreadsheet size={16} /> Download Excel
          </button>
          <button
            type="button"
            className="btn btn-primary inline-flex items-center gap-2"
            onClick={exportPDF}
            disabled={loading || items.length === 0}
          >
            <Download size={16} /> Download PDF
          </button>
        </div>
      </div>

      {/* Main Report Card */}
      <div className="card">
        <div className="card-body space-y-5">
          {/* Filters */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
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
            <div>
              <label className="label">Customer</label>
              <select
                className="select w-full"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              >
                <option value="">All Customers</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.customer_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn btn-secondary inline-flex items-center gap-1.5"
                onClick={() => {
                  setFrom("");
                  setTo("");
                  setCustomerId("");
                }}
              >
                <RotateCcw size={15} /> Reset
              </button>
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
              <p className="mt-2 text-slate-500">Loading dispatch report...</p>
            </div>
          ) : sortedItems.length === 0 ? (
            <div className="text-center py-12 text-slate-500 dark:text-slate-400">
              No dispatches found for the selected filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table w-full">
                <thead>
                  <tr>
                    <SortableHeader
                      label="Date"
                      sortKey="delivery_date"
                      currentKey={sortKey}
                      direction={sortDir}
                      onToggle={toggle}
                    />
                    <SortableHeader
                      label="Dispatch No"
                      sortKey="delivery_no"
                      currentKey={sortKey}
                      direction={sortDir}
                      onToggle={toggle}
                    />
                    <SortableHeader
                      label="Customer"
                      sortKey="customer_name"
                      currentKey={sortKey}
                      direction={sortDir}
                      onToggle={toggle}
                    />
                    <th>Source Doc</th>
                    <th>Warehouse</th>
                    <SortableHeader
                      label="Item"
                      sortKey="item_name"
                      currentKey={sortKey}
                      direction={sortDir}
                      onToggle={toggle}
                    />
                    <SortableHeader
                      label="Quantity"
                      sortKey="qty"
                      currentKey={sortKey}
                      direction={sortDir}
                      onToggle={toggle}
                      className="text-right"
                    />
                  </tr>
                </thead>
                <tbody>
                  {sortedItems.map((r, idx) => (
                    <tr key={r.line_id || `${r.id}-${idx}`}>
                      <td>{formatDate(r.delivery_date)}</td>
                      <td className="font-medium">{r.delivery_no || "-"}</td>
                      <td>{r.customer_name || "-"}</td>
                      <td className="text-slate-600 dark:text-slate-300">
                        {getSourceDoc(r)}
                      </td>
                      <td>{r.warehouse_name || "-"}</td>
                      <td>{r.item_name || r.item_code || "-"}</td>
                      <td className="text-right tabular-nums font-medium">
                        {Number(r.qty || 0).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
