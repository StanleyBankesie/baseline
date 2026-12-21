import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Download, FileSpreadsheet, FileText, Printer, RefreshCw } from "lucide-react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";
import { downloadReportExcel, downloadReportPdf } from "./reportExports.js";

const fmtNum = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const exportColumns = [
  { key: "name", label: "Property" },
  { key: "type", label: "Type" },
  { key: "totalUnits", label: "Total Units" },
  { key: "occupiedUnits", label: "Occupied Units" },
  { key: "vacantUnits", label: "Vacant Units" },
  { key: "occupancyPct", label: "Occupancy %" },
  { key: "totalArea", label: "Total Area (sqm)" },
  { key: "vacantArea", label: "Vacant Area (sqm)" },
  { key: "activeTenants", label: "Tenants" },
  { key: "monthlyRent", label: "Monthly Rent" },
];

export default function OccupancyVacancyReport() {
  const [loading, setLoading] = useState(true);
  const [properties, setProperties] = useState([]);
  const [spaces, setSpaces] = useState([]);
  const [tenants, setTenants] = useState([]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [pRes, sRes, tRes] = await Promise.all([
        api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/spaces").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
      ]);
      setProperties(Array.isArray(pRes.data?.data) ? pRes.data.data : pRes.data?.items || []);
      setSpaces(Array.isArray(sRes.data?.data) ? sRes.data.data : sRes.data?.items || []);
      setTenants(Array.isArray(tRes.data?.data) ? tRes.data.data : tRes.data?.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const rows = useMemo(() => {
    return properties.map((p) => {
      const pSpaces = spaces.filter((s) => String(s.property_id) === String(p.id));
      const occupied = pSpaces.filter(
        (s) => String(s.status || "").toUpperCase() === "OCCUPIED" || s.is_occupied
      );
      const vacant = pSpaces.filter(
        (s) => String(s.status || "").toUpperCase() !== "OCCUPIED" && !s.is_occupied
      );
      const totalArea = pSpaces.reduce((s, sp) => s + Number(sp.area_sqm || sp.size_sqm || 0), 0);
      const vacantArea = vacant.reduce((s, sp) => s + Number(sp.area_sqm || sp.size_sqm || 0), 0);
      const pTenants = tenants.filter((t) => String(t.property_id) === String(p.id));
      const monthlyRent = pTenants.reduce(
        (s, t) => s + Number(t.monthly_rent || t.rent_amount || 0),
        0
      );
      const occPct = pSpaces.length > 0 ? Math.round((occupied.length / pSpaces.length) * 100) : 0;

      return {
        id: p.id,
        name: p.name || p.property_name || `Property #${p.id}`,
        type: p.property_type || "—",
        totalUnits: pSpaces.length,
        occupiedUnits: occupied.length,
        vacantUnits: vacant.length,
        occupancyPct: occPct,
        totalArea,
        vacantArea,
        activeTenants: pTenants.length,
        monthlyRent,
      };
    });
  }, [properties, spaces, tenants]);

  const exportCsv = () => {
    const header = [
      "Property",
      "Type",
      "Total Units",
      "Occupied Units",
      "Vacant Units",
      "Occupancy %",
      "Total Area (sqm)",
      "Vacant Area (sqm)",
      "Tenants",
      "Monthly Rent",
    ];
    const body = rows.map((r) => [
      `"${String(r.name).replace(/"/g, '""')}"`,
      `"${String(r.type).replace(/"/g, '""')}"`,
      r.totalUnits,
      r.occupiedUnits,
      r.vacantUnits,
      `${r.occupancyPct}%`,
      r.totalArea,
      r.vacantArea,
      r.activeTenants,
      r.monthlyRent,
    ]);
    const csv = [header.join(","), ...body.map((b) => b.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "occupancy-vacancy-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const getExportFileName = () => `occupancy-vacancy-report-${new Date().toISOString().slice(0, 10)}`;

  const exportExcel = () => {
    try {
      downloadReportExcel({
        rows,
        columns: exportColumns,
        fileName: getExportFileName(),
        sheetName: "Occupancy Vacancy",
      });
    } catch {
      toast.error("Failed to export occupancy and vacancy report to Excel");
    }
  };

  const exportPdf = () => {
    try {
      downloadReportPdf({
        rows,
        columns: exportColumns,
        fileName: getExportFileName(),
        title: "Occupancy & Vacancy Analytics Report",
      });
    } catch {
      toast.error("Failed to export occupancy and vacancy report to PDF");
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/property-management" className="btn btn-secondary btn-sm gap-1.5" title="Back to Property Management">
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Occupancy & Vacancy Analytics Report
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Property-by-property unit utilization, vacant floor area, and rent yield.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={exportCsv} className="btn btn-outline btn-sm gap-1.5" disabled={loading || rows.length === 0}>
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button type="button" onClick={exportExcel} className="btn btn-outline btn-sm gap-1.5" disabled={loading || rows.length === 0}>
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button type="button" onClick={exportPdf} className="btn btn-outline btn-sm gap-1.5" disabled={loading || rows.length === 0}>
            <FileText className="w-3.5 h-3.5" />
            PDF
          </button>
          <button type="button" onClick={() => window.print()} className="btn btn-outline btn-sm gap-1.5">
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          <button type="button" onClick={loadData} className="btn btn-outline btn-sm gap-1.5" disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table table-sm w-full">
            <thead>
              <tr>
                <th>Property</th>
                <th>Type</th>
                <th className="text-right">Total Units</th>
                <th className="text-right">Occupied</th>
                <th className="text-right">Vacant</th>
                <th className="text-right">Occupancy %</th>
                <th className="text-right">Total Area (m²)</th>
                <th className="text-right">Vacant Area (m²)</th>
                <th className="text-right">Tenants</th>
                <th className="text-right">Monthly Rent</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-8 text-slate-500">
                    {loading ? "Loading report..." : "No properties available."}
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium text-slate-900 dark:text-white">{r.name}</td>
                    <td className="text-xs text-slate-500">{r.type}</td>
                    <td className="text-right">{r.totalUnits}</td>
                    <td className="text-right text-emerald-600 font-medium">{r.occupiedUnits}</td>
                    <td className="text-right text-amber-600 font-medium">{r.vacantUnits}</td>
                    <td className="text-right font-semibold">{r.occupancyPct}%</td>
                    <td className="text-right font-mono">{fmtNum(r.totalArea)}</td>
                    <td className="text-right font-mono text-amber-600">{fmtNum(r.vacantArea)}</td>
                    <td className="text-right">{r.activeTenants}</td>
                    <td className="text-right font-mono">{fmtNum(r.monthlyRent)}</td>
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
