/**
 * @fileoverview ImportShipmentList component.
 * Lists international import shipments linked to Procurement Pipelines,
 * with KPI summary cards, 3-tier filter toolbar, status tracking, and attachments.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Ship,
  Clock,
  CheckCircle2,
  PackageCheck,
  RefreshCw,
  Eye,
  Edit3,
  Plus,
  Anchor,
} from "lucide-react";
import { api } from "api/client";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";
import DocumentAttachmentsModal from "@/components/attachments/DocumentAttachmentsModal.jsx";
import {
  ListPrintIconButton,
  ListPdfIconButton,
  ListAttachmentIconButton,
} from "@/components/list/ListDocActionIconButtons.jsx";
import { printDocument, downloadDocumentPdf } from "@/utils/pdfUtils.js";
import ViewToggle from "@/components/ViewToggle";
import { useViewMode } from "@/hooks/useViewMode";
import useSort from "@/hooks/useSort.js";
import SortableHeader from "@/components/SortableHeader.jsx";
import { filterAndSort } from "@/utils/searchUtils.js";

const STATUS_BADGE = {
  DRAFT: "badge-info",
  PREPARED: "badge-info",
  SHIPPED: "badge-warning",
  IN_TRANSIT: "badge-warning",
  ARRIVED_AT_PORT: "badge-warning",
  CUSTOMS_CLEARANCE: "badge-warning",
  PARTIALLY_RECEIVED: "badge-warning",
  FULLY_RECEIVED: "badge-success",
  CANCELLED: "badge-error",
};

export default function ImportShipmentList() {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useViewMode();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [showAttach, setShowAttach] = useState(false);
  const [activeDocId, setActiveDocId] = useState(null);

  const loadShipments = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/purchase/import-shipments", {
        params: {
          limit: 200,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(methodFilter ? { shipment_method: methodFilter } : {}),
        },
      });
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (err) {
      const msg = err?.response?.data?.message || "Failed to load import shipments";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShipments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, methodFilter]);

  const filtered = useMemo(() => {
    if (!searchTerm.trim()) return items.slice();
    return filterAndSort(items, {
      query: searchTerm,
      getKeys: (r) => [
        r.shipment_no,
        r.pipeline_no,
        r.supplier_name,
        r.bill_of_lading_no,
        r.vessel_flight_no,
      ],
    });
  }, [items, searchTerm]);

  const { sorted, sortKey, sortDir, toggle } = useSort(filtered, "shipment_date", "desc");

  const stats = useMemo(() => {
    const inTransit = items.filter((x) =>
      ["SHIPPED", "IN_TRANSIT", "ARRIVED_AT_PORT"].includes(x.status),
    ).length;
    const customs = items.filter((x) => x.status === "CUSTOMS_CLEARANCE").length;
    const partial = items.filter((x) => x.status === "PARTIALLY_RECEIVED").length;
    const received = items.filter((x) => x.status === "FULLY_RECEIVED").length;
    return { inTransit, customs, partial, received };
  }, [items]);

  return (
    <div className="space-y-6">
      {/* Tier 1: Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Import Shipments
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track multi-batch international shipments against Procurement Pipelines
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/purchase" className="btn btn-secondary">
            Return to Menu
          </Link>
          <Link to="/purchase/import-shipments/new" className="btn btn-primary">
            <Plus size={16} className="mr-1.5" />
            New Import Shipment
          </Link>
        </div>
      </div>

      {/* Tier 2: KPI Cards */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">
        {[
          {
            label: "In Transit / Arrived",
            val: stats.inTransit,
            icon: <Ship size={20} className="stroke-[2.5]" />,
            color: "bg-sky-600 text-white",
          },
          {
            label: "Customs Clearance",
            val: stats.customs,
            icon: <Anchor size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500 text-white",
          },
          {
            label: "Partially Received",
            val: stats.partial,
            icon: <Clock size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 text-white",
          },
          {
            label: "Fully Received",
            val: stats.received,
            icon: <CheckCircle2 size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
          },
        ].map((stat, i) => (
          <div
            key={i}
            className="card p-5 flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {stat.label}
              </p>
              <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
                {stat.val}
              </p>
            </div>
            <div className={`p-3 rounded-full ${stat.color} shadow-sm`}>{stat.icon}</div>
          </div>
        ))}
      </MobileMovingCarousel>

      {/* Tier 3: Filter Toolbar & Table */}
      <div className="card">
        <div className="card-header bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="flex-1">
              <input
                type="text"
                placeholder="Search by shipment no, pipeline no, supplier, BL/AWB, vessel..."
                className="input"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <select
              className="select md:w-40"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
            >
              <option value="">All Methods</option>
              <option value="SEA">Sea Freight</option>
              <option value="AIR">Air Freight</option>
              <option value="LAND">Land Freight</option>
            </select>
            <select
              className="select md:w-48"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="PREPARED">Prepared</option>
              <option value="SHIPPED">Shipped</option>
              <option value="IN_TRANSIT">In Transit</option>
              <option value="ARRIVED_AT_PORT">Arrived at Port</option>
              <option value="CUSTOMS_CLEARANCE">Customs Clearance</option>
              <option value="PARTIALLY_RECEIVED">Partially Received</option>
              <option value="FULLY_RECEIVED">Fully Received</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
          </div>
        </div>

        <div className="card-body overflow-x-auto">
          <table className={`table ${viewMode === "grid" ? "table-grid-mode" : ""}`}>
            <thead>
              <tr>
                <SortableHeader label="Shipment Ref" sortKey="shipment_no" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Pipeline" sortKey="pipeline_no" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Supplier" sortKey="supplier_name" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Shipment No" sortKey="supplier_shipment_ref" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="ETA" sortKey="estimated_arrival_date" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Shipped Qty" sortKey="total_shipped_qty" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Received Qty" sortKey="total_received_qty" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Status" sortKey="status" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" className="text-center py-8 text-slate-500">
                    Loading import shipments...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="9" className="text-center py-8 text-red-600">
                    {error}
                  </td>
                </tr>
              ) : sorted.length === 0 ? (
                <tr>
                  <td colSpan="9" className="text-center py-8 text-slate-500">
                    No import shipments found.
                  </td>
                </tr>
              ) : (
                sorted.map((row) => (
                  <tr key={row.id}>
                    <td className="font-semibold text-brand-700 dark:text-brand-300">
                      <Link to={`/purchase/import-shipments/${row.id}?mode=view`} className="hover:underline">
                        {row.shipment_no}
                      </Link>
                    </td>
                    <td>
                      <Link
                        to={`/purchase/procurement-pipelines/${row.pipeline_id}?mode=view`}
                        className="text-sky-700 dark:text-sky-400 hover:underline"
                      >
                        {row.pipeline_no}
                      </Link>
                    </td>
                    <td>{row.supplier_name || "-"}</td>
                    <td>{row.supplier_shipment_ref || "-"}</td>
                    <td>{row.estimated_arrival_date ? String(row.estimated_arrival_date).slice(0, 10) : "-"}</td>
                    <td className="text-right font-medium">
                      {Number(row.total_shipped_qty || 0).toLocaleString()}
                    </td>
                    <td className="text-right font-medium text-emerald-700 dark:text-emerald-400">
                      {Number(row.total_received_qty || 0).toLocaleString()}
                    </td>
                    <td>
                      <span className={`badge ${STATUS_BADGE[row.status] || "badge-info"}`}>
                        {String(row.status || "").replace(/_/g, " ")}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary btn-table-action"
                          onClick={() => navigate(`/purchase/import-shipments/${row.id}?mode=view`)}
                          title="View"
                        >
                          <Eye size={14} />
                        </button>
                        {row.status !== "CANCELLED" && row.status !== "FULLY_RECEIVED" && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline btn-table-action"
                            onClick={() => navigate(`/purchase/import-shipments/${row.id}`)}
                            title="Edit"
                          >
                            <Edit3 size={14} />
                          </button>
                        )}
                        <ListPrintIconButton
                          onClick={() =>
                            printDocument(api, "import-shipment", row.id, toast)
                          }
                        />
                        <ListPdfIconButton
                          onClick={() =>
                            downloadDocumentPdf(
                              api,
                              "import-shipment",
                              row.id,
                              `Import-Shipment-${row.shipment_no || row.id}.pdf`,
                              toast,
                            )
                          }
                        />
                        <ListAttachmentIconButton
                          onClick={() => {
                            setActiveDocId(row.id);
                            setShowAttach(true);
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAttach && activeDocId && (
        <DocumentAttachmentsModal
          open={showAttach}
          onClose={() => {
            setShowAttach(false);
            setActiveDocId(null);
          }}
          docType="import-shipment"
          docId={activeDocId}
        />
      )}
    </div>
  );
}
