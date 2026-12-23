/**
 * @fileoverview Dashboard page for the Purchase module.
 * Displays key purchasing metrics, order trends, and top suppliers.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../../../api/client.js";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

function Card({ title, value }) {
  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-4 shadow-erp">
      <div className="text-sm text-slate-500">{title}</div>
      <div className="text-2xl font-bold mt-1">{Number(value || 0).toLocaleString()}</div>
    </div>
  );
}

function TwoSeriesLineChart({ title, data }) {
  const w = 780;
  const h = 300;
  const pad = 40;
  const max = Math.max(...data.flatMap((d) => [d.a || 0, d.b || 0]), 1);
  const pointsFor = (key) =>
    data
      .map((d, i) => {
        const x = pad + (i * (w - pad * 2)) / Math.max(data.length - 1, 1);
        const y = h - pad - ((Number(d[key] || 0) / max) * (h - pad * 2));
        return `${x},${y}`;
      })
      .join(" ");
  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-4 shadow-erp">
      <div className="text-lg font-bold mb-3">{title}</div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[300px]">
        <rect x="0" y="0" width={w} height={h} fill="transparent" />
        <polyline
          points={pointsFor("a")}
          fill="none"
          stroke="#0ea5e9"
          strokeWidth="2"
        />
        <polyline
          points={pointsFor("b")}
          fill="none"
          stroke="#22c55e"
          strokeWidth="2"
        />
        {data.map((d, i) => {
          const x = pad + (i * (w - pad * 2)) / Math.max(data.length - 1, 1);
          return (
            <text key={i} x={x} y={h - 8} fontSize="10" textAnchor="middle" fill="#64748b">
              {(d.label || "").slice(5)}
            </text>
          );
        })}
      </svg>
      <div className="mt-2 text-xs text-slate-500">Blue: Orders | Green: Purchases</div>
    </div>
  );
}

function SimpleBarChart({ title, data, palette = [] }) {
  const max = Math.max(...data.map((d) => Number(d.value || 0)), 1);
  const w = 760;
  const h = 300;
  const pad = 40;
  const barW = Math.max(18, (w - pad * 2) / Math.max(data.length * 1.6, 1));
  const step = (w - pad * 2) / Math.max(data.length, 1);
  const colors =
    palette.length
      ? palette
      : ["#4f46e5","#06b6d4","#22c55e","#f59e0b","#a855f7","#ef4444","#14b8a6","#8b5cf6","#f97316","#0ea5e9","#10b981"];
  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-4 shadow-erp">
      <div className="text-lg font-bold mb-3">{title}</div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[300px]">
        {data.map((d, i) => {
          const x = pad + i * step + (step - barW) / 2;
          const vh = ((Number(d.value || 0) / max) * (h - pad * 2)) | 0;
          const y = h - pad - vh;
          return (
            <g key={i}>
              <rect x={x} y={y} width={barW} height={vh} fill={colors[i % colors.length]} rx="2" />
              <text x={x + barW / 2} y={h - 8} fontSize="10" textAnchor="middle" fill="#64748b">
                {String(d.label || "").slice(0, 10)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * PurchaseDashboardPage component
 * Renders the primary analytics view for the purchasing department.
 * 
 * @returns {JSX.Element} The rendered dashboard.
 */
