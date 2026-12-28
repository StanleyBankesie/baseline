/**
 * @file bankReconciliationEngine.service.js
 * Bank-Side & Book-Side Reconciliation Validation, Period Continuity,
 * Exception Management, Journal Voucher Adjustment Initiation (DRAFT, never auto-posted),
 * Workflow Approval / Locking / Controlled Reopening, and Immutable Audit Trail.
 */

import { pool, query } from "../db/pool.js";
import { getEligibleErpTransactions } from "./bankReconciliationMatcher.service.js";
import { recordAuditLog } from "./auditLog.service.js";

function round2(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function toIsoDateStr(d) {
  if (!d) return "";
  if (d instanceof Date && !Number.isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  const s = String(d).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return "";
}

export function maskAccountNumber(accNo = "") {
  const s = String(accNo || "").trim();
  if (!s) return "";
  if (s.length <= 4) return s;
  return `${"*".repeat(Math.max(4, s.length - 4))}${s.slice(-4)}`;
}

/**
 * Immutable audit log helper: writes to both fin_bank_reconciliation_audit and adm_audit_logs.
 */
export async function recordReconAudit({
  companyId,
  branchId = null,
  reconciliationId,
  action,
  entityType = "RECONCILIATION",
  entityId = null,
  before = null,
  after = null,
  reason = null,
  user = null,
}) {
  try {
    const actorId = Number(user?.sub || user?.id || 0) || null;
    const actorName = user?.username || user?.full_name || user?.name || null;
    await query(
      `INSERT INTO fin_bank_reconciliation_audit
         (company_id, branch_id, reconciliation_id, action, entity_type, entity_id,
          before_json, after_json, reason, actor_id, actor_name)
       VALUES
         (:companyId, :branchId, :reconciliationId, :action, :entityType, :entityId,
          :beforeJson, :afterJson, :reason, :actorId, :actorName)`,
      {
        companyId,
        branchId: branchId || null,
        reconciliationId,
        action,
        entityType,
        entityId: entityId || reconciliationId,
        beforeJson: before ? JSON.stringify(before) : null,
        afterJson: after ? JSON.stringify(after) : null,
        reason: reason || null,
        actorId,
        actorName,
      },
    );
    await recordAuditLog({
      company_id: companyId,
      branch_id: branchId || null,
      user_id: actorId,
      username: actorName,
      module_name: "Finance",
      action,
      entity_type: `BANK_RECON_${entityType}`,
      entity_id: String(entityId || reconciliationId),
      old_values: before,
      new_values: after,
      summary: reason || `Bank Reconciliation #${reconciliationId}: ${action}`,
    }).catch(() => {});
  } catch (err) {
    console.warn("[BankReconAudit] Non-fatal audit write error:", err?.message || err);
  }
}

/**
 * Validate period continuity and compare statement opening balance against
 * the ERP ledger opening balance as of statement_from (not the previous reconciled closing).
 */
export async function checkPeriodContinuity(
  reconciliationId,
  companyId,
  branchId = null,
  branchIdsStr = "",
) {
  const rows = await query(
    `SELECT r.id, r.bank_account_id, r.branch_id,
            DATE_FORMAT(r.statement_from, '%Y-%m-%d') AS statement_from,
            DATE_FORMAT(r.statement_to, '%Y-%m-%d') AS statement_to,
            r.statement_opening_balance, r.statement_ending_balance, r.currency_code,
            ba.gl_account_id
       FROM fin_bank_reconciliations r
       LEFT JOIN fin_bank_accounts ba ON ba.id = r.bank_account_id
      WHERE r.id = :reconciliationId AND r.company_id = :companyId
      LIMIT 1`,
    { reconciliationId, companyId },
  );
  const cur = rows?.[0];
  if (!cur) return { ok: true, warnings: [], previous: null };

  const prevRows = await query(
    `SELECT id,
            DATE_FORMAT(statement_from, '%Y-%m-%d') AS statement_from,
            DATE_FORMAT(statement_to, '%Y-%m-%d') AS statement_to,
            statement_ending_balance, status, workflow_status
       FROM fin_bank_reconciliations
      WHERE company_id = :companyId
        AND bank_account_id = :bankAccountId
        AND id <> :reconciliationId
        AND (status = 'COMPLETED' OR workflow_status IN ('APPROVED', 'CLOSED'))
      ORDER BY statement_to DESC, id DESC
      LIMIT 1`,
    { companyId, bankAccountId: cur.bank_account_id, reconciliationId },
  );
  const prev = prevRows?.[0] || null;
  const warnings = [];

  if (prev) {
    const prevEnd = new Date(String(prev.statement_to).slice(0, 10) + "T00:00:00Z");
    const curStart = new Date(String(cur.statement_from).slice(0, 10) + "T00:00:00Z");
    const gapDays = Math.round((curStart.getTime() - prevEnd.getTime()) / 86400000);

    if (gapDays < 1) {
      warnings.push(
        `Overlapping or out-of-sequence period: starts ${String(cur.statement_from).slice(0, 10)} while previous approved period ended ${String(prev.statement_to).slice(0, 10)}`,
      );
    } else if (gapDays > 3) {
      warnings.push(
        `Possible missing period (${gapDays - 1} day gap between previous approved closing ${String(prev.statement_to).slice(0, 10)} and this statement start ${String(cur.statement_from).slice(0, 10)})`,
      );
    }
  }

  // Compare statement opening balance against ERP ledger opening balance as of statement_from
  if (
    cur.statement_opening_balance !== null &&
    cur.statement_opening_balance !== undefined &&
    cur.gl_account_id &&
    cur.statement_from
  ) {
    const effBranchId = branchId ?? cur.branch_id ?? null;
    const [initObRows, priorVoucherRows] = await Promise.all([
      query(
        `SELECT COALESCE(SUM((ob.opening_debit - ob.opening_credit) * COALESCE(ob.exchange_rate, 1)), 0) AS init_ob
           FROM fin_account_opening_balances ob
           LEFT JOIN fin_fiscal_years fy ON fy.id = ob.fiscal_year_id
          WHERE ob.company_id = :companyId
            AND ob.account_id = :glAccountId
            AND (:branchId IS NULL OR (:branchIdsStr = '' OR FIND_IN_SET(ob.branch_id, :branchIdsStr)) OR ob.branch_id IS NULL)
            AND COALESCE(ob.opening_date, fy.start_date) <= DATE(:statementFrom)`,
        {
          companyId,
          branchId: effBranchId,
          branchIdsStr: branchIdsStr || "",
          glAccountId: Number(cur.gl_account_id),
          statementFrom: cur.statement_from,
        },
      ).catch(() => [{ init_ob: 0 }]),
      query(
        `SELECT COALESCE(SUM(vl.debit - vl.credit), 0) AS net_bal
           FROM fin_voucher_lines vl
           JOIN fin_vouchers v ON v.id = vl.voucher_id
          WHERE v.company_id = :companyId
            AND (:branchId IS NULL OR (:branchIdsStr = '' OR FIND_IN_SET(v.branch_id, :branchIdsStr)) OR v.branch_id IS NULL)
            AND vl.account_id = :glAccountId
            AND COALESCE(v.status, 'DRAFT') IN ('POSTED', 'APPROVED')
            AND DATE(v.voucher_date) < DATE(:statementFrom)`,
        {
          companyId,
          branchId: effBranchId,
          branchIdsStr: branchIdsStr || "",
          glAccountId: Number(cur.gl_account_id),
          statementFrom: cur.statement_from,
        },
      ).catch(() => [{ net_bal: 0 }]),
    ]);
    const erpOpeningBalance = round2(
      Number(initObRows?.[0]?.init_ob || 0) + Number(priorVoucherRows?.[0]?.net_bal || 0),
    );
    const openDiff = round2(Number(cur.statement_opening_balance) - erpOpeningBalance);
    if (Math.abs(openDiff) > 0.02) {
      warnings.push(
        `Opening balance mismatch: statement opening (${Number(cur.statement_opening_balance).toFixed(2)}) differs from ERP opening as of ${cur.statement_from} (${erpOpeningBalance.toFixed(2)}) by ${openDiff.toFixed(2)}`,
      );
    }
  }

  const warningText = warnings.length ? warnings.join(" | ") : null;
  await query(
    `UPDATE fin_bank_reconciliations
        SET previous_reconciliation_id = :prevId,
            continuity_warning = :warningText
      WHERE id = :reconciliationId`,
    { prevId: prev?.id || null, warningText, reconciliationId },
  ).catch(() => {});

  return { ok: warnings.length === 0, warnings, previous: prev };
}

/**
 * Compute comprehensive Reconciliation Dashboard, Bank-Side & Book-Side Balances,
 * Count & Value Matching Coverage, and Statement Integrity Metrics.
 */
export async function computeReconciliationDashboard(
  reconciliationId,
  companyId,
  branchId = null,
  branchIdsStr = "",
) {
  const recRows = await query(
    `SELECT r.*,
            DATE_FORMAT(r.statement_from, '%Y-%m-%d') AS statement_from,
            DATE_FORMAT(r.statement_to, '%Y-%m-%d') AS statement_to,
            ba.name AS bank_account_name, ba.bank_name, ba.account_number,
            ba.gl_account_id, COALESCE(c.code, r.currency_code, 'GHS') AS currency_code,
            u_sub.username AS submitted_by_name,
            u_app.username AS approved_by_name,
            u_cre.username AS prepared_by_name
       FROM fin_bank_reconciliations r
       JOIN fin_bank_accounts ba ON ba.id = r.bank_account_id
       LEFT JOIN fin_currencies c ON c.id = ba.currency_id
       LEFT JOIN adm_users u_sub ON u_sub.id = r.submitted_by
       LEFT JOIN adm_users u_app ON u_app.id = r.approved_by
       LEFT JOIN adm_users u_cre ON u_cre.id = r.created_by
      WHERE r.id = :reconciliationId AND r.company_id = :companyId
      LIMIT 1`,
    { reconciliationId, companyId },
  );
  const rec = recRows?.[0];
  if (!rec) throw new Error("Reconciliation not found");

  const [activeUploads, stmtTxns, uploadScopeRows, erpTxns, exceptions, adjustments, continuity] = await Promise.all([
    query(
      `SELECT * FROM fin_bank_statement_uploads
        WHERE reconciliation_id = :reconciliationId AND is_active_version = 1
        ORDER BY id DESC LIMIT 1`,
      { reconciliationId },
    ),
    query(
      `SELECT t.*, DATE_FORMAT(t.txn_date, '%Y-%m-%d') AS txn_date
         FROM fin_bank_statement_transactions t
         JOIN fin_bank_statement_uploads u ON u.id = t.statement_upload_id
        WHERE t.reconciliation_id = :reconciliationId
          AND u.is_active_version = 1
          AND (:statementFrom IS NULL OR DATE(t.txn_date) >= DATE(:statementFrom))
          AND (:statementTo IS NULL OR DATE(t.txn_date) <= DATE(:statementTo))
        ORDER BY t.txn_date ASC, t.line_seq ASC`,
      {
        reconciliationId,
        statementFrom: rec.statement_from || null,
        statementTo: rec.statement_to || null,
      },
    ),
    query(
      `SELECT COUNT(*) AS total_count,
              SUM(CASE WHEN :statementFrom IS NOT NULL AND DATE(t.txn_date) < DATE(:statementFrom) THEN 1 ELSE 0 END) AS before_count,
              SUM(CASE WHEN :statementTo IS NOT NULL AND DATE(t.txn_date) > DATE(:statementTo) THEN 1 ELSE 0 END) AS after_count
         FROM fin_bank_statement_transactions t
         JOIN fin_bank_statement_uploads u ON u.id = t.statement_upload_id
        WHERE t.reconciliation_id = :reconciliationId
          AND u.is_active_version = 1`,
      {
        reconciliationId,
        statementFrom: rec.statement_from || null,
        statementTo: rec.statement_to || null,
      },
    ).catch(() => [{ total_count: 0, before_count: 0, after_count: 0 }]),
    getEligibleErpTransactions(reconciliationId, companyId, branchId, branchIdsStr),
    query(
      `SELECT * FROM fin_bank_reconciliation_exceptions
        WHERE reconciliation_id = :reconciliationId
        ORDER BY created_at DESC`,
      { reconciliationId },
    ),
    query(
      `SELECT adj.*, a.code AS contra_account_code, a.name AS contra_account_name,
              v.status AS jv_status
         FROM fin_bank_reconciliation_adjustments adj
         LEFT JOIN fin_accounts a ON a.id = adj.contra_account_id
         LEFT JOIN fin_vouchers v ON v.id = adj.journal_voucher_id
        WHERE adj.reconciliation_id = :reconciliationId
        ORDER BY adj.created_at DESC`,
      { reconciliationId },
    ),
    checkPeriodContinuity(reconciliationId, companyId, branchId, branchIdsStr),
  ]);

  const activeUpload = activeUploads?.[0] || null;

  // Statement transaction totals
  let totalBankDebits = 0;
  let totalBankCredits = 0;
  let totalBankValue = 0;
  let valueMatched = 0;
  let matchedCount = 0;
  let partiallyMatchedCount = 0;
  let unmatchedBankCount = 0;
  let reviewRequiredCount = 0;
  let unrecordedBankCredits = 0;
  let unrecordedBankDebits = 0;

  // Track which statement txns have a POSTED/APPROVED adjustment JV (DRAFT JVs are not yet in ERP closing balance)
  const postedAdjustedStmtIds = new Set(
    (adjustments || [])
      .filter((a) => a.statement_txn_id && ["POSTED", "APPROVED"].includes(String(a.jv_status || "").toUpperCase()))
      .map((a) => Number(a.statement_txn_id)),
  );

  for (const t of stmtTxns) {
    const dr = round2(t.debit_amount);
    const cr = round2(t.credit_amount);
    const amt = dr > 0 ? dr : cr;
    const alloc = round2(t.allocated_amount);
    totalBankDebits = round2(totalBankDebits + dr);
    totalBankCredits = round2(totalBankCredits + cr);
    totalBankValue = round2(totalBankValue + amt);
    valueMatched = round2(valueMatched + Math.min(amt, alloc));

    if (t.matching_status === "MATCHED" || t.matching_status === "ADJUSTED") matchedCount++;
    else if (t.matching_status === "PARTIALLY_MATCHED") partiallyMatchedCount++;
    else unmatchedBankCount++;

    if (
      t.extraction_status === "NEEDS_REVIEW" ||
      t.validation_status !== "VALID" ||
      t.matching_status === "SUGGESTED" ||
      t.matching_status === "INVESTIGATING"
    ) {
      reviewRequiredCount++;
    }

    // Unmatched bank-side items not yet posted in ERP -> book-side reconciling items
    const isPostedAdjustment =
      t.matching_status === "ADJUSTED" && postedAdjustedStmtIds.has(Number(t.id));
    const unalloc = Math.max(0, round2(amt - alloc));
    if (unalloc > 0.009 && !isPostedAdjustment && t.matching_status !== "EXCLUDED") {
      if (cr > 0) unrecordedBankCredits = round2(unrecordedBankCredits + unalloc);
      if (dr > 0) unrecordedBankDebits = round2(unrecordedBankDebits + unalloc);
    }
  }

  // ERP ledger totals & timing differences (Deposits in Transit & Outstanding Cheques/Payments)
  let erpDebits = 0;
  let erpCredits = 0;
  let unmatchedErpCount = 0;
  let depositsInTransit = 0;
  let outstandingPayments = 0;

  for (const e of erpTxns) {
    erpDebits = round2(erpDebits + e.erp_debit);
    erpCredits = round2(erpCredits + e.erp_credit);
    if (e.remaining_amount > 0.009) {
      unmatchedErpCount++;
      // ERP Debit on asset bank account = deposit recorded in book, not yet on bank statement
      if (e.erp_debit > 0) depositsInTransit = round2(depositsInTransit + e.remaining_amount);
      // ERP Credit on asset bank account = cheque/payment issued in book, not yet cleared by bank
      if (e.erp_credit > 0) outstandingPayments = round2(outstandingPayments + e.remaining_amount);
    }
  }

  // Compute authoritative ERP Bank Ledger Opening Balance (as of statement_from) and Closing Balance (as of statement_to)
  const statementFromDate = rec.statement_from || rec.statement_to;
  const [initObOpeningRows, erpOpeningRows, initObRows, erpClosingRows] = await Promise.all([
    query(
      `SELECT COALESCE(SUM((ob.opening_debit - ob.opening_credit) * COALESCE(ob.exchange_rate, 1)), 0) AS init_ob
         FROM fin_account_opening_balances ob
         LEFT JOIN fin_fiscal_years fy ON fy.id = ob.fiscal_year_id
        WHERE ob.company_id = :companyId
          AND ob.account_id = :glAccountId
          AND (:branchId IS NULL OR (:branchIdsStr = '' OR FIND_IN_SET(ob.branch_id, :branchIdsStr)) OR ob.branch_id IS NULL)
          AND (:asOfDate IS NULL OR COALESCE(ob.opening_date, fy.start_date) <= DATE(:asOfDate))`,
      { companyId, branchId: branchId || null, branchIdsStr: branchIdsStr || "", glAccountId: Number(rec.gl_account_id), asOfDate: statementFromDate },
    ).catch(() => [{ init_ob: 0 }]),
    query(
      `SELECT COALESCE(SUM(vl.debit - vl.credit), 0) AS net_bal
         FROM fin_voucher_lines vl
         JOIN fin_vouchers v ON v.id = vl.voucher_id
        WHERE v.company_id = :companyId
          AND (:branchId IS NULL OR (:branchIdsStr = '' OR FIND_IN_SET(v.branch_id, :branchIdsStr)) OR v.branch_id IS NULL)
          AND vl.account_id = :glAccountId
          AND COALESCE(v.status, 'DRAFT') IN ('POSTED', 'APPROVED')
          AND DATE(v.voucher_date) < DATE(:asOfDate)`,
      { companyId, branchId: branchId || null, branchIdsStr: branchIdsStr || "", glAccountId: Number(rec.gl_account_id), asOfDate: statementFromDate },
    ).catch(() => [{ net_bal: 0 }]),
    query(
      `SELECT COALESCE(SUM((ob.opening_debit - ob.opening_credit) * COALESCE(ob.exchange_rate, 1)), 0) AS init_ob
         FROM fin_account_opening_balances ob
         LEFT JOIN fin_fiscal_years fy ON fy.id = ob.fiscal_year_id
        WHERE ob.company_id = :companyId
          AND ob.account_id = :glAccountId
          AND (:branchId IS NULL OR (:branchIdsStr = '' OR FIND_IN_SET(ob.branch_id, :branchIdsStr)) OR ob.branch_id IS NULL)
          AND (:asOfDate IS NULL OR COALESCE(ob.opening_date, fy.start_date) <= DATE(:asOfDate))`,
      { companyId, branchId: branchId || null, branchIdsStr: branchIdsStr || "", glAccountId: Number(rec.gl_account_id), asOfDate: rec.statement_to },
    ).catch(() => [{ init_ob: 0 }]),
    query(
      `SELECT COALESCE(SUM(vl.debit - vl.credit), 0) AS net_bal
         FROM fin_voucher_lines vl
         JOIN fin_vouchers v ON v.id = vl.voucher_id
        WHERE v.company_id = :companyId
          AND (:branchId IS NULL OR (:branchIdsStr = '' OR FIND_IN_SET(v.branch_id, :branchIdsStr)) OR v.branch_id IS NULL)
          AND vl.account_id = :glAccountId
          AND COALESCE(v.status, 'DRAFT') IN ('POSTED', 'APPROVED')
          AND DATE(v.voucher_date) <= DATE(:asOfDate)`,
      { companyId, branchId: branchId || null, branchIdsStr: branchIdsStr || "", glAccountId: Number(rec.gl_account_id), asOfDate: rec.statement_to },
    ).catch(() => [{ net_bal: 0 }]),
  ]);

  const erpLedgerOpeningBalance = round2(
    Number(initObOpeningRows?.[0]?.init_ob || 0) + Number(erpOpeningRows?.[0]?.net_bal || 0),
  );

  const erpLedgerClosingBalance = round2(
    Number(initObRows?.[0]?.init_ob || 0) + Number(erpClosingRows?.[0]?.net_bal || 0),
  );

  const uploadScope = uploadScopeRows?.[0] || {};
  const hasTxnsBeforePeriod = Number(uploadScope.before_count || 0) > 0;
  const hasTxnsAfterPeriod = Number(uploadScope.after_count || 0) > 0;
  const hasOutOfPeriodTxns = hasTxnsBeforePeriod || hasTxnsAfterPeriod;

  // Derive period-scoped statement opening balance (strictly for [statement_from, statement_to])
  const firstPeriodTxn = stmtTxns.length > 0 ? stmtTxns[0] : null;
  const lastPeriodTxn = stmtTxns.length > 0 ? stmtTxns[stmtTxns.length - 1] : null;

  let statementOpeningBalance =
    rec.statement_opening_balance !== null && rec.statement_opening_balance !== undefined
      ? round2(rec.statement_opening_balance)
      : activeUpload?.extracted_opening_balance !== null && activeUpload?.extracted_opening_balance !== undefined
        ? round2(activeUpload.extracted_opening_balance)
        : 0;

  if (
    hasTxnsBeforePeriod &&
    firstPeriodTxn &&
    firstPeriodTxn.running_balance !== null &&
    firstPeriodTxn.running_balance !== undefined &&
    (rec.statement_opening_balance === null ||
      rec.statement_opening_balance === undefined ||
      (activeUpload?.extracted_opening_balance !== null &&
        activeUpload?.extracted_opening_balance !== undefined &&
        Math.abs(Number(rec.statement_opening_balance) - Number(activeUpload.extracted_opening_balance)) <= 0.02))
  ) {
    statementOpeningBalance = round2(
      Number(firstPeriodTxn.running_balance) -
        Number(firstPeriodTxn.credit_amount || 0) +
        Number(firstPeriodTxn.debit_amount || 0),
    );
  }

  const statementCalculatedClosing = round2(statementOpeningBalance + totalBankCredits - totalBankDebits);

  // Derive period-scoped statement closing balance (strictly for [statement_from, statement_to])
  let statementClosingBalance = round2(
    rec.statement_ending_balance ?? activeUpload?.extracted_closing_balance ?? statementCalculatedClosing,
  );

  if (
    hasOutOfPeriodTxns &&
    stmtTxns.length > 0 &&
    (rec.statement_ending_balance === null ||
      rec.statement_ending_balance === undefined ||
      Number(rec.statement_ending_balance) === 0 ||
      (activeUpload?.extracted_closing_balance !== null &&
        activeUpload?.extracted_closing_balance !== undefined &&
        Math.abs(Number(rec.statement_ending_balance) - Number(activeUpload.extracted_closing_balance)) <= 0.02))
  ) {
    statementClosingBalance =
      lastPeriodTxn &&
      lastPeriodTxn.running_balance !== null &&
      lastPeriodTxn.running_balance !== undefined
        ? round2(lastPeriodTxn.running_balance)
        : statementCalculatedClosing;
  }

  const statementBalanceDifference = round2(statementClosingBalance - statementCalculatedClosing);
  const statementBalanceValid = stmtTxns.length > 0 ? Math.abs(statementBalanceDifference) <= 0.02 : true;

  // Bank-Side Reconciliation:
  // Adjusted Bank Balance = Bank Closing + Deposits in Transit - Outstanding Cheques/Payments
  const adjustedBankBalance = round2(statementClosingBalance + depositsInTransit - outstandingPayments);

  // Book-Side Reconciliation:
  // Adjusted Book Balance = ERP Ledger Closing + Unrecorded Bank Credits - Unrecorded Bank Debits
  const adjustedBookBalance = round2(erpLedgerClosingBalance + unrecordedBankCredits - unrecordedBankDebits);

  const finalReconciliationDifference = round2(adjustedBankBalance - adjustedBookBalance);

  const valueRemainingUnmatched = Math.max(0, round2(totalBankValue - valueMatched));
  const countMatchingPct =
    stmtTxns.length > 0 ? Math.round(((matchedCount / stmtTxns.length) * 100) * 10) / 10 : 0;
  const valueMatchingPct =
    totalBankValue > 0 ? Math.round(((valueMatched / totalBankValue) * 100) * 10) / 10 : 0;

  const openExceptionsCount = exceptions.filter((e) =>
    ["OPEN", "UNDER_INVESTIGATION"].includes(e.status),
  ).length;

  return {
    header: {
      ...rec,
      masked_account_number: maskAccountNumber(rec.account_number),
    },
    activeUpload,
    continuity,
    metrics: {
      totalBankTransactions: stmtTxns.length,
      totalErpTransactions: erpTxns.length,
      matchedTransactions: matchedCount,
      partiallyMatchedTransactions: partiallyMatchedCount,
      unmatchedBankTransactions: unmatchedBankCount,
      unmatchedErpTransactions: unmatchedErpCount,
      reviewRequiredCount,
      openExceptionsCount,
      countMatchingPct,
      valueMatchingPct,
      totalBankValue,
      valueMatched,
      valueRemainingUnmatched,
      totalBankDebits,
      totalBankCredits,
      erpDebits,
      erpCredits,
    },
    balances: {
      currencyCode: rec.currency_code || "GHS",
      statementOpeningBalance,
      statementClosingBalance,
      statementCalculatedClosing,
      statementBalanceDifference,
      statementBalanceValid,
      erpLedgerOpeningBalance,
      erpLedgerClosingBalance,
      depositsInTransit,
      outstandingPayments,
      unrecordedBankCredits,
      unrecordedBankDebits,
      adjustedBankBalance,
      adjustedBookBalance,
      finalReconciliationDifference,
      isReconciled: Math.abs(finalReconciliationDifference) <= 0.02,
    },
    exceptionsCount: exceptions.length,
    adjustmentsCount: adjustments.length,
  };
}

/**
 * Initiate a DRAFT Journal Voucher in OmniSuite's existing fin_vouchers / fin_voucher_lines
 * for an unrecorded bank transaction (e.g. bank charges, interest, WHT).
 * - NEVER auto-posts or auto-approves the JV!
 * - Prevents duplicate JV creation for the same statement transaction.
 */
export async function initiateAdjustmentJournalVoucher({
  companyId,
  branchId = null,
  reconciliationId,
  statementTxnId,
  adjustmentType,
  contraAccountId,
  narration,
  customAmount = null,
  customDirection = null,
  user = null,
}) {
  const userId = Number(user?.sub || user?.id || 0) || null;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [recRows] = await conn.query(
      `SELECT r.id, r.is_locked, r.bank_account_id, ba.gl_account_id, ba.currency_id
         FROM fin_bank_reconciliations r
         JOIN fin_bank_accounts ba ON ba.id = r.bank_account_id
        WHERE r.id = ? AND r.company_id = ? FOR UPDATE`,
      [reconciliationId, companyId],
    );
    const rec = recRows?.[0];
    if (!rec) throw new Error("Reconciliation not found");
    if (Number(rec.is_locked) === 1) throw new Error("Reconciliation is locked");

    const [stRows] = await conn.query(
      `SELECT *, DATE_FORMAT(txn_date, '%Y-%m-%d') AS txn_date FROM fin_bank_statement_transactions
        WHERE id = ? AND reconciliation_id = ? FOR UPDATE`,
      [statementTxnId, reconciliationId],
    );
    const st = stRows?.[0];
    if (!st) throw new Error("Statement transaction not found");

    // Duplicate adjustment guard
    const [existingAdj] = await conn.query(
      `SELECT id, journal_voucher_no, status FROM fin_bank_reconciliation_adjustments
        WHERE statement_txn_id = ? AND status IN ('INITIATED','PENDING_APPROVAL','POSTED') LIMIT 1`,
      [statementTxnId],
    );
    if (existingAdj?.length) {
      throw new Error(
        `An adjustment Journal Voucher (${existingAdj[0].journal_voucher_no || "#" + existingAdj[0].id}) already exists for this bank transaction`,
      );
    }

    const debitAmt = round2(st.debit_amount);
    const creditAmt = round2(st.credit_amount);
    const isFxAdj = String(adjustmentType || "").toUpperCase() === "FX_GAIN_LOSS";
    const amount =
      isFxAdj && Number(customAmount) > 0
        ? round2(customAmount)
        : debitAmt > 0
          ? debitAmt
          : creditAmt;
    if (!(amount > 0)) throw new Error("Adjustment amount must be greater than zero");

    const direction =
      isFxAdj && (customDirection === "BANK_DEBIT" || customDirection === "BANK_CREDIT")
        ? customDirection
        : debitAmt > 0
          ? "BANK_DEBIT"
          : "BANK_CREDIT";
    const bankGlId = Number(rec.gl_account_id);
    const contraId = Number(contraAccountId);
    if (!contraId || contraId === bankGlId) {
      throw new Error("Please select a valid contra expense/income/liability GL account");
    }

    // Resolve JV voucher type & fiscal year from existing OmniSuite tables
    const [vtRows] = await conn.query(
      `SELECT id, prefix, next_number FROM fin_voucher_types
        WHERE company_id = ? AND UPPER(code) = 'JV' LIMIT 1 FOR UPDATE`,
      [companyId],
    );
    const vt = vtRows?.[0];
    if (!vt) throw new Error("Journal Voucher type (JV) is not configured in Finance Setup");

    const [fyRows] = await conn.query(
      `SELECT id FROM fin_fiscal_years WHERE company_id = ? ORDER BY is_open DESC, id DESC LIMIT 1`,
      [companyId],
    );
    const fiscalYearId = Number(fyRows?.[0]?.id || 0);
    if (!fiscalYearId) throw new Error("No fiscal year found in Finance Setup");

    const nextNum = Number(vt.next_number || 1);
    const prefix = vt.prefix || "JV";
    const voucherNo = `${prefix}-${String(nextNum).padStart(6, "0")}`;
    await conn.query(
      `UPDATE fin_voucher_types SET next_number = ? WHERE id = ?`,
      [nextNum + 1, vt.id],
    );

    const voucherDate = toIsoDateStr(st.txn_date) || new Date().toISOString().slice(0, 10);
    const finalNarration =
      String(narration || "").trim() ||
      `Bank Recon Adj (${adjustmentType}): ${String(st.description || "").slice(0, 160)}`;

    // Create DRAFT Journal Voucher (never auto-posted!)
    const [vRes] = await conn.query(
      `INSERT INTO fin_vouchers
         (company_id, branch_id, voucher_type_id, voucher_no, voucher_date, fiscal_year_id,
          narration, currency_id, exchange_rate, total_debit, total_credit, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1.000000, ?, ?, 'DRAFT', ?)`,
      [
        companyId,
        branchId || null,
        vt.id,
        voucherNo,
        voucherDate,
        fiscalYearId,
        finalNarration,
        rec.currency_id || null,
        amount,
        amount,
        userId,
      ],
    );
    const jvId = vRes.insertId;

    // Double-entry lines:
    // Bank DEBIT (e.g. bank charge of 50): DR Contra Expense 50, CR Bank GL 50
    // Bank CREDIT (e.g. interest received of 50): DR Bank GL 50, CR Contra Income 50
    if (direction === "BANK_DEBIT") {
      await conn.query(
        `INSERT INTO fin_voucher_lines (company_id, voucher_id, line_no, account_id, description, debit, credit, reference_no)
         VALUES (?, ?, 1, ?, ?, ?, 0, ?), (?, ?, 2, ?, ?, 0, ?, ?)`,
        [
          companyId, jvId, contraId, finalNarration, amount, st.reference_no || null,
          companyId, jvId, bankGlId, finalNarration, amount, st.reference_no || null,
        ],
      );
    } else {
      await conn.query(
        `INSERT INTO fin_voucher_lines (company_id, voucher_id, line_no, account_id, description, debit, credit, reference_no)
         VALUES (?, ?, 1, ?, ?, ?, 0, ?), (?, ?, 2, ?, ?, 0, ?, ?)`,
        [
          companyId, jvId, bankGlId, finalNarration, amount, st.reference_no || null,
          companyId, jvId, contraId, finalNarration, amount, st.reference_no || null,
        ],
      );
    }

    const [adjRes] = await conn.query(
      `INSERT INTO fin_bank_reconciliation_adjustments
         (company_id, branch_id, reconciliation_id, statement_txn_id, adjustment_type,
          contra_account_id, amount, direction, narration, journal_voucher_id, journal_voucher_no, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'INITIATED', ?)`,
      [
        companyId,
        branchId || null,
        reconciliationId,
        statementTxnId,
        adjustmentType || "BANK_CHARGES",
        contraId,
        amount,
        direction,
        finalNarration,
        jvId,
        voucherNo,
        userId,
      ],
    );

    await conn.query(
      `UPDATE fin_bank_statement_transactions
          SET classification_category = COALESCE(classification_category, ?),
              matching_status = 'ADJUSTED'
        WHERE id = ?`,
      [adjustmentType || "BANK_CHARGES", statementTxnId],
    );

    await conn.commit();

    await recordReconAudit({
      companyId,
      branchId,
      reconciliationId,
      action: "ADJUSTMENT_JV_INITIATED",
      entityType: "ADJUSTMENT",
      entityId: adjRes.insertId,
      after: { journal_voucher_id: jvId, journal_voucher_no: voucherNo, amount, direction, contra_account_id: contraId },
      reason: finalNarration,
      user,
    });

    return {
      adjustmentId: adjRes.insertId,
      journalVoucherId: jvId,
      journalVoucherNo: voucherNo,
      status: "DRAFT",
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
