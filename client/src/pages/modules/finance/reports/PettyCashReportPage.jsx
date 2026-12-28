/**
 * @fileoverview PettyCashReportPage component.
 * Displays the categorized Petty Cash Report (Imprest Inflows and Cash Outflows)
 * with an Opening-to-Closing Imprest summary table, matching the Bank Reconciliation Report design.
 */

import React, { useEffect, useMemo, useState, useCallback } from "react";
import { toast } from "react-toastify";
import { Link } from "react-router-dom";
import { api } from "api/client";
import * as XLSX from "xlsx";
import { fetchReportHeader, renderHtmlToPdf } from "@/utils/pdfUtils.js";
import { ArrowLeft } from "lucide-react";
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

export default function PettyCashReportPage() {
  const [rows, setRows] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [companyName, setCompanyName] = useState("");
  const [loading, setLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);

  const [summary, setSummary] = useState({
    opening_balance: 0,
    total_inflow: 0,
    total_outflow: 0,
    closing_balance: 0,
  });

  const [filters, setFilters] = useState({
    accountId: "ALL",
    from: new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      .toISOString()
      .slice(0, 10),
    to: new Date().toISOString().slice(0, 10),
    movement: "both", // 'inflow' | 'outflow' | 'both'
  });

  useEffect(() => {
    api
      .get("/finance/petty-cash/accounts")
      .then((res) => setAccounts(res.data?.data || []))
      .catch(() => setAccounts([]));

    fetchReportHeader(api)
      .then((info) => {
        if (info?.companyName) setCompanyName(info.companyName);
      })
      .catch(() => {});
  }, []);

  const fetchReport = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/finance/petty-cash/reports", {
        params: {
          report_type: "STATEMENT",
          account_id: filters.accountId !== "ALL" ? filters.accountId : undefined,
          start_date: filters.from || undefined,
          end_date: filters.to || undefined,
        },
      });
      const data = res.data?.data || {};
      const list = Array.isArray(data.rows) ? data.rows : [];
      setRows(list);
      if (data.summary) {
        setSummary(data.summary);
      } else {
        const opening = Number(data.opening_balance || 0);
        const inflow = list.reduce((s, r) => s + Number(r.inflow || 0), 0);
        const outflow = list.reduce((s, r) => s + Number(r.outflow || 0), 0);
        setSummary({
          opening_balance: opening,
          total_inflow: inflow,
          total_outflow: outflow,
          closing_balance: opening + inflow - outflow,
        });
      }
    } catch (e) {
      toast.error(
        e?.response?.data?.message ||
          e?.response?.data?.error ||
          "Failed to load petty cash report",
      );
    } finally {
      setLoading(false);
    }
  }, [filters.accountId, filters.from, filters.to]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const selectedAccount = useMemo(
    () =>
      filters.accountId !== "ALL"
        ? accounts.find((a) => String(a.account_id) === String(filters.accountId)) || null
        : null,
    [accounts, filters.accountId],
  );

  const accountHeading = selectedAccount
    ? `${selectedAccount.account_code ? `${selectedAccount.account_code} - ` : ""}${selectedAccount.account_name}`
    : "All Petty Cash / Imprest Accounts";

  const currencyCode = "GHS";

  const categorized = useMemo(() => {
    const inflows = [];
    const outflows = [];

    for (const r of rows || []) {
      if (r.status === "REVERSED") continue;
      const isInflow =
        r.transaction_type === "FUNDING" || r.transaction_type === "REVERSAL";
      const amount = isInflow
        ? Number(r.inflow ?? r.amount ?? 0)
        : Number(r.outflow ?? r.amount ?? 0);

      if (!(amount > 0)) continue;

      const entry = {
        ref_no: r.transaction_no || "—",
        date: fmtDateDMY(r.transaction_date),
        party: isInflow
          ? r.recipient_name || "Imprest Replenishment"
          : `${r.recipient_name || "—"}${r.department ? ` (${r.department})` : ""}`,
        description: r.description || "—",
        account: r.expense_account_name || r.petty_cash_account_name || "—",
        amount,
      };

      if (isInflow) inflows.push(entry);
      else outflows.push(entry);
    }

    const sum = (arr) => arr.reduce((acc, r) => acc + Number(r.amount || 0), 0);
    const totalInflows = sum(inflows);
    const totalOutflows = sum(outflows);
    const openingBalance = Number(summary.opening_balance || 0);
    const subtotal = openingBalance + totalInflows;
    const closingBalance = subtotal - totalOutflows;

    return {
      inflows,
      outflows,
      totalInflows,
      totalOutflows,
      openingBalance,
      subtotal,
      closingBalance,
    };
  }, [rows, summary.opening_balance]);

  const sections = useMemo(() => {
    const all = [
      {
        key: "inflows",
        group: "inflow",
        title: "Imprest Inflows (Funding & Reversals)",
        partyLabel: "Source / Funding",
        rows: categorized.inflows,
        total: categorized.totalInflows,
      },
      {
        key: "outflows",
        group: "outflow",
        title: "Cash Outflows (Disbursements)",
        partyLabel: "Recipient / Dept",
        rows: categorized.outflows,
        total: categorized.totalOutflows,
      },
    ];
    if (filters.movement === "inflow") {
      return all.filter((s) => s.group === "inflow");
    }
    if (filters.movement === "outflow") {
      return all.filter((s) => s.group === "outflow");
    }
    return all;
  }, [categorized, filters.movement]);

  async function loadHeaderTemplate() {
    let templateStyles = "";
    let headerHtml = "";

    try {
      const tplRes = await api.post("/documents/general-template/preview", {
        format: "html",
        feature_name: "petty-cash-report",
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
        const contactParts = [
          info.companyPhone,
          info.companyEmail,
          info.companyWebsite,
        ].filter(Boolean);
        headerHtml = `
          <div class="fallback-header">
            <div>
              <div class="fallback-company-name">${escapeHtml(info.companyName || companyName || "OmniSuite ERP")}</div>
              ${info.companyAddress ? `<div class="fallback-company-meta">${escapeHtml(info.companyAddress)}</div>` : ""}
              ${contactParts.length ? `<div class="fallback-company-meta">${escapeHtml(contactParts.join(" | "))}</div>` : ""}
            </div>
            ${info.logoUrl ? `<img src="${escapeHtml(info.logoUrl)}" alt="Company Logo" />` : ""}
          </div>
        `;
      } catch {
        headerHtml = `
          <div class="fallback-header">
            <div class="fallback-company-name">${escapeHtml(companyName || "OmniSuite ERP")}</div>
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
    const periodLabel = `${fmtDateDMY(filters.from)} to ${fmtDateDMY(filters.to)}`;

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
                <td>${escapeHtml(r.ref_no)}</td>
                <td>${escapeHtml(r.date)}</td>
                <td>${escapeHtml(r.party)}</td>
                <td>${escapeHtml(r.description)}</td>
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
                  <th style="width:16%">Ref No</th>
                  <th style="width:13%">Date</th>
                  <th style="width:23%">${escapeHtml(sec.partyLabel)}</th>
                  <th style="width:33%">Description</th>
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
  <title>Petty Cash Report</title>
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
    .account-heading {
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
      <div class="report-title">Petty Cash Report</div>
      <div class="stmt-date">Period: ${escapeHtml(periodLabel)}</div>
    </div>
    <div class="account-heading">${escapeHtml(accountHeading)}</div>
    ${sectionHtml}
    <div class="summary-wrap">
      <table class="summary-table">
        <tbody>
          <tr>
            <td>Opening Balance on ${escapeHtml(fmtDateDMY(filters.from))} :</td>
            <td class="num">${escapeHtml(currencyCode)} ${fmtAmt(categorized.openingBalance)}</td>
          </tr>
          <tr>
            <td>Add: Imprest Inflows :</td>
            <td class="num">${escapeHtml(currencyCode)} ${fmtAmt(categorized.totalInflows)}</td>
          </tr>
          <tr class="highlight">
            <td>Subtotal :</td>
            <td class="num">${escapeHtml(currencyCode)} ${fmtAmt(categorized.subtotal)}</td>
          </tr>
          <tr>
            <td>Less: Cash Outflows (Disbursements) :</td>
            <td class="num">${escapeHtml(currencyCode)} ${fmtAmt(categorized.totalOutflows)}</td>
          </tr>
          <tr class="highlight">
            <td>Closing Imprest Balance on ${escapeHtml(fmtDateDMY(filters.to))} :</td>
            <td class="num">${escapeHtml(currencyCode)} ${fmtAmt(categorized.closingBalance)}</td>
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
    const printWin = window.open("", "_blank");
    if (!printWin) {
      toast.error("Popup blocked. Please allow popups to open the print window.");
      return;
    }
    printWin.document.open();
    printWin.document.write(
      `<!doctype html><html><head><title>Petty Cash Report</title></head><body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;color:#475569;">Loading Petty Cash Report...</body></html>`,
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
    try {
      setPdfLoading(true);
      const { templateStyles, headerHtml } = await loadHeaderTemplate();
      const fullHtml = buildPrintHtml(templateStyles, headerHtml, {
        includeToolbar: false,
        autoPrint: false,
      });
      await renderHtmlToPdf(fullHtml, "petty_cash_report.pdf");
    } catch {
      // renderHtmlToPdf already shows an error toast
    } finally {
      setPdfLoading(false);
    }
  }

  function exportToExcel() {
    const excelRows = [];
    for (const sec of sections) {
      excelRows.push({
        Category: sec.title,
        "Ref No": "",
        Date: "",
        "Source / Recipient": "",
        Description: "",
        Amount: "",
      });
      if (sec.rows.length === 0) {
        excelRows.push({
          Category: "",
          "Ref No": "No transactions found",
          Date: "",
          "Source / Recipient": "",
          Description: "",
          Amount: "",
        });
      } else {
        for (const r of sec.rows) {
          excelRows.push({
            Category: sec.title,
            "Ref No": r.ref_no,
            Date: r.date,
            "Source / Recipient": r.party,
            Description: r.description,
            Amount: Number(r.amount || 0),
          });
        }
        excelRows.push({
          Category: "",
          "Ref No": "",
          Date: "",
          "Source / Recipient": "",
          Description: "Total:",
          Amount: Number(sec.total || 0),
        });
      }
      excelRows.push({});
    }

    excelRows.push({
      Category: "Imprest Summary",
      "Ref No": `Opening Balance on ${fmtDateDMY(filters.from)}`,
      Amount: Number(categorized.openingBalance || 0),
    });
    excelRows.push({
      Category: "",
      "Ref No": "Add: Imprest Inflows",
      Amount: Number(categorized.totalInflows || 0),
    });
    excelRows.push({
      Category: "",
      "Ref No": "Subtotal",
      Amount: Number(categorized.subtotal || 0),
    });
    excelRows.push({
      Category: "",
      "Ref No": "Less: Cash Outflows (Disbursements)",
      Amount: Number(categorized.totalOutflows || 0),
    });
    excelRows.push({
      Category: "",
      "Ref No": `Closing Imprest Balance on ${fmtDateDMY(filters.to)}`,
      Amount: Number(categorized.closingBalance || 0),
    });

    const ws = XLSX.utils.json_to_sheet(excelRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "PettyCashReport");
    XLSX.writeFile(wb, `petty-cash-report-${filters.from || "all"}-to-${filters.to || "all"}.xlsx`);
  }

  return (
    <div className="card p-5 sm:p-6 shadow-sm w-full finance-mother-section">
      <div className="space-y-5">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-start gap-3">
            <Link
              to="/finance?section=Reports%20%26%20Analysis"
              className="btn btn-secondary btn-sm inline-flex items-center gap-1.5 mt-0.5"
            >
              <ArrowLeft size={14} /> Back
            </Link>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Petty Cash Report
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Categorized imprest inflows, cash outflows, and closing balance summary
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={loading}
              className="btn btn-secondary btn-sm"
            >
              Print
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={loading || pdfLoading}
              className="btn btn-secondary btn-sm"
            >
              {pdfLoading ? "Generating PDF..." : "PDF"}
            </button>
            <button
              type="button"
              onClick={exportToExcel}
              disabled={loading}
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
                Imprest Account
              </label>
              <select
                className="select select-bordered w-full"
                value={filters.accountId}
                onChange={(e) =>
                  setFilters({ ...filters, accountId: e.target.value })
                }
              >
                <option value="ALL">All Petty Cash Accounts</option>
                {accounts.map((acc) => (
                  <option key={acc.account_id} value={acc.account_id}>
                    {acc.account_name}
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
                onChange={(e) =>
                  setFilters({ ...filters, to: e.target.value })
                }
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 items-center bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
            <span className="text-xs font-bold text-slate-500 uppercase">
              Movement Filter:
            </span>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="movement"
                className="radio radio-primary radio-sm"
                checked={filters.movement === "inflow"}
                onChange={() => setFilters({ ...filters, movement: "inflow" })}
              />
              <span className="text-sm font-medium">Inflow Only</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="movement"
                className="radio radio-primary radio-sm"
                checked={filters.movement === "outflow"}
                onChange={() => setFilters({ ...filters, movement: "outflow" })}
              />
              <span className="text-sm font-medium">Outflow Only</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="movement"
                className="radio radio-primary radio-sm"
                checked={filters.movement === "both"}
                onChange={() => setFilters({ ...filters, movement: "both" })}
              />
              <span className="text-sm font-medium">Both</span>
            </label>
          </div>
        </div>

        {/* Report Body */}
        {loading ? (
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
                Petty Cash Report
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Period: {fmtDateDMY(filters.from)} to {fmtDateDMY(filters.to)}
              </p>
            </div>

            <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {accountHeading}
            </div>

            {/* Categorized Movement Sections */}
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
                              Ref No
                            </th>
                            <th className="text-left text-xs font-bold uppercase w-[13%]">
                              Date
                            </th>
                            <th className="text-left text-xs font-bold uppercase w-[23%]">
                              {sec.partyLabel}
                            </th>
                            <th className="text-left text-xs font-bold uppercase w-[33%]">
                              Description
                            </th>
                            <th className="text-right text-xs font-bold uppercase w-[15%]">
                              Amount
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {sec.rows.map((r, idx) => (
                            <tr key={`${sec.key}-${r.ref_no}-${idx}`}>
                              <td className="font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                {r.ref_no}
                              </td>
                              <td className="text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums">
                                {r.date}
                              </td>
                              <td className="text-slate-700 dark:text-slate-300">
                                {r.party}
                              </td>
                              <td className="text-slate-700 dark:text-slate-300">
                                {r.description}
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

            {/* Footer Imprest Summary Table */}
            <div className="pt-2 flex justify-center">
              <table className="w-full max-w-md text-xs border border-slate-200 dark:border-slate-700 border-collapse rounded-lg overflow-hidden">
                <tbody>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2.5 px-3.5 text-slate-700 dark:text-slate-200">
                      Opening Balance on {fmtDateDMY(filters.from)} :
                    </td>
                    <td className="py-2.5 px-3.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {currencyCode} {fmtAmt(categorized.openingBalance)}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2.5 px-3.5 text-slate-700 dark:text-slate-200">
                      Add: Imprest Inflows :
                    </td>
                    <td className="py-2.5 px-3.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {currencyCode} {fmtAmt(categorized.totalInflows)}
                    </td>
                  </tr>
                  <tr className="bg-slate-100 dark:bg-slate-800 border-y border-slate-300 dark:border-slate-600 font-bold">
                    <td className="py-2.5 px-3.5 text-slate-900 dark:text-slate-100">
                      Subtotal :
                    </td>
                    <td className="py-2.5 px-3.5 text-right tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {currencyCode} {fmtAmt(categorized.subtotal)}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <td className="py-2.5 px-3.5 text-slate-700 dark:text-slate-200">
                      Less: Cash Outflows (Disbursements) :
                    </td>
                    <td className="py-2.5 px-3.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {currencyCode} {fmtAmt(categorized.totalOutflows)}
                    </td>
                  </tr>
                  <tr className="bg-slate-100 dark:bg-slate-800 border-t border-[#0E3646] dark:border-slate-500 font-bold">
                    <td className="py-2.5 px-3.5 text-slate-900 dark:text-slate-100">
                      Closing Imprest Balance on {fmtDateDMY(filters.to)} :
                    </td>
                    <td className="py-2.5 px-3.5 text-right tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {currencyCode} {fmtAmt(categorized.closingBalance)}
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