export default function PurchaseDashboardPage() {
  const location = useLocation();
  const backTo =
    location.state?.fromExecutiveOverview === true
      ? "/executive-overview"
      : "/purchase";
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [topN, setTopN] = useState(10);
  const [financialYear, setFinancialYear] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [itemId, setItemId] = useState("");
  const [pipelineStatus, setPipelineStatus] = useState("");
  const [shipmentStatus, setShipmentStatus] = useState("");
  const [arrivalFrom, setArrivalFrom] = useState("");
  const [arrivalTo, setArrivalTo] = useState("");
  const [suppliers, setSuppliers] = useState([]);
  const [itemsList, setItemsList] = useState([]);

  useEffect(() => {
    Promise.all([
      api.get("/purchase/suppliers").catch(() => ({ data: { items: [] } })),
      api.get("/inventory/items").catch(() => ({ data: { items: [] } })),
    ]).then(([supRes, itRes]) => {
      setSuppliers(Array.isArray(supRes.data?.items) ? supRes.data.items : []);
      setItemsList(Array.isArray(itRes.data?.items) ? itRes.data.items : []);
    });
  }, []);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const params = { top: topN };
        if (from) params.from = from;
        if (to) params.to = to;
        if (financialYear) params.financial_year = financialYear;
        if (supplierId) params.supplier_id = supplierId;
        if (itemId) params.item_id = itemId;
        if (pipelineStatus) params.pipeline_status = pipelineStatus;
        if (shipmentStatus) params.shipment_status = shipmentStatus;
        if (arrivalFrom) params.arrival_from = arrivalFrom;
        if (arrivalTo) params.arrival_to = arrivalTo;
        const res = await api.get("/purchase/dashboard/metrics", { params });
        if (!mounted) return;
        setData(res.data || {});
      } catch (e) {
        if (!mounted) return;
        setError(e?.response?.data?.message || "Failed to load dashboard");
      } finally {
        if (!mounted) return;
        setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [from, to, topN, financialYear, supplierId, itemId, pipelineStatus, shipmentStatus, arrivalFrom, arrivalTo]);

  const cards = data?.cards || {};
  const pipelineCards = data?.pipeline_cards || {};
  const fulfilmentReport = Array.isArray(data?.fulfilment_report) ? data.fulfilment_report : [];
  const monthTrend = data?.month_wise_trend || [];
  const topSuppliers = data?.top_suppliers || [];

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="card-header bg-brand text-white rounded-t-lg">
          <div className="flex justify-between items-center text-white">
            <div>
              <h1 className="text-2xl font-bold">Purchase Dashboard</h1>
              <p className="text-sm mt-1">Overview of purchases and orders</p>
            </div>
            <div className="flex gap-2">
              <Link to={backTo} className="btn btn-secondary">Back</Link>
            </div>
          </div>
        </div>
        <div className="card-body">
          <div className="flex flex-col md:flex-row gap-3 mb-4">
            <AntDateTimeInput type="date" className="input w-full md:w-48" value={from} onChange={(e) => setFrom(e.target.value)} title="From date" />
            <AntDateTimeInput type="date" className="input w-full md:w-48" value={to} onChange={(e) => setTo(e.target.value)} title="To date" />
            <div className="flex items-center gap-2">
              <label className="text-sm text-slate-600">Top Suppliers</label>
              <select className="input w-28" value={topN} onChange={(e) => setTopN(Number(e.target.value))}>
                {[1,2,3,5,10,15,20,25,30].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>
          {error ? <div className="text-red-600 text-sm mb-3">{error}</div> : null}
          {loading ? <div className="text-slate-500">Loading...</div> : null}
          {!loading && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
                <Card title="YTD Purchase Order Value" value={cards.ytd_po_value} />
                <Card title="MTD Purchase Order Value" value={cards.mtd_po_value} />
                <Card title="WTD Purchase Order Value" value={cards.wtd_po_value} />
                <Card title="YTD Purchase Value" value={cards.ytd_purchase_value} />
                <Card title="MTD Purchase Value" value={cards.mtd_purchase_value} />
                <Card title="WTD Purchase Value" value={cards.wtd_purchase_value} />
              </div>
              {/* Pipeline & Import Shipments Visibility */}
              <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      Procurement Pipelines &amp; Import Shipments
                    </h2>
                    <p className="text-xs text-slate-500">
                      Annual pipeline projections, international shipments in transit, customs clearance, and fulfilment reconciliation
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link to="/purchase/procurement-pipelines" className="btn btn-sm btn-outline">
                      View Pipelines
                    </Link>
                    <Link to="/purchase/import-shipments" className="btn btn-sm btn-primary">
                      View Import Shipments
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
                  <input
                    type="text"
                    className="input"
                    placeholder="Financial Year (e.g. 2026)"
                    value={financialYear}
                    onChange={(e) => setFinancialYear(e.target.value)}
                  />
                  <select className="select" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                    <option value="">All Suppliers</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.supplier_name}</option>
                    ))}
                  </select>
                  <select className="select" value={itemId} onChange={(e) => setItemId(e.target.value)}>
                    <option value="">All Products</option>
                    {itemsList.map((it) => (
                      <option key={it.id} value={it.id}>{it.item_code} - {it.item_name}</option>
                    ))}
                  </select>
                  <select className="select" value={pipelineStatus} onChange={(e) => setPipelineStatus(e.target.value)}>
                    <option value="">All Pipeline Statuses</option>
                    <option value="DRAFT">Draft</option>
                    <option value="SUBMITTED">Submitted</option>
                    <option value="PARTIALLY_SUPPLIED">Partially Supplied</option>
                    <option value="FULLY_SUPPLIED">Fully Supplied</option>
                    <option value="CLOSED">Closed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                  <select className="select" value={shipmentStatus} onChange={(e) => setShipmentStatus(e.target.value)}>
                    <option value="">All Shipment Statuses</option>
                    <option value="PREPARED">Prepared</option>
                    <option value="SHIPPED">Shipped</option>
                    <option value="IN_TRANSIT">In Transit</option>
                    <option value="ARRIVED_AT_PORT">Arrived at Port</option>
                    <option value="CUSTOMS_CLEARANCE">Customs Clearance</option>
                    <option value="PARTIALLY_RECEIVED">Partially Received</option>
                    <option value="FULLY_RECEIVED">Fully Received</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                  <div className="flex gap-1">
                    <input type="date" className="input text-xs" title="ETA From" value={arrivalFrom} onChange={(e) => setArrivalFrom(e.target.value)} />
                    <input type="date" className="input text-xs" title="ETA To" value={arrivalTo} onChange={(e) => setArrivalTo(e.target.value)} />
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <Card title="Total Pipeline Value" value={pipelineCards.total_pipeline_value} />
                  <Card title="Active Pipelines" value={pipelineCards.active_pipelines} />
                  <Card title="Total Projected Qty" value={pipelineCards.total_projected_qty} />
                  <Card title="Total Shipped Qty" value={pipelineCards.total_shipped_qty} />
                  <Card title="Total Received Qty" value={pipelineCards.total_received_qty} />
                  <Card title="Outstanding Pipeline Qty" value={pipelineCards.outstanding_pipeline_qty} />
                  <Card title="Shipments In Transit" value={pipelineCards.shipments_in_transit} />
                  <Card title="Awaiting Customs Clearance" value={pipelineCards.shipments_customs_clearance} />
                  <Card title="Shipments Awaiting Receipt" value={pipelineCards.shipments_awaiting_receipt} />
                  <Card title="Partially Received Shipments" value={pipelineCards.shipments_partially_received} />
                </div>

                <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-4 shadow-erp overflow-x-auto">
                  <div className="text-lg font-bold mb-3">Pipeline Fulfilment Report</div>
                  <table className="table text-sm">
                    <thead>
                      <tr>
                        <th>Pipeline</th>
                        <th>FY</th>
                        <th>Supplier</th>
                        <th>Product</th>
                        <th className="text-right">Pipeline Qty</th>
                        <th className="text-right">Shipped Qty</th>
                        <th className="text-right">Received Qty</th>
                        <th className="text-right">Accepted Qty</th>
                        <th className="text-right">Rejected Qty</th>
                        <th className="text-right">Outstanding Shipment</th>
                        <th className="text-right">In-Transit Qty</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fulfilmentReport.length === 0 ? (
                        <tr>
                          <td colSpan="11" className="text-center py-6 text-slate-500">
                            No pipeline fulfilment records match the selected filters.
                          </td>
                        </tr>
                      ) : (
                        fulfilmentReport.map((r, i) => (
                          <tr key={i}>
                            <td className="font-medium">
                              <Link to={`/purchase/procurement-pipelines/${r.pipeline_id}?mode=view`} className="text-brand-700 hover:underline">
                                {r.pipeline_no}
                              </Link>
                            </td>
                            <td>{r.financial_year}</td>
                            <td>{r.supplier_name || "-"}</td>
                            <td>{r.item_code} - {r.item_name}</td>
                            <td className="text-right">{Number(r.pipeline_qty || 0).toLocaleString()} {r.uom}</td>
                            <td className="text-right text-sky-700 font-medium">{Number(r.shipped_qty || 0).toLocaleString()}</td>
                            <td className="text-right">{Number(r.received_qty || 0).toLocaleString()}</td>
                            <td className="text-right text-emerald-700 font-medium">{Number(r.accepted_qty || 0).toLocaleString()}</td>
                            <td className="text-right text-red-600">{Number(r.rejected_qty || 0).toLocaleString()}</td>
                            <td className="text-right text-amber-700 font-semibold">{Number(r.outstanding_shipment_qty || 0).toLocaleString()}</td>
                            <td className="text-right text-indigo-700 font-medium">{Number(r.in_transit_qty || 0).toLocaleString()}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
                <TwoSeriesLineChart
                  title="Month-wise Purchase Trend (Orders vs Purchases)"
                  data={monthTrend}
                />
                <SimpleBarChart
                  title={`Top ${topN} Suppliers`}
                  data={topSuppliers}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
