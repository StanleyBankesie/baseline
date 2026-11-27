import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { api } from "api/client";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";
import {
  Plus,
  Search,
  RefreshCw,
  Eye,
  Edit,
  CheckCircle2,
  Clock,
  BarChart2,
  FileText,
  DollarSign,
  ArrowLeft,
  ArrowRightCircle,
} from "lucide-react";

const STATUS_BADGE = {
  DRAFT: "bg-slate-200 text-slate-800 border-slate-300",
  SUBMITTED: "bg-amber-500 text-slate-950 border-amber-600",
  APPROVED: "bg-sky-600 text-white border-sky-700",
  POSTED: "bg-emerald-600 text-white border-emerald-700",
  PENDING_SALES_ORDER: "bg-amber-500 text-slate-950 border-amber-600",
  PARTIALLY_CONVERTED: "bg-blue-600 text-white border-blue-700",
  SALES_ORDER_CREATED: "bg-indigo-600 text-white border-indigo-700",
  PARTIALLY_INVOICED: "bg-blue-600 text-white border-blue-700",
  FULLY_INVOICED: "bg-emerald-600 text-white border-emerald-700",
  OVERDUE: "bg-red-600 text-white border-red-700",
  UNDER_INVESTIGATION: "bg-red-600 text-white border-red-700",
  REJECTED: "bg-red-600 text-white border-red-700",
  REVERSED: "bg-slate-700 text-white border-slate-800",
  CANCELLED: "bg-slate-300 text-slate-800 border-slate-400",
};

const STATUS_LABEL = {
  PENDING_SALES_ORDER: "AWAITING CONVERSION",
};

