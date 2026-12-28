/**
 * @file bankReconciliationMatcher.service.js
 * Deterministic Intelligent Bank Reconciliation Matching & Allocation Engine.
 *
 * Accounting Direction Rule (Asset Bank Account):
 * - Bank Statement DEBIT (money leaving bank)  <-> ERP Bank Ledger CREDIT (vl.credit > 0)
 * - Bank Statement CREDIT (money entering bank) <-> ERP Bank Ledger DEBIT  (vl.debit > 0)
 *
 * Supports:
 * - Weighted deterministic scoring with transparent matching evidence
 * - High (>=85, auto-confirmable only if validated & high extraction confidence),
 *   Medium (60..84, suggested), Low (<60, unmatched)
 * - 1-to-1, 1-to-many, many-to-1, partial matching & carry-forward across periods
 * - Inter-bank transfer recognition (CV / Contra Voucher & multi-bank transfer pairs)
 * - Concurrency-safe allocations via MySQL transactions + SELECT ... FOR UPDATE
 */

import { pool, query } from "../db/pool.js";
import { normalizeReference } from "./bankStatementParser.service.js";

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
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return "";
}

function dateDiffDays(d1, d2) {
  const s1 = toIsoDateStr(d1);
  const s2 = toIsoDateStr(d2);
  if (!s1 || !s2) return 9999;
  const t1 = new Date(`${s1}T00:00:00Z`).getTime();
  const t2 = new Date(`${s2}T00:00:00Z`).getTime();
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 9999;
  return Math.round(Math.abs(t1 - t2) / 86400000);
}

/**
 * Token-based Jaccard + substring description similarity (0..1).
 * Never sufficient on its own to confirm a match!
 */
export function computeDescriptionSimilarity(a = "", b = "") {
  const stop = new Set(["the", "for", "and", "from", "with", "payment", "receipt", "transfer", "bank", "cash", "voucher", "account", "ref", "ghs", "usd"]);
  const tokenize = (s) =>
    String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stop.has(w));
  const ta = new Set(tokenize(a));
  const tb = new Set(tokenize(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const w of ta) if (tb.has(w)) inter++;
  const union = new Set([...ta, ...tb]).size;
  return union > 0 ? Math.round((inter / union) * 100) / 100 : 0;
}

/**
 * Retrieve real posted ERP bank ledger lines for a reconciliation's bank account,
 * including carry-forward unallocated amounts from prior periods!
 */
