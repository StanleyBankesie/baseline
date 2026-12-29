/**
 * @fileoverview HR VisitorsLogReportPage component.
 * Serves as both the Visitors Log list and report page in the HR module,
 * conforming to the application report page design with Profit & Loss style KPI cards,
 * automatic filter toolbar, Excel/Print export, and view/edit actions.
 */

import React, { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import * as XLSX from "xlsx";
import { toast } from "react-toastify";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  UserCheck,
  ArrowLeft,
  ChevronRight,
  Users,
  FileSpreadsheet,
  Printer,
  RotateCcw,
  Calendar,
  Clock,
  Building2,
  Search,
  Filter,
} from "lucide-react";
import { api } from "../../../../api/client.js";
import { useViewMode } from "@/hooks/useViewMode";
import ViewToggle from "@/components/ViewToggle";
import AntDateTimeInput, { toDayjsValue } from "@/components/common/AntDateTimeInput.jsx";

const EMPTY_FILTERS = {
  from: "",
  to: "",
  from_time: "",
  to_time: "",
  status: "",
  department: "",
  search: "",
};

export default function VisitorsLogReportPage() {
  const [viewMode, setViewMode] = useViewMode();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [departments, setDepartments] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    completed: 0,
    today: 0,
  });

  const loadVisitors = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (filters.from) params.from = filters.from;
      if (filters.to) params.to = filters.to;
      if (filters.from_time) params.from_time = filters.from_time;
      if (filters.to_time) params.to_time = filters.to_time;
      if (filters.status) params.status = filters.status;
      if (filters.department) params.department = filters.department;
      if (filters.search) params.search = filters.search;

      const res = await api.get("/visitors", { params });
      setItems(res.data?.items || []);
    } catch (e) {
      setError(e?.response?.data?.message || "Failed to load visitors log");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  const loadStats = useCallback(async () => {
    try {
      const res = await api.get("/visitors/dashboard/stats");
      setStats({
        total: res.data?.stats?.total_visitors || 0,
        active: res.data?.stats?.active_visitors || 0,
        completed: res.data?.stats?.completed_visits || 0,
        today: res.data?.stats?.today_visitors || 0,
      });
    } catch {
      // Silent fail for stats
    }
  }, []);

  const loadDepartments = useCallback(async () => {
    try {
      const res = await api.get("/admin/departments");
      const list = Array.isArray(res.data?.items) ? res.data.items : [];
      const names = list
        .map((d) => String(d.name || d.dept_name || d.code || "").trim())
        .filter(Boolean);
      setDepartments(Array.from(new Set(names)));
    } catch {
      // Silent fail
    }
  }, []);

  useEffect(() => {
    loadVisitors();
  }, [loadVisitors]);

  useEffect(() => {
    loadStats();
    loadDepartments();
  }, [loadStats, loadDepartments]);

  function formatTime(time) {
    if (!time) return "-";
    const d = toDayjsValue(time, "time");
    return d ? d.format("hh:mm A") : time;
  }

  function formatDate(date) {
    if (!date) return "-";
    return new Date(date).toLocaleDateString();
  }

  const hasActiveFilters = Object.values(filters).some(Boolean);

  function exportExcel() {
    if (!items.length) return toast.info("No visitor records to export");
    try {
      const rows = items.map((item, idx) => ({
        "#": idx + 1,
        "Visitor Name": item.visitor_name || "-",
        Phone: item.phone_number || "-",
        Organisation: item.organisation || "-",
        Department: item.department_visited || "-",
        "Temp Address": item.temp_address || "-",
        Date: formatDate(item.visit_date),
        "Time In": formatTime(item.time_in),
        "Time Out": formatTime(item.time_out),
        Purpose: item.purpose || "-",
        Status: item.status || "-",
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Visitors Log");
      XLSX.writeFile(
        wb,
        `Visitors_Log_Report_${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
    } catch {
      toast.error("Failed to export Excel file");
    }
  }

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-8">
      {/* Breadcrumb Bar */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium pt-1 print:hidden"
      >
        <Link
          to="/human-resources"
          className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
        >
          Human Resources
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <Link
          to="/human-resources/reports"
          className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
        >
          Reports
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-800 dark:text-slate-200 font-semibold">
          Visitors Log Report
        </span>
      </nav>

      {/* Standard Report Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-white dark:bg-slate-900 px-4 py-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/70 border border-brand-100 dark:border-brand-900 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Visitors Log Report
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Filter, review, and export visitor check-in and check-out logs
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={exportExcel}
            className="btn-success h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5"
            data-rbac-exempt="true"
          >
            <FileSpreadsheet size={15} />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-secondary h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5"
            data-rbac-exempt="true"
          >
            <Printer size={15} />
            <span>Print</span>
          </button>
          <Link
            to="/human-resources"
            className="btn-secondary h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={14} />
            <span>Back to Menu</span>
          </Link>
        </div>
      </div>

      {/* Automatic Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-xs border border-slate-200/90 dark:border-slate-800 print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3 items-end">
          <div className="min-w-0">
            <label className="label text-[11px] flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-brand" />
              From Date
            </label>
            <AntDateTimeInput
              type="date"
              className="input text-xs h-9 w-full min-w-0"
              value={filters.from}
              onChange={(e) =>
                setFilters((f) => ({ ...f, from: e.target.value }))
              }
            />
          </div>
          <div className="min-w-0">
            <label className="label text-[11px] flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-brand" />
              From Time
            </label>
            <AntDateTimeInput
              type="time"
              className="input text-xs h-9 w-full min-w-0"
              value={filters.from_time}
              onChange={(e) =>
                setFilters((f) => ({ ...f, from_time: e.target.value }))
              }
            />
          </div>
          <div className="min-w-0">
            <label className="label text-[11px] flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-brand" />
              To Date
            </label>
            <AntDateTimeInput
              type="date"
              className="input text-xs h-9 w-full min-w-0"
              value={filters.to}
              onChange={(e) =>
                setFilters((f) => ({ ...f, to: e.target.value }))
              }
            />
          </div>
          <div className="min-w-0">
            <label className="label text-[11px] flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-brand" />
              To Time
            </label>
            <AntDateTimeInput
              type="time"
              className="input text-xs h-9 w-full min-w-0"
              value={filters.to_time}
              onChange={(e) =>
                setFilters((f) => ({ ...f, to_time: e.target.value }))
              }
            />
          </div>
          <div className="min-w-0">
            <label className="label text-[11px] flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-brand" />
              Status
            </label>
            <select
              className="input text-xs h-9 w-full min-w-0"
              value={filters.status}
              onChange={(e) =>
                setFilters((f) => ({ ...f, status: e.target.value }))
              }
            >
              <option value="">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </div>
          <div className="min-w-0">
            <label className="label text-[11px] flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-brand" />
              Department
            </label>
            <select
              className="input text-xs h-9 w-full min-w-0"
              value={filters.department}
              onChange={(e) =>
                setFilters((f) => ({ ...f, department: e.target.value }))
              }
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0 sm:col-span-2 md:col-span-3 lg:col-span-2 xl:col-span-1">
            <label className="label text-[11px] flex items-center gap-1">
              <Search className="w-3.5 h-3.5 text-brand" />
              Search
            </label>
            <input
              type="text"
              className="input text-xs h-9 w-full min-w-0"
              placeholder="Name, phone, org..."
              value={filters.search}
              onChange={(e) =>
                setFilters((f) => ({ ...f, search: e.target.value }))
              }
            />
          </div>
        </div>
      </div>

      {/* KPI Summary Cards (Profit & Loss Report Card Design) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Total Visitors
            </span>
            <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
              <UserCheck size={18} />
            </span>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">
            {stats.total}
          </div>
          <div className="text-xs text-slate-400 mt-2">
            {items.length} record(s) shown
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Active (Checked In)
            </span>
            <span className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Activity size={18} />
            </span>
          </div>
          <div className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 mt-2">
            {stats.active}
          </div>
          <div className="text-xs text-slate-400 mt-2">Currently on site</div>
        </div>

        <div className="rounded-2xl p-5 shadow-sm flex flex-col justify-between text-white bg-gradient-to-br from-emerald-500 to-emerald-600">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white/85 uppercase tracking-wider">
              Completed Visits
            </span>
            <span className="w-9 h-9 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
              <CheckCircle2 size={18} />
            </span>
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">
            {stats.completed}
          </div>
          <div className="text-xs font-semibold text-white/90 mt-2">
            Signed out
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Today&apos;s Visitors
            </span>
            <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <CalendarDays size={18} />
            </span>
          </div>
          <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-2">
            {stats.today}
          </div>
          <div className="text-xs text-slate-400 mt-2">Logged today</div>
        </div>
      </div>

      {/* Report Results Table Container */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/90 dark:border-slate-800 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Visitors Log Records
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              {items.length} records found
            </span>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => setFilters(EMPTY_FILTERS)}
                className="btn-secondary btn-sm text-xs inline-flex items-center gap-1.5"
                data-rbac-exempt="true"
              >
                <RotateCcw size={13} />
                <span>Reset Filters</span>
              </button>
            )}
            <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
          </div>
        </div>

        <div className="p-0">
          {error && (
            <div className="p-3 text-rose-600 bg-rose-50 dark:bg-rose-950/30 border-b border-rose-200 dark:border-rose-900 text-sm">
              {error}
            </div>
          )}

          <div className="overflow-x-auto">
            <table
              className={
                "table " + (viewMode === "grid" ? "table-grid-mode" : "")
              }
            >
              <thead>
                <tr>
                  <th className="whitespace-nowrap">Visitor Name</th>
                  <th className="whitespace-nowrap">Phone</th>
                  <th className="whitespace-nowrap">Organisation</th>
                  <th className="whitespace-nowrap">Department</th>
                  <th className="whitespace-nowrap">Temp Address</th>
                  <th className="whitespace-nowrap">Date</th>
                  <th className="whitespace-nowrap">Time In</th>
                  <th className="whitespace-nowrap">Time Out</th>
                  <th className="whitespace-nowrap">Status</th>
                  <th className="whitespace-nowrap print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="text-center py-8 whitespace-nowrap text-slate-500"
                    >
                      Loading...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="text-center py-8 text-slate-500 whitespace-nowrap"
                    >
                      No visitor records found
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id}>
                      <td className="font-medium whitespace-nowrap">
                        {item.visitor_name}
                      </td>
                      <td className="whitespace-nowrap">
                        {item.phone_number || "-"}
                      </td>
                      <td className="whitespace-nowrap">
                        {item.organisation || "-"}
                      </td>
                      <td className="whitespace-nowrap">
                        {item.department_visited || "-"}
                      </td>
                      <td className="whitespace-nowrap">
                        {item.temp_address || "-"}
                      </td>
                      <td className="whitespace-nowrap">
                        {formatDate(item.visit_date)}
                      </td>
                      <td className="whitespace-nowrap">
                        {formatTime(item.time_in)}
                      </td>
                      <td className="whitespace-nowrap">
                        {formatTime(item.time_out)}
                      </td>
                      <td className="whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                            item.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap print:hidden">
                        <div className="flex gap-2">
                          <Link
                            to={`/human-resources/visitors-log/${item.id}?mode=view`}
                            className="text-brand hover:text-brand-700 text-sm font-medium"
                          >
                            View
                          </Link>
                          <Link
                            to={`/human-resources/visitors-log/${item.id}`}
                            className="text-blue-600 hover:text-blue-700 text-sm font-medium"
                          >
                            Edit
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
    </div>
  );
}