export default function SalesIssueNoteList() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmingId, setConfirmingId] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await api.get("/sales/issue-notes", {
        params: {
          search: search || undefined,
          status: status || undefined,
        },
      });
      setItems(res.data?.items || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load Sales Issue Notes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [status]);

  const handleConfirmPost = async (it) => {
    if (
      !window.confirm(
        `Confirm and post ${it.sin_no}? This will deduct issued stock from the warehouse.`,
      )
    ) {
      return;
    }
    try {
      setConfirmingId(it.id);
      await api.post(`/sales/issue-notes/${it.id}/post`, {
        emergency_release: true,
      });
      toast.success(`${it.sin_no} confirmed and posted`);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to confirm Sales Issue Note");
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Canonical List Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link to="/sales?section=Sales%20Transactions" className="btn btn-secondary inline-flex items-center gap-1.5">
            <ArrowLeft size={16} /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FileText size={24} className="text-brand-900 dark:text-brand-400" /> Sales Issue Notes (SIN)
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 hidden">
              Record authorized warehouse releases before formal Sales Orders and reconcile to Orders or Invoices.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
                to="/sales/pending-documentation"
                className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
              >
                <Clock className="w-4 h-4" /> Pending Documentation
              </Link>
          <Link
                to="/sales/sin-dashboard"
                className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
              >
                <BarChart2 className="w-4 h-4" /> Control Dashboard
              </Link>
          <Link
                to="/sales/issue-notes/new"
                className="btn btn-primary inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" /> New Sales Issue Note
              </Link>
        </div>
      </div>

      {/* Page Stats Cards */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">
        {[
          {
            label: "Total SINs",
            val: items.length,
            icon: <FileText size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700",
          },
          {
            label: "Pending / Draft",
            val: items.filter((it) => ["DRAFT", "SUBMITTED", "APPROVED"].includes(it.status)).length,
            icon: <Clock size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500",
          },
          {
            label: "Posted / Confirmed",
            val: items.filter((it) => it.status === "POSTED" && Number(it.is_reversed) !== 1).length,
            icon: <CheckCircle2 size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600",
          },
          {
            label: "Awaiting Conversion",
            val: items.filter((it) =>
              ["PENDING_SALES_ORDER", "PARTIALLY_CONVERTED", "PARTIALLY_INVOICED", "OVERDUE"].includes(
                it.derived_status,
              ),
            ).length,
            icon: <ArrowRightCircle size={20} className="stroke-[2.5]" />,
            color: "bg-sky-600 dark:bg-sky-500",
          },
        ].map((stat, i) => (
          <div
            key={i}
            className="card p-6 min-h-[160px] flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {stat.label}
              </p>
              <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
                {stat.val}
              </p>
            </div>
            <div className={`p-3 rounded-full text-white ${stat.color} shadow-sm`}>
              {stat.icon}
            </div>
          </div>
        ))}
      </MobileMovingCarousel>

      {/* Filters */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 flex flex-wrap items-center gap-3 shadow-sm">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadData()}
            placeholder="Search SIN #, customer, reference..."
            className="input input-bordered input-sm w-full pl-9"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="select select-bordered select-sm w-48"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="APPROVED">Approved</option>
          <option value="PENDING_SALES_ORDER">Awaiting Conversion</option>
          <option value="PARTIALLY_CONVERTED">Partially Converted</option>
          <option value="SALES_ORDER_CREATED">Sales Order Created</option>
          <option value="PARTIALLY_INVOICED">Partially Invoiced</option>
          <option value="FULLY_INVOICED">Fully Invoiced</option>
          <option value="OVERDUE">Overdue</option>
          <option value="REVERSED">Reversed</option>
        </select>
        <button type="button" onClick={loadData} className="btn btn-sm btn-ghost">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="table w-full text-sm">
            <thead className="bg-gray-50 dark:bg-gray-900/50 text-xs uppercase text-gray-600 dark:text-gray-300">
              <tr>
                <th>SIN #</th>
                <th>Issue Date</th>
                <th>Customer</th>
                <th>Warehouse</th>
                <th className="text-right">Qty Issued</th>
                <th className="text-right">Expected Value</th>
                <th className="text-center">Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {loading ? (
                <tr>
                  <td colSpan="8" className="text-center py-10 text-gray-500">
                    Loading Sales Issue Notes...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-10 text-gray-500">
                    No Sales Issue Notes found.
                  </td>
                </tr>
              ) : (
                items.map((it) => (
                  <tr
                    key={it.id}
                    className="hover:bg-gray-50 dark:hover:bg-gray-700/40 cursor-pointer"
                    onClick={() => navigate(`/sales/issue-notes/${it.id}`)}
                  >
                    <td className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                      {it.sin_no}
                    </td>
                    <td>{String(it.issue_date || "").slice(0, 10)}</td>
                    <td>{it.customer_name || "-"}</td>
                    <td>{it.warehouse_name || "-"}</td>
                    <td className="text-right font-mono">{Number(it.total_qty_issued || 0).toFixed(2)}</td>
                    <td className="text-right font-mono font-semibold">
                      GH₵{Number(it.total_expected_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="text-center">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${
                          STATUS_BADGE[it.derived_status] || "bg-slate-200 text-slate-800 border-slate-300"
                        }`}
                      >
                        {STATUS_LABEL[it.derived_status] ||
                          String(it.derived_status || it.status).replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        {it.status !== "POSTED" &&
                          it.status !== "REVERSED" &&
                          it.status !== "CANCELLED" && (
                            <button
                              type="button"
                              disabled={confirmingId === it.id}
                              onClick={() => handleConfirmPost(it)}
                              className="btn btn-xs btn-success text-white inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {confirmingId === it.id ? "Posting..." : "Confirm Issue"}
                            </button>
                          )}
                        {it.status !== "POSTED" && (
                          <Link
                            to={`/sales/issue-notes/${it.id}`}
                            className="btn btn-xs btn-outline inline-flex items-center gap-1"
                          >
                            <Edit className="w-3.5 h-3.5" /> Edit
                          </Link>
                        )}
                        <Link
                          to={`/sales/issue-notes/${it.id}`}
                          className="btn btn-xs btn-ghost inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </Link>
                      </div>
                    </td>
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
