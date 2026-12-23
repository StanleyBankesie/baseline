/**
 * @fileoverview Comprehensive Enterprise Audit Log Page.
 * Displays tamper-evident audit trails across all OmniSuite ERP modules
 * with filtering, KPI summary cards, field-level Before -> After diff inspection,
 * entity history timeline, Excel export, and SHA-256 chain integrity verification.
 */

import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import * as XLSX from "xlsx";
import {
  ArrowLeft,
  ShieldCheck,
  ShieldAlert,
  Search,
  RefreshCw,
  Download,
  Eye,
  X,
  Clock,
  User,
  Activity,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  FileDiff,
  History,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";

const ACTION_BADGE = {
  CREATE: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  UPDATE: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
  DELETE: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  APPROVE: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  REJECT: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  CANCEL: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  POST: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300",
  REVERSE: "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300",
  SUBMIT: "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300",
  LOGIN: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

function parseJsonSafe(val) {
  if (val == null) return null;
  if (typeof val === "object") return val;
  try {
    return JSON.parse(val);
  } catch {
    return null;
  }
}

function formatVal(val) {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

export default function AuditLogPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [meta, setMeta] = useState({
    stats: {
      total_logs: 0,
      today_logs: 0,
      failed_logs: 0,
      unique_users: 0,
      total_creates: 0,
      total_updates: 0,
      total_deletes: 0,
    },
    modules: [],
    actions: [],
    entities: [],
  });
  const [users, setUsers] = useState([]);

  // Filters
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [moduleName, setModuleName] = useState("");
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [userId, setUserId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });

  // Integrity check
  const [verifying, setVerifying] = useState(false);
  const [chainResult, setChainResult] = useState(null);

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailEntry, setDetailEntry] = useState(null);
  const [detailTimeline, setDetailTimeline] = useState([]);
  const [detailTab, setDetailTab] = useState("diff");

  const loadMetaAndUsers = useCallback(async () => {
    try {
      const [metaRes, usersRes] = await Promise.all([
        api.get("/admin/audit-logs/meta").catch(() => ({ data: null })),
        api.get("/admin/users").catch(() => ({ data: { items: [] } })),
      ]);
      if (metaRes?.data) setMeta(metaRes.data);
      const uList = usersRes?.data?.data?.items || usersRes?.data?.items || [];
      setUsers(Array.isArray(uList) ? uList : []);
    } catch {
      // ignore
    }
  }, []);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/audit-logs", {
        params: {
          from: from || undefined,
          to: to || undefined,
          module_name: moduleName || undefined,
          action: action || undefined,
          entity_type: entityType || undefined,
          user_id: userId || undefined,
          status: statusFilter || undefined,
          search: search.trim() || undefined,
          page,
          limit: 50,
        },
      });
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  }, [from, to, moduleName, action, entityType, userId, statusFilter, search, page]);

  useEffect(() => {
    loadMetaAndUsers();
  }, [loadMetaAndUsers]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const openDetail = async (id) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailTab("diff");
    try {
      const res = await api.get(`/admin/audit-logs/${id}`);
      setDetailEntry(res.data?.item || null);
      setDetailTimeline(Array.isArray(res.data?.timeline) ? res.data.timeline : []);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to load audit entry details");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleVerifyChain = async () => {
    setVerifying(true);
    try {
      const res = await api.get("/admin/audit-logs/verify-chain", { params: { limit: 2000 } });
      setChainResult(res.data);
      if (res.data?.valid) {
        toast.success(`Audit chain verified (${res.data.checkedCount} entries intact)`);
      } else {
        toast.error(`Tampering detected at entry #${res.data?.brokenAtId}`);
      }
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to verify audit chain");
    } finally {
      setVerifying(false);
    }
  };

  const handleExportExcel = () => {
    if (!items.length) {
      toast.info("No audit records to export");
      return;
    }
    const rows = items.map((r) => ({
      ID: r.id,
      Timestamp: r.created_at ? new Date(r.created_at).toLocaleString() : "",
      User: r.username || "System",
      Module: r.module_name || "",
      Entity: r.entity_type || "",
      "Entity ID": r.entity_id || "",
      Reference: r.ref_no || "",
      Action: r.action || "",
      Method: r.http_method || "",
      Path: r.url_path || "",
      Status: r.status_code || "",
      Outcome: r.is_success ? "Success" : "Failed",
      Summary: r.summary || "",
      "IP Address": r.ip_address || "",
      "Duration (ms)": r.duration_ms ?? "",
      Hash: r.entry_hash || "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Audit Log");
    XLSX.writeFile(wb, `Audit_Log_${from || "all"}_to_${to || "now"}.xlsx`);
  };

  const resetFilters = () => {
    setModuleName("");
    setAction("");
    setEntityType("");
    setUserId("");
    setStatusFilter("");
    setSearch("");
    setPage(1);
  };

  const parsedDiff = parseJsonSafe(detailEntry?.changed_fields);
  const parsedOld = parseJsonSafe(detailEntry?.old_values);
  const parsedNew = parseJsonSafe(detailEntry?.new_values);

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/administration" className="btn-secondary inline-flex items-center gap-1.5 text-sm">
            <ArrowLeft size={16} /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck size={24} className="text-[#0E3646] dark:text-sky-400" />
              Enterprise Audit Log
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tamper-evident record of all create, update, delete, workflow, and authentication activity across every module
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleVerifyChain}
            disabled={verifying}
            className="btn-secondary inline-flex items-center gap-1.5 text-sm"
          >
            {verifying ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
            Verify Integrity
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="btn-secondary inline-flex items-center gap-1.5 text-sm"
          >
            <Download size={15} /> Export Excel
          </button>
          <button
            type="button"
            onClick={() => {
              loadMetaAndUsers();
              loadLogs();
            }}
            className="btn-primary inline-flex items-center gap-1.5 text-sm"
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
      </div>

      {/* Integrity Banner */}
      {chainResult && (
        <div
          className={`rounded-xl border px-4 py-3 flex items-center justify-between text-sm ${
            chainResult.valid
              ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-300"
              : "bg-red-50 border-red-200 text-red-800 dark:bg-red-950/30 dark:border-red-800 dark:text-red-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {chainResult.valid ? <CheckCircle2 size={18} /> : <ShieldAlert size={18} />}
            <span className="font-medium">
              {chainResult.valid
                ? `SHA-256 Hash Chain Intact — ${chainResult.checkedCount} audit log entries verified with zero tampering.`
                : `Integrity Warning — Hash chain mismatch detected at audit entry #${chainResult.brokenAtId}.`}
            </span>
          </div>
          <button type="button" onClick={() => setChainResult(null)} className="opacity-70 hover:opacity-100">
            <X size={16} />
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Total Audited Events</span>
            <Activity size={16} className="text-[#0E3646] dark:text-sky-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {Number(meta.stats?.total_logs || 0).toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {Number(meta.stats?.total_creates || 0)} creates • {Number(meta.stats?.total_updates || 0)} updates • {Number(meta.stats?.total_deletes || 0)} deletes
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Events Today</span>
            <Clock size={16} className="text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {Number(meta.stats?.today_logs || 0).toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">Recorded in current day</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Active Audited Users</span>
            <User size={16} className="text-sky-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {Number(meta.stats?.unique_users || 0).toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">Distinct user accounts</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Failed / Denied Attempts</span>
            <AlertTriangle size={16} className="text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">
            {Number(meta.stats?.failed_logs || 0).toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">HTTP 4xx / 5xx write attempts</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="label">From Date</label>
            <input
              type="date"
              className="input w-full"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div>
            <label className="label">To Date</label>
            <input
              type="date"
              className="input w-full"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div>
            <label className="label">Module</label>
            <select
              className="input w-full"
              value={moduleName}
              onChange={(e) => {
                setModuleName(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Modules</option>
              {meta.modules.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Action</label>
            <select
              className="input w-full"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Actions</option>
              {meta.actions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Entity Type</label>
            <select
              className="input w-full"
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Entities</option>
              {meta.entities.map((et) => (
                <option key={et} value={et}>
                  {et}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">User</label>
            <select
              className="input w-full"
              value={userId}
              onChange={(e) => {
                setUserId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Users</option>
              {users.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {u.username || u.email}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Outcome</label>
            <select
              className="input w-full"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Outcomes</option>
              <option value="success">Success Only</option>
              <option value="failed">Failed Only</option>
            </select>
          </div>
          <div>
            <label className="label">Search</label>
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                className="input w-full pl-9"
                placeholder="Ref no, user, IP, path..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <button type="button" onClick={resetFilters} className="text-xs text-slate-500 hover:text-slate-800 underline">
            Reset Filters
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table data-no-pagination="true" className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity / Reference</th>
                <th className="px-4 py-3">Outcome</th>
                <th className="px-4 py-3">IP Address</th>
                <th className="px-4 py-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-slate-500">
                    <Loader2 className="animate-spin inline-block mr-2" size={18} />
                    Loading audit trail...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-slate-500">
                    No audit log entries match the selected filters.
                  </td>
                </tr>
              ) : (
                items.map((r) => {
                  const diffObj = parseJsonSafe(r.changed_fields);
                  const diffCount = diffObj ? Object.keys(diffObj).length : 0;
                  return (
                    <tr
                      key={r.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                      onClick={() => openDetail(r.id)}
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                        {r.created_at ? new Date(r.created_at).toLocaleString() : "-"}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                        {r.username || "System"}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {r.module_name}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                            ACTION_BADGE[r.action] || "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {r.action}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {r.entity_type || "-"}
                          {r.ref_no ? (
                            <span className="ml-1.5 text-xs font-mono text-[#0E3646] dark:text-sky-400">
                              {r.ref_no}
                            </span>
                          ) : r.entity_id ? (
                            <span className="ml-1.5 text-xs text-slate-400">#{r.entity_id}</span>
                          ) : null}
                        </div>
                        <div className="text-xs text-slate-400 truncate max-w-xs">
                          {r.http_method} {r.url_path}
                          {diffCount > 0 ? ` • ${diffCount} field${diffCount > 1 ? "s" : ""} changed` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {r.is_success ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 size={14} /> {r.status_code || 200}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                            <XCircle size={14} /> {r.status_code || 500}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono text-slate-500">
                        {r.ip_address || "-"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetail(r.id);
                          }}
                          className="p-1.5 text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-900/30 rounded"
                          title="Inspect Details & Diff"
                        >
                          <Eye size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <div>
            Showing page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong> (
            {Number(pagination.total || 0).toLocaleString()} total entries)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-secondary px-2.5 py-1 inline-flex items-center gap-1 disabled:opacity-40"
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="btn-secondary px-2.5 py-1 inline-flex items-center gap-1 disabled:opacity-40"
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Detail & Diff Modal */}
      {detailOpen && (
        <div
          className="fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-4"
          onClick={() => setDetailOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/60">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <FileDiff size={18} className="text-[#0E3646] dark:text-sky-400" />
                  Audit Entry #{detailEntry?.id || "..."}
                </h3>
                {detailEntry && (
                  <p className="text-xs text-slate-500 mt-0.5">{detailEntry.summary}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X size={20} />
              </button>
            </div>

            {detailLoading ? (
              <div className="p-12 text-center text-slate-500">
                <Loader2 className="animate-spin inline-block mr-2" size={18} />
                Loading entry details...
              </div>
            ) : detailEntry ? (
              <div className="p-6 overflow-y-auto space-y-5">
                {/* Metadata Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200/70 dark:border-slate-800">
                  <div>
                    <div className="text-slate-400 uppercase font-semibold">Timestamp</div>
                    <div className="font-medium mt-0.5">
                      {new Date(detailEntry.created_at).toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 uppercase font-semibold">User</div>
                    <div className="font-medium mt-0.5">{detailEntry.username || "System"}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 uppercase font-semibold">Module / Action</div>
                    <div className="font-medium mt-0.5">
                      {detailEntry.module_name} / {detailEntry.action}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 uppercase font-semibold">Status & Latency</div>
                    <div className="font-medium mt-0.5">
                      HTTP {detailEntry.status_code} ({detailEntry.duration_ms ?? 0} ms)
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-slate-400 uppercase font-semibold">Endpoint</div>
                    <div className="font-mono mt-0.5 break-all">
                      {detailEntry.http_method} {detailEntry.url_path}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 uppercase font-semibold">IP Address</div>
                    <div className="font-mono mt-0.5">{detailEntry.ip_address || "-"}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 uppercase font-semibold">SHA-256 Hash</div>
                    <div className="font-mono mt-0.5 truncate" title={detailEntry.entry_hash || ""}>
                      {detailEntry.entry_hash ? `${detailEntry.entry_hash.slice(0, 14)}…` : "-"}
                    </div>
                  </div>
                </div>

                {/* Tabs */}
                <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800">
                  {[
                    { key: "diff", label: "Field Changes", icon: <FileDiff size={14} /> },
                    { key: "payload", label: "Before / After JSON", icon: <Activity size={14} /> },
                    {
                      key: "timeline",
                      label: `Record Timeline (${detailTimeline.length})`,
                      icon: <History size={14} />,
                    },
                  ].map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setDetailTab(t.key)}
                      className={`px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 border-b-2 transition-colors ${
                        detailTab === t.key
                          ? "border-[#0E3646] text-[#0E3646] dark:border-sky-400 dark:text-sky-400"
                          : "border-transparent text-slate-500 hover:text-slate-700"
                      }`}
                    >
                      {t.icon} {t.label}
                    </button>
                  ))}
                </div>

                {detailTab === "diff" && (
                  <div>
                    {parsedDiff && Object.keys(parsedDiff).length > 0 ? (
                      <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase">
                            <tr>
                              <th className="px-4 py-2.5">Field</th>
                              <th className="px-4 py-2.5">Before</th>
                              <th className="px-4 py-2.5">After</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {Object.entries(parsedDiff).map(([field, change]) => (
                              <tr key={field}>
                                <td className="px-4 py-2.5 font-mono font-semibold text-slate-700 dark:text-slate-200">
                                  {field}
                                </td>
                                <td className="px-4 py-2.5 bg-rose-50/60 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 font-mono break-all">
                                  {formatVal(change?.from)}
                                </td>
                                <td className="px-4 py-2.5 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 font-mono break-all">
                                  {formatVal(change?.to)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="text-sm text-slate-500 py-6 text-center bg-slate-50 dark:bg-slate-800/30 rounded-lg">
                        No field-level diff recorded for this action (inspect the <strong>Before / After JSON</strong> tab for full payload).
                      </div>
                    )}
                  </div>
                )}

                {detailTab === "payload" && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs font-semibold uppercase text-slate-500 mb-1.5">
                        Before Snapshot (old_values)
                      </div>
                      <pre className="text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 overflow-auto max-h-80 font-mono">
                        {parsedOld ? JSON.stringify(parsedOld, null, 2) : "null"}
                      </pre>
                    </div>
                    <div>
                      <div className="text-xs font-semibold uppercase text-slate-500 mb-1.5">
                        Submitted / After Payload (new_values)
                      </div>
                      <pre className="text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 overflow-auto max-h-80 font-mono">
                        {parsedNew ? JSON.stringify(parsedNew, null, 2) : "null"}
                      </pre>
                    </div>
                  </div>
                )}

                {detailTab === "timeline" && (
                  <div className="space-y-2">
                    {detailTimeline.length === 0 ? (
                      <div className="text-sm text-slate-500 py-6 text-center">
                        No other audit events found for this record.
                      </div>
                    ) : (
                      detailTimeline.map((t) => (
                        <div
                          key={t.id}
                          onClick={() => openDetail(t.id)}
                          className={`p-3 rounded-lg border cursor-pointer flex items-center justify-between text-xs ${
                            t.id === detailEntry.id
                              ? "border-[#0E3646] bg-[#0E3646]/5 dark:border-sky-500 dark:bg-sky-950/20"
                              : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`px-2 py-0.5 rounded-full font-semibold ${
                                ACTION_BADGE[t.action] || "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {t.action}
                            </span>
                            <div>
                              <div className="font-medium text-slate-800 dark:text-slate-200">
                                {t.summary}
                              </div>
                              <div className="text-slate-500">
                                by {t.username} • {new Date(t.created_at).toLocaleString()}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono text-slate-400">#{t.id}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
