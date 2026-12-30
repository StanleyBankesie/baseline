import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
  Users,
  ShieldAlert,
  CheckCircle2,
  ChevronLeft,
  Search,
  Filter,
  FileSpreadsheet,
  Laptop,
  AlertTriangle,
} from "lucide-react";
import { api } from "@/api/client.js";
import { toast } from "react-toastify";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";

export default function BiometricAnalyticsPage() {
  const [data, setData] = useState({
    metrics: {
      total_employees: 0,
      enrolled_employees: 0,
      enrollment_rate: 0,
      today_biometric_attendances: 0,
      spoof_attempts_blocked_30d: 0,
      failed_verifications_30d: 0,
      active_devices: 0,
    },
    recent_logs: [],
    audit_logs: [],
  });
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("verifications"); // verifications | audit
  const [searchTerm, setSearchTerm] = useState("");
  const [resultFilter, setResultFilter] = useState("ALL");

  useEffect(() => {
    setLoading(true);
    api
      .get("/hr/biometrics/analytics")
      .then((res) => {
        if (res.data) setData(res.data);
      })
      .catch(() => toast.error("Failed to load biometric analytics"))
      .finally(() => setLoading(false));
  }, []);

  const filteredLogs = (data.recent_logs || []).filter((log) => {
    const matchesSearch =
      !searchTerm ||
      log.employee_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.emp_code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.failure_reason?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesResult = resultFilter === "ALL" || log.result === resultFilter;
    return matchesSearch && matchesResult;
  });

  const exportCSV = () => {
    if (!filteredLogs.length) return;
    const headers = ["Timestamp", "Employee", "Emp Code", "Operation", "Result", "Confidence", "Liveness", "Latency (ms)", "Reason"];
    const rows = filteredLogs.map((l) => [
      new Date(l.created_at).toLocaleString(),
      `"${l.employee_name || "Unmatched"}"`,
      l.emp_code || "",
      l.operation_type,
      l.result,
      l.recognition_confidence ? `${(Number(l.recognition_confidence) * 100).toFixed(1)}%` : "",
      l.liveness_confidence ? `${(Number(l.liveness_confidence) * 100).toFixed(1)}%` : "",
      l.latency_ms || "",
      `"${l.failure_reason || ""}"`,
    ]);
    const csv = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csv);
    link.download = `biometric_v2_logs_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <Link
            to="/human-resources"
            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 mb-0.5"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Back to Human Resources
          </Link>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-600" /> Biometric Monitoring &amp; Audit Reports
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/human-resources/biometric-enrollment" className="btn-primary btn-sm px-3">
            Manage Enrollments
          </Link>
          <button type="button" onClick={exportCSV} className="btn-secondary btn-sm flex items-center gap-1.5 px-3">
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Export CSV
          </button>
        </div>
      </div>

      {/* Application Report KPI Cards */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-5" gapClass="gap-3">
        {[
          {
            label: "Enrolled Workforce",
            val: `${data.metrics.enrolled_employees} / ${data.metrics.total_employees}`,
            sub: `${data.metrics.enrollment_rate}% Coverage`,
            icon: <Users size={18} className="stroke-[2.5]" />,
            color: "bg-brand-900 text-white",
          },
          {
            label: "Today's Scans",
            val: data.metrics.today_biometric_attendances,
            sub: "Verified today",
            icon: <CheckCircle2 size={18} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
          },
          {
            label: "Spoofs Blocked (30d)",
            val: data.metrics.spoof_attempts_blocked_30d,
            sub: "Liveness rejections",
            icon: <ShieldAlert size={18} className="stroke-[2.5]" />,
            color: "bg-rose-600 text-white",
          },
          {
            label: "Failed Scans (30d)",
            val: data.metrics.failed_verifications_30d,
            sub: "No match / quality",
            icon: <AlertTriangle size={18} className="stroke-[2.5]" />,
            color: "bg-amber-500 text-white",
          },
          {
            label: "Active Devices",
            val: data.metrics.active_devices,
            sub: "Authorized terminals",
            icon: <Laptop size={18} className="stroke-[2.5]" />,
            color: "bg-sky-600 text-white",
          },
        ].map((stat, i) => (
          <div
            key={i}
            className="card p-4 flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
          >
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
                {stat.label}
              </p>
              <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">{stat.val}</p>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">{stat.sub}</p>
            </div>
            <div className={`p-2.5 rounded-full shadow-sm shrink-0 ${stat.color}`}>{stat.icon}</div>
          </div>
        ))}
      </MobileMovingCarousel>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab("verifications")}
          className={`px-4 py-2 text-xs font-semibold border-b-2 ${
            activeTab === "verifications"
              ? "border-[#0E3646] text-[#0E3646] dark:text-emerald-400 dark:border-emerald-400"
              : "border-transparent text-slate-500"
          }`}
        >
          Verification &amp; Recognition Logs ({data.recent_logs?.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("audit")}
          className={`px-4 py-2 text-xs font-semibold border-b-2 ${
            activeTab === "audit"
              ? "border-[#0E3646] text-[#0E3646] dark:text-emerald-400 dark:border-emerald-400"
              : "border-transparent text-slate-500"
          }`}
        >
          Enrollment &amp; Security Audit Trail ({data.audit_logs?.length || 0})
        </button>
      </div>

      {activeTab === "verifications" ? (
        <>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search employee or reason..."
                className="input w-full pl-9 text-xs"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select className="input text-xs" value={resultFilter} onChange={(e) => setResultFilter(e.target.value)}>
                <option value="ALL">All Outcomes</option>
                <option value="SUCCESS">Success</option>
                <option value="FAILED_LIVENESS">Liveness Failed</option>
                <option value="UNKNOWN_EMPLOYEE">Not Recognized</option>
                <option value="FAILED_QUALITY">Poor Quality</option>
                <option value="DUPLICATE_PREVENTED">Duplicate Prevented</option>
              </select>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-slate-800/60 uppercase font-semibold text-[10px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Operation</th>
                    <th className="px-4 py-3">Result</th>
                    <th className="px-4 py-3">Confidence</th>
                    <th className="px-4 py-3">Liveness</th>
                    <th className="px-4 py-3">Latency</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loading ? (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">Loading logs...</td></tr>
                  ) : filteredLogs.length === 0 ? (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">No verification logs found.</td></tr>
                  ) : (
                    filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono text-[11px]">{new Date(log.created_at).toLocaleString()}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                          {log.employee_name || "Unmatched"}
                          {log.emp_code && <span className="block text-[10px] font-mono text-slate-400">{log.emp_code}</span>}
                        </td>
                        <td className="px-4 py-3">{log.operation_type}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              log.result === "SUCCESS"
                                ? "bg-emerald-50 text-emerald-700"
                                : log.result === "FAILED_LIVENESS"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {log.result}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">
                          {log.recognition_confidence ? `${(Number(log.recognition_confidence) * 100).toFixed(1)}%` : "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">
                          {log.liveness_confidence ? `${(Number(log.liveness_confidence) * 100).toFixed(1)}%` : "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">{log.latency_ms ? `${log.latency_ms} ms` : "—"}</td>
                        <td className="px-4 py-3 text-[11px] text-slate-500 max-w-xs truncate">{log.failure_reason || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-800/60 uppercase font-semibold text-[10px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target Employee</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data.audit_logs || []).length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No audit events recorded yet.</td></tr>
                ) : (
                  data.audit_logs.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-mono text-[11px]">{new Date(a.created_at).toLocaleString()}</td>
                      <td className="px-4 py-3 font-semibold">{a.action}</td>
                      <td className="px-4 py-3">{a.employee_name || "—"} {a.emp_code ? `(${a.emp_code})` : ""}</td>
                      <td className="px-4 py-3">{a.reason || "—"}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-400">{a.ip_address || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
