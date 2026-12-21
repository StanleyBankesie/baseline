import React, { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText, Printer } from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import { downloadReportExcel, downloadReportPdf } from "../reportExports.js";

const REPORT_TYPES = [
  { key: "property-register", label: "Property Register & Valuations" },
  { key: "ownership", label: "Property Ownership & Mgmt Fees" },
  { key: "valuations", label: "Valuation History Report" },
  { key: "tenant-register", label: "Tenant & Lease Register" },
  { key: "rent-collection", label: "Rent & Service Billing Collection" },
  { key: "deposit-liability", label: "Security Deposit Liability" },
  { key: "income-expenditure", label: "Property Income & Expenditure" },
  { key: "utility-consumption", label: "Utility Consumption Report" },
  { key: "owner-distributions", label: "Owner Distribution Report" },
];

export default function PmEnterpriseReportsPanel() {
  const [reportType, setReportType] = useState("property-register");
  const [propertyId, setPropertyId] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [properties, setProperties] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get("/property-management/properties").then((res) => setProperties(res.data?.data || [])).catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (propertyId !== "ALL") params.append("property_id", propertyId);
      if (fromDate) params.append("from_date", fromDate);
      if (toDate) params.append("to_date", toDate);
      const res = await api.get(`/property-management/pm/reports/${reportType}?${params.toString()}`);
      setRows(res.data?.data || []);
    } catch {
      toast.error("Failed to load report");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [reportType, propertyId, fromDate, toDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  const exportColumns = columns.map((key) => ({
    key,
    label: key.replace(/_/g, " "),
  }));
  const fileName = `pm_report_${reportType}_${new Date().toISOString().slice(0, 10)}`;
  const reportTitle = REPORT_TYPES.find((type) => type.key === reportType)?.label || "Property Management Report";

  const handleExportCsv = () => {
    if (rows.length === 0) {
      toast.warn("No report rows to export");
      return;
    }
    const header = columns.join(",");
    const body = rows
      .map((r) =>
        columns
          .map((c) => `"${String(r[c] ?? "").replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");
    const blob = new Blob([`${header}\n${body}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pm_report_${reportType}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    if (rows.length === 0) {
      toast.warn("No report rows to export");
      return;
    }
    try {
      downloadReportExcel({ rows, columns: exportColumns, fileName, sheetName: reportType });
    } catch {
      toast.error("Failed to export report to Excel");
    }
  };

  const handleExportPdf = () => {
    if (rows.length === 0) {
      toast.warn("No report rows to export");
      return;
    }
    try {
      downloadReportPdf({ rows, columns: exportColumns, fileName, title: reportTitle });
    } catch {
      toast.error("Failed to export report to PDF");
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <label className="block text-xs font-semibold text-slate-500 mb-1">Report Type</label>
          <select
            className="select select-bordered select-sm w-full"
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
          >
            {REPORT_TYPES.map((rt) => (
              <option key={rt.key} value={rt.key}>{rt.label}</option>
            ))}
          </select>
        </div>
        <div className="min-w-[180px]">
          <label className="block text-xs font-semibold text-slate-500 mb-1">Property</label>
          <select
            className="select select-bordered select-sm w-full"
            value={propertyId}
            onChange={(e) => setPropertyId(e.target.value)}
          >
            <option value="ALL">All Properties</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>{p.property_name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">From</label>
          <input type="date" className="input input-bordered input-sm" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">To</label>
          <input type="date" className="input input-bordered input-sm" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
        <button type="button" onClick={handleExportCsv} className="btn btn-primary btn-sm gap-1.5">
          <Download size={14} /> Export CSV
        </button>
        <button type="button" onClick={handleExportExcel} className="btn btn-outline btn-sm gap-1.5" disabled={loading || rows.length === 0}>
          <FileSpreadsheet size={14} /> Excel
        </button>
        <button type="button" onClick={handleExportPdf} className="btn btn-outline btn-sm gap-1.5" disabled={loading || rows.length === 0}>
          <FileText size={14} /> PDF
        </button>
        <button type="button" onClick={() => window.print()} className="btn btn-outline btn-sm gap-1.5">
          <Printer size={14} /> Print
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="table table-xs w-full">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c} className="uppercase text-[10px]">
                    {c.replace(/_/g, " ")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={Math.max(1, columns.length)} className="text-center py-8 text-slate-400">Loading report...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={Math.max(1, columns.length)} className="text-center py-8 text-slate-400">No records found for selected filters.</td></tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={i}>
                    {columns.map((c) => (
                      <td key={c} className="text-xs whitespace-nowrap">
                        {r[c] === null || r[c] === undefined ? "—" : String(r[c]).slice(0, 80)}
                      </td>
                    ))}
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