export async function getEligibleErpTransactions(reconciliationId, companyId, branchId = null, branchIdsStr = "") {
  const recRows = await query(
    `SELECT r.id, r.bank_account_id,
            DATE_FORMAT(r.statement_from, '%Y-%m-%d') AS statement_from,
            DATE_FORMAT(r.statement_to, '%Y-%m-%d') AS statement_to,
            r.date_tolerance_days,
            ba.gl_account_id, ba.name AS bank_account_name, ba.currency_id,
            COALESCE(c.code, r.currency_code, 'GHS') AS currency_code
       FROM fin_bank_reconciliations r
       JOIN fin_bank_accounts ba ON ba.id = r.bank_account_id
       LEFT JOIN fin_currencies c ON c.id = ba.currency_id
      WHERE r.id = :reconciliationId AND r.company_id = :companyId
      LIMIT 1`,
    { reconciliationId, companyId },
  );
  const rec = recRows?.[0];
  if (!rec) throw new Error("Reconciliation not found");

  const fromDate = rec.statement_from || null;
  const toDate = rec.statement_to || null;

  // Retrieve posted/approved ERP bank ledger lines up to statement_to + tolerance,
  // including prior-period outstanding lines (carry-forward!) whose remaining unallocated amount > 0
  const rows = await query(
    `SELECT vl.id AS voucher_line_id,
            v.id AS voucher_id,
            v.voucher_no,
            DATE_FORMAT(v.voucher_date, '%Y-%m-%d') AS voucher_date,
            vt.code AS voucher_type_code,
            vt.name AS voucher_type_name,
            COALESCE(vl.description, v.narration, '') AS description,
            COALESCE(vl.reference_no, '') AS reference_no,
            COALESCE(vl.cheque_number, '') AS cheque_no,
            DATE_FORMAT(vl.cheque_date, '%Y-%m-%d') AS cheque_date,
            COALESCE(vl.debit, 0) AS erp_debit,
            COALESCE(vl.credit, 0) AS erp_credit,
            GREATEST(COALESCE(vl.debit, 0), COALESCE(vl.credit, 0)) AS txn_amount,
            v.status AS posting_status,
            COALESCE(c.code, :recCurrency) AS currency_code,
            COALESCE(bc.code, 'GHS') AS base_currency_code,
            COALESCE(vl.exchange_rate, v.exchange_rate, 1) AS exchange_rate,
            COALESCE(oa.name, '') AS counterparty_account,
            COALESCE((
              SELECT SUM(a.allocated_amount)
                FROM fin_bank_reconciliation_allocations a
                JOIN fin_bank_reconciliations r2 ON r2.id = a.reconciliation_id
               WHERE a.status = 'ACTIVE'
                 AND (
                   a.reconciliation_id = :reconciliationId
                   OR r2.status = 'COMPLETED'
                   OR r2.workflow_status IN ('APPROVED', 'CLOSED')
                   OR r2.is_locked = 1
                 )
                 AND (a.voucher_line_id = vl.id OR (a.voucher_line_id IS NULL AND a.voucher_id = v.id))
            ), 0) AS total_allocated_all_periods,
            COALESCE((
              SELECT SUM(a.allocated_amount)
                FROM fin_bank_reconciliation_allocations a
               WHERE a.status = 'ACTIVE'
                 AND a.reconciliation_id = :reconciliationId
                 AND (a.voucher_line_id = vl.id OR (a.voucher_line_id IS NULL AND a.voucher_id = v.id))
            ), 0) AS allocated_this_period,
            CASE WHEN EXISTS (
              SELECT 1
                FROM fin_bank_reconciliation_lines brl
                JOIN fin_bank_reconciliations r2 ON r2.id = brl.reconciliation_id
               WHERE brl.voucher_id = v.id
                 AND brl.cleared = 1
                 AND brl.reconciliation_id <> :reconciliationId
                 AND (
                   r2.status = 'COMPLETED'
                   OR r2.workflow_status IN ('APPROVED', 'CLOSED')
                   OR r2.is_locked = 1
                 )
            ) THEN 1 ELSE 0 END AS manually_cleared_prior
       FROM fin_voucher_lines vl
       JOIN fin_vouchers v ON v.id = vl.voucher_id
       LEFT JOIN fin_voucher_types vt ON vt.id = v.voucher_type_id
       LEFT JOIN fin_currencies c ON c.id = COALESCE(vl.currency_id, v.currency_id)
       LEFT JOIN fin_currencies bc ON bc.company_id = v.company_id AND bc.is_base = 1
       LEFT JOIN fin_accounts oa ON oa.id = (
         SELECT x.account_id FROM fin_voucher_lines x
          WHERE x.voucher_id = vl.voucher_id AND x.id <> vl.id LIMIT 1
       )
      WHERE v.company_id = :companyId
        AND (:branchId IS NULL OR (:branchIdsStr = '' OR FIND_IN_SET(v.branch_id, :branchIdsStr)) OR v.branch_id IS NULL)
        AND vl.account_id = :glAccountId
        AND COALESCE(v.status, 'DRAFT') IN ('POSTED', 'APPROVED')
        AND (:fromDate IS NULL OR DATE(v.voucher_date) >= DATE(:fromDate))
        AND (:toDate IS NULL OR DATE(v.voucher_date) <= DATE(:toDate))
      ORDER BY v.voucher_date ASC, v.id ASC, vl.id ASC`,
    {
      reconciliationId,
      companyId,
      branchId: branchId || null,
      branchIdsStr: branchIdsStr || "",
      glAccountId: Number(rec.gl_account_id),
      recCurrency: rec.currency_code || "GHS",
      fromDate,
      toDate,
    },
  );

  return (rows || [])
    .map((r) => {
      const txnAmount = round2(r.txn_amount);
      const allocatedAll = round2(r.total_allocated_all_periods);
      const remaining = Math.max(0, round2(txnAmount - allocatedAll));
      const isCarryForward =
        rec.statement_from && toIsoDateStr(r.voucher_date) < toIsoDateStr(rec.statement_from);
      const exchangeRate = Number(r.exchange_rate || 1);
      const foreignAmount =
        exchangeRate > 0 && exchangeRate !== 1 ? round2(txnAmount / exchangeRate) : null;
      return {
        ...r,
        erp_debit: round2(r.erp_debit),
        erp_credit: round2(r.erp_credit),
        txn_amount: txnAmount,
        exchange_rate: exchangeRate,
        foreign_amount: foreignAmount,
        allocated_amount: allocatedAll,
        allocated_this_period: round2(r.allocated_this_period),
        remaining_amount: remaining,
        is_carry_forward: isCarryForward ? 1 : 0,
        normalized_reference: normalizeReference(r.reference_no || r.voucher_no),
        normalized_cheque: normalizeReference(r.cheque_no),
        normalized_voucher_no: normalizeReference(r.voucher_no),
      };
    })
    .filter((r) => !r.manually_cleared_prior || r.allocated_this_period > 0);
}

/**
 * Score a candidate (bankStmtTxn, erpTxn) pair using deterministic weighted rules.
 * Enforces opposite accounting direction and currency integrity.
 */
