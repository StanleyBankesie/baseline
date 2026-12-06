import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";
import { 
  ArrowLeft, FileSpreadsheet, FileText, ClipboardList, CheckSquare, 
  AlertTriangle, CheckCircle2, Layers
} from "lucide-react";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";

export default function FMInspectionChecklistReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [reportData, setReportData] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [activeTab, setActiveTab] = useState("templates");
  const [filters, setFilters] = useState({
    templateId: ""
  });

  useEffect(() => {
    fetchTemplates();
  }, []);

  useEffect(() => {
    fetchReport();
  }, [filters]);

  const fetchTemplates = async () => {
    try {
      const res = await api.get("/facilities/checklists/templates");
      setTemplates(res.data?.data || []);
    } catch {}
  };

  const fetchReport = async () => {
    try {
      setLoading(true);
      const cleanParams = {};
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== "" && v !== null && v !== undefined) cleanParams[k] = v;
      });
      const res = await api.get("/facilities/reports/checklist-inspections", { params: cleanParams });
      setReportData(res.data?.data || null);
    } catch {
      toast.error("Failed to load checklist inspections report");
    } finally {
      setLoading(false);
    }
  };

  const handleExportExcel = () => {
    if (!reportData?.execution_logs?.length) {
      toast.warn("No checklist logs to export");
      return;
    }
    const rows = reportData.execution_logs.map((log) => ({
      "Execution ID": log.id,
      "Work Order #": log.job_order_no || `WO-${log.work_order_id}`,
      Property: log.property_name || "",
      "Template Name": log.template_name || "",
      "Overall Result": log.overall_result || "",
      "Completed By": log.completed_by_name || "",
      "Completed Date": log.completed_at || "",
      Notes: log.overall_notes || "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ChecklistInspections");
    XLSX.writeFile(wb, `Checklist_Inspections_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success("Excel report exported successfully");
  };

  const handleExportPDF = () => {
    if (!reportData?.execution_logs?.length) {
      toast.warn("No checklist logs to export");
      return;
    }
    const doc = new jsPDF("l", "mm", "a4");
    doc.setFontSize(14);
    doc.text("Equipment PPM & Inspection Checklists Compliance Report", 14, 16);
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, 14, 22);

    const head = [["Execution ID", "Work Order #", "Property", "Template Name", "Overall Result", "Completed By", "Completed Date", "Notes"]];
    const body = reportData.execution_logs.map((log) => [
      log.id,
      log.job_order_no || `WO-${log.work_order_id}`,
      log.property_name || "",
      log.template_name || "",
      log.overall_result || "",
      log.completed_by_name || "",
      log.completed_at ? new Date(log.completed_at).toLocaleDateString() : "",
      log.overall_notes || "",
    ]);

    autoTable(doc, {
      head,
      body,
      startY: 28,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [14, 54, 70] },
    });
    doc.save(`Checklist_Inspections_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
    toast.success("PDF report exported successfully");
  };

  const summary = reportData?.summary || {};

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header with Back Button */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-750 transition"
            title="Go Back"
          >
            <ArrowLeft size={14} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl">
                <ClipboardList className="w-5 h-5" />
              </span>
              Equipment PPM & Inspection Checklists Compliance Report
            </h1>
            <p className="text-slate-500 text-xs mt-1">
              Digital operating procedure execution logs, quality pass/fail rates, critical out-of-range sensor readings, and corrective actions.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportPDF}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-xs transition"
          >
            <FileText size={14} />
            Export PDF
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs transition"
          >
            <FileSpreadsheet size={14} />
            Export Excel
          </button>
        </div>
      </div>

      {/* Default Page Card Design */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">
        {[
          {
            label: "Total Checklists Executed",
            val: (
              <span className="inline-flex items-baseline gap-1.5">
                <span>{summary.total_executions || 0}</span>
                <span className="text-xs font-normal text-slate-400">audits</span>
              </span>
            ),
            sub: "Completed by on-site field technicians",
            icon: <ClipboardList size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700 text-white",
          },
          {
            label: "Inspection Pass Rate",
            val: (
              <span className="inline-flex items-baseline gap-1.5">
                <span className={summary.pass_rate_pct >= 90 ? "text-emerald-600 dark:text-emerald-400" : summary.pass_rate_pct >= 75 ? "text-amber-500" : "text-rose-600"}>
                  {summary.pass_rate_pct ?? 100}%
                </span>
                <span className="text-xs font-normal text-slate-400">passed</span>
              </span>
            ),
            sub: `${summary.passed_count || 0} passed • ${summary.failed_count || 0} failed`,
            icon: <CheckCircle2 size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
          },
          {
            label: "Critical Out-of-Range Flags",
            val: (
              <span className="inline-flex items-baseline gap-1.5">
                <span className={summary.out_of_range_items > 0 ? "text-rose-600" : "text-emerald-600 dark:text-emerald-400"}>
                  {summary.out_of_range_items || 0}
                </span>
                <span className="text-xs font-medium text-rose-500">Readings</span>
              </span>
            ),
            sub: "Voltages, pressures, temperatures beyond thresholds",
            icon: <AlertTriangle size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500 text-white",
          },
          {
            label: "Active Standard Templates",
            val: (
              <span className="inline-flex items-baseline gap-1.5">
                <span className="text-emerald-600 dark:text-emerald-400">{reportData?.templates?.length || 0}</span>
                <span className="text-xs font-normal text-slate-400">SOP forms</span>
              </span>
            ),
            sub: "Across electrical, HVAC, plumbing, safety lines",
            icon: <Layers size={20} className="stroke-[2.5]" />,
            color: "bg-sky-600 dark:bg-sky-500 text-white",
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
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                {stat.sub}
              </p>
            </div>
            <div className={`p-3 rounded-full text-white ${stat.color} shadow-sm shrink-0`}>
              {stat.icon}
            </div>
          </div>
        ))}
      </MobileMovingCarousel>

      {/* Filter Toolbar (Auto-applies on change) */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap gap-4 items-center">
        <div className="flex items-center gap-2">
          <CheckSquare size={15} className="text-slate-400" />
          <select
            value={filters.templateId}
            onChange={(e) => setFilters({ ...filters, templateId: e.target.value })}
            className="bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition"
          >
            <option value="">All Inspection Templates</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>{t.template_name}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="p-16 flex justify-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          {/* Section Switcher (matches Properties, Estates & Onboarding) */}
          <div className="flex items-center justify-start overflow-x-auto">
            <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
              {[
                { key: "templates", label: `Performance by Checklist SOP Template (${reportData?.templates?.length || 0})`, icon: <CheckSquare size={14} /> },
                { key: "logs", label: `Recent On-Site Inspection Execution Logs (${reportData?.execution_logs?.length || 0})`, icon: <ClipboardList size={14} /> },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 whitespace-nowrap ${
                    activeTab === tab.key
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* SECTION 1: Breakdown by Checklist Template */}
          {activeTab === "templates" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
                <CheckSquare size={16} className="text-emerald-500" />
                Performance by Checklist SOP Template
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Template Code</th>
                    <th className="px-4 py-3">Template Name</th>
                    <th className="px-4 py-3">Service Line</th>
                    <th className="px-4 py-3">Times Executed</th>
                    <th className="px-4 py-3">Passed</th>
                    <th className="px-4 py-3">Failed</th>
                    <th className="px-4 py-3">Pass Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {reportData?.templates?.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                        No checklist templates found.
                      </td>
                    </tr>
                  ) : (
                    reportData?.templates?.map((t) => (
                      <tr key={t.template_id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                        <td className="px-4 py-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {t.template_code}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-200">{t.template_name}</td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-[10px] text-slate-500">
                            {t.service_line?.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{t.times_executed}</td>
                        <td className="px-4 py-3 text-emerald-600 dark:text-emerald-400 font-bold">{t.passed_count}</td>
                        <td className={`px-4 py-3 ${t.failed_count > 0 ? "text-rose-600 font-bold" : "text-slate-500"}`}>{t.failed_count}</td>
                        <td className="px-4 py-3">
                          <span className={`font-bold ${t.pass_rate >= 90 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-500"}`}>
                            {t.pass_rate}%
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {/* SECTION 2: Detailed Execution Logs */}
          {activeTab === "logs" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                Recent On-Site Inspection Execution Logs
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Execution ID</th>
                    <th className="px-4 py-3">Work Order #</th>
                    <th className="px-4 py-3">Property</th>
                    <th className="px-4 py-3">Inspection Template</th>
                    <th className="px-4 py-3">Completed By</th>
                    <th className="px-4 py-3">Completed At</th>
                    <th className="px-4 py-3">Overall Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {reportData?.execution_logs?.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                        No inspection logs recorded yet.
                      </td>
                    </tr>
                  ) : (
                    reportData?.execution_logs?.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                        <td className="px-4 py-3 font-mono text-slate-500">#{log.id}</td>
                        <td className="px-4 py-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {log.job_order_no || `WO-${log.work_order_id}`}
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{log.property_name || "—"}</td>
                        <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">{log.template_name}</td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{log.completed_by_name || "Technician"}</td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{log.completed_at ? new Date(log.completed_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : "—"}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            log.overall_result === 'PASS' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' :
                            log.overall_result === 'FAIL' ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400' :
                            'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                          }`}>
                            {log.overall_result}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          )}
        </>
      )}
    </div>
  );
}
