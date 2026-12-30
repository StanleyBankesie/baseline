/**
 * @fileoverview AttendanceDashboard component.
 * Standardized to OmniSuite 3-Tier Application Page Design (Header -> KPI Cards -> Filter Toolbar & Table)
 * with live Biometric Attendance 2.0 & GPS/Branch location visibility.
 */

import React from "react";
import { Link } from "react-router-dom";
import {
  ChevronLeft,
  Camera,
  UserCheck,
  BarChart3,
  Plus,
  Users,
  List,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  CalendarOff,
  Clock,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import { Guard } from "../../../../hooks/usePermissions.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";

export default function AttendanceDashboard() {
  const [summary, setSummary] = React.useState({
    present: 0,
    absent: 0,
    onLeave: 0,
    late: 0,
  });
  const [filters, setFilters] = React.useState({
    from_date: new Date().toISOString().slice(0, 10),
    to_date: new Date().toISOString().slice(0, 10),
    q: "",
  });
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/hr/attendance", { params: filters });
      const arr = res?.data?.items || [];
      setItems(arr);
      const s = { present: 0, absent: 0, onLeave: 0, late: 0 };
      for (const a of arr) {
        if (a.status === "PRESENT") s.present++;
        else if (a.status === "ABSENT") s.absent++;
        else if (a.status === "ON_LEAVE") s.onLeave++;
        else if (a.status === "LATE") s.late++;
      }
      setSummary(s);
    } catch {
      toast.error("Failed to load attendance");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  React.useEffect(() => {
    load();
  }, [filters.from_date, filters.to_date]);

  return (
    <Guard moduleKey="human-resources">
      <div className="p-4 max-w-7xl mx-auto space-y-4">
        {/* TIER 1: Concise Single-Row Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="min-w-0">
            <Link
              to="/human-resources"
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 mb-0.5"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Back to Human Resources
            </Link>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
              Time &amp; Attendance
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              to="/human-resources/biometric-clock"
              className="btn-primary btn-sm inline-flex items-center gap-1.5 px-3"
            >
              <Camera className="w-3.5 h-3.5" /> Biometric
            </Link>
            <Link
              to="/human-resources/biometric-enrollment"
              className="btn-secondary btn-sm inline-flex items-center gap-1.5 px-2.5"
            >
              <UserCheck className="w-3.5 h-3.5" /> Enroll
            </Link>
            <Link
              to="/human-resources/biometric-analytics"
              className="btn-secondary btn-sm inline-flex items-center gap-1.5 px-2.5"
            >
              <BarChart3 className="w-3.5 h-3.5" /> Reports
            </Link>
            <Link
              to="/human-resources/attendance/list"
              className="btn-secondary btn-sm inline-flex items-center gap-1.5 px-2.5"
            >
              <List className="w-3.5 h-3.5" /> List
            </Link>
            <Link
              to="/human-resources/attendance/bulk"
              className="btn-secondary btn-sm inline-flex items-center gap-1.5 px-2.5"
            >
              <Users className="w-3.5 h-3.5" /> Bulk
            </Link>
            <Link
              to="/human-resources/attendance/new"
              className="btn-primary btn-sm inline-flex items-center gap-1.5 px-3"
            >
              <Plus className="w-3.5 h-3.5" /> New Entry
            </Link>
          </div>
        </div>

        {/* TIER 2: Application Report KPI Cards */}
        <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">
          {[
            {
              label: "Present",
              val: summary.present,
              icon: <CheckCircle2 size={20} className="stroke-[2.5]" />,
              color: "bg-emerald-600 text-white",
            },
            {
              label: "Absent",
              val: summary.absent,
              icon: <XCircle size={20} className="stroke-[2.5]" />,
              color: "bg-rose-600 text-white",
            },
            {
              label: "On Leave",
              val: summary.onLeave,
              icon: <CalendarOff size={20} className="stroke-[2.5]" />,
              color: "bg-sky-600 text-white",
            },
            {
              label: "Late",
              val: summary.late,
              icon: <Clock size={20} className="stroke-[2.5]" />,
              color: "bg-amber-500 text-white",
            },
          ].map((stat, i) => (
            <div
              key={i}
              className="card p-4 flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  {stat.label}
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                  {stat.val}
                </p>
              </div>
              <div className={`p-3 rounded-full shadow-sm shrink-0 ${stat.color}`}>
                {stat.icon}
              </div>
            </div>
          ))}
        </MobileMovingCarousel>

        {/* TIER 3: Dedicated Filter Toolbar + Attendance Table */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-end gap-3">
            <div className="w-full md:w-44">
              <label className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">
                From Date
              </label>
              <AntDateTimeInput
                type="date"
                className="input w-full"
                value={filters.from_date}
                onChange={(e) => setFilters({ ...filters, from_date: e.target.value })}
              />
            </div>

            <div className="w-full md:w-44">
              <label className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">
                To Date
              </label>
              <AntDateTimeInput
                type="date"
                className="input w-full"
                value={filters.to_date}
                onChange={(e) => setFilters({ ...filters, to_date: e.target.value })}
              />
            </div>

            <div className="flex-1">
              <label className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">
                Employee Search
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  className="input w-full pl-9"
                  placeholder="Search by employee name or code..."
                  value={filters.q}
                  onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") load();
                  }}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={load}
                className="btn-primary text-xs px-4"
                disabled={loading}
              >
                Filter
              </button>
              <button
                type="button"
                onClick={load}
                className="btn-secondary btn-icon"
                title="Refresh attendance"
                disabled={loading}
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-800/60 uppercase font-semibold text-[10px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Clock In</th>
                  <th className="px-4 py-3">Clock Out</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3">Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="text-center py-10 text-slate-400">
                      Loading attendance records...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-10 text-slate-400">
                      No attendance records found for the selected date range.
                    </td>
                  </tr>
                ) : (
                  items.map((it) => {
                    const hasCoords = it.latitude != null && it.longitude != null;
                    return (
                      <tr
                        key={it.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {it.first_name} {it.last_name}
                          </div>
                          {it.emp_code && (
                            <div className="text-[10px] font-mono text-slate-400">{it.emp_code}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">
                          {new Date(it.attendance_date).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                              it.status === "PRESENT"
                                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400"
                                : it.status === "ABSENT"
                                ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400"
                                : it.status === "ON_LEAVE"
                                ? "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-400"
                                : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400"
                            }`}
                          >
                            {it.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">
                          {it.clock_in ? new Date(it.clock_in).toLocaleTimeString() : "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">
                          {it.clock_out ? new Date(it.clock_out).toLocaleTimeString() : "—"}
                        </td>
                        <td className="px-4 py-3">
                          {it.face_verified ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400">
                              <ShieldCheck className="w-3 h-3" /> Biometric Face
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">Manual</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            {it.location_status === "IN_LOCATION" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400">
                                <MapPin className="w-3 h-3" /> At Work
                                {it.location_distance_meters != null ? ` (${it.location_distance_meters}m)` : ""}
                              </span>
                            ) : it.location_status === "OUT_OF_LOCATION" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400">
                                <MapPin className="w-3 h-3" /> Outside Location
                                {it.location_distance_meters != null ? ` (${it.location_distance_meters}m)` : ""}
                              </span>
                            ) : it.location_status === "NO_GPS" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-500">
                                No GPS
                              </span>
                            ) : it.location_name ? (
                              <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                                {it.location_name}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
                            )}
                            {hasCoords && (
                              <a
                                href={`https://www.google.com/maps?q=${it.latitude},${it.longitude}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] font-mono text-sky-600 hover:underline block"
                              >
                                {Number(it.latitude).toFixed(5)}, {Number(it.longitude).toFixed(5)}
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Guard>
  );
}