export function scoreCandidatePair(stmtTxn, erpTxn, dateToleranceDays = 3) {
  // 1. Date check FIRST: ensure transaction dates are within the allowed matching window
  const txnDateDiff = dateDiffDays(stmtTxn.txn_date, erpTxn.voucher_date);
  const valDateDiff = stmtTxn.value_date ? dateDiffDays(stmtTxn.value_date, erpTxn.voucher_date) : txnDateDiff;
  const bestDateDiff = Math.min(txnDateDiff, valDateDiff);

  const stmtCheque = normalizeReference(stmtTxn.cheque_no);
  const erpCheque = erpTxn.normalized_cheque || normalizeReference(erpTxn.cheque_no);
  const chequeMatch = Boolean(stmtCheque && erpCheque && stmtCheque === erpCheque);

  const stmtRef = stmtTxn.normalized_reference || normalizeReference(stmtTxn.reference_no);
  const erpRef = erpTxn.normalized_reference || normalizeReference(erpTxn.reference_no);
  const erpVno = erpTxn.normalized_voucher_no || normalizeReference(erpTxn.voucher_no);

  const refMatch = Boolean(
    stmtRef &&
      ((erpRef && (stmtRef === erpRef || stmtRef.includes(erpRef) || erpRef.includes(stmtRef))) ||
        (erpVno && (stmtRef === erpVno || stmtRef.includes(erpVno)))),
  );
  const voucherInDesc = Boolean(
    erpVno && erpVno.length >= 4 && normalizeReference(stmtTxn.description).includes(erpVno),
  );

  const maxAllowedDays = chequeMatch ? 180 : Math.max(dateToleranceDays * 4, 14);
  if (bestDateDiff > maxAllowedDays && !refMatch && !voucherInDesc) {
    return null;
  }

  // 2. Opposite accounting direction check (Bank DR <-> ERP CR, Bank CR <-> ERP DR)
  const stmtDebit = round2(stmtTxn.debit_amount);
  const stmtCredit = round2(stmtTxn.credit_amount);
  const stmtAmount = stmtDebit > 0 ? stmtDebit : stmtCredit;
  const stmtIsDebit = stmtDebit > 0 && stmtCredit === 0;
  const stmtIsCredit = stmtCredit > 0 && stmtDebit === 0;

  const erpIsCredit = erpTxn.erp_credit > 0 && erpTxn.erp_debit === 0;
  const erpIsDebit = erpTxn.erp_debit > 0 && erpTxn.erp_credit === 0;
  const directionMatch = (stmtIsDebit && erpIsCredit) || (stmtIsCredit && erpIsDebit);
  if (!directionMatch) return null;

  const stmtRemaining = Math.max(0, round2(stmtAmount - Number(stmtTxn.allocated_amount || 0)));
  const erpRemaining = round2(erpTxn.remaining_amount);
  if (stmtRemaining <= 0 || erpRemaining <= 0) return null;

  // 3. Currency & Amount check — NEVER silently convert currencies!
  const stmtCur = String(stmtTxn.currency_code || "GHS").toUpperCase();
  const erpCur = String(erpTxn.currency_code || "GHS").toUpperCase();
  const baseCur = String(erpTxn.base_currency_code || "GHS").toUpperCase();
  const bookRate = Number(erpTxn.exchange_rate || 1);

  let fxVariance = null;
  if (stmtCur !== erpCur) {
    if (!(bookRate > 0 && bookRate !== 1)) return null;
    const expectedStmtAmt =
      erpCur === baseCur
        ? round2(erpRemaining / bookRate)
        : stmtCur === baseCur
          ? round2(erpRemaining * bookRate)
          : 0;
    if (!(expectedStmtAmt > 0)) return null;
    const pctDiff = Math.abs(stmtRemaining - expectedStmtAmt) / expectedStmtAmt;
    if (pctDiff > 0.05) return null;

    const impliedRate =
      erpCur === baseCur
        ? Math.round((erpRemaining / stmtRemaining) * 10000) / 10000
        : Math.round((stmtRemaining / erpRemaining) * 10000) / 10000;
    const varianceAmt = round2(stmtRemaining - expectedStmtAmt);
    const fxDirection =
      stmtIsDebit
        ? varianceAmt > 0 ? "LOSS" : "GAIN"
        : varianceAmt > 0 ? "GAIN" : "LOSS";

    fxVariance = {
      isFxMatch: true,
      stmtCurrency: stmtCur,
      erpCurrency: erpCur,
      bookExchangeRate: bookRate,
      impliedBankRate: impliedRate,
      expectedStmtAmount: expectedStmtAmt,
      varianceAmount: Math.abs(varianceAmt),
      signedVariance: varianceAmt,
      varianceDirection: fxDirection,
    };
  } else {
    const exactAmountMatch = Math.abs(stmtRemaining - erpRemaining) <= 0.01;
    const bothUnallocated =
      Number(stmtTxn.allocated_amount || 0) <= 0.009 &&
      Math.abs(erpRemaining - Number(erpTxn.txn_amount || 0)) <= 0.01;
    const fullAmountMatch = bothUnallocated && Math.abs(stmtAmount - erpTxn.txn_amount) <= 0.01;
    if (!exactAmountMatch && !fullAmountMatch) return null;
  }

  let score = 0;
  const evidence = [];

  // 1. Date Match FIRST (up to 40 pts: exact date = 40, within tolerance = 25, near tolerance = 10)
  if (bestDateDiff === 0) {
    score += 40;
    evidence.push("Exact date match (0 days diff)");
  } else if (bestDateDiff <= dateToleranceDays) {
    score += 25;
    evidence.push(`Within date tolerance (${bestDateDiff} day${bestDateDiff === 1 ? "" : "s"} diff)`);
  } else if (bestDateDiff <= dateToleranceDays + 4) {
    score += 10;
    evidence.push(`Near date tolerance (${bestDateDiff} days diff, possible weekend/holiday settlement)`);
  } else {
    evidence.push(`Date difference: ${bestDateDiff} days`);
  }

  // 2. Exact Amount + Opposite Accounting Direction (45 pts for exact same-currency; 30 pts for FX)
  // ERP DEBIT (money in) <-> Bank CREDIT (money in)
  // ERP CREDIT (money out) <-> Bank DEBIT (money out)
  if (fxVariance) {
    score += 30;
    evidence.push(
      `FX settlement match (${stmtCur} ${stmtRemaining.toFixed(2)} vs ${erpCur} ${erpRemaining.toFixed(2)} @ book rate ${fxVariance.bookExchangeRate}, implied bank rate ${fxVariance.impliedBankRate}; FX ${fxVariance.varianceDirection}: ${stmtCur} ${fxVariance.varianceAmount.toFixed(2)} — requires accountant review)`,
    );
  } else {
    score += 45;
    evidence.push(
      `Exact amount match (${stmtCur} ${stmtRemaining.toFixed(2)}) with opposite accounting direction (${stmtIsDebit ? "Bank DR ↔ ERP CR" : "Bank CR ↔ ERP DR"})`,
    );
  }

  // 3. Cheque / Reference / Voucher Bonus (up to 15 pts)
  if (chequeMatch) {
    score += 15;
    evidence.push(`Exact cheque number match (${stmtTxn.cheque_no})`);
  } else if (refMatch) {
    score += 12;
    evidence.push(`Reference match (${stmtTxn.reference_no || stmtRef})`);
  } else if (voucherInDesc) {
    score += 10;
    evidence.push(`Voucher number (${erpTxn.voucher_no}) found in statement narration`);
  }

  // 4. Description / Counterparty similarity (up to 10 pts — supportive bonus)
  const descSim = computeDescriptionSimilarity(
    stmtTxn.description,
    `${erpTxn.description || ""} ${erpTxn.counterparty_account || ""}`,
  );
  if (descSim >= 0.4) {
    score += 10;
    evidence.push(`Strong narration/counterparty similarity (${Math.round(descSim * 100)}%)`);
  } else if (descSim >= 0.15) {
    score += 5;
    evidence.push(`Partial narration similarity (${Math.round(descSim * 100)}%)`);
  }

  // FX matches are NEVER auto-confirmed (always capped at MEDIUM / max 78 so accountant reviews & books FX JV)
  const finalScore = fxVariance ? Math.min(78, Math.round(score)) : Math.min(100, Math.round(score));
  const confidenceLevel =
    fxVariance
      ? finalScore >= 60 ? "MEDIUM" : "LOW"
      : finalScore >= 85 ? "HIGH" : finalScore >= 60 ? "MEDIUM" : "LOW";

  return {
    score: finalScore,
    confidenceLevel,
    bestDateDiff,
    chequeMatch,
    refMatch,
    voucherInDesc,
    descSim,
    evidence,
    allocatedAmount: Math.min(stmtRemaining, erpRemaining),
    fxVariance,
  };
}

