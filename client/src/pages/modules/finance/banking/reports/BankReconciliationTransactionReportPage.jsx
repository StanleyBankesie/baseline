/**
 * @fileoverview BankReconciliationTransactionReportPage component.
 * Displays the categorized Bank Reconciliation Report (Reconciled Receipts,
 * Reconciled Payments, Unreconciled Payments, Unreconciled Receipts) with a
 * Cashbook-to-Bank-Statement reconciliation summary table at the foot.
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

export default function BankReconciliationTransactionReportPage() {
  const [items, setItems] = useState([]);
  const [cashbookBalance, setCashbookBalance] = useState(0);
  const [loading, setLoading] = useState(false);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [filters, setFilters] = useState({
    bankAccountId: "",
    from: new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      .toISOString()
      .slice(0, 10),
    to: new Date().toISOString().slice(0, 10),
    reconciled: "both",
  });
  const [company, setCompany] = useState(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const baRes = await api.get("/finance/bank-accounts");
        setBankAccounts(baRes.data?.items || []);
      } catch {
        toast.error("Failed to load bank accounts");
      }
      try {
        const coRes = await api.get("/admin/companies/current");
        setCompany(coRes.data?.item || coRes.data?.data || null);
      } catch {
        // Non-critical; company info is only used for report header
      }
    })();
  }, []);

  useEffect(() => {
    if (filters.bankAccountId) {
      fetchReport();
    } else {
      setItems([]);
      setCashbookBalance(0);
    }
  }, [filters]);

  async function fetchReport() {
    if (!filters.bankAccountId) return;
    try {
      setLoading(true);
      const [repRes, balRes] = await Promise.all([
        api.get("/finance/reports/bank-reconciliation", { params: filters }),
        api
          .get("/finance/bank-reconciliations/erp-opening-balance", {
            params: {
              bankAccountId: filters.bankAccountId,
              statementFrom: filters.from,
              statementTo: filters.to,
            },
          })
          .catch(() => null),
      ]);
      setItems(repRes.data?.items || []);
      setCashbookBalance(Number(balRes?.data?.erpClosingBalance ?? 0));
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to load report");
    } finally {
      setLoading(false);
    }
  }

  const selectedBank = useMemo(
    () =>
      bankAccounts.find((b) => String(b.id) === String(filters.bankAccountId)) ||
      null,
    [bankAccounts, filters.bankAccountId],
  );

  const currencyCode = selectedBank?.currency_code || "GHS";

  const categorized = useMemo(() => {
    const reconciledReceipts = [];
    const reconciledPayments = [];
    const unreconciledPayments = [];
    const unreconciledReceipts = [];

    for (const row of items || []) {
      const debit = Number(row.debit || 0);
      const credit = Number(row.credit || 0);
      const isRec =
        Number(row.is_reconciled) === 1 ||
        String(row.status || "").toLowerCase() === "reconciled";

      if (debit > 0) {
        const entry = {
          voucher_no: row.voucher_no || "—",
          date: fmtDateDMY(row.voucher_date),
          description: row.narration || "—",
          account: row.offset_account_name || "—",
          amount: debit,
        };
        if (isRec) reconciledReceipts.push(entry);
        else unreconciledReceipts.push(entry);
      }
      if (credit > 0) {
        const entry = {
          voucher_no: row.voucher_no || "—",
          date: fmtDateDMY(row.voucher_date),
          description: row.narration || "—",
          account: row.offset_account_name || "—",
          amount: credit,
        };
        if (isRec) reconciledPayments.push(entry);
        else unreconciledPayments.push(entry);
      }
    }

    const sum = (arr) => arr.reduce((acc, r) => acc + Number(r.amount || 0), 0);
    const totalReconciledReceipts = sum(reconciledReceipts);
    const totalReconciledPayments = sum(reconciledPayments);
    const totalUnreconciledPayments = sum(unreconciledPayments);
    const totalUnreconciledReceipts = sum(unreconciledReceipts);

    const subtotal = cashbookBalance + totalUnreconciledPayments;
    const balancePerBankStatement = subtotal - totalUnreconciledReceipts;

    return {
      reconciledReceipts,
      reconciledPayments,
      unreconciledPayments,
      unreconciledReceipts,
      totalReconciledReceipts,
      totalReconciledPayments,
      totalUnreconciledPayments,
      totalUnreconciledReceipts,
      subtotal,
      balancePerBankStatement,
    };
  }, [items, cashbookBalance]);

  const sections = useMemo(() => {
    const all = [
      {
        key: "reconciled_receipts",
        group: "reconciled",
        title: "Reconciled Receipts",
        rows: categorized.reconciledReceipts,
        total: categorized.totalReconciledReceipts,
      },
      {
        key: "reconciled_payments",
        group: "reconciled",
        title: "Reconciled Payments",
        rows: categorized.reconciledPayments,
        total: categorized.totalReconciledPayments,
      },
      {
        key: "unreconciled_payments",
        group: "not_reconciled",
        title: "Unreconciled Payments",
        rows: categorized.unreconciledPayments,
        total: categorized.totalUnreconciledPayments,
      },
      {
        key: "unreconciled_receipts",
        group: "not_reconciled",
        title: "Unreconciled Receipts",
        rows: categorized.unreconciledReceipts,
        total: categorized.totalUnreconciledReceipts,
      },
    ];
    if (filters.reconciled === "reconciled") {
      return all.filter((s) => s.group === "reconciled");
    }
    if (filters.reconciled === "not_reconciled") {
      return all.filter((s) => s.group === "not_reconciled");
    }
    return all;
  }, [categorized, filters.reconciled]);

  function buildPrintHtml(
    templateStyles = "",
    headerHtml = "",
    { includeToolbar = true, autoPrint = false } = {},
  ) {
    const bankHeading = selectedBank
      ? `${selectedBank.account_number ? `${selectedBank.account_number} - ` : ""}${selectedBank.name}${selectedBank.currency_code ? ` ${selectedBank.currency_code}` : ""}`
      : "Bank Account";
    const stmtDate = fmtDateDMY(filters.to);

    const sectionHtml = sections
      .map((sec) => {
        if (sec.rows.length === 0) {
          return `
            <div class="sec-wrap">
              <div class="sec-bar">${escapeHtml(sec.title)}</div>
              <div class="empty-bar">No transactions found</div>
            </div>
          `;
        }
        const bodyRows = sec.rows
          .map(
            (r) => `
              <tr>
                <td>${escapeHtml(r.voucher_no)}</td>
                <td>${escapeHtml(r.date)}</td>
                <td>${escapeHtml(r.description)}</td>
                <td>${escapeHtml(r.account)}</td>
                <td class="num">${fmtAmt(r.amount)}</td>
              </tr>
            `,
          )
          .join("");
        return `
          <div class="sec-wrap">
            <div class="sec-bar">${escapeHtml(sec.title)}</div>
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:16%">Voucher No</th>
                  <th style="width:13%">Date</th>
                  <th style="width:33%">Description</th>
                  <th style="width:23%">Account</th>
                  <th class="num" style="width:15%">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${bodyRows}
              </tbody>
              <tfoot>
                <tr class="total-row">
                  <td colspan="4" class="num">Total:</td>
                  <td class="num">${fmtAmt(sec.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        `;
      })
      .join("");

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
  <title>Reconciliation Report</title>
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
    .bank-heading {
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
      font-size: 11px;
      text-transform: uppercase;
    }
    table.data-table td {
      padding: 6px 8px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
      font-size: 11.5px;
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
      <div class="report-title">Reconciliation Report</div>
      <div class="stmt-date">Statement Date: ${escapeHtml(stmtDate)}</div>
    </div>
    <div class="bank-heading">${escapeHtml(bankHeading)}</div>
    ${sectionHtml}
    <div class="summary-wrap">
      <table class="summary-table">
        <tbody>
          <tr>
            <td>Balance per Cashbook on ${escapeHtml(stmtDate)} :</td>
            <td class="num">${escapeHtml(currencyCode)} ${fmtAmt(cashbookBalance)}</td>
          </tr>
          <tr>
            <td>Add: Unreconciled Payments:</td>
            <td class="num">${escapeHtml(currencyCode)} ${fmtAmt(categorized.totalUnreconciledPayments)}</td>
          </tr>
          <tr class="highlight">
            <td>Subtotal:</td>
            <td class="num">${escapeHtml(currencyCode)} ${fmtAmt(categorized.subtotal)}</td>
          </tr>
          <tr>
            <td>Less: Unreconciled Receipts:</td>
            <td class="num">${escapeHtml(currencyCode)} ${fmtAmt(categorized.totalUnreconciledReceipts)}</td>
          </tr>
          <tr class="highlight">
            <td>Balance per Bank Statement :</td>
            <td class="num">${escapeHtml(currencyCode)} ${fmtAmt(categorized.balancePerBankStatement)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
  ${autoPrintScript}
</body>
</html>`;
  }

  async function loadHeaderTemplate() {
    let templateStyles = "";
    let headerHtml = "";

    try {
      const tplRes = await api.post("/documents/general-template/preview", {
        format: "html",
        feature_name: "bank-reconciliation-report",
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
              <div class="fallback-company-name">${escapeHtml(info.companyName || company?.company_name || company?.name || "OmniSuite ERP")}</div>
              ${info.companyAddress ? `<div class="fallback-company-meta">${escapeHtml(info.companyAddress)}</div>` : ""}
              ${contactParts.length ? `<div class="fallback-company-meta">${escapeHtml(contactParts.join(" | "))}</div>` : ""}
            </div>
            ${info.logoUrl ? `<img src="${escapeHtml(info.logoUrl)}" alt="Company Logo" />` : ""}
          </div>
        `;
      } catch {
        const fallbackName = company?.company_name || company?.name || "OmniSuite ERP";
        headerHtml = `
          <div class="fallback-header">
            <div class="fallback-company-name">${escapeHtml(fallbackName)}</div>
          </div>
        `;
      }
    }

    return { templateStyles, headerHtml };
  }

  async function handlePrint() {
    if (!filters.bankAccountId) {
      toast.warning("Please select a bank account first");
      return;
    }
    const printWin = window.open("", "_blank");
    if (!printWin) {
      toast.error("Popup blocked. Please allow popups to open the print window.");
      return;
    }
    printWin.document.open();
    printWin.document.write(
      `<!doctype html><html><head><title>Reconciliation Report</title></head><body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;color:#475569;">Loading Reconciliation Report...</body></html>`,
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
    if (!filters.bankAccountId) {
      toast.warning("Please select a bank account first");
      return;
    }
    try {
      setPdfLoading(true);
      const { templateStyles, headerHtml } = await loadHeaderTemplate();
      const fullHtml = buildPrintHtml(templateStyles, headerHtml, {
        includeToolbar: false,
        autoPrint: false,
      });
      await renderHtmlToPdf(fullHtml, "reconciliation_report.pdf");
    } catch {
      // renderHtmlToPdf already shows an error toast
    } finally {
      setPdfLoading(false);
    }
  }

  function exportToExcel() {
    if (!filters.bankAccountId) {
      toast.warning("Please select a bank account first");
      return;
    }
    const rows = [];
    for (const sec of sections) {
      rows.push({
        Category: sec.title,
        "Voucher No": "",
        Date: "",
        Description: "",
        Account: "",
        Amount: "",
      });
      if (sec.rows.length === 0) {
        rows.push({
          Category: "",
          "Voucher No": "No transactions found",
          Date: "",
          Description: "",
          Account: "",
          Amount: "",
        });
      } else {
        for (const r of sec.rows) {
          rows.push({
            Category: sec.title,
            "Voucher No": r.voucher_no,
            Date: r.date,
            Description: r.description,
            Account: r.account,
            Amount: Number(r.amount || 0),
          });
        }
        rows.push({
          Category: "",
          "Voucher No": "",
          Date: "",
          Description: "",
          Account: "Total:",
          Amount: Number(sec.total || 0),
        });
      }
      rows.push({});
    }

    const stmtDate = fmtDateDMY(filters.to);
    rows.push({
      Category: "Reconciliation Summary",
      "Voucher No": `Balance per Cashbook on ${stmtDate}`,
      Amount: Number(cashbookBalance || 0),
    });
    rows.push({
      Category: "",
      "Voucher No": "Add: Unreconciled Payments",
      Amount: Number(categorized.totalUnreconciledPayments || 0),
    });
    rows.push({
      Category: "",
      "Voucher No": "Subtotal",
      Amount: Number(categorized.subtotal || 0),
    });
    rows.push({
      Category: "",
      "Voucher No": "Less: Unreconciled Receipts",
      Amount: Number(categorized.totalUnreconciledReceipts || 0),
    });
    rows.push({
      Category: "",
      "Voucher No": "Balance per Bank Statement",
      Amount: Number(categorized.balancePerBankStatement || 0),
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Bank Reconciliation Report");
    XLSX.writeFile(wb, "bank_reconciliation_report.xlsx");
  }

  const companyName = company?.company_name || company?.name || "";
  const bankHeading = selectedBank
    ? `${selectedBank.account_number ? `${selectedBank.account_number} - ` : ""}${selectedBank.name}${selectedBank.currency_code ? ` ${selectedBank.currency_code}` : ""}`
    : "";

  return (
    <div className="w-full !shadow-none [&_*]:!shadow-none">
      <div className="card p-6 space-y-5 !shadow-none border border-slate-200 dark:border-slate-700">
        {/* Canonical Page Header */}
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
                Bank Reconciliation Report
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Categorized receipts, payments, and cashbook reconciliation summary
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={!filters.bankAccountId}
              className="btn btn-secondary btn-sm"
            >
              Print
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!filters.bankAccountId || pdfLoading}
              className="btn btn-secondary btn-sm"
            >
              {pdfLoading ? "Generating PDF..." : "PDF"}
            </button>
            <button
              type="button"
              onClick={exportToExcel}
              disabled={!filters.bankAccountId}
              className="btn btn-primary btn-sm"
            >
              Export Excel
            </button>
          </div>
        </div>

        {/* Filters Card */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div className="form-control">
              <label className="label text-xs font-semibold text-slate-500 uppercase">
                Bank Account
              </label>
              <select
                className="select select-bordered w-full"
                value={filters.bankAccountId}
                onChange={(e) =>
                  setFilters({ ...filters, bankAccountId: e.target.value })
                }
              >
                <option value="">-- Select Bank --</option>
                {bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.account_number})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-control">
              <label className="label text-xs font-semibold text-slate-500 uppercase">
                From Date
              </label>
              <AntDateTimeInput
                type="date"
                className="input input-bordered w-full"
                value={filters.from}
                onChange={(e) =>
                  setFilters({ ...filters, from: e.target.value })
                }
              />
            </div>
            <div className="form-control">
              <label className="label text-xs font-semibold text-slate-500 uppercase">
                To Date
              </label>
              <AntDateTimeInput
                type="date"
                className="input input-bordered w-full"
                value={filters.to}
                onChange={(e) => setFilters({ ...filters, to: e.target.value })}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 items-center bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
            <span className="text-xs font-bold text-slate-500 uppercase">
              Status Filter:
            </span>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="reconciled"
                className="radio radio-primary radio-sm"
                checked={filters.reconciled === "reconciled"}
                onChange={() =>
                  setFilters({ ...filters, reconciled: "reconciled" })
                }
              />
              <span className="text-sm font-medium">Reconciled Only</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="reconciled"
                className="radio radio-primary radio-sm"
                checked={filters.reconciled === "not_reconciled"}
                onChange={() =>
                  setFilters({ ...filters, reconciled: "not_reconciled" })
                }
              />
              <span className="text-sm font-medium">
                Not Reconciled
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="reconciled"
                className="radio radio-primary radio-sm"
                checked={filters.reconciled === "both"}
                onChange={() => setFilters({ ...filters, reconciled: "both" })}
              />
              <span className="text-sm font-medium">Both</span>
            </label>
          </div>
        </div>

        {/* Report Body */}
        {!filters.bankAccountId ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 text-center py-12 text-slate-500 text-sm">
            Select a bank account above to generate the Bank Reconciliation Report.
          </div>
        ) : loading ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 text-center py-12 text-slate-500 text-sm">
            Fetching data...
          </div>
        ) : (
          <div className="space-y-5">
            {/* Report Header */}
            <div className="text-center pb-3 border-b border-slate-200 dark:border-slate-700">
              {companyName && (
                <div className="text-base font-bold text-[#0E3646] dark:text-sky-400">
                  {companyName}
                </div>
              )}
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                Bank Reconciliation Report
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Statement Date: {fmtDateDMY(filters.to)}
              </p>
            </div>

            {bankHeading && (
              <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {bankHeading}
              </div>
            )}

            {/* Categorized Transaction Sections */}
            {sections.map((sec) => (
              <div key={sec.key}>
                <div className="inline-block bg-[#0E3646] text-white font-semibold text-xs uppercase tracking-wide px-4 py-2 rounded-t-lg">
                  {sec.title}
                </div>
                <div className="rounded-b-lg rounded-tr-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                  {sec.rows.length === 0 ? (
                    <div className="bg-slate-50 dark:bg-slate-800/40 text-center py-4 text-xs text-slate-500">
                      No transactions found
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="table w-full text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800">
                          <tr>
                            <th className="text-left text-xs font-bold uppercase w-[16%]">
                              Voucher No
                            </th>
                            <th className="text-left text-xs font-bold uppercase w-[13%]">
                              Date
                            </th>
                            <th className="text-left text-xs font-bold uppercase w-[33%]">
                              Description
                            </th>
                            <th className="text-left text-xs font-bold uppercase w-[23%]">
                              Account
                            </th>
                            <th className="text-right text-xs font-bold uppercase w-[15%]">
                              Amount
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {sec.rows.map((r, idx) => (
                            <tr key={`${sec.key}-${r.voucher_no}-${idx}`}>
                              <td className="font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                {r.voucher_no}
                              </td>
                              <td className="text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums">
                                {r.date}
                              </td>
                              <td className="text-slate-700 dark:text-slate-300">
                                {r.description}
                              </td>
                              <td className="text-slate-700 dark:text-slate-300">
                                {r.account}
                              </td>
                              <td className="text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                {fmtAmt(r.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-100 dark:bg-slate-800 font-bold text-slate-900 dark:text-slate-100">
                            <td colSpan={4} className="text-right">
                              Total:
                            </td>
                            <td className="text-right tabular-nums whitespace-nowrap">
                              {fmtAmt(sec.total)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {/* Footer Reconciliation Summary Table */}
            <div className="pt-2 flex justify-center">
              <table className="w-full max-w-md text-xs border border-slate-200 dark:border-slate-700 border-collapse rounded-lg overflow-hidden">
                <tbody>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2.5 px-3.5 text-slate-700 dark:text-slate-200">
                      Balance per Cashbook on {fmtDateDMY(filters.to)} :
                    </td>
                    <td className="py-2.5 px-3.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {currencyCode} {fmtAmt(cashbookBalance)}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2.5 px-3.5 text-slate-700 dark:text-slate-200">
                      Add: Unreconciled Payments:
                    </td>
                    <td className="py-2.5 px-3.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {currencyCode} {fmtAmt(categorized.totalUnreconciledPayments)}
                    </td>
                  </tr>
                  <tr className="bg-slate-100 dark:bg-slate-800 border-y border-slate-300 dark:border-slate-600 font-bold">
                    <td className="py-2.5 px-3.5 text-slate-900 dark:text-slate-100">
                      Subtotal:
                    </td>
                    <td className="py-2.5 px-3.5 text-right tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {currencyCode} {fmtAmt(categorized.subtotal)}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2.5 px-3.5 text-slate-700 dark:text-slate-200">
                      Less: Unreconciled Receipts:
                    </td>
                    <td className="py-2.5 px-3.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {currencyCode} {fmtAmt(categorized.totalUnreconciledReceipts)}
                    </td>
                  </tr>
                  <tr className="bg-slate-100 dark:bg-slate-800 border-t border-[#0E3646] dark:border-slate-500 font-bold">
                    <td className="py-2.5 px-3.5 text-slate-900 dark:text-slate-100">
                      Balance per Bank Statement :
                    </td>
                    <td className="py-2.5 px-3.5 text-right tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {currencyCode} {fmtAmt(categorized.balancePerBankStatement)}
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
