/**
 * @fileoverview ProcurementPipelineList component.
 * Lists annual/periodic procurement pipelines with KPI summary cards,
 * 3-tier filter toolbar, status badges, attachments, and quick navigation.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Layers,
  Clock,
  CheckCircle2,
  Package,
  RefreshCw,
  Eye,
  Edit3,
  Plus,
  XCircle,
} from "lucide-react";
import { api } from "api/client";
import { usePermission } from "@/auth/PermissionContext.jsx";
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
  PENDING_APPROVAL: "badge-warning",
  APPROVED: "badge-success",
  SUBMITTED: "badge-warning",
  PARTIALLY_SUPPLIED: "badge-warning",
  FULLY_SUPPLIED: "badge-success",
  CLOSED: "badge-secondary",
  CANCELLED: "badge-error",
};

export default function ProcurementPipelineList() {
  const navigate = useNavigate();
  const { hasExceptional } = usePermission();
  const [viewMode, setViewMode] = useViewMode();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fyFilter, setFyFilter] = useState("");
  const [showAttach, setShowAttach] = useState(false);
  const [activeDocId, setActiveDocId] = useState(null);
  const [exceptionalCancelAllowed, setExceptionalCancelAllowed] = useState(false);
  const [cancelDenied, setCancelDenied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function checkExceptional() {
      try {
        const me = await api.get("/admin/me");
        const uid = Number(me?.data?.user?.id || me?.data?.user?.sub || 0);
        if (!uid || cancelled) return;
        if (uid === 1) {
          setExceptionalCancelAllowed(true);
          return;
        }
        const resp = await api.get(`/admin/users/${uid}/exceptional-permissions`);
        const list = Array.isArray(resp?.data?.data?.items)
          ? resp.data.data.items
          : Array.isArray(resp?.data?.items)
            ? resp.data.items
            : [];
        const codes = ["PURCHASE.PIPELINE.CANCEL", "PURCHASE.ORDER.CANCEL"];
        const denied = list.some(
          (p) =>
            String(p.effect || "").toUpperCase() === "DENY" &&
            Number(p.is_active || p.isActive) === 1 &&
            codes.includes(String(p.permission_code || p.permissionCode || "").toUpperCase()),
        );
        const allowed = list.some(
          (p) =>
            String(p.effect || "").toUpperCase() === "ALLOW" &&
            Number(p.is_active || p.isActive) === 1 &&
            codes.includes(String(p.permission_code || p.permissionCode || "").toUpperCase()),
        );
        if (!cancelled) {
          setCancelDenied(denied);
          setExceptionalCancelAllowed(allowed);
        }
      } catch {
        if (!cancelled) {
          setExceptionalCancelAllowed(false);
          setCancelDenied(false);
        }
      }
    }
    checkExceptional();
    return () => {
      cancelled = true;
    };
  }, []);

  const canCancelApproved =
    !cancelDenied &&
    (exceptionalCancelAllowed ||
      Boolean(hasExceptional?.("PURCHASE.PIPELINE.CANCEL")) ||
      Boolean(hasExceptional?.("PURCHASE.ORDER.CANCEL")));

  const handleCancelPipeline = async (row) => {
    if (!window.confirm(`Cancel this Procurement Pipeline (${row.pipeline_no})?`)) {
      return;
    }
    try {
      await api.post(`/purchase/pipelines/${row.id}/status`, {
        status: "CANCELLED",
        reason: "Cancelled by user",
      });
      toast.success("Procurement pipeline cancelled");
      loadPipelines();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Unable to cancel");
    }
  };

  const loadPipelines = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/purchase/pipelines", {
        params: {
          limit: 200,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(fyFilter ? { financial_year: fyFilter } : {}),
        },
      });
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (err) {
      const msg = err?.response?.data?.message || "Failed to load procurement pipelines";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPipelines();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, fyFilter]);

  const financialYears = useMemo(() => {
    const set = new Set();
    for (const r of items) {
      if (r.financial_year) set.add(String(r.financial_year));
    }
    return Array.from(set).sort().reverse();
  }, [items]);

  const filtered = useMemo(() => {
    if (!searchTerm.trim()) return items.slice();
    return filterAndSort(items, {
      query: searchTerm,
      getKeys: (r) => [r.pipeline_no, r.title, r.supplier_name, r.financial_year],
    });
  }, [items, searchTerm]);

  const { sorted, sortKey, sortDir, toggle } = useSort(filtered, "pipeline_date", "desc");

  const stats = useMemo(() => {
    const nonCancelled = items.filter((x) => x.status !== "CANCELLED");
    const active = nonCancelled.filter((x) =>
      ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SUBMITTED", "PARTIALLY_SUPPLIED"].includes(
        String(x.status || "").toUpperCase(),
      ),
    ).length;
    const totalProjected = nonCancelled.reduce(
      (acc, x) => acc + Number(x.total_projected_qty || 0),
      0,
    );
    const totalShipped = nonCancelled.reduce(
      (acc, x) => acc + Number(x.total_shipped_qty || 0),
      0,
    );
    const outstanding = Math.max(0, totalProjected - totalShipped);
    const fulfilmentPct =
      totalProjected > 0
        ? Math.min(100, Math.round((totalShipped / totalProjected) * 1000) / 10)
        : 0;
    const fullySupplied = nonCancelled.filter(
      (x) => String(x.status || "").toUpperCase() === "FULLY_SUPPLIED",
    ).length;
    const manufacturers = new Set(
      nonCancelled.map((x) => x.supplier_id || x.supplier_name).filter(Boolean),
    ).size;
    return {
      total: items.length,
      nonCancelledCount: nonCancelled.length,
      active,
      totalProjected,
      totalShipped,
      outstanding,
      fulfilmentPct,
      fullySupplied,
      manufacturers,
    };
  }, [items]);

  return (
    <div className="space-y-6">
      {/* Tier 1: Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Procurement Pipelines
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Annual and periodic manufacturer procurement plans &amp; fulfilment tracking
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/purchase" className="btn btn-secondary">
            Return to Menu
          </Link>
          <Link to="/purchase/procurement-pipelines/new" className="btn btn-primary">
            <Plus size={16} className="mr-1.5" />
            New Pipeline
          </Link>
        </div>
      </div>

      {/* Tier 2: Summary KPI Cards */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">
        {[
          {
            label: "Total Pipelines",
            val: stats.total.toLocaleString(),
            sub: `${stats.active} active • ${stats.fullySupplied} fully supplied`,
            icon: <Layers size={20} className="stroke-[2.5]" />,
            color: "bg-sky-600 text-white",
          },
          {
            label: "Projected Demand",
            val: stats.totalProjected.toLocaleString(),
            sub: `${stats.manufacturers} manufacturer${stats.manufacturers === 1 ? "" : "s"}`,
            icon: <Package size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 text-white",
          },
          {
            label: "Outstanding to Ship",
            val: stats.outstanding.toLocaleString(),
            sub: `${stats.totalShipped.toLocaleString()} shipped to date`,
            icon: <Clock size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500 text-white",
          },
          {
            label: "Shipment Fulfilment",
            val: `${stats.fulfilmentPct}%`,
            sub: `${stats.fullySupplied} of ${stats.nonCancelledCount} pipelines complete`,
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
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {stat.sub}
              </p>
            </div>
            <div className={`p-3 rounded-full ${stat.color} shadow-sm`}>{stat.icon}</div>
          </div>
        ))}
      </MobileMovingCarousel>

      {/* Tier 3: Dedicated Filter Toolbar & Table */}
      <div className="card">
        <div className="card-header bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="flex-1">
              <input
                type="text"
                placeholder="Search by pipeline no, title, supplier, or financial year..."
                className="input"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <select
              className="select md:w-44"
              value={fyFilter}
              onChange={(e) => setFyFilter(e.target.value)}
            >
              <option value="">All Financial Years</option>
              {financialYears.map((fy) => (
                <option key={fy} value={fy}>
                  FY {fy}
                </option>
              ))}
            </select>
            <select
              className="select md:w-48"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="APPROVED">Approved</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="PARTIALLY_SUPPLIED">Partially Supplied</option>
              <option value="FULLY_SUPPLIED">Fully Supplied</option>
              <option value="CLOSED">Closed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
          </div>
        </div>

        <div className="card-body overflow-x-auto">
          <table className={`table ${viewMode === "grid" ? "table-grid-mode" : ""}`}>
            <thead>
              <tr>
                <SortableHeader label="Pipeline No" sortKey="pipeline_no" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Title" sortKey="title" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Supplier / Manufacturer" sortKey="supplier_name" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Projected Qty" sortKey="total_projected_qty" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Shipped Qty" sortKey="total_shipped_qty" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Outstanding" sortKey="outstanding_qty" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Status" sortKey="status" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="text-center py-8 text-slate-500">
                    Loading procurement pipelines...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="8" className="text-center py-8 text-red-600">
                    {error}
                  </td>
                </tr>
              ) : sorted.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-8 text-slate-500">
                    No procurement pipelines found.
                  </td>
                </tr>
              ) : (
                sorted.map((row) => (
                  <tr key={row.id}>
                    <td className="font-semibold text-brand-700 dark:text-brand-300">
                      <Link to={`/purchase/procurement-pipelines/${row.id}?mode=view`} className="hover:underline">
                        {row.pipeline_no}
                      </Link>
                    </td>
                    <td>{row.title}</td>
                    <td>{row.supplier_name || "-"}</td>
                    <td className="text-right font-medium">
                      {Number(row.total_projected_qty || 0).toLocaleString()}
                    </td>
                    <td className="text-right text-sky-700 dark:text-sky-400 font-medium">
                      {Number(row.total_shipped_qty || 0).toLocaleString()}
                    </td>
                    <td className="text-right font-semibold text-amber-700 dark:text-amber-400">
                      {Number(row.outstanding_qty || 0).toLocaleString()}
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
                          onClick={() => navigate(`/purchase/procurement-pipelines/${row.id}?mode=view`)}
                          title="View"
                        >
                          <Eye size={14} />
                        </button>
                        {!["CLOSED", "CANCELLED"].includes(row.status) && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline btn-table-action"
                            onClick={() => navigate(`/purchase/procurement-pipelines/${row.id}`)}
                            title="Edit"
                          >
                            <Edit3 size={14} />
                          </button>
                        )}
                        <ListPrintIconButton
                          onClick={() =>
                            printDocument(api, "procurement-pipeline", row.id, toast)
                          }
                        />
                        <ListPdfIconButton
                          onClick={() =>
                            downloadDocumentPdf(
                              api,
                              "procurement-pipeline",
                              row.id,
                              `Procurement-Pipeline-${row.pipeline_no || row.id}.pdf`,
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
                        <div className="min-w-[80px]">
                          {!["CLOSED", "CANCELLED"].includes(row.status) &&
                            (row.status === "DRAFT" || canCancelApproved) && (
                              <button
                                type="button"
                                className="w-full inline-flex items-center justify-center px-4 py-1.5 text-sm font-medium text-white bg-[#990000] rounded-lg hover:bg-[#770000] transition-colors h-9"
                                onClick={() => handleCancelPipeline(row)}
                              >
                                Cancel
                              </button>
                            )}
                        </div>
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
          docType="procurement-pipeline"
          docId={activeDocId}
        />
      )}
    </div>
  );
}