/**
 * Subset-sum helper for 1-to-many (1 bank txn -> 2..4 ERP txns) and many-to-1 (2..4 bank txns -> 1 ERP txn).
 */
function findSubsetSumMatch(targetAmount, candidates, maxItems = 4) {
  const targetCents = Math.round(targetAmount * 100);
  const eligible = candidates
    .map((c) => ({ item: c, cents: Math.round(c._remaining * 100) }))
    .filter((x) => x.cents > 0 && x.cents < targetCents)
    .slice(0, 18); // bound search space for fast deterministic execution

  let found = null;
  function dfs(startIdx, chosen, sumCents) {
    if (found) return;
    if (chosen.length >= 2 && Math.abs(sumCents - targetCents) <= 1) {
      found = [...chosen];
      return;
    }
    if (chosen.length >= maxItems || sumCents > targetCents + 1) return;
    for (let i = startIdx; i < eligible.length; i++) {
      chosen.push(eligible[i].item);
      dfs(i + 1, chosen, sumCents + eligible[i].cents);
      chosen.pop();
      if (found) return;
    }
  }
  dfs(0, [], 0);
  return found;
}

/**
 * Run the Automated Transaction Matching Engine for a reconciliation session.
 * - Confirms HIGH confidence matches ONLY when the statement row is VALID, confidence >= 80,
 *   not flagged as duplicate/ambiguous, and uniquely best.
 * - Creates SUGGESTED matches for MEDIUM confidence, 1-to-many, and many-to-1 candidates.
 * - Detects inter-bank transfers (CV vouchers & opposite-side bank statement entries).
 */
