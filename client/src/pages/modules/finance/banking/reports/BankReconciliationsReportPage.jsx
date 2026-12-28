/**
 * @fileoverview BankReconciliationsReportPage component.
 * Displays the Bank Reconciliation Summary Report in Cash Book vs Bank Statement
 * reconciliation format, with Bank Account and Period filters, plus Print, PDF, and Excel export.
 */

import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { api } from "api/client";
import * as XLSX from "xlsx";
import { fetchReportHeader, renderHtmlToPdf } from "@/utils/pdfUtils.js";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

function fmtAmt(val) {
  return Number(val || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtAmtOrBlank(val) {
  const n = Number(val || 0);
  if (Math.abs(n) < 0.005) return "";
  return fmtAmt(n);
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

export default function BankReconciliationsReportPage() {
  const [bankAccounts, setBankAccounts] = useState([]);
  const [reconciliations, setReconciliations] = useState([]);
  const [company, setCompany] = useState(null);

  const [selectedBankId, setSelectedBankId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedReconId, setSelectedReconId] = useState("");

  const [dashboard, setDashboard] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);

  // Load bank accounts, all reconciliations, and current company
  useEffect(() => {
    (async () => {
      try {
        setLoadingList(true);
        const [baRes, recRes, coRes] = await Promise.allSettled([
          api.get("/finance/bank-accounts"),
          api.get("/finance/bank-reconciliations"),
          api.get("/admin/companies/current"),
        ]);

        const accounts =
          baRes.status === "fulfilled" ? baRes.value.data?.items || [] : [];
        const recs =
          recRes.status === "fulfilled" ? recRes.value.data?.items || [] : [];

        setBankAccounts(accounts);
        setReconciliations(recs);

        if (coRes.status === "fulfilled") {
          setCompany(coRes.value.data?.item || coRes.value.data?.data || null);
        }
      } catch (e) {
        toast.error(
          e?.response?.data?.message ||
            "Failed to load bank reconciliation data",
        );
      } finally {
        setLoadingList(false);
      }
    })();
  }, []);

  // Filter reconciliations by selected bank account and optional date range
  const filteredReconciliations = useMemo(() => {
    if (!selectedBankId) return [];
    return (reconciliations || []).filter((r) => {
      if (String(r.bank_account_id) !== String(selectedBankId)) {
        return false;
      }
      const rFrom = String(r.statement_from || "").slice(0, 10);
      const rTo = String(r.statement_to || "").slice(0, 10);
      if (fromDate && rTo && rTo < fromDate) return false;
      if (toDate && rFrom && rFrom > toDate) return false;
      return true;
    });
  }, [reconciliations, selectedBankId, fromDate, toDate]);

  // Keep selectedReconId in sync when filters change
  useEffect(() => {
    if (filteredReconciliations.length === 0) {
      setSelectedReconId("");
      setDashboard(null);
      return;
    }
    const stillValid = filteredReconciliations.some(
      (r) => String(r.id) === String(selectedReconId),
    );
    if (!stillValid) {
      setSelectedReconId(String(filteredReconciliations[0].id));
    }
  }, [filteredReconciliations, selectedReconId]);

  // Fetch detailed reconciliation dashboard when selectedReconId changes
  useEffect(() => {
    if (!selectedReconId) {
      setDashboard(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        setLoadingSummary(true);
        const res = await api.get(
          `/finance/bank-reconciliations/${selectedReconId}/dashboard`,
        );
        if (!cancelled) {
          setDashboard(res.data || null);
        }
      } catch (e) {
        if (!cancelled) {
          setDashboard(null);
          toast.error(
            e?.response?.data?.message ||
              "Failed to load reconciliation summary",
          );
        }
      } finally {
        if (!cancelled) setLoadingSummary(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedReconId]);

  const selectedRecon = useMemo(
    () =>
      reconciliations.find((r) => String(r.id) === String(selectedReconId)) ||
      null,
    [reconciliations, selectedReconId],
  );

  const selectedBank = useMemo(
    () =>
      bankAccounts.find((b) => String(b.id) === String(selectedBankId)) || null,
    [bankAccounts, selectedBankId],
  );

  const summary = useMemo(() => {
    const b = dashboard?.balances;
    if (!b) return null;
    const cashBookClosing = Number(b.erpLedgerClosingBalance || 0);
    const bankCreditsNotInCashBook = Number(b.unrecordedBankCredits || 0);
    const bankDebitsNotInCashBook = Number(b.unrecordedBankDebits || 0);
    const cashBookErrors = 0;
    const adjustedCashBookBalance = Number(b.adjustedBookBalance || 0);

    const bankStatementClosing = Number(b.statementClosingBalance || 0);
    const depositsInTransit = Number(b.depositsInTransit || 0);
    const unpresentedPayments = Number(b.outstandingPayments || 0);
    const bankStatementErrors = 0;
    const adjustedBankBalance = Number(b.adjustedBankBalance || 0);

    const difference = Number(b.finalReconciliationDifference || 0);
    const isReconciled = Boolean(b.isReconciled);

    return {
      currencyCode: b.currencyCode || "GHS",
      cashBookClosing,
      bankCreditsNotInCashBook,
      bankDebitsNotInCashBook,
      cashBookErrors,
      adjustedCashBookBalance,
      bankStatementClosing,
      depositsInTransit,
      unpresentedPayments,
      bankStatementErrors,
      adjustedBankBalance,
      difference,
      isReconciled,
      statusLabel: isReconciled ? "RECONCILED" : "NOT RECONCILED",
    };
  }, [dashboard]);

  const bankHeading = useMemo(() => {
    const h = dashboard?.header;
    if (h) {
      return `${h.account_number ? `${h.account_number} - ` : ""}${h.bank_account_name || ""}${h.currency_code ? ` (${h.currency_code})` : ""}`;
    }
    if (selectedBank) {
      return `${selectedBank.account_number ? `${selectedBank.account_number} - ` : ""}${selectedBank.name}`;
    }
    return "";
  }, [dashboard, selectedBank]);

  const periodLabel = useMemo(() => {
    const h = dashboard?.header || selectedRecon;
    if (!h) return "";
    return `${fmtDateDMY(h.statement_from)} — ${fmtDateDMY(h.statement_to)}`;
  }, [dashboard, selectedRecon]);

  async function loadHeaderTemplate() {
    let templateStyles = "";
    let headerHtml = "";

    try {
      const tplRes = await api.post("/documents/general-template/preview", {
        format: "html",
        feature_name: "bank-reconciliation-summary-report",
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
      // Fallback below
    }

    if (!headerHtml) {
      try {
        const info = await fetchReportHeader(api);
        const contactParts = [
          info.companyPhone,
          info.companyEmail,
          info.companyWebsite,
        ].filter(Boolean);
        headerHtml = `
          <div class="fallback-header">
            <div>
              <div class="fallback-company-name">${escapeHtml(info.companyName || company?.company_name || company?.name || "OmniSuite ERP")}</div>
              ${info.companyAddress ? `<div class="fallback-company-meta">${escapeHtml(info.companyAddress)}</div>` : ""}
              ${contactParts.length ? `<div class="fallback-company-meta">${escapeHtml(contactParts.join(" | "))}</div>` : ""}
            </div>
            ${info.logoUrl ? `<img src="${escapeHtml(info.logoUrl)}" alt="Company Logo" />` : ""}
          </div>
        `;
      } catch {
        const fallbackName =
          company?.company_name || company?.name || "OmniSuite ERP";
        headerHtml = `
          <div class="fallback-header">
            <div class="fallback-company-name">${escapeHtml(fallbackName)}</div>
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
    if (!summary) return "";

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
  <title>Reconciliation Summary Report</title>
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
      font-size: 12.5px;
    }
    .doc-container {
      width: 100%;
      max-width: 820px;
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
      margin-bottom: 16px;
    }
    .report-title {
      font-size: 16px;
      font-weight: 700;
      color: #0e3646;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      margin: 0 0 3px;
    }
    .report-meta {
      font-size: 12px;
      color: #475569;
    }
    .sec-banner {
      display: inline-block;
      background: #0e3646;
      color: #ffffff;
      font-weight: 700;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      padding: 6px 24px;
      margin-bottom: 14px;
    }
    table.recon-table {
      width: 100%;
      border-collapse: collapse;
    }
    table.recon-table td {
      padding: 7px 10px;
      font-size: 12.5px;
      vertical-align: middle;
    }
    table.recon-table td.label-cell {
      width: 72%;
      border-bottom: 1px solid #e2e8f0;
    }
    table.recon-table td.val-cell {
      width: 28%;
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      border: 1px solid #cbd5e1;
    }
    table.recon-table td.status-cell {
      width: 28%;
      text-align: left;
      font-weight: 700;
      border: 1px solid #cbd5e1;
    }
    table.recon-table tr.spacer td {
      height: 16px;
      border: none;
      padding: 0;
    }
    table.recon-table tr.adjusted-row td {
      background: #e2efda;
      font-weight: 700;
      color: #0f172a;
    }
    table.recon-table tr.result-row td {
      background: #fce4d6;
      font-weight: 700;
      color: #0f172a;
    }
    .neg {
      color: #dc2626;
    }
    @media print {
      .no-print { display: none !important; }
      .doc-container { max-width: 100%; padding: 8px 12px; }
      .sec-banner, table.recon-table tr.adjusted-row td, table.recon-table tr.result-row td, img, svg {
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
      <div class="report-title">Bank Reconciliation Summary Report</div>
      <div class="report-meta">${escapeHtml(bankHeading)}${periodLabel ? ` &nbsp;|&nbsp; Period: ${escapeHtml(periodLabel)}` : ""}</div>
    </div>

    <div class="sec-banner">RECONCILIATION SUMMARY</div>

    <table class="recon-table">
      <tbody>
        <tr>
          <td class="label-cell">Closing balance as per Cash Book</td>
          <td class="val-cell">${fmtAmt(summary.cashBookClosing)}</td>
        </tr>
        <tr>
          <td class="label-cell">Add: Bank statement credits not in Cash Book</td>
          <td class="val-cell">${fmtAmtOrBlank(summary.bankCreditsNotInCashBook)}</td>
        </tr>
        <tr>
          <td class="label-cell">Less: Bank statement debits not in Cash Book</td>
          <td class="val-cell ${summary.bankDebitsNotInCashBook > 0 ? "neg" : ""}">${fmtAmtOrBlank(summary.bankDebitsNotInCashBook)}</td>
        </tr>
        <tr>
          <td class="label-cell">Add/Less: Cash Book errors/adjustments</td>
          <td class="val-cell">${fmtAmtOrBlank(summary.cashBookErrors)}</td>
        </tr>
        <tr class="adjusted-row">
          <td class="label-cell">Adjusted Cash Book / Reconciled Balance</td>
          <td class="val-cell">${fmtAmt(summary.adjustedCashBookBalance)}</td>
        </tr>

        <tr class="spacer"><td colspan="2"></td></tr>

        <tr>
          <td class="label-cell">Closing balance as per Bank Statement</td>
          <td class="val-cell">${fmtAmt(summary.bankStatementClosing)}</td>
        </tr>
        <tr>
          <td class="label-cell">Add: Deposits/Credits in Transit</td>
          <td class="val-cell">${fmtAmtOrBlank(summary.depositsInTransit)}</td>
        </tr>
        <tr>
          <td class="label-cell">Less: Unpresented Cheques/Payments</td>
          <td class="val-cell ${summary.unpresentedPayments > 0 ? "neg" : ""}">${fmtAmtOrBlank(summary.unpresentedPayments)}</td>
        </tr>
        <tr>
          <td class="label-cell">Add/Less: Bank Statement Errors</td>
          <td class="val-cell">${fmtAmtOrBlank(summary.bankStatementErrors)}</td>
        </tr>
        <tr class="adjusted-row">
          <td class="label-cell">Adjusted Bank Statement / Reconciled Balance</td>
          <td class="val-cell">${fmtAmt(summary.adjustedBankBalance)}</td>
        </tr>

        <tr class="spacer"><td colspan="2"></td></tr>

        <tr class="result-row">
          <td class="label-cell">RECONCILIATION DIFFERENCE</td>
          <td class="val-cell ${!summary.isReconciled ? "neg" : ""}">${fmtAmt(summary.difference)}</td>
        </tr>
        <tr class="result-row">
          <td class="label-cell">RECONCILIATION STATUS</td>
          <td class="status-cell ${!summary.isReconciled ? "neg" : ""}">${escapeHtml(summary.statusLabel)}</td>
        </tr>
      </tbody>
    </table>
  </div>
  ${autoPrintScript}
</body>
</html>`;
  }

  async function handlePrint() {
    if (!summary) {
      toast.warning("Please select a bank account and reconciliation period");
      return;
    }
    const printWin = window.open("", "_blank");
    if (!printWin) {
      toast.error("Popup blocked. Please allow popups to open the print window.");
      return;
    }
    printWin.document.open();
    printWin.document.write(
      `<!doctype html><html><head><title>Reconciliation Summary Report</title></head><body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;color:#475569;">Loading Reconciliation Summary Report...</body></html>`,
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
    if (!summary) {
      toast.warning("Please select a bank account and reconciliation period");
      return;
    }
    try {
      setPdfLoading(true);
      const { templateStyles, headerHtml } = await loadHeaderTemplate();
      const fullHtml = buildPrintHtml(templateStyles, headerHtml, {
        includeToolbar: false,
        autoPrint: false,
      });
      await renderHtmlToPdf(fullHtml, "bank_reconciliation_summary.pdf");
    } catch {
      // renderHtmlToPdf displays error toast
    } finally {
      setPdfLoading(false);
    }
  }

  function exportToExcel() {
    if (!summary) {
      toast.warning("Please select a bank account and reconciliation period");
      return;
    }
    const rows = [
      { Description: "Bank Account", Amount: bankHeading },
      { Description: "Period", Amount: periodLabel },
      { Description: "Currency", Amount: summary.currencyCode },
      {},
      { Description: "RECONCILIATION SUMMARY", Amount: "" },
      {
        Description: "Closing balance as per Cash Book",
        Amount: summary.cashBookClosing,
      },
      {
        Description: "Add: Bank statement credits not in Cash Book",
        Amount: summary.bankCreditsNotInCashBook || "",
      },
      {
        Description: "Less: Bank statement debits not in Cash Book",
        Amount: summary.bankDebitsNotInCashBook || "",
      },
      {
        Description: "Add/Less: Cash Book errors/adjustments",
        Amount: summary.cashBookErrors || "",
      },
      {
        Description: "Adjusted Cash Book / Reconciled Balance",
        Amount: summary.adjustedCashBookBalance,
      },
      {},
      {
        Description: "Closing balance as per Bank Statement",
        Amount: summary.bankStatementClosing,
      },
      {
        Description: "Add: Deposits/Credits in Transit",
        Amount: summary.depositsInTransit || "",
      },
      {
        Description: "Less: Unpresented Cheques/Payments",
        Amount: summary.unpresentedPayments || "",
      },
      {
        Description: "Add/Less: Bank Statement Errors",
        Amount: summary.bankStatementErrors || "",
      },
      {
        Description: "Adjusted Bank Statement / Reconciled Balance",
        Amount: summary.adjustedBankBalance,
      },
      {},
      {
        Description: "RECONCILIATION DIFFERENCE",
        Amount: summary.difference,
      },
      {
        Description: "RECONCILIATION STATUS",
        Amount: summary.statusLabel,
      },
    ];

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Reconciliation Summary");
    XLSX.writeFile(wb, "bank_reconciliation_summary.xlsx");
  }

  return (
    <div className="w-full !shadow-none [&_*]:!shadow-none">
      <div className="card p-6 space-y-5 !shadow-none border border-slate-200 dark:border-slate-700">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => window.history.back()}
              className="btn btn-secondary inline-flex items-center gap-1.5"
            >
              ← Back
            </button>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                Bank Reconciliation Summary Report
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Cash Book and Bank Statement reconciliation summary by account and period
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={!summary}
              className="btn btn-secondary btn-sm"
            >
              Print
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!summary || pdfLoading}
              className="btn btn-secondary btn-sm"
            >
              {pdfLoading ? "Generating PDF..." : "PDF"}
            </button>
            <button
              type="button"
              onClick={exportToExcel}
              disabled={!summary}
              className="btn btn-primary btn-sm"
            >
              Export Excel
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div className="form-control">
              <label className="label text-xs font-semibold text-slate-500 uppercase">
                Bank Account
              </label>
              <select
                className="select select-bordered w-full"
                value={selectedBankId}
                onChange={(e) => setSelectedBankId(e.target.value)}
              >
                <option value="">-- Select Bank Account --</option>
                {bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {b.account_number ? `(${b.account_number})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-control">
              <label className="label text-xs font-semibold text-slate-500 uppercase">
                Period From
              </label>
              <AntDateTimeInput
                type="date"
                className="input input-bordered w-full"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>

            <div className="form-control">
              <label className="label text-xs font-semibold text-slate-500 uppercase">
                Period To
              </label>
              <AntDateTimeInput
                type="date"
                className="input input-bordered w-full"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>

            <div className="form-control">
              <label className="label text-xs font-semibold text-slate-500 uppercase">
                Reconciliation Period
              </label>
              <select
                className="select select-bordered w-full"
                value={selectedReconId}
                onChange={(e) => setSelectedReconId(e.target.value)}
                disabled={!selectedBankId || filteredReconciliations.length === 0}
              >
                {!selectedBankId ? (
                  <option value="">-- Select Bank Account First --</option>
                ) : filteredReconciliations.length === 0 ? (
                  <option value="">No matching periods</option>
                ) : (
                  filteredReconciliations.map((r) => (
                    <option key={r.id} value={r.id}>
                      {fmtDateDMY(r.statement_from)} — {fmtDateDMY(r.statement_to)}
                      {r.status ? ` [${r.status}]` : ""}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        </div>

        {/* Summary Report Content */}
        {!selectedBankId ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 text-center py-12 text-slate-500 text-sm">
            Select a bank account above to view the Bank Reconciliation Summary Report.
          </div>
        ) : loadingList || loadingSummary ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 text-center py-12 text-slate-500 text-sm">
            Loading reconciliation summary...
          </div>
        ) : !summary ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 text-center py-12 text-slate-500 text-sm">
            No bank reconciliation found for the selected account and period.
          </div>
        ) : (
          <div className="space-y-4">
            {/* Account & Period Context Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 pb-2 border-b border-slate-200 dark:border-slate-700">
              <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                {bankHeading}
              </div>
              <div className="flex items-center gap-4">
                <span>
                  <span className="font-semibold">Period:</span> {periodLabel}
                </span>
                <span>
                  <span className="font-semibold">Currency:</span>{" "}
                  {summary.currencyCode}
                </span>
              </div>
            </div>

            {/* Application Dark Blue Section Banner */}
            <div>
              <div className="inline-block bg-[#0E3646] text-white font-bold text-xs uppercase tracking-wider px-8 py-2">
                RECONCILIATION SUMMARY
              </div>
            </div>

            {/* Reconciliation Summary Table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <tbody>
                  {/* Cash Book Section */}
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2 px-2 text-slate-800 dark:text-slate-200 w-[74%]">
                      Closing balance as per Cash Book
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 w-[26%] whitespace-nowrap">
                      {fmtAmt(summary.cashBookClosing)}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2 px-2 text-slate-800 dark:text-slate-200">
                      Add: Bank statement credits not in Cash Book
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap">
                      {fmtAmtOrBlank(summary.bankCreditsNotInCashBook)}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2 px-2 text-slate-800 dark:text-slate-200">
                      Less: Bank statement debits not in Cash Book
                    </td>
                    <td
                      className={`py-2 px-3 text-right tabular-nums border border-slate-300 dark:border-slate-600 whitespace-nowrap ${
                        summary.bankDebitsNotInCashBook > 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {fmtAmtOrBlank(summary.bankDebitsNotInCashBook)}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2 px-2 text-slate-800 dark:text-slate-200">
                      Add/Less: Cash Book errors/adjustments
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap">
                      {fmtAmtOrBlank(summary.cashBookErrors)}
                    </td>
                  </tr>
                  <tr className="bg-[#E2EFDA] dark:bg-emerald-950/50 font-bold">
                    <td className="py-2 px-2 text-slate-900 dark:text-slate-100">
                      Adjusted Cash Book / Reconciled Balance
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap">
                      {fmtAmt(summary.adjustedCashBookBalance)}
                    </td>
                  </tr>

                  {/* Spacer */}
                  <tr>
                    <td colSpan={2} className="h-5" />
                  </tr>

                  {/* Bank Statement Section */}
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2 px-2 text-slate-800 dark:text-slate-200">
                      Closing balance as per Bank Statement
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap">
                      {fmtAmt(summary.bankStatementClosing)}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2 px-2 text-slate-800 dark:text-slate-200">
                      Add: Deposits/Credits in Transit
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap">
                      {fmtAmtOrBlank(summary.depositsInTransit)}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2 px-2 text-slate-800 dark:text-slate-200">
                      Less: Unpresented Cheques/Payments
                    </td>
                    <td
                      className={`py-2 px-3 text-right tabular-nums border border-slate-300 dark:border-slate-600 whitespace-nowrap ${
                        summary.unpresentedPayments > 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {fmtAmtOrBlank(summary.unpresentedPayments)}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2 px-2 text-slate-800 dark:text-slate-200">
                      Add/Less: Bank Statement Errors
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap">
                      {fmtAmtOrBlank(summary.bankStatementErrors)}
                    </td>
                  </tr>
                  <tr className="bg-[#E2EFDA] dark:bg-emerald-950/50 font-bold">
                    <td className="py-2 px-2 text-slate-900 dark:text-slate-100">
                      Adjusted Bank Statement / Reconciled Balance
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 whitespace-nowrap">
                      {fmtAmt(summary.adjustedBankBalance)}
                    </td>
                  </tr>

                  {/* Spacer */}
                  <tr>
                    <td colSpan={2} className="h-5" />
                  </tr>

                  {/* Difference & Status */}
                  <tr className="bg-[#FCE4D6] dark:bg-orange-950/40 font-bold">
                    <td className="py-2 px-2 text-slate-900 dark:text-slate-100 uppercase">
                      RECONCILIATION DIFFERENCE
                    </td>
                    <td
                      className={`py-2 px-3 text-right tabular-nums border border-slate-300 dark:border-slate-600 whitespace-nowrap ${
                        !summary.isReconciled
                          ? "text-red-600 dark:text-red-400"
                          : "text-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {fmtAmt(summary.difference)}
                    </td>
                  </tr>
                  <tr className="bg-[#FCE4D6] dark:bg-orange-950/40 font-bold">
                    <td className="py-2 px-2 text-slate-900 dark:text-slate-100 uppercase">
                      RECONCILIATION STATUS
                    </td>
                    <td
                      className={`py-2 px-3 text-left border border-slate-300 dark:border-slate-600 whitespace-nowrap ${
                        !summary.isReconciled
                          ? "text-red-600 dark:text-red-400"
                          : "text-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {summary.statusLabel}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
