/**
 * @fileoverview TaxAndDeductionsReportPage component.
 * Finance module report showing all tax and deduction transactions filtered by tax name,
 * tax component, and period, with summary totals and Bank Reconciliation-style print/PDF documents.
 */

import React, { useEffect, useState, useMemo, useCallback } from "react";
import { toast } from "react-toastify";
import { Link } from "react-router-dom";
import { api } from "api/client";
import * as XLSX from "xlsx";
import { fetchReportHeader, renderHtmlToPdf } from "@/utils/pdfUtils.js";
import useSort from "@/hooks/useSort.js";
import SortableHeader from "@/components/SortableHeader.jsx";
import {
  ArrowLeft,
  Percent,
  TrendingUp,
  TrendingDown,
  Scale,
  FileCheck,
  Search,
  RefreshCw,
} from "lucide-react";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

function fmtAmt(val) {
  return Number(val || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatMoney(amount) {
  return `GH₵ ${fmtAmt(amount)}`;
}

function fmtDateDMY(raw) {
  if (!raw) return "—";
  const s = String(raw).slice(0, 10);
  const parts = s.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return s;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function TaxAndDeductionsReportPage() {
  const todayStr = new Date().toISOString().slice(0, 10);
  const firstOfMonthStr = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1,
  )
    .toISOString()
    .slice(0, 10);

  const [taxCodeId, setTaxCodeId] = useState("");
  const [taxComponentId, setTaxComponentId] = useState("");
  const [from, setFrom] = useState(firstOfMonthStr);
  const [to, setTo] = useState(todayStr);
  const [searchTerm, setSearchTerm] = useState("");

  const [taxCodes, setTaxCodes] = useState([]);
  const [taxComponents, setTaxComponents] = useState([]);
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    transaction_count: 0,
    total_debit: 0,
    total_credit: 0,
    net_payable: 0,
    total_tax_amount: 0,
    total_taxes: 0,
    total_deductions: 0,
  });
  const [loading, setLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);

  // Load available tax/deduction codes on mount (none selected by default)
  useEffect(() => {
    api
      .get("/finance/tax-codes")
      .then((res) => {
        const list = res.data?.items || res.data?.data || (Array.isArray(res.data) ? res.data : []);
        setTaxCodes(list);
      })
      .catch(() => setTaxCodes([]));
  }, []);

  // Auto-refresh report whenever filters change (only when a Tax / Deduction is selected)
  const loadReport = useCallback(async () => {
    if (!taxCodeId) {
      setItems([]);
      setTaxComponents([]);
      setSummary({
        transaction_count: 0,
        total_debit: 0,
        total_credit: 0,
        net_payable: 0,
        total_tax_amount: 0,
        total_taxes: 0,
        total_deductions: 0,
      });
      return;
    }

    try {
      setLoading(true);
      const res = await api.get("/finance/reports/tax-and-deductions", {
        params: {
          from: from || undefined,
          to: to || undefined,
          tax_code_id: taxCodeId,
          tax_component_id: taxComponentId || undefined,
          search: searchTerm.trim() || undefined,
        },
      });
      const list = Array.isArray(res.data?.items) ? res.data.items : [];
      setItems(list);
      if (Array.isArray(res.data?.tax_components)) {
        setTaxComponents(res.data.tax_components);
      }
      if (res.data?.summary) {
        setSummary(res.data.summary);
      }
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to load tax and deductions report");
    } finally {
      setLoading(false);
    }
  }, [taxCodeId, taxComponentId, from, to, searchTerm]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const selectedTax = useMemo(
    () => taxCodes.find((t) => String(t.id) === String(taxCodeId)) || null,
    [taxCodes, taxCodeId],
  );

  const selectedComponent = useMemo(
    () => taxComponents.find((c) => String(c.id) === String(taxComponentId)) || null,
    [taxComponents, taxComponentId],
  );

  const { sorted: sortedItems, sortKey, sortDir, toggle } = useSort(
    items,
    "voucher_date",
    "desc",
  );

  async function loadHeaderTemplate() {
    let templateStyles = "";
    let headerHtml = "";

    try {
      const tplRes = await api.post("/documents/general-template/preview", {
        format: "html",
        feature_name: "tax-and-deductions-report",
      });
      const tplHtml = String(tplRes.data || "").trim();
      if (tplHtml) {
        templateStyles = (tplHtml.match(/<style[^>]*>[\s\S]*?<\/style>/gi) || [])
          .join("\n")
          .replace(
            /(?:\.page-wrap|\.doc|html|body)\s*\{[^}]*?(min-)?height\s*:\s*\d+(?:\.\d+)?(?:cm|mm|in|pt|px|vh)[^}]*?\}/gi,
            (m) =>
              m
                .replace(/(min-)?height\s*:\s*\d+(?:\.\d+)?(?:cm|mm|in|pt|px|vh)\s*;?\s*/gi, "")
                .replace(/overflow\s*:\s*hidden\s*;?\s*/gi, "overflow: visible;")
                .replace(/,\s*\}/g, "}")
                .replace(/\{\s*\}/g, ""),
          );
        headerHtml =
          (tplHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i) || [])[1] || tplHtml;
      }
    } catch {
      // Fallback below if general-template preview is unavailable
    }

    if (!headerHtml) {
      try {
        const info = await fetchReportHeader(api);
        const contactParts = [info.companyPhone, info.companyEmail, info.companyWebsite].filter(Boolean);
        headerHtml = `
          <div class="fallback-header">
            <div>
              <div class="fallback-company-name">${escapeHtml(info.companyName || "OmniSuite ERP")}</div>
              ${info.companyAddress ? `<div class="fallback-company-meta">${escapeHtml(info.companyAddress)}</div>` : ""}
              ${contactParts.length ? `<div class="fallback-company-meta">${escapeHtml(contactParts.join(" | "))}</div>` : ""}
            </div>
            ${info.logoUrl ? `<img src="${escapeHtml(info.logoUrl)}" alt="Company Logo" />` : ""}
          </div>
        `;
      } catch {
        headerHtml = `
          <div class="fallback-header">
            <div class="fallback-company-name">OmniSuite ERP</div>
          </div>
        `;
      }
    }

    return { templateStyles, headerHtml };
  }

  function buildPrintHtml(
    templateStyles = "",
    headerHtml = "",
    { includeToolbar = true, autoPrint = false } = {},
  ) {
    const taxHeading = selectedTax
      ? `${selectedTax.name}${selectedComponent ? ` — ${selectedComponent.component_name}` : ""}`
      : "Tax and Deductions";
    const periodLabel = `${fmtDateDMY(from)} to ${fmtDateDMY(to)}`;

    const bodyRows =
      sortedItems.length === 0
        ? ""
        : sortedItems
            .map(
              (r) => `
              <tr>
                <td>${escapeHtml(fmtDateDMY(r.voucher_date))}</td>
                <td>${escapeHtml(r.voucher_no || "—")}</td>
                <td>${escapeHtml(r.component_name || r.tax_name || "—")}</td>
                <td>${escapeHtml(r.account_name || "—")}</td>
                <td>${escapeHtml(r.description || r.narration || "—")}</td>
                <td class="num">${Number(r.debit || 0) > 0 ? fmtAmt(r.debit) : "—"}</td>
                <td class="num">${Number(r.credit || 0) > 0 ? fmtAmt(r.credit) : "—"}</td>
                <td class="num">${fmtAmt(r.net_amount)}</td>
              </tr>
            `,
            )
            .join("");

    const tableSectionHtml =
      sortedItems.length === 0
        ? `
          <div class="sec-wrap">
            <div class="sec-bar">${escapeHtml(taxHeading)} Transactions</div>
            <div class="empty-bar">No transactions found for the selected filters</div>
          </div>
        `
        : `
          <div class="sec-wrap">
            <div class="sec-bar">${escapeHtml(taxHeading)} Transactions</div>
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:10%">Date</th>
                  <th style="width:13%">Voucher No</th>
                  <th style="width:15%">Component</th>
                  <th style="width:17%">GL Account</th>
                  <th style="width:21%">Description</th>
                  <th class="num" style="width:8%">Debit</th>
                  <th class="num" style="width:8%">Credit</th>
                  <th class="num" style="width:8%">Net</th>
                </tr>
              </thead>
              <tbody>
                ${bodyRows}
              </tbody>
              <tfoot>
                <tr class="total-row">
                  <td colspan="5" class="num">Total (${sortedItems.length} transactions):</td>
                  <td class="num">${fmtAmt(summary.total_debit)}</td>
                  <td class="num">${fmtAmt(summary.total_credit)}</td>
                  <td class="num">${fmtAmt(summary.net_payable)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        `;

    const toolbarHtml = includeToolbar
      ? `
  <div class="print-toolbar no-print">
    <button type="button" class="primary" onclick="window.print()">Print</button>
    <button type="button" onclick="window.close()">Close</button>
  </div>`
      : "";

    const autoPrintScript = autoPrint
      ? `
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () {
        window.focus();
        window.print();
      }, 250);
    });
  </script>`
      : "";

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Tax and Deductions Report</title>
  ${templateStyles}
  <style>
    * { box-sizing: border-box; }
    html, body {
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif !important;
      color: #0f172a !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      width: 100% !important;
      min-height: 0 !important;
      height: auto !important;
      display: block !important;
      font-size: 12px;
    }
    .doc-container {
      width: 100%;
      max-width: 860px;
      margin: 0 auto;
      padding: 20px 28px 32px;
      background: #ffffff;
    }
    .print-toolbar {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-bottom: 14px;
      padding-bottom: 10px;
      border-bottom: 1px solid #e2e8f0;
    }
    .print-toolbar button {
      padding: 6px 14px;
      font-size: 12px;
      font-weight: 600;
      border-radius: 6px;
      cursor: pointer;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
    }
    .print-toolbar button.primary {
      background: #0e3646;
      border-color: #0e3646;
      color: #ffffff;
    }
    .tpl-header-wrap {
      width: 100%;
      margin: 0 0 10px 0;
      padding: 0;
      overflow: hidden;
    }
    .tpl-header-wrap > *,
    .tpl-header-wrap .page-wrap,
    .tpl-header-wrap .doc,
    .tpl-header-wrap .sheet,
    .tpl-header-wrap .paper,
    .tpl-header-wrap .page,
    .tpl-header-wrap .container {
      width: 100% !important;
      max-width: 100% !important;
      min-width: 0 !important;
      min-height: 0 !important;
      height: auto !important;
      margin: 0 !important;
      padding: 0 !important;
      box-shadow: none !important;
      border: none !important;
      border-radius: 0 !important;
      background: transparent !important;
    }
    .fallback-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 10px;
      border-bottom: 2px solid #0e3646;
      margin-bottom: 12px;
    }
    .fallback-header img {
      max-height: 56px;
      max-width: 160px;
      object-fit: contain;
    }
    .fallback-company-name {
      font-size: 16px;
      font-weight: 700;
      color: #0e3646;
    }
    .fallback-company-meta {
      font-size: 11px;
      color: #475569;
      margin-top: 2px;
    }
    .report-title-block {
      text-align: center;
      padding: 6px 0 10px;
      border-bottom: 2px solid #0e3646;
      margin-bottom: 14px;
    }
    .report-title {
      font-size: 16px;
      font-weight: 700;
      color: #0e3646;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      margin: 0 0 3px;
    }
    .stmt-date {
      font-size: 12px;
      color: #475569;
    }
    .tax-heading {
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
      margin: 12px 0 10px;
    }
    .sec-wrap {
      margin-top: 14px;
    }
    .sec-bar {
      display: inline-block;
      background: #0e3646;
      color: #ffffff;
      font-weight: 600;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      padding: 6px 14px;
      border-radius: 4px 4px 0 0;
    }
    .empty-bar {
      background: #f8fafc;
      color: #64748b;
      text-align: center;
      padding: 10px;
      border: 1px solid #e2e8f0;
      font-size: 12px;
    }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #e2e8f0;
    }
    table.data-table th {
      text-align: left;
      padding: 6px 8px;
      background: #f8fafc;
      border-bottom: 1px solid #cbd5e1;
      font-weight: 700;
      color: #334155;
      font-size: 10.5px;
      text-transform: uppercase;
    }
    table.data-table td {
      padding: 6px 8px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
      font-size: 11px;
    }
    table.data-table .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    tr.total-row td {
      background: #f1f5f9;
      font-weight: 700;
      border-top: 1px solid #cbd5e1;
      padding: 6px 8px;
    }
    .summary-wrap {
      margin: 22px auto 8px;
      max-width: 440px;
    }
    table.summary-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #cbd5e1;
    }
    table.summary-table td {
      padding: 7px 10px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 12px;
    }
    table.summary-table td.num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    table.summary-table tr.highlight td {
      background: #f1f5f9;
      font-weight: 700;
      border-top: 1.5px solid #0e3646;
      border-bottom: 1.5px solid #0e3646;
    }
    @media print {
      .no-print { display: none !important; }
      .doc-container { max-width: 100%; padding: 8px 12px; }
      .sec-bar, tr.total-row td, table.summary-table tr.highlight td, img, svg {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
    }
  </style>
</head>
<body>
  <div class="doc-container">
    ${toolbarHtml}
    ${headerHtml ? `<div class="tpl-header-wrap">${headerHtml}</div>` : ""}
    <div class="report-title-block">
      <div class="report-title">Tax and Deductions Report</div>
      <div class="stmt-date">Period: ${escapeHtml(periodLabel)}</div>
    </div>
    <div class="tax-heading">${escapeHtml(taxHeading)}</div>
    ${tableSectionHtml}
    <div class="summary-wrap">
      <table class="summary-table">
        <tbody>
          <tr>
            <td>Total Transactions:</td>
            <td class="num">${summary.transaction_count}</td>
          </tr>
          <tr>
            <td>Output / Collected (Credit):</td>
            <td class="num">GHS ${fmtAmt(summary.total_credit)}</td>
          </tr>
          <tr>
            <td>Input / Paid (Debit):</td>
            <td class="num">GHS ${fmtAmt(summary.total_debit)}</td>
          </tr>
          <tr class="highlight">
            <td>Net Tax / Deduction Balance:</td>
            <td class="num">GHS ${fmtAmt(summary.net_payable)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
  ${autoPrintScript}
</body>
</html>`;
  }

  async function handlePrint() {
    if (!taxCodeId) {
      toast.warning("Please select a Tax / Deduction first");
      return;
    }
    const printWin = window.open("", "_blank");
    if (!printWin) {
      toast.error("Popup blocked. Please allow popups to open the print window.");
      return;
    }
    printWin.document.open();
    printWin.document.write(
      `<!doctype html><html><head><title>Tax and Deductions Report</title></head><body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;color:#475569;">Loading Tax and Deductions Report...</body></html>`,
    );
    printWin.document.close();

    try {
      const { templateStyles, headerHtml } = await loadHeaderTemplate();
      const fullHtml = buildPrintHtml(templateStyles, headerHtml, {
        includeToolbar: true,
        autoPrint: true,
      });
      printWin.document.open();
      printWin.document.write(fullHtml);
      printWin.document.close();
      printWin.focus();
    } catch {
      printWin.close();
      toast.error("Failed to open print window");
    }
  }

  async function handleDownloadPdf() {
    if (!taxCodeId) {
      toast.warning("Please select a Tax / Deduction first");
      return;
    }
    try {
      setPdfLoading(true);
      const { templateStyles, headerHtml } = await loadHeaderTemplate();
      const fullHtml = buildPrintHtml(templateStyles, headerHtml, {
        includeToolbar: false,
        autoPrint: false,
      });
      const safeName = (selectedTax?.name || "tax_and_deductions")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_");
      await renderHtmlToPdf(fullHtml, `${safeName}_report.pdf`);
    } catch {
      // renderHtmlToPdf already shows an error toast
    } finally {
      setPdfLoading(false);
    }
  }

  function handleExportExcel() {
    if (!taxCodeId || !items.length) return;
    const exportRows = items.map((r) => ({
      Date: fmtDateDMY(r.voucher_date),
      "Voucher No": r.voucher_no || "",
      "Voucher Type": r.voucher_type_code || "",
      "Tax / Deduction": r.tax_name || "",
      Component: r.component_name || "",
      "Rate (%)": Number(r.rate_percent || 0),
      Account: r.account_code ? `${r.account_code} - ${r.account_name}` : r.account_name || "",
      Description: r.description || r.narration || "",
      "Input / Debit (GH₵)": Number(r.debit || 0),
      "Output / Credit (GH₵)": Number(r.credit || 0),
      "Net (GH₵)": Number(r.net_amount || 0),
    }));
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "TaxAndDeductions");
    XLSX.writeFile(wb, `tax-and-deductions-${from || "all"}-to-${to || "all"}.xlsx`);
  }

  return (
    <div className="card p-5 sm:p-6 shadow-sm w-full finance-mother-section space-y-4">
      {/* Header Banner */}
      <div className="card shadow-sm">
        <div className="card-header bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-700 rounded-t-xl px-6 py-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <Link
                to="/finance?section=Reports%20%26%20Analysis"
                className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors mb-2"
              >
                <ArrowLeft size={14} /> Back to Finance
              </Link>
              <h1 className="text-2xl font-bold flex items-center gap-2">
                <Percent className="w-6 h-6" /> Tax and Deductions Report
              </h1>
              <p className="text-sm mt-0.5 text-slate-500 dark:text-slate-400">
                Summary and transaction breakdown by tax name, tax component, and reporting period
              </p>
            </div>

            {/* Print, PDF & Export Toolbar (matching Bank Reconciliation Report) */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handlePrint}
                disabled={!taxCodeId}
                className="btn btn-secondary btn-sm"
              >
                Print
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={!taxCodeId || pdfLoading}
                className="btn btn-secondary btn-sm"
              >
                {pdfLoading ? "Generating PDF..." : "PDF"}
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={!taxCodeId || !items.length}
                className="btn btn-primary btn-sm"
              >
                Export Excel
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Top Summary Cards (only displayed when a Tax / Deduction is selected — P&L Card Style) */}
      {Boolean(taxCodeId) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate"
                title={selectedComponent?.component_name || selectedTax?.name}
              >
                Transactions
              </span>
              <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <FileCheck size={18} />
              </span>
            </div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-2">
              {summary.transaction_count}
            </div>
            <div className="text-xs text-slate-400 mt-2 truncate" title={selectedTax?.name}>
              {selectedComponent
                ? `${selectedTax?.name} • ${selectedComponent.component_name}`
                : selectedTax?.name || "Selected tax"}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Output / Collected
              </span>
              <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <TrendingUp size={18} />
              </span>
            </div>
            <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-2">
              {formatMoney(summary.total_credit)}
            </div>
            <div className="text-xs text-slate-400 mt-2">
              Total credit postings
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Input / Paid
              </span>
              <span className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <TrendingDown size={18} />
              </span>
            </div>
            <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-2">
              {formatMoney(summary.total_debit)}
            </div>
            <div className="text-xs text-slate-400 mt-2">
              Total debit postings
            </div>
          </div>

          <div
            className={`rounded-2xl p-5 shadow-sm flex flex-col justify-between text-white ${
              summary.net_payable >= 0
                ? "bg-gradient-to-br from-emerald-500 to-emerald-600"
                : "bg-gradient-to-br from-rose-500 to-rose-700"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white/85 uppercase tracking-wider">
                Net Tax Balance
              </span>
              <span className="w-9 h-9 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <Scale size={18} />
              </span>
            </div>
            <div className="text-2xl font-extrabold text-white mt-2">
              {formatMoney(summary.net_payable)}
            </div>
            <div className="text-xs font-bold uppercase tracking-wider text-white/90 mt-2">
              {summary.net_payable >= 0 ? "NET PAYABLE" : "NET CLAIMABLE"}
            </div>
          </div>
        </div>
      )}

      {/* Filter Toolbar (auto-refreshes on change) */}
      <div className="card p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div>
            <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
              Tax / Deduction
            </label>
            <select
              className="input w-full text-sm"
              value={taxCodeId}
              onChange={(e) => {
                setTaxCodeId(e.target.value);
                setTaxComponentId("");
              }}
            >
              <option value="">-- Select Tax / Deduction --</option>
              {taxCodes.map((tc) => (
                <option key={tc.id} value={tc.id}>
                  {tc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
              Tax Component
            </label>
            <select
              className="input w-full text-sm"
              value={taxComponentId}
              onChange={(e) => setTaxComponentId(e.target.value)}
              disabled={!taxCodeId || taxComponents.length === 0}
            >
              <option value="">All Components</option>
              {taxComponents.map((comp) => (
                <option key={comp.id} value={comp.id}>
                  {comp.component_name}
                  {Number(comp.rate_percent || 0) > 0 ? ` (${Number(comp.rate_percent)}%)` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
              From Date
            </label>
            <AntDateTimeInput
              className="input w-full text-sm"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>

          <div>
            <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
              To Date
            </label>
            <AntDateTimeInput
              className="input w-full text-sm"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>

          <div>
            <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
              Search
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                className="input w-full pl-9 text-sm"
                placeholder="Voucher, ref, description..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                disabled={!taxCodeId}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Transactions Table or Select Prompt */}
      {!taxCodeId ? (
        <div className="card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
          Select a Tax / Deduction above to view its summary and transactions.
        </div>
      ) : (
        <div className="card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="table w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                  <SortableHeader label="Date" sortKey="voucher_date" currentKey={sortKey} dir={sortDir} onSort={toggle} />
                  <SortableHeader label="Voucher No." sortKey="voucher_no" currentKey={sortKey} dir={sortDir} onSort={toggle} />
                  <SortableHeader label="Tax Component" sortKey="component_name" currentKey={sortKey} dir={sortDir} onSort={toggle} />
                  <th className="py-3 px-3 text-left font-semibold">GL Account</th>
                  <th className="py-3 px-3 text-left font-semibold">Description</th>
                  <SortableHeader label="Debit (GH₵)" sortKey="debit" currentKey={sortKey} dir={sortDir} onSort={toggle} align="right" />
                  <SortableHeader label="Credit (GH₵)" sortKey="credit" currentKey={sortKey} dir={sortDir} onSort={toggle} align="right" />
                  <SortableHeader label="Net (GH₵)" sortKey="net_amount" currentKey={sortKey} dir={sortDir} onSort={toggle} align="right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 text-slate-400">
                      <RefreshCw size={20} className="animate-spin mx-auto mb-2 text-brand-700" />
                      Loading transactions...
                    </td>
                  </tr>
                ) : sortedItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 text-slate-400">
                      No transactions found for the selected filters.
                    </td>
                  </tr>
                ) : (
                  sortedItems.map((r) => (
                    <tr key={r.line_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {fmtDateDMY(r.voucher_date)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono font-semibold text-brand-900 dark:text-brand-400 block">
                          {r.voucher_no}
                        </span>
                        {r.voucher_type_code && (
                          <span className="text-[10px] text-slate-400">{r.voucher_type_code}</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                          {r.component_name || r.tax_name || "—"}
                        </span>
                        {Number(r.rate_percent || 0) > 0 && (
                          <span className="text-[10px] text-slate-400">
                            {Number(r.rate_percent)}%
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-slate-700 dark:text-slate-300 block">
                          {r.account_name || "—"}
                        </span>
                        {r.account_code && (
                          <span className="font-mono text-[10px] text-slate-400">{r.account_code}</span>
                        )}
                      </td>
                      <td className="py-3 px-3 max-w-[260px]">
                        <span
                          className="text-slate-700 dark:text-slate-300 line-clamp-2"
                          title={r.description || r.narration}
                        >
                          {r.description || r.narration || "—"}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {Number(r.debit || 0) > 0 ? formatMoney(r.debit) : "—"}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {Number(r.credit || 0) > 0 ? formatMoney(r.credit) : "—"}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatMoney(r.net_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {sortedItems.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-t-2 border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100">
                    <td colSpan={5} className="py-3 px-3 text-right uppercase tracking-wider text-[11px] text-slate-600 dark:text-slate-300">
                      Totals ({sortedItems.length} transactions)
                    </td>
                    <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                      {formatMoney(summary.total_debit)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatMoney(summary.total_credit)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                      {formatMoney(summary.net_payable)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