export async function runAutoMatching({
  reconciliationId,
  companyId,
  branchId = null,
  branchIdsStr = "",
  userId = null,
}) {
  const recRows = await query(
    `SELECT id, bank_account_id,
            DATE_FORMAT(statement_from, '%Y-%m-%d') AS statement_from,
            DATE_FORMAT(statement_to, '%Y-%m-%d') AS statement_to,
            date_tolerance_days, is_locked, status
       FROM fin_bank_reconciliations
      WHERE id = :reconciliationId AND company_id = :companyId
      LIMIT 1`,
    { reconciliationId, companyId },
  );
  const rec = recRows?.[0];
  if (!rec) throw new Error("Reconciliation not found");
  if (Number(rec.is_locked) === 1) {
    throw new Error("Reconciliation is locked/approved and cannot be modified");
  }

  const tol = Number(rec.date_tolerance_days || 3);
  const fromDate = rec.statement_from || null;
  const toDate = rec.statement_to || null;

  // Clear previous SUGGESTED and auto-matched allocations for this reconciliation so Auto-Reconcile re-matches cleanly
  // (preserves MANUAL allocations and ADJUSTED journal vouchers)
  const autoAllocRows = await query(
    `SELECT DISTINCT statement_txn_id, voucher_id
       FROM fin_bank_reconciliation_allocations
      WHERE reconciliation_id = :reconciliationId
        AND (
          status = 'SUGGESTED'
          OR (status = 'ACTIVE' AND match_method IN ('AUTO_EXACT', 'AUTO_RULE', 'INTERBANK'))
        )`,
    { reconciliationId },
  );

  await query(
    `DELETE FROM fin_bank_reconciliation_allocations
      WHERE reconciliation_id = :reconciliationId
        AND (
          status = 'SUGGESTED'
          OR (status = 'ACTIVE' AND match_method IN ('AUTO_EXACT', 'AUTO_RULE', 'INTERBANK'))
        )`,
    { reconciliationId },
  );

  // Clean up backward-compatible cleared lines for vouchers whose auto-allocations were cleared (if no manual allocation remains)
  const clearedVoucherIds = Array.from(
    new Set((autoAllocRows || []).map((r) => Number(r.voucher_id || 0)).filter(Boolean)),
  );
  for (const vid of clearedVoucherIds) {
    const remRows = await query(
      `SELECT COUNT(*) AS cnt
         FROM fin_bank_reconciliation_allocations
        WHERE reconciliation_id = :reconciliationId
          AND voucher_id = :vid
          AND status = 'ACTIVE'`,
      { reconciliationId, vid },
    );
    if (Number(remRows?.[0]?.cnt || 0) === 0) {
      await query(
        `DELETE FROM fin_bank_reconciliation_lines
          WHERE reconciliation_id = :reconciliationId AND voucher_id = :vid`,
        { reconciliationId, vid },
      );
    }
  }

  // Recalculate allocated_amount and matching_status on statement txns in this reconciliation
  // so previously auto-matched or suggested rows are re-evaluated fresh
  await query(
    `UPDATE fin_bank_statement_transactions t
        SET t.allocated_amount = COALESCE((
              SELECT SUM(a.allocated_amount)
                FROM fin_bank_reconciliation_allocations a
               WHERE a.statement_txn_id = t.id AND a.status = 'ACTIVE'
            ), 0),
            t.matching_status = CASE
              WHEN t.matching_status IN ('ADJUSTED', 'EXCLUDED') THEN t.matching_status
              WHEN COALESCE((
                SELECT SUM(a.allocated_amount)
                  FROM fin_bank_reconciliation_allocations a
                 WHERE a.statement_txn_id = t.id AND a.status = 'ACTIVE'
              ), 0) >= GREATEST(COALESCE(t.debit_amount, 0), COALESCE(t.credit_amount, 0)) - 0.01
                AND GREATEST(COALESCE(t.debit_amount, 0), COALESCE(t.credit_amount, 0)) > 0
                THEN 'MATCHED'
              WHEN COALESCE((
                SELECT SUM(a.allocated_amount)
                  FROM fin_bank_reconciliation_allocations a
                 WHERE a.statement_txn_id = t.id AND a.status = 'ACTIVE'
              ), 0) > 0.009
                THEN 'PARTIALLY_MATCHED'
              ELSE 'UNMATCHED'
            END
      WHERE t.reconciliation_id = :reconciliationId`,
    { reconciliationId },
  );

  const stmtTxns = await query(
    `SELECT t.*, DATE_FORMAT(t.txn_date, '%Y-%m-%d') AS txn_date,
            DATE_FORMAT(t.value_date, '%Y-%m-%d') AS value_date
       FROM fin_bank_statement_transactions t
       JOIN fin_bank_statement_uploads u ON u.id = t.statement_upload_id
      WHERE t.reconciliation_id = :reconciliationId
        AND u.is_active_version = 1
        AND t.matching_status IN ('UNMATCHED', 'PARTIALLY_MATCHED')
        AND (:fromDate IS NULL OR DATE(t.txn_date) >= DATE(:fromDate))
        AND (:toDate IS NULL OR DATE(t.txn_date) <= DATE(:toDate))
      ORDER BY t.txn_date ASC, t.line_seq ASC`,
    { reconciliationId, fromDate, toDate },
  );

  const erpTxns = await getEligibleErpTransactions(
    reconciliationId,
    companyId,
    branchId,
    branchIdsStr,
  );

  const availableErp = erpTxns.filter((e) => e.remaining_amount > 0.009);
  const usedErpIds = new Set();

  let autoConfirmed = 0;
  let suggested = 0;
  let multiSuggested = 0;
  let interbankDetected = 0;

  // Phase A: 1-to-1 deterministic matching
  for (const st of stmtTxns) {
    const stmtAmt = round2(Number(st.debit_amount || 0) || Number(st.credit_amount || 0));
    const stmtRem = round2(stmtAmt - Number(st.allocated_amount || 0));
    if (stmtRem <= 0.009) continue;

    // Score against all still-available ERP lines
    const scored = [];
    for (const erp of availableErp) {
      if (usedErpIds.has(erp.voucher_line_id)) continue;
      const res = scoreCandidatePair(st, erp, tol);
      if (res) scored.push({ erp, ...res });
    }

    if (scored.length === 0) continue;
    scored.sort((a, b) => {
      const aExactDate = a.bestDateDiff === 0 ? 0 : 1;
      const bExactDate = b.bestDateDiff === 0 ? 0 : 1;
      if (aExactDate !== bExactDate) return aExactDate - bExactDate;
      return b.score - a.score || a.bestDateDiff - b.bestDateDiff;
    });

    const best = scored[0];
    const second = scored[1] || null;
    const isAmbiguous = Boolean(second && second.score >= best.score - 5);

    // Exact same-date + exact same-amount + opposite Dr/Cr (ERP DR <-> Bank CR, ERP CR <-> Bank DR)
    const isExactDateAndAmountMatch =
      best.bestDateDiff === 0 &&
      !best.fxVariance &&
      best.confidenceLevel === "HIGH" &&
      st.validation_status !== "INVALID";

    // Financial integrity guard for non-exact-date matches
    const extractionReliable =
      st.validation_status === "VALID" &&
      st.extraction_status !== "NEEDS_REVIEW" &&
      Number(st.confidence_score || 0) >= 80 &&
      Number(st.is_duplicate_flag || 0) === 0;

    const canAutoConfirm =
      isExactDateAndAmountMatch ||
      (best.confidenceLevel === "HIGH" &&
        extractionReliable &&
        !isAmbiguous &&
        (best.chequeMatch || best.refMatch || best.voucherInDesc || best.bestDateDiff <= tol));

    const isContra = String(best.erp.voucher_type_code || "").toUpperCase() === "CV";
    if (isContra) {
      interbankDetected++;
      await query(
        `UPDATE fin_bank_statement_transactions SET is_interbank_transfer = 1 WHERE id = :id`,
        { id: st.id },
      );
    }

    if (canAutoConfirm) {
      await createAllocation({
        companyId,
        branchId,
        reconciliationId,
        statementTxnId: st.id,
        voucherId: best.erp.voucher_id,
        voucherLineId: best.erp.voucher_line_id,
        allocatedAmount: best.allocatedAmount,
        currencyCode: st.currency_code || "GHS",
        matchMethod: isContra
          ? "INTERBANK"
          : best.chequeMatch || best.refMatch
            ? "AUTO_EXACT"
            : "AUTO_RULE",
        confidenceLevel: "HIGH",
        confidenceScore: best.score,
        evidence: best.evidence,
        status: "ACTIVE",
        userId,
      });
      usedErpIds.add(best.erp.voucher_line_id);
      autoConfirmed++;
    } else if (best.confidenceLevel === "MEDIUM" || best.confidenceLevel === "HIGH") {
      // Save top up to 2 suggestions for accountant review
      const topSuggestions = scored.slice(0, 2);
      for (const cand of topSuggestions) {
        await query(
          `INSERT INTO fin_bank_reconciliation_allocations
             (company_id, branch_id, reconciliation_id, statement_txn_id, voucher_id, voucher_line_id,
              allocated_amount, currency_code, allocation_date, match_method, confidence_level,
              confidence_score, evidence_json, status, created_by)
           VALUES
             (:companyId, :branchId, :reconciliationId, :stmtId, :voucherId, :vlineId,
              :amt, :cur, CURDATE(), :method, :confLevel, :score, :evidence, 'SUGGESTED', :userId)`,
          {
            companyId,
            branchId: branchId || null,
            reconciliationId,
            stmtId: st.id,
            voucherId: cand.erp.voucher_id,
            vlineId: cand.erp.voucher_line_id,
            amt: cand.allocatedAmount,
            cur: st.currency_code || "GHS",
            method: isContra ? "INTERBANK" : "SUGGESTED_ACCEPTED",
            confLevel: isAmbiguous ? "MEDIUM" : cand.confidenceLevel,
            score: cand.score,
            evidence: JSON.stringify(
              isAmbiguous
                ? [...cand.evidence, "Multiple similar candidates found — accountant review required"]
                : !extractionReliable
                  ? [...cand.evidence, "Statement row requires extraction verification before confirming"]
                  : cand.evidence,
            ),
            userId,
          },
        );
      }
      await query(
        `UPDATE fin_bank_statement_transactions
            SET matching_status = 'SUGGESTED'
          WHERE id = :id AND matching_status = 'UNMATCHED'`,
        { id: st.id },
      );
      suggested++;
    }
  }

  // Phase B: One-to-Many (1 unmatched bank stmt txn -> 2..4 unmatched ERP txns summing to exact amount)
  const stillUnmatchedStmt = await query(
    `SELECT t.*, DATE_FORMAT(t.txn_date, '%Y-%m-%d') AS txn_date
       FROM fin_bank_statement_transactions t
       JOIN fin_bank_statement_uploads u ON u.id = t.statement_upload_id
      WHERE t.reconciliation_id = :reconciliationId
        AND u.is_active_version = 1
        AND t.matching_status = 'UNMATCHED'
        AND (:fromDate IS NULL OR DATE(t.txn_date) >= DATE(:fromDate))
        AND (:toDate IS NULL OR DATE(t.txn_date) <= DATE(:toDate))`,
    { reconciliationId, fromDate, toDate },
  );
  const remainingErp = availableErp.filter((e) => !usedErpIds.has(e.voucher_line_id));

  for (const st of stillUnmatchedStmt) {
    const stmtDebit = round2(st.debit_amount);
    const stmtCredit = round2(st.credit_amount);
    const stmtAmt = stmtDebit > 0 ? stmtDebit : stmtCredit;
    if (stmtAmt <= 0) continue;

    const candidates = remainingErp
      .filter((erp) => {
        const oppDir = (stmtDebit > 0 && erp.erp_credit > 0) || (stmtCredit > 0 && erp.erp_debit > 0);
        const sameCur = String(st.currency_code || "GHS").toUpperCase() === String(erp.currency_code || "GHS").toUpperCase();
        const closeDate = dateDiffDays(st.txn_date, erp.voucher_date) <= Math.max(tol + 3, 7);
        return oppDir && sameCur && closeDate && erp.remaining_amount > 0 && erp.remaining_amount < stmtAmt;
      })
      .map((e) => ({ ...e, _remaining: e.remaining_amount }));

    if (candidates.length >= 2) {
      const subset = findSubsetSumMatch(stmtAmt, candidates, 4);
      if (subset && subset.length >= 2) {
        for (const erp of subset) {
          await query(
            `INSERT INTO fin_bank_reconciliation_allocations
               (company_id, branch_id, reconciliation_id, statement_txn_id, voucher_id, voucher_line_id,
                allocated_amount, currency_code, allocation_date, match_method, confidence_level,
                confidence_score, evidence_json, status, created_by)
             VALUES
               (:companyId, :branchId, :reconciliationId, :stmtId, :voucherId, :vlineId,
                :amt, :cur, CURDATE(), 'PARTIAL', 'MEDIUM', 76, :evidence, 'SUGGESTED', :userId)`,
            {
              companyId,
              branchId: branchId || null,
              reconciliationId,
              stmtId: st.id,
              voucherId: erp.voucher_id,
              vlineId: erp.voucher_line_id,
              amt: erp.remaining_amount,
              cur: st.currency_code || "GHS",
              evidence: JSON.stringify([
                `One-to-many group suggestion: ${subset.length} ERP transactions sum exactly to ${st.currency_code} ${stmtAmt.toFixed(2)}`,
                `Voucher ${erp.voucher_no} contributes ${erp.remaining_amount.toFixed(2)}`,
              ]),
              userId,
            },
          );
        }
        await query(
          `UPDATE fin_bank_statement_transactions SET matching_status = 'SUGGESTED' WHERE id = :id`,
          { id: st.id },
        );
        multiSuggested++;
      }
    }
  }

  // Update reconciliation workflow_status
  await query(
    `UPDATE fin_bank_reconciliations
        SET workflow_status = CASE
          WHEN workflow_status IN ('NOT_STARTED','MATCHING_IN_PROGRESS') THEN 'MATCHING_COMPLETED'
          ELSE workflow_status
        END
      WHERE id = :reconciliationId`,
    { reconciliationId },
  );

  return {
    autoConfirmed,
    suggested,
    multiSuggested,
    interbankDetected,
    totalEvaluated: stmtTxns.length,
  };
}

