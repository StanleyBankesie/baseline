import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";
import { 
  ArrowLeft, Download, FileSpreadsheet, FileText, Sparkles, Shield, 
  Bug, Trash2, Building2, Star
} from "lucide-react";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";

export default function FMSoftServicesReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [reportData, setReportData] = useState(null);
  const [properties, setProperties] = useState([]);
  const [filters, setFilters] = useState({
    propertyId: ""
  });

  useEffect(() => {
    fetchProperties();
  }, []);

  useEffect(() => {
    fetchReport();
  }, [filters]);

  const fetchProperties = async () => {
    try {
      const res = await api.get("/facilities/properties");
      setProperties(res.data?.data || []);
    } catch {}
  };

  const fetchReport = async () => {
    try {
      setLoading(true);
      const cleanParams = {};
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== "" && v !== null && v !== undefined) cleanParams[k] = v;
      });
      const res = await api.get("/facilities/reports/soft-services-compliance", { params: cleanParams });
      setReportData(res.data?.data || null);
    } catch {
      toast.error("Failed to load soft services compliance report");
    } finally {
      setLoading(false);
    }
  };

  const handleExportExcel = () => {
    if (!reportData?.properties?.length) {
      toast.warn("No data to export");
      return;
    }
    const rows = reportData.properties.map((p) => ({
      "Property Name": p.property_name || "",
      Code: p.property_code || "",
      "Janitorial Audits": p.janitorial_count || 0,
      "Hygiene Rating": p.avg_janitorial_rating ? `${Number(p.avg_janitorial_rating).toFixed(1)} / 5.0` : "—",
      "Patrol Checkpoints": p.patrol_count || 0,
      "Security Anomalies": p.security_anomalies || 0,
      "Pest Treatments": p.pest_treatments || 0,
      "Waste Manifests": p.waste_manifests || 0,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "SoftServicesCompliance");
    XLSX.writeFile(wb, `Soft_Services_Compliance_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success("Excel report exported successfully");
  };

  const handleExportPDF = () => {
    if (!reportData?.properties?.length) {
      toast.warn("No data to export");
      return;
    }
    const doc = new jsPDF("l", "mm", "a4");
    doc.setFontSize(14);
    doc.text("Soft Facilities Services & Site Operations Compliance Report", 14, 16);
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, 14, 22);

    const head = [["Property Name", "Code", "Janitorial Audits", "Hygiene Rating", "Patrol Checkpoints", "Security Anomalies", "Pest Treatments", "Waste Manifests"]];
    const body = reportData.properties.map((p) => [
      p.property_name || "",
      p.property_code || "",
      p.janitorial_count || 0,
      p.avg_janitorial_rating ? `${Number(p.avg_janitorial_rating).toFixed(1)} / 5.0` : "—",
      p.patrol_count || 0,
      p.security_anomalies || 0,
      p.pest_treatments || 0,
      p.waste_manifests || 0,
    ]);

    autoTable(doc, {
      head,
      body,
      startY: 28,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [14, 54, 70] },
    });
    doc.save(`Soft_Services_Compliance_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
    toast.success("PDF report exported successfully");
  };

  const jan = reportData?.janitorial || {};
  const sec = reportData?.security || {};
  const pest = reportData?.pest_control || {};
  const waste = reportData?.waste || {};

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
                <Sparkles className="w-5 h-5" />
              </span>
              Soft Facilities Services & Site Operations Compliance Report
            </h1>
            <p className="text-slate-500 text-xs mt-1">
              Janitorial hygiene adherence, security patrol checkpoint anomalies, pest infestation control, and waste manifest audits.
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
            label: "Janitorial Quality",
            val: (
              <span className="inline-flex items-baseline gap-1.5">
                <span>{jan.avg_rating || 5.0}</span>
                <span className="text-xs text-amber-500 font-bold inline-flex items-center">
                  <Star size={12} className="fill-amber-400 text-amber-400 mr-0.5" /> / 5.0
                </span>
              </span>
            ),
            sub: (
              <>
                <div>Restroom Sanitized: <span className="font-bold text-emerald-600 dark:text-emerald-400">{jan.restroom_sanitization_rate ?? 0}%</span></div>
                <div>Floors Mopped: <span className="font-bold text-slate-700 dark:text-slate-300">{jan.floor_mopping_rate ?? 0}%</span></div>
                <div>Supplies Restocked: <span className="font-bold text-slate-700 dark:text-slate-300">{jan.supplies_restocked_rate ?? 0}%</span></div>
              </>
            ),
            icon: <Sparkles size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
          },
          {
            label: "Security Rounds",
            val: (
              <span className="inline-flex items-baseline gap-1.5">
                <span className="text-emerald-600 dark:text-emerald-400">{sec.secure_count || 0}</span>
                <span className="text-xs font-normal text-slate-400">/ {sec.total_checkpoints || 0} secure</span>
              </span>
            ),
            sub: (
              <>
                <div>Anomalies: <span className={`font-bold ${sec.anomaly_count > 0 ? "text-rose-600" : "text-emerald-600 dark:text-emerald-400"}`}>{sec.anomaly_count ?? 0} ({sec.anomaly_rate_pct ?? 0}%)</span></div>
                <div>Doors Unlocked: <span className="font-bold text-slate-700 dark:text-slate-300">{sec.doors_unlocked ?? 0}</span></div>
                <div>Breach Attempts: <span className="font-bold text-rose-600">{sec.breach_attempts ?? 0}</span></div>
              </>
            ),
            icon: <Shield size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700 text-white",
          },
          {
            label: "Pest Management",
            val: (
              <span className="inline-flex items-baseline gap-1.5">
                <span className="text-amber-600">{pest.activity_rate_pct || 0}%</span>
                <span className="text-xs font-normal text-slate-400">bait activity</span>
              </span>
            ),
            sub: (
              <>
                <div>Treatments Done: <span className="font-bold text-slate-700 dark:text-slate-300">{pest.total_treatments ?? 0}</span></div>
                <div>Bait Stations: <span className="font-bold text-slate-700 dark:text-slate-300">{pest.total_bait_stations ?? 0}</span></div>
                <div>High Risk Flags: <span className={`font-bold ${pest.high_risk_incidents > 0 ? "text-rose-600" : "text-emerald-600 dark:text-emerald-400"}`}>{pest.high_risk_incidents ?? 0}</span></div>
              </>
            ),
            icon: <Bug size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500 text-white",
          },
          {
            label: "Waste & Sustainability",
            val: (
              <span className="inline-flex items-baseline gap-1.5">
                <span>{waste.total_manifests || 0}</span>
                <span className="text-xs font-normal text-slate-400">manifests</span>
              </span>
            ),
            sub: (
              <>
                <div>General Refuse: <span className="font-bold text-slate-700 dark:text-slate-300">{waste.general_waste_bins ?? 0} bins</span></div>
                <div>Recyclable: <span className="font-bold text-emerald-600 dark:text-emerald-400">{waste.recyclable_bins ?? 0} bins</span></div>
                <div>Hazardous: <span className="font-bold text-rose-600">{waste.hazardous_bins ?? 0} bins</span></div>
              </>
            ),
            icon: <Trash2 size={20} className="stroke-[2.5]" />,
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
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 space-y-0.5">
                {stat.sub}
              </div>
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
          <Building2 size={15} className="text-slate-400" />
          <select
            value={filters.propertyId}
            onChange={(e) => setFilters({ ...filters, propertyId: e.target.value })}
            className="bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition"
          >
            <option value="">All Properties</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>{p.property_name}</option>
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

          {/* Properties Soft Services Compliance Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                Facility Properties Soft Services Audit Summary
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Property Name</th>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Janitorial Audits</th>
                    <th className="px-4 py-3">Hygiene Rating</th>
                    <th className="px-4 py-3">Patrol Checkpoints</th>
                    <th className="px-4 py-3">Security Anomalies</th>
                    <th className="px-4 py-3">Pest Treatments</th>
                    <th className="px-4 py-3">Waste Manifests</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {reportData?.properties?.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                        No soft service audits recorded for the selected filter.
                      </td>
                    </tr>
                  ) : (
                    reportData?.properties?.map((p) => (
                      <tr key={p.property_id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                        <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-200">{p.property_name}</td>
                        <td className="px-4 py-3 font-mono text-slate-400">{p.property_code}</td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">{p.janitorial_count || 0}</span>
                        </td>
                        <td className="px-4 py-3">
                          {p.avg_janitorial_rating ? (
                            <div className="flex items-center gap-1 font-bold text-amber-500">
                              <Star size={12} className="fill-amber-400 text-amber-400" />
                              <span>{Number(p.avg_janitorial_rating).toFixed(1)}</span>
                            </div>
                          ) : "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{p.patrol_count || 0}</td>
                        <td className="px-4 py-3">
                          <span className={`font-bold ${p.security_anomalies > 0 ? "text-rose-600" : "text-slate-500"}`}>
                            {p.security_anomalies || 0}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{p.pest_treatments || 0}</td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{p.waste_manifests || 0}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