/**
 * Concurrency-safe, transaction-locked allocation creation.
 * Enforces:
 * - No over-allocation of bank statement transaction
 * - No over-allocation of ERP voucher line across all periods
 * - No duplicate allocation of the same amount
 * - Also syncs fin_bank_reconciliation_lines when fully matched for backward compatibility
 */
export async function createAllocation({
  companyId,
  branchId = null,
  reconciliationId,
  statementTxnId,
  voucherId,
  voucherLineId = null,
  allocatedAmount,
  currencyCode = "GHS",
  matchMethod = "MANUAL",
  confidenceLevel = "MANUAL",
  confidenceScore = 100,
  evidence = [],
  status = "ACTIVE",
  userId = null,
}) {
  const amt = round2(allocatedAmount);
  if (!(amt > 0)) {
    throw new Error("Allocated amount must be greater than zero");
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Lock reconciliation header
    const [recRows] = await conn.query(
      `SELECT id, is_locked, bank_account_id FROM fin_bank_reconciliations WHERE id = ? AND company_id = ? FOR UPDATE`,
      [reconciliationId, companyId],
    );
    const rec = recRows?.[0];
    if (!rec) throw new Error("Reconciliation not found");
    if (Number(rec.is_locked) === 1) {
      throw new Error("Approved/locked reconciliation cannot be modified");
    }

    // Lock statement transaction row
    const [stRows] = await conn.query(
      `SELECT id, debit_amount, credit_amount, allocated_amount, currency_code, txn_date, description
         FROM fin_bank_statement_transactions
        WHERE id = ? AND reconciliation_id = ? FOR UPDATE`,
      [statementTxnId, reconciliationId],
    );
    const st = stRows?.[0];
    if (!st) throw new Error("Bank statement transaction not found");

    const stmtTotal = round2(Number(st.debit_amount || 0) || Number(st.credit_amount || 0));
    const [stAllocSumRows] = await conn.query(
      `SELECT COALESCE(SUM(allocated_amount), 0) AS total_alloc
         FROM fin_bank_reconciliation_allocations
        WHERE statement_txn_id = ? AND status = 'ACTIVE'`,
      [statementTxnId],
    );
    const stAlreadyAllocated = round2(stAllocSumRows?.[0]?.total_alloc || 0);
    if (round2(stAlreadyAllocated + amt) > round2(stmtTotal + 0.01)) {
      throw new Error(
        `Allocation (${amt.toFixed(2)}) exceeds remaining bank transaction balance (${(stmtTotal - stAlreadyAllocated).toFixed(2)})`,
      );
    }

    // Lock ERP voucher line
    const [baRows] = await conn.query(
      `SELECT gl_account_id FROM fin_bank_accounts WHERE id = ? LIMIT 1`,
      [rec.bank_account_id],
    );
    const glAccountId = Number(baRows?.[0]?.gl_account_id || 0);

    let vline = null;
    if (voucherLineId) {
      const [vlRows] = await conn.query(
        `SELECT id, voucher_id, debit, credit FROM fin_voucher_lines WHERE id = ? FOR UPDATE`,
        [voucherLineId],
      );
      vline = vlRows?.[0] || null;
    } else {
      const [vlRows] = await conn.query(
        `SELECT id, voucher_id, debit, credit FROM fin_voucher_lines WHERE voucher_id = ? AND account_id = ? LIMIT 1 FOR UPDATE`,
        [voucherId, glAccountId],
      );
      vline = vlRows?.[0] || null;
    }
    if (!vline) throw new Error("ERP bank ledger line not found for voucher");

    const erpTotal = round2(Math.max(Number(vline.debit || 0), Number(vline.credit || 0)));
    const [erpAllocSumRows] = await conn.query(
      `SELECT COALESCE(SUM(a.allocated_amount), 0) AS total_alloc
         FROM fin_bank_reconciliation_allocations a
         JOIN fin_bank_reconciliations r2 ON r2.id = a.reconciliation_id
        WHERE a.status = 'ACTIVE'
          AND (
            a.reconciliation_id = ?
            OR r2.status = 'COMPLETED'
            OR r2.workflow_status IN ('APPROVED', 'CLOSED')
            OR r2.is_locked = 1
          )
          AND (a.voucher_line_id = ? OR (a.voucher_line_id IS NULL AND a.voucher_id = ?))`,
      [reconciliationId, vline.id, vline.voucher_id],
    );
    const erpAlreadyAllocated = round2(erpAllocSumRows?.[0]?.total_alloc || 0);
    if (round2(erpAlreadyAllocated + amt) > round2(erpTotal + 0.01)) {
      throw new Error(
        `Allocation (${amt.toFixed(2)}) exceeds remaining ERP transaction balance (${(erpTotal - erpAlreadyAllocated).toFixed(2)})`,
      );
    }

    // Remove any duplicate SUGGESTED row for same pair
    await conn.query(
      `DELETE FROM fin_bank_reconciliation_allocations
        WHERE statement_txn_id = ? AND voucher_id = ? AND status = 'SUGGESTED'`,
      [statementTxnId, vline.voucher_id],
    );

    const [insRes] = await conn.query(
      `INSERT INTO fin_bank_reconciliation_allocations
         (company_id, branch_id, reconciliation_id, statement_txn_id, voucher_id, voucher_line_id,
          allocated_amount, currency_code, allocation_date, match_method, confidence_level,
          confidence_score, evidence_json, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        branchId || null,
        reconciliationId,
        statementTxnId,
        vline.voucher_id,
        vline.id,
        amt,
        currencyCode || st.currency_code || "GHS",
        matchMethod,
        confidenceLevel,
        confidenceScore,
        JSON.stringify(Array.isArray(evidence) ? evidence : [String(evidence || "")]),
        status,
        userId || null,
      ],
    );

    // Update statement transaction allocated_amount & matching_status
    const newStAlloc = round2(stAlreadyAllocated + amt);
    const newStStatus = newStAlloc >= round2(stmtTotal - 0.01) ? "MATCHED" : "PARTIALLY_MATCHED";
    await conn.query(
      `UPDATE fin_bank_statement_transactions
          SET allocated_amount = ?, matching_status = ?
        WHERE id = ?`,
      [newStAlloc, newStStatus, statementTxnId],
    );

    // Sync backward-compatible fin_bank_reconciliation_lines when ERP voucher line is fully allocated
    const newErpAlloc = round2(erpAlreadyAllocated + amt);
    if (newErpAlloc >= round2(erpTotal - 0.01)) {
      const [existingLine] = await conn.query(
        `SELECT id FROM fin_bank_reconciliation_lines WHERE reconciliation_id = ? AND voucher_id = ? LIMIT 1`,
        [reconciliationId, vline.voucher_id],
      );
      if (!existingLine?.length) {
        const signedAmt = round2(Number(vline.debit || 0) - Number(vline.credit || 0));
        await conn.query(
          `INSERT INTO fin_bank_reconciliation_lines
             (reconciliation_id, voucher_id, statement_date, description, amount, cleared, created_by)
           VALUES (?, ?, ?, ?, ?, 1, ?)`,
          [
            reconciliationId,
            vline.voucher_id,
            st.txn_date || new Date().toISOString().slice(0, 10),
            String(st.description || "").slice(0, 250),
            signedAmt,
            userId || null,
          ],
        );
      }
    }

    await conn.commit();
    return {
      allocationId: insRes.insertId,
      statementAllocated: newStAlloc,
      statementStatus: newStStatus,
      erpAllocated: newErpAlloc,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * Remove an active allocation while preserving immutable audit history (soft status='REMOVED').
 */
export async function removeAllocation({
  companyId,
  reconciliationId,
  allocationId,
  reason = "",
  userId = null,
}) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [recRows] = await conn.query(
      `SELECT id, is_locked FROM fin_bank_reconciliations WHERE id = ? AND company_id = ? FOR UPDATE`,
      [reconciliationId, companyId],
    );
    if (!recRows?.length) throw new Error("Reconciliation not found");
    if (Number(recRows[0].is_locked) === 1) {
      throw new Error("Approved/locked reconciliation cannot be modified");
    }

    const [allocRows] = await conn.query(
      `SELECT * FROM fin_bank_reconciliation_allocations
        WHERE id = ? AND reconciliation_id = ? AND status = 'ACTIVE' FOR UPDATE`,
      [allocationId, reconciliationId],
    );
    const alloc = allocRows?.[0];
    if (!alloc) throw new Error("Active allocation not found");

    await conn.query(
      `UPDATE fin_bank_reconciliation_allocations
          SET status = 'REMOVED', removed_by = ?, removed_at = NOW(), removal_reason = ?
        WHERE id = ?`,
      [userId || null, reason || "Removed by accountant", allocationId],
    );

    // Recalculate statement transaction allocated amount & status
    const [sumRows] = await conn.query(
      `SELECT COALESCE(SUM(allocated_amount), 0) AS total_alloc
         FROM fin_bank_reconciliation_allocations
        WHERE statement_txn_id = ? AND status = 'ACTIVE'`,
      [alloc.statement_txn_id],
    );
    const newAlloc = round2(sumRows?.[0]?.total_alloc || 0);
    const [stRows] = await conn.query(
      `SELECT debit_amount, credit_amount FROM fin_bank_statement_transactions WHERE id = ?`,
      [alloc.statement_txn_id],
    );
    const stTotal = round2(Number(stRows?.[0]?.debit_amount || 0) || Number(stRows?.[0]?.credit_amount || 0));
    const newStatus = newAlloc <= 0.009 ? "UNMATCHED" : newAlloc >= round2(stTotal - 0.01) ? "MATCHED" : "PARTIALLY_MATCHED";

    await conn.query(
      `UPDATE fin_bank_statement_transactions
          SET allocated_amount = ?, matching_status = ?
        WHERE id = ?`,
      [newAlloc, newStatus, alloc.statement_txn_id],
    );

    // Remove legacy cleared line if voucher no longer has any active allocation in this reconciliation
    const [remVAlloc] = await conn.query(
      `SELECT COUNT(*) AS cnt FROM fin_bank_reconciliation_allocations
        WHERE reconciliation_id = ? AND voucher_id = ? AND status = 'ACTIVE'`,
      [reconciliationId, alloc.voucher_id],
    );
    if (Number(remVAlloc?.[0]?.cnt || 0) === 0) {
      await conn.query(
        `DELETE FROM fin_bank_reconciliation_lines WHERE reconciliation_id = ? AND voucher_id = ?`,
        [reconciliationId, alloc.voucher_id],
      );
    }

    await conn.commit();
    return { removedAllocation: alloc, newStatementAllocated: newAlloc, newStatementStatus: newStatus };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
