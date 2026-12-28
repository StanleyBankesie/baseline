/**
 * @file bankReconciliationEnhanced.controller.js
 * Express controllers for OmniSuite ERP's Enhanced Bank Reconciliation Module.
 * Reuses existing fin_bank_reconciliations, fin_bank_accounts, fin_vouchers,
 * fin_voucher_lines, and adm_audit_logs while adding automated PDF/OCR import,
 * intelligent matching, allocations, exceptions, JV adjustments, approval locking,
 * format profiles, and comprehensive reporting.
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { query } from "../db/pool.js";
import { httpError } from "../utils/httpError.js";
import {
  extractBankStatementPdf,
  normalizeReference,
  validatePdfFile,
} from "../services/bankStatementParser.service.js";
import {
  createAllocation,
  getEligibleErpTransactions,
  removeAllocation,
  runAutoMatching,
  scoreCandidatePair,
} from "../services/bankReconciliationMatcher.service.js";
import {
  checkPeriodContinuity,
  computeReconciliationDashboard,
  initiateAdjustmentJournalVoucher,
  recordReconAudit,
} from "../services/bankReconciliationEngine.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PRIVATE_STATEMENT_DIR = path.resolve(__dirname, "..", "storage", "bank-statements");

function ensurePrivateStatementDir() {
  if (!fs.existsSync(PRIVATE_STATEMENT_DIR)) {
    fs.mkdirSync(PRIVATE_STATEMENT_DIR, { recursive: true });
  }
}

async function getScopedRecon(id, req) {
  const companyId = req.scope.companyId;
  const rows = await query(
    `SELECT r.*,
            DATE_FORMAT(r.statement_from, '%Y-%m-%d') AS statement_from,
            DATE_FORMAT(r.statement_to, '%Y-%m-%d') AS statement_to,
            ba.name AS bank_account_name, ba.bank_name, ba.account_number,
            ba.gl_account_id, COALESCE(c.code, r.currency_code, 'GHS') AS currency_code
       FROM fin_bank_reconciliations r
       JOIN fin_bank_accounts ba ON ba.id = r.bank_account_id
       LEFT JOIN fin_currencies c ON c.id = ba.currency_id
      WHERE r.id = :id AND r.company_id = :companyId
      LIMIT 1`,
    { id, companyId },
  );
  const rec = rows?.[0];
  if (!rec) throw httpError(404, "NOT_FOUND", "Bank reconciliation not found");
  return rec;
}

/**
 * Internal helper: run extraction & persist standardized transactions for an upload.
 */
async function processStatementUploadInternal(uploadId, recon, formatProfile, password, user) {
  const uploadRows = await query(
    `SELECT * FROM fin_bank_statement_uploads WHERE id = :uploadId LIMIT 1`,
    { uploadId },
  );
  const upload = uploadRows?.[0];
  if (!upload) throw new Error("Statement upload record not found");

  await query(
    `UPDATE fin_bank_statement_uploads
        SET processing_status = 'PROCESSING', processing_progress = 5, processing_error = NULL
      WHERE id = :uploadId`,
    { uploadId },
  );

  try {
    const extracted = await extractBankStatementPdf(upload.storage_path, {
      formatProfile,
      currencyFallback: recon.currency_code || "GHS",
      password,
      ocrLanguage: formatProfile?.ocr_language || process.env.OCR_LANGUAGE || "eng",
      onProgress: async (pct, message = "") => {
        await query(
          `UPDATE fin_bank_statement_uploads
              SET processing_progress = :pct,
                  extraction_summary_json = JSON_SET(COALESCE(extraction_summary_json, JSON_OBJECT()), '$.progressMessage', :msg)
            WHERE id = :uploadId`,
          { pct, msg: String(message || ""), uploadId },
        ).catch(() => {});
      },
    });

    // Clear any previously extracted rows for this exact uploadId (safe retry without duplicates)
    await query(
      `DELETE FROM fin_bank_statement_transactions WHERE statement_upload_id = :uploadId`,
      { uploadId },
    );

    for (const t of extracted.transactions) {
      await query(
        `INSERT INTO fin_bank_statement_transactions
           (company_id, branch_id, reconciliation_id, statement_upload_id, bank_account_id,
            line_seq, txn_date, value_date, description, reference_no, normalized_reference,
            cheque_no, debit_amount, credit_amount, running_balance, currency_code,
            source_page, extraction_method, confidence_score, extraction_status,
            validation_status, validation_notes, original_extracted_json,
            classification_suggested, is_duplicate_flag, is_reversal_flag,
            is_interbank_transfer, row_fingerprint)
         VALUES
           (:companyId, :branchId, :reconId, :uploadId, :bankAccountId,
            :lineSeq, :txnDate, :valueDate, :description, :refNo, :normRef,
            :chequeNo, :debit, :credit, :runningBal, :cur,
            :sourcePage, :method, :conf, :extStatus,
            :valStatus, :valNotes, :origJson,
            :classSugg, :isDup, :isRev,
            :isInterbank, :fp)`,
        {
          companyId: recon.company_id,
          branchId: recon.branch_id || null,
          reconId: recon.id,
          uploadId,
          bankAccountId: recon.bank_account_id,
          lineSeq: t.line_seq,
          txnDate: t.txn_date,
          valueDate: t.value_date,
          description: t.description,
          refNo: t.reference_no,
          normRef: t.normalized_reference,
          chequeNo: t.cheque_no,
          debit: t.debit_amount,
          credit: t.credit_amount,
          runningBal: t.running_balance,
          cur: t.currency_code || recon.currency_code || "GHS",
          sourcePage: t.source_page,
          method: t.extraction_method,
          conf: t.confidence_score,
          extStatus: t.extraction_status,
          valStatus: t.validation_status,
          valNotes: t.validation_notes,
          origJson: t.original_extracted_json,
          classSugg: t.classification_suggested,
          isDup: t.is_duplicate_flag,
          isRev: t.is_reversal_flag,
          isInterbank: t.is_interbank_transfer,
          fp: t.row_fingerprint,
        },
      );
    }

    const accountCurrency = String(recon.currency_code || "GHS").toUpperCase();
    const detectedCurrency = String(extracted.currency || accountCurrency).toUpperCase();
    const currencyMismatch = Boolean(extracted.currency && detectedCurrency !== accountCurrency);

    const nextProcStatus =
      extracted.flaggedCount > 0 || !extracted.balanceValid || currencyMismatch
        ? "EXTRACTION_REVIEW"
        : "READY_FOR_MATCHING";

    await query(
      `UPDATE fin_bank_statement_uploads
          SET page_count = :pageCount,
              extraction_method = :method,
              processing_status = :procStatus,
              processing_progress = 100,
              statement_start_date = COALESCE(:startDate, statement_start_date),
              statement_end_date = COALESCE(:endDate, statement_end_date),
              extracted_opening_balance = :openBal,
              extracted_closing_balance = :closeBal,
              calculated_closing_balance = :calcBal,
              balance_difference = :balDiff,
              balance_valid = :balValid,
              currency_code = :cur,
              total_extracted_txns = :totalTxns,
              flagged_txns_count = :flagged,
              avg_confidence = :avgConf,
              extraction_summary_json = :summaryJson,
              processed_at = NOW()
        WHERE id = :uploadId`,
      {
        uploadId,
        pageCount: extracted.pageCount,
        method: extracted.extractionMethod,
        procStatus: nextProcStatus,
        startDate: extracted.startDate,
        endDate: extracted.endDate,
        openBal: extracted.openingBalance,
        closeBal: extracted.closingBalance,
        calcBal: extracted.calculatedClosingBalance,
        balDiff: extracted.balanceDifference,
        balValid: extracted.balanceValid ? 1 : 0,
        cur: extracted.currency || recon.currency_code || "GHS",
        totalTxns: extracted.transactions.length,
        flagged: extracted.flaggedCount,
        avgConf: extracted.avgConfidence,
        summaryJson: JSON.stringify({
          textPagesCount: extracted.textPagesCount,
          scannedPagesCount: extracted.scannedPagesCount,
          scannedPages: extracted.scannedPages,
          ocrEngine: extracted.ocrEngine || null,
          ocrLanguage: extracted.ocrLanguage || null,
          totalDebits: extracted.totalDebits,
          totalCredits: extracted.totalCredits,
          currencyMismatch,
          accountCurrency,
          detectedCurrency,
          progressMessage: "Extraction complete",
        }),
      },
    );

    // Derive period-scoped opening/closing balances when the PDF covers a wider range than [statement_from, statement_to]
    const periodFrom = recon.statement_from ? String(recon.statement_from).slice(0, 10) : null;
    const periodTo = recon.statement_to ? String(recon.statement_to).slice(0, 10) : null;
    const allExtracted = extracted.transactions || [];
    const inPeriodExtracted = allExtracted.filter((t) => {
      const d = t.txn_date ? String(t.txn_date).slice(0, 10) : null;
      if (!d) return false;
      if (periodFrom && d < periodFrom) return false;
      if (periodTo && d > periodTo) return false;
      return true;
    });
    const pdfHasOutOfPeriod = inPeriodExtracted.length < allExtracted.length;
    let periodOpenBal = extracted.openingBalance;
    let periodCloseBal = extracted.closingBalance;
    if (pdfHasOutOfPeriod && inPeriodExtracted.length > 0) {
      const firstInPeriod = inPeriodExtracted[0];
      const lastInPeriod = inPeriodExtracted[inPeriodExtracted.length - 1];
      const hasBefore = allExtracted.some((t) => periodFrom && t.txn_date && String(t.txn_date).slice(0, 10) < periodFrom);
      if (hasBefore && firstInPeriod.running_balance !== null && firstInPeriod.running_balance !== undefined) {
        periodOpenBal =
          Math.round(
            (Number(firstInPeriod.running_balance) -
              Number(firstInPeriod.credit_amount || 0) +
              Number(firstInPeriod.debit_amount || 0)) *
              100,
          ) / 100;
      }
      if (lastInPeriod.running_balance !== null && lastInPeriod.running_balance !== undefined) {
        periodCloseBal = Math.round(Number(lastInPeriod.running_balance) * 100) / 100;
      } else if (periodOpenBal !== null && periodOpenBal !== undefined) {
        const netPeriod = inPeriodExtracted.reduce(
          (acc, t) => acc + Number(t.credit_amount || 0) - Number(t.debit_amount || 0),
          0,
        );
        periodCloseBal = Math.round((Number(periodOpenBal) + netPeriod) * 100) / 100;
      }
    }

    // Update reconciliation opening/closing balances only if not manually set yet
    await query(
      `UPDATE fin_bank_reconciliations
          SET statement_opening_balance = COALESCE(statement_opening_balance, :openBal),
              statement_ending_balance = CASE
                WHEN statement_ending_balance = 0 AND :closeBal IS NOT NULL THEN :closeBal
                ELSE statement_ending_balance
              END,
              currency_code = COALESCE(:cur, currency_code),
              workflow_status = CASE WHEN workflow_status = 'NOT_STARTED' THEN 'MATCHING_IN_PROGRESS' ELSE workflow_status END
        WHERE id = :reconId`,
      {
        openBal: periodOpenBal,
        closeBal: periodCloseBal,
        cur: extracted.currency || recon.currency_code || "GHS",
        reconId: recon.id,
      },
    );

    await checkPeriodContinuity(recon.id, recon.company_id);

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "STATEMENT_EXTRACTED",
      entityType: "STATEMENT_UPLOAD",
      entityId: uploadId,
      after: {
        pageCount: extracted.pageCount,
        extractionMethod: extracted.extractionMethod,
        totalTxns: extracted.transactions.length,
        flaggedCount: extracted.flaggedCount,
        balanceValid: extracted.balanceValid,
      },
      user,
    });

    return extracted;
  } catch (err) {
    await query(
      `UPDATE fin_bank_statement_uploads
          SET processing_status = 'PROCESSING_FAILED',
              processing_error = :errMsg
        WHERE id = :uploadId`,
      { errMsg: String(err?.message || "Extraction failed"), uploadId },
    );
    throw err;
  }
}

// 1. Upload & Process Bank Statement PDF
export const uploadBankStatement = async (req, res, next) => {
  try {
    ensurePrivateStatementDir();
    const id = Number(req.params.id || 0);
    const recon = await getScopedRecon(id, req);
    if (Number(recon.is_locked) === 1) {
      throw httpError(400, "RECON_LOCKED", "Approved/locked reconciliation cannot accept new statements");
    }
    if (!req.file) {
      throw httpError(400, "VALIDATION_ERROR", "Please upload a PDF bank statement file");
    }

    const tempPath = req.file.path;
    let validated;
    try {
      validated = validatePdfFile(tempPath, req.file.originalname);
    } catch (valErr) {
      fs.unlink(tempPath, () => {});
      throw httpError(400, "INVALID_PDF", valErr.message);
    }

    const replaceExisting =
      String(req.body?.replaceExisting || "").toLowerCase() === "true" ||
      req.body?.replaceExisting === true ||
      req.body?.replaceExisting === "1";
    const replacementReason = String(req.body?.replacementReason || "").trim();
    const formatProfileId = req.body?.formatProfileId ? Number(req.body.formatProfileId) : null;
    const password = String(req.body?.password || "");

    // Duplicate detection by SHA-256 hash on the same bank account
    const dupRows = await query(
      `SELECT id, reconciliation_id, original_filename, version_no, uploaded_at
         FROM fin_bank_statement_uploads
        WHERE company_id = :companyId
          AND bank_account_id = :bankAccountId
          AND sha256_hash = :sha256
          AND is_active_version = 1
          AND COALESCE(processing_status, '') != 'PROCESSING_FAILED'
        LIMIT 1`,
      {
        companyId: recon.company_id,
        bankAccountId: recon.bank_account_id,
        sha256: validated.sha256,
      },
    );
    if (dupRows?.length && !replaceExisting) {
      fs.unlink(tempPath, () => {});
      return res.status(409).json({
        code: "DUPLICATE_STATEMENT",
        message: `This exact PDF statement was already uploaded (Upload #${dupRows[0].id} on reconciliation #${dupRows[0].reconciliation_id}). Confirm replacement to upload a corrected version.`,
        duplicate: dupRows[0],
      });
    }

    // Controlled versioning if this reconciliation already has an active upload
    const prevUploads = await query(
      `SELECT id, version_no FROM fin_bank_statement_uploads
        WHERE reconciliation_id = :reconId
          AND is_active_version = 1
          AND COALESCE(processing_status, '') != 'PROCESSING_FAILED'
        ORDER BY version_no DESC LIMIT 1`,
      { reconId: recon.id },
    );
    const prevActive = prevUploads?.[0] || null;
    if (prevActive && !replaceExisting) {
      fs.unlink(tempPath, () => {});
      return res.status(409).json({
        code: "STATEMENT_EXISTS",
        message: `A statement (Version ${prevActive.version_no}) is already active for this reconciliation. Confirm replacement to upload Version ${prevActive.version_no + 1} while preserving history.`,
        existingUpload: prevActive,
      });
    }

    const storedFilename = `stmt_c${recon.company_id}_r${recon.id}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.pdf`;
    const finalPath = path.join(PRIVATE_STATEMENT_DIR, storedFilename);
    fs.renameSync(tempPath, finalPath);

    let versionNo = 1;
    let replacesUploadId = null;
    if (prevActive) {
      versionNo = Number(prevActive.version_no || 1) + 1;
      replacesUploadId = prevActive.id;
      await query(
        `UPDATE fin_bank_statement_uploads SET is_active_version = 0 WHERE reconciliation_id = :reconId`,
        { reconId: recon.id },
      );
      // Release allocations tied to the replaced statement so ERP vouchers can match the new version
      await query(
        `UPDATE fin_bank_reconciliation_allocations a
           JOIN fin_bank_statement_transactions t ON t.id = a.statement_txn_id
            SET a.status = 'REMOVED'
          WHERE a.reconciliation_id = :reconId
            AND t.statement_upload_id = :prevUploadId
            AND a.status = 'ACTIVE'`,
        { reconId: recon.id, prevUploadId: prevActive.id },
      ).catch(() => {});
      await query(
        `DELETE a FROM fin_bank_reconciliation_allocations a
           JOIN fin_bank_statement_transactions t ON t.id = a.statement_txn_id
          WHERE a.reconciliation_id = :reconId
            AND t.statement_upload_id = :prevUploadId
            AND a.status = 'SUGGESTED'`,
        { reconId: recon.id, prevUploadId: prevActive.id },
      ).catch(() => {});
    }

    const userId = Number(req.user?.sub || req.user?.id || 0) || null;
    const ins = await query(
      `INSERT INTO fin_bank_statement_uploads
         (company_id, branch_id, reconciliation_id, bank_account_id, format_profile_id,
          original_filename, stored_filename, storage_path, mime_type, file_size_bytes,
          sha256_hash, statement_start_date, statement_end_date, currency_code,
          version_no, is_active_version, replaces_upload_id, replacement_reason, uploaded_by)
       VALUES
         (:companyId, :branchId, :reconId, :bankAccountId, :formatProfileId,
          :origName, :storedName, :storagePath, 'application/pdf', :sizeBytes,
          :sha256, :startDate, :endDate, :cur,
          :versionNo, 1, :replacesId, :replaceReason, :userId)`,
      {
        companyId: recon.company_id,
        branchId: recon.branch_id || null,
        reconId: recon.id,
        bankAccountId: recon.bank_account_id,
        formatProfileId,
        origName: req.file.originalname,
        storedName: storedFilename,
        storagePath: finalPath,
        sizeBytes: validated.sizeBytes,
        sha256: validated.sha256,
        startDate: recon.statement_from,
        endDate: recon.statement_to,
        cur: recon.currency_code || "GHS",
        versionNo,
        replacesId: replacesUploadId,
        replaceReason: replacementReason || null,
        userId,
      },
    );
    const uploadId = ins.insertId;

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: replacesUploadId ? "STATEMENT_REPLACED" : "STATEMENT_UPLOADED",
      entityType: "STATEMENT_UPLOAD",
      entityId: uploadId,
      after: {
        original_filename: req.file.originalname,
        sha256_hash: validated.sha256,
        version_no: versionNo,
        replaces_upload_id: replacesUploadId,
      },
      reason: replacementReason || null,
      user: req.user,
    });

    let formatProfile = null;
    if (formatProfileId) {
      const fpRows = await query(
        `SELECT * FROM fin_bank_statement_formats WHERE id = :id AND company_id = :companyId LIMIT 1`,
        { id: formatProfileId, companyId: recon.company_id },
      );
      formatProfile = fpRows?.[0] || null;
    }

    // Run extraction immediately for standard statements (or async if client passes async=true)
    const runAsync = String(req.body?.async || "").toLowerCase() === "true";
    if (runAsync) {
      processStatementUploadInternal(uploadId, recon, formatProfile, password, req.user).catch(
        (err) => console.error("[BankStmtAsyncExtract]", err?.message || err),
      );
      return res.status(202).json({
        uploadId,
        processing_status: "PROCESSING",
        message: "Bank statement uploaded and queued for background extraction",
      });
    }

    let extracted;
    try {
      extracted = await processStatementUploadInternal(
        uploadId,
        recon,
        formatProfile,
        password,
        req.user,
      );
    } catch (extractErr) {
      if (
        extractErr?.code === "PDF_PASSWORD_REQUIRED" ||
        extractErr?.code === "PDF_INCORRECT_PASSWORD"
      ) {
        await query(`DELETE FROM fin_bank_statement_uploads WHERE id = :uploadId`, { uploadId }).catch(() => {});
        if (prevActive?.id) {
          await query(
            `UPDATE fin_bank_statement_uploads SET is_active_version = 1 WHERE id = :prevId`,
            { prevId: prevActive.id },
          ).catch(() => {});
        }
        fs.unlink(finalPath, () => {});
        return res.status(422).json({
          code: extractErr.code,
          message: extractErr.message,
        });
      }
      if (extractErr?.code === "PDF_CORRUPTED") {
        if (prevActive?.id) {
          await query(
            `UPDATE fin_bank_statement_uploads SET is_active_version = 1 WHERE id = :prevId`,
            { prevId: prevActive.id },
          ).catch(() => {});
        }
        fs.unlink(finalPath, () => {});
        return res.status(400).json({
          code: extractErr.code,
          message: extractErr.message,
        });
      }
      if (prevActive?.id) {
        await query(
          `UPDATE fin_bank_statement_uploads SET is_active_version = 1 WHERE id = :prevId`,
          { prevId: prevActive.id },
        ).catch(() => {});
      }
      throw extractErr;
    }

    res.status(201).json({
      uploadId,
      versionNo,
      extractionMethod: extracted.extractionMethod,
      pageCount: extracted.pageCount,
      totalTransactions: extracted.transactions.length,
      flaggedCount: extracted.flaggedCount,
      openingBalance: extracted.openingBalance,
      closingBalance: extracted.closingBalance,
      calculatedClosingBalance: extracted.calculatedClosingBalance,
      balanceDifference: extracted.balanceDifference,
      balanceValid: extracted.balanceValid,
      currency: extracted.currency,
    });
  } catch (e) {
    next(e);
  }
};

export const listStatementUploads = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    await getScopedRecon(id, req);
    const items = await query(
      `SELECT u.id, u.original_filename, u.file_size_bytes, u.sha256_hash, u.page_count,
              u.extraction_method, u.processing_status, u.processing_progress, u.processing_error,
              u.statement_start_date, u.statement_end_date, u.extracted_opening_balance,
              u.extracted_closing_balance, u.calculated_closing_balance, u.balance_difference,
              u.balance_valid, u.currency_code, u.total_extracted_txns, u.flagged_txns_count,
              u.avg_confidence, u.version_no, u.is_active_version, u.replaces_upload_id,
              u.replacement_reason, u.uploaded_at, u.processed_at,
              usr.username AS uploaded_by_name
         FROM fin_bank_statement_uploads u
         LEFT JOIN adm_users usr ON usr.id = u.uploaded_by
        WHERE u.reconciliation_id = :id
        ORDER BY u.version_no DESC, u.id DESC`,
      { id },
    );
    res.json({ items: items || [] });
  } catch (e) {
    next(e);
  }
};

export const streamStatementPdf = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const uploadId = Number(req.params.uploadId || 0);
    const recon = await getScopedRecon(id, req);
    const rows = await query(
      `SELECT storage_path, original_filename FROM fin_bank_statement_uploads
        WHERE id = :uploadId AND reconciliation_id = :id AND company_id = :companyId LIMIT 1`,
      { uploadId, id, companyId: recon.company_id },
    );
    const row = rows?.[0];
    if (!row || !row.storage_path || !fs.existsSync(row.storage_path)) {
      throw httpError(404, "NOT_FOUND", "Statement PDF file not found");
    }
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${path.basename(row.original_filename)}"`);
    res.setHeader("Cache-Control", "private, no-store");
    fs.createReadStream(row.storage_path).pipe(res);
  } catch (e) {
    next(e);
  }
};

export const reprocessStatementUpload = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const uploadId = Number(req.params.uploadId || 0);
    const recon = await getScopedRecon(id, req);
    if (Number(recon.is_locked) === 1) {
      throw httpError(400, "RECON_LOCKED", "Reconciliation is locked");
    }
    const formatProfileId = req.body?.formatProfileId ? Number(req.body.formatProfileId) : null;
    const password = String(req.body?.password || "");
    let formatProfile = null;
    if (formatProfileId) {
      const fpRows = await query(
        `SELECT * FROM fin_bank_statement_formats WHERE id = :id AND company_id = :companyId LIMIT 1`,
        { id: formatProfileId, companyId: recon.company_id },
      );
      formatProfile = fpRows?.[0] || null;
    }
    let extracted;
    try {
      extracted = await processStatementUploadInternal(
        uploadId,
        recon,
        formatProfile,
        password,
        req.user,
      );
    } catch (extractErr) {
      if (
        extractErr?.code === "PDF_PASSWORD_REQUIRED" ||
        extractErr?.code === "PDF_INCORRECT_PASSWORD"
      ) {
        return res.status(422).json({
          code: extractErr.code,
          message: extractErr.message,
        });
      }
      if (extractErr?.code === "PDF_CORRUPTED") {
        return res.status(400).json({
          code: extractErr.code,
          message: extractErr.message,
        });
      }
      throw extractErr;
    }
    res.json({ ok: true, totalTransactions: extracted.transactions.length, balanceValid: extracted.balanceValid });
  } catch (e) {
    next(e);
  }
};

// 2. Statement Transactions Review & Correction
export const listStatementTransactions = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const recon = await getScopedRecon(id, req);
    const { status, direction, confidence, search, reviewOnly } = req.query || {};

    const txns = await query(
      `SELECT t.*,
              DATE_FORMAT(t.txn_date, '%Y-%m-%d') AS txn_date,
              DATE_FORMAT(t.value_date, '%Y-%m-%d') AS value_date
         FROM fin_bank_statement_transactions t
         JOIN fin_bank_statement_uploads u ON u.id = t.statement_upload_id
        WHERE t.reconciliation_id = :id
          AND u.is_active_version = 1
          AND (:statementFrom IS NULL OR DATE(t.txn_date) >= DATE(:statementFrom))
          AND (:statementTo IS NULL OR DATE(t.txn_date) <= DATE(:statementTo))
        ORDER BY t.txn_date ASC, t.line_seq ASC`,
      {
        id,
        statementFrom: recon.statement_from ? String(recon.statement_from).slice(0, 10) : null,
        statementTo: recon.statement_to ? String(recon.statement_to).slice(0, 10) : null,
      },
    );

    const allocs = await query(
      `SELECT a.*, v.voucher_no, DATE_FORMAT(v.voucher_date, '%Y-%m-%d') AS voucher_date, v.narration AS voucher_narration,
              vt.code AS voucher_type_code,
              oa.code AS other_account_code,
              oa.name AS other_account_name
         FROM fin_bank_reconciliation_allocations a
         LEFT JOIN fin_vouchers v ON v.id = a.voucher_id
         LEFT JOIN fin_voucher_types vt ON vt.id = v.voucher_type_id
         LEFT JOIN fin_accounts oa ON oa.id = (
           SELECT x.account_id
             FROM fin_voucher_lines x
            WHERE x.voucher_id = a.voucher_id
              AND x.account_id <> :glAccountId
            ORDER BY x.id ASC
            LIMIT 1
         )
        WHERE a.reconciliation_id = :id AND a.status IN ('ACTIVE', 'SUGGESTED')
        ORDER BY a.confidence_score DESC, a.id ASC`,
      { id, glAccountId: Number(recon.gl_account_id || 0) },
    );

    const allocByStmt = new Map();
    for (const a of allocs || []) {
      let evidence = [];
      try {
        evidence = a.evidence_json ? JSON.parse(a.evidence_json) : [];
      } catch {}
      const entry = { ...a, evidence };
      if (!allocByStmt.has(a.statement_txn_id)) allocByStmt.set(a.statement_txn_id, []);
      allocByStmt.get(a.statement_txn_id).push(entry);
    }

    let items = (txns || []).map((t) => {
      const txnAllocs = allocByStmt.get(t.id) || [];
      const amount = Number(t.debit_amount || 0) > 0 ? Number(t.debit_amount) : Number(t.credit_amount || 0);
      const remaining = Math.max(0, Math.round((amount - Number(t.allocated_amount || 0)) * 100) / 100);
      return {
        ...t,
        amount,
        remaining_amount: remaining,
        active_allocations: txnAllocs.filter((a) => a.status === "ACTIVE"),
        suggested_allocations: txnAllocs.filter((a) => a.status === "SUGGESTED"),
      };
    });

    if (status && status !== "ALL") {
      const stUpper = String(status).toUpperCase();
      if (stUpper === "PENDING_REVIEW") {
        items = items.filter(
          (x) =>
            x.extraction_status === "NEEDS_REVIEW" ||
            x.validation_status !== "VALID" ||
            x.matching_status === "SUGGESTED",
        );
      } else {
        items = items.filter((x) => x.matching_status === stUpper);
      }
    }
    if (direction === "DEBIT") items = items.filter((x) => Number(x.debit_amount) > 0);
    if (direction === "CREDIT") items = items.filter((x) => Number(x.credit_amount) > 0);
    if (confidence && confidence !== "ALL") {
      const cUpper = String(confidence).toUpperCase();
      items = items.filter((x) => {
        const all = [...x.active_allocations, ...x.suggested_allocations];
        return all.some((a) => a.confidence_level === cUpper);
      });
    }
    if (reviewOnly === "1" || reviewOnly === "true") {
      items = items.filter((x) => x.extraction_status === "NEEDS_REVIEW" || x.validation_status !== "VALID");
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      items = items.filter((x) =>
        `${x.description || ""} ${x.reference_no || ""} ${x.cheque_no || ""} ${x.txn_date || ""}`
          .toLowerCase()
          .includes(q),
      );
    }

    res.json({ items });
  } catch (e) {
    next(e);
  }
};

export const updateStatementTransaction = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const txnId = Number(req.params.txnId || 0);
    const recon = await getScopedRecon(id, req);
    if (Number(recon.is_locked) === 1) {
      throw httpError(400, "RECON_LOCKED", "Approved/locked reconciliation cannot be edited");
    }

    const rows = await query(
      `SELECT * FROM fin_bank_statement_transactions WHERE id = :txnId AND reconciliation_id = :id LIMIT 1`,
      { txnId, id },
    );
    const before = rows?.[0];
    if (!before) throw httpError(404, "NOT_FOUND", "Statement transaction not found");

    const b = req.body || {};
    const debit = b.debit_amount !== undefined ? Number(b.debit_amount) : Number(before.debit_amount);
    const credit = b.credit_amount !== undefined ? Number(b.credit_amount) : Number(before.credit_amount);
    if (debit > 0 && credit > 0) {
      throw httpError(400, "VALIDATION_ERROR", "A statement transaction cannot have both debit and credit amounts");
    }

    const refNo = b.reference_no !== undefined ? b.reference_no : before.reference_no;
    const chequeNo = b.cheque_no !== undefined ? b.cheque_no : before.cheque_no;
    const userId = Number(req.user?.sub || req.user?.id || 0) || null;

    await query(
      `UPDATE fin_bank_statement_transactions
          SET txn_date = COALESCE(:txnDate, txn_date),
              value_date = COALESCE(:valueDate, value_date),
              description = COALESCE(:description, description),
              reference_no = :refNo,
              normalized_reference = :normRef,
              cheque_no = :chequeNo,
              debit_amount = :debit,
              credit_amount = :credit,
              running_balance = :runningBal,
              classification_category = COALESCE(:cat, classification_category),
              notes = COALESCE(:notes, notes),
              extraction_status = 'CORRECTED',
              validation_status = 'VALID',
              validation_notes = NULL,
              confidence_score = 100.00,
              corrected_by = :userId,
              corrected_at = NOW()
        WHERE id = :txnId`,
      {
        txnId,
        txnDate: b.txn_date ? String(b.txn_date).slice(0, 10) : null,
        valueDate: b.value_date ? String(b.value_date).slice(0, 10) : null,
        description: b.description !== undefined ? String(b.description) : null,
        refNo: refNo || null,
        normRef: normalizeReference(refNo || chequeNo),
        chequeNo: chequeNo || null,
        debit,
        credit,
        runningBal: b.running_balance !== undefined ? (b.running_balance === "" ? null : Number(b.running_balance)) : before.running_balance,
        cat: b.classification_category || null,
        notes: b.notes !== undefined ? String(b.notes) : null,
        userId,
      },
    );

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "STATEMENT_TXN_CORRECTED",
      entityType: "STATEMENT_TXN",
      entityId: txnId,
      before: {
        txn_date: before.txn_date,
        debit_amount: before.debit_amount,
        credit_amount: before.credit_amount,
        description: before.description,
        reference_no: before.reference_no,
      },
      after: {
        txn_date: b.txn_date || before.txn_date,
        debit_amount: debit,
        credit_amount: credit,
        description: b.description ?? before.description,
        reference_no: refNo,
      },
      reason: b.reason || "Accountant extraction correction",
      user: req.user,
    });

    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
};

export const verifyStatementTransaction = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const txnId = Number(req.params.txnId || 0);
    const recon = await getScopedRecon(id, req);
    if (Number(recon.is_locked) === 1) throw httpError(400, "RECON_LOCKED", "Reconciliation is locked");

    const userId = Number(req.user?.sub || req.user?.id || 0) || null;
    await query(
      `UPDATE fin_bank_statement_transactions
          SET extraction_status = 'VERIFIED',
              validation_status = 'VALID',
              validation_notes = NULL,
              confidence_score = GREATEST(confidence_score, 95.00),
              corrected_by = :userId,
              corrected_at = NOW()
        WHERE id = :txnId AND reconciliation_id = :id`,
      { txnId, id, userId },
    );

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "STATEMENT_TXN_VERIFIED",
      entityType: "STATEMENT_TXN",
      entityId: txnId,
      user: req.user,
    });

    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
};

// 3. Matching & Allocations
export const triggerAutoMatch = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const recon = await getScopedRecon(id, req);
    const userId = Number(req.user?.sub || req.user?.id || 0) || null;
    const result = await runAutoMatching({
      reconciliationId: recon.id,
      companyId: recon.company_id,
      branchId: req.scope.branchId,
      branchIdsStr: req.scope.branchIdsStr,
      userId,
    });

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "AUTO_MATCH_EXECUTED",
      entityType: "RECONCILIATION",
      entityId: recon.id,
      after: result,
      user: req.user,
    });

    res.json(result);
  } catch (e) {
    next(e);
  }
};

export const listEligibleErpTransactions = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const recon = await getScopedRecon(id, req);
    const items = await getEligibleErpTransactions(
      recon.id,
      recon.company_id,
      req.scope.branchId,
      req.scope.branchIdsStr,
    );
    res.json({ items });
  } catch (e) {
    next(e);
  }
};

export const createManualAllocation = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const recon = await getScopedRecon(id, req);
    const { statementTxnId, voucherId, voucherLineId, allocatedAmount, notes } = req.body || {};
    if (!statementTxnId || !voucherId || !allocatedAmount) {
      throw httpError(400, "VALIDATION_ERROR", "statementTxnId, voucherId and allocatedAmount are required");
    }
    const userId = Number(req.user?.sub || req.user?.id || 0) || null;
    const result = await createAllocation({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      statementTxnId: Number(statementTxnId),
      voucherId: Number(voucherId),
      voucherLineId: voucherLineId ? Number(voucherLineId) : null,
      allocatedAmount: Number(allocatedAmount),
      currencyCode: recon.currency_code || "GHS",
      matchMethod: "MANUAL",
      confidenceLevel: "MANUAL",
      confidenceScore: 100,
      evidence: [notes || "Manual accountant allocation"],
      status: "ACTIVE",
      userId,
    });

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "MANUAL_ALLOCATION_CREATED",
      entityType: "ALLOCATION",
      entityId: result.allocationId,
      after: { statementTxnId, voucherId, allocatedAmount, ...result },
      reason: notes || null,
      user: req.user,
    });

    res.status(201).json(result);
  } catch (e) {
    next(e);
  }
};

export const acceptSuggestedAllocation = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const allocId = Number(req.params.allocId || 0);
    const recon = await getScopedRecon(id, req);
    const rows = await query(
      `SELECT * FROM fin_bank_reconciliation_allocations
        WHERE id = :allocId AND reconciliation_id = :id AND status = 'SUGGESTED' LIMIT 1`,
      { allocId, id },
    );
    const sugg = rows?.[0];
    if (!sugg) throw httpError(404, "NOT_FOUND", "Suggested match not found");

    const userId = Number(req.user?.sub || req.user?.id || 0) || null;
    let evidence = [];
    try {
      evidence = sugg.evidence_json ? JSON.parse(sugg.evidence_json) : [];
    } catch {}

    const result = await createAllocation({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      statementTxnId: sugg.statement_txn_id,
      voucherId: sugg.voucher_id,
      voucherLineId: sugg.voucher_line_id,
      allocatedAmount: sugg.allocated_amount,
      currencyCode: sugg.currency_code,
      matchMethod: "SUGGESTED_ACCEPTED",
      confidenceLevel: sugg.confidence_level,
      confidenceScore: sugg.confidence_score,
      evidence,
      status: "ACTIVE",
      userId,
    });

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "SUGGESTION_ACCEPTED",
      entityType: "ALLOCATION",
      entityId: result.allocationId,
      after: result,
      user: req.user,
    });

    res.json(result);
  } catch (e) {
    next(e);
  }
};

export const deleteAllocation = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const allocId = Number(req.params.allocId || 0);
    const recon = await getScopedRecon(id, req);
    const reason = String(req.body?.reason || req.query?.reason || "Removed by accountant");
    const userId = Number(req.user?.sub || req.user?.id || 0) || null;

    const result = await removeAllocation({
      companyId: recon.company_id,
      reconciliationId: recon.id,
      allocationId: allocId,
      reason,
      userId,
    });

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "ALLOCATION_REMOVED",
      entityType: "ALLOCATION",
      entityId: allocId,
      before: result.removedAllocation,
      reason,
      user: req.user,
    });

    res.json({ ok: true, ...result });
  } catch (e) {
    next(e);
  }
};

// 4. Dashboard & Reporting Data
export const getEnhancedDashboard = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const data = await computeReconciliationDashboard(
      id,
      req.scope.companyId,
      req.scope.branchId,
      req.scope.branchIdsStr,
    );
    res.json(data);
  } catch (e) {
    next(e);
  }
};

// 5. Exceptions Management
export const listExceptions = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    await getScopedRecon(id, req);
    const items = await query(
      `SELECT ex.*,
              st.txn_date AS stmt_date, st.description AS stmt_description, st.reference_no AS stmt_ref,
              u_asg.username AS assigned_to_name, u_res.username AS resolved_by_name
         FROM fin_bank_reconciliation_exceptions ex
         LEFT JOIN fin_bank_statement_transactions st ON st.id = ex.statement_txn_id
         LEFT JOIN adm_users u_asg ON u_asg.id = ex.assigned_to
         LEFT JOIN adm_users u_res ON u_res.id = ex.resolved_by
        WHERE ex.reconciliation_id = :id
        ORDER BY ex.created_at DESC`,
      { id },
    );
    res.json({ items: items || [] });
  } catch (e) {
    next(e);
  }
};

export const createException = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const recon = await getScopedRecon(id, req);
    if (Number(recon.is_locked) === 1) throw httpError(400, "RECON_LOCKED", "Reconciliation is locked");

    const b = req.body || {};
    const userId = Number(req.user?.sub || req.user?.id || 0) || null;
    const ref = `BRE-${String(recon.id).padStart(4, "0")}-${String(Date.now()).slice(-4)}`;

    const ins = await query(
      `INSERT INTO fin_bank_reconciliation_exceptions
         (company_id, branch_id, reconciliation_id, bank_account_id, exception_ref,
          statement_txn_id, voucher_id, category, amount, txn_date, assigned_to,
          investigation_notes, supporting_evidence, status, created_by)
       VALUES
         (:companyId, :branchId, :reconId, :bankAccountId, :ref,
          :stmtId, :voucherId, :category, :amount, :txnDate, :assignedTo,
          :notes, :evidence, 'OPEN', :userId)`,
      {
        companyId: recon.company_id,
        branchId: recon.branch_id || null,
        reconId: recon.id,
        bankAccountId: recon.bank_account_id,
        ref,
        stmtId: b.statementTxnId ? Number(b.statementTxnId) : null,
        voucherId: b.voucherId ? Number(b.voucherId) : null,
        category: b.category || "UNKNOWN_TRANSACTION",
        amount: Number(b.amount || 0),
        txnDate: b.txnDate || null,
        assignedTo: b.assignedTo ? Number(b.assignedTo) : null,
        notes: b.investigationNotes || null,
        evidence: b.supportingEvidence || null,
        userId,
      },
    );

    if (b.statementTxnId) {
      await query(
        `UPDATE fin_bank_statement_transactions
            SET matching_status = 'INVESTIGATING', classification_category = :cat
          WHERE id = :stmtId`,
        { cat: b.category || "UNKNOWN_TRANSACTION", stmtId: Number(b.statementTxnId) },
      );
    }

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "EXCEPTION_CREATED",
      entityType: "EXCEPTION",
      entityId: ins.insertId,
      after: { exception_ref: ref, category: b.category, amount: b.amount },
      reason: b.investigationNotes || null,
      user: req.user,
    });

    res.status(201).json({ id: ins.insertId, exception_ref: ref });
  } catch (e) {
    next(e);
  }
};

export const updateException = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const exId = Number(req.params.exId || 0);
    const recon = await getScopedRecon(id, req);
    if (Number(recon.is_locked) === 1) throw httpError(400, "RECON_LOCKED", "Reconciliation is locked");

    const b = req.body || {};
    const userId = Number(req.user?.sub || req.user?.id || 0) || null;
    const isResolved = b.status === "RESOLVED" || b.status === "REJECTED";

    await query(
      `UPDATE fin_bank_reconciliation_exceptions
          SET category = COALESCE(:cat, category),
              investigation_notes = COALESCE(:notes, investigation_notes),
              supporting_evidence = COALESCE(:evidence, supporting_evidence),
              resolution = COALESCE(:resolution, resolution),
              status = COALESCE(:status, status),
              resolved_by = CASE WHEN :isRes = 1 THEN :userId ELSE resolved_by END,
              resolved_at = CASE WHEN :isRes = 1 THEN NOW() ELSE resolved_at END
        WHERE id = :exId AND reconciliation_id = :id`,
      {
        exId,
        id,
        cat: b.category || null,
        notes: b.investigationNotes !== undefined ? b.investigationNotes : null,
        evidence: b.supportingEvidence !== undefined ? b.supportingEvidence : null,
        resolution: b.resolution !== undefined ? b.resolution : null,
        status: b.status || null,
        isRes: isResolved ? 1 : 0,
        userId,
      },
    );

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "EXCEPTION_UPDATED",
      entityType: "EXCEPTION",
      entityId: exId,
      after: b,
      reason: b.resolution || b.investigationNotes || null,
      user: req.user,
    });

    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
};

// 6. Adjustment Journal Voucher Initiation
export const listAdjustments = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    await getScopedRecon(id, req);
    const items = await query(
      `SELECT adj.*, a.code AS contra_account_code, a.name AS contra_account_name,
              v.status AS jv_status, st.txn_date, st.description AS stmt_description
         FROM fin_bank_reconciliation_adjustments adj
         LEFT JOIN fin_accounts a ON a.id = adj.contra_account_id
         LEFT JOIN fin_vouchers v ON v.id = adj.journal_voucher_id
         LEFT JOIN fin_bank_statement_transactions st ON st.id = adj.statement_txn_id
        WHERE adj.reconciliation_id = :id
        ORDER BY adj.created_at DESC`,
      { id },
    );
    res.json({ items: items || [] });
  } catch (e) {
    next(e);
  }
};

export const createAdjustmentJv = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const recon = await getScopedRecon(id, req);
    const { statementTxnId, adjustmentType, contraAccountId, narration, customAmount, customDirection } = req.body || {};
    if (!statementTxnId || !contraAccountId) {
      throw httpError(400, "VALIDATION_ERROR", "statementTxnId and contraAccountId are required");
    }
    const result = await initiateAdjustmentJournalVoucher({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      statementTxnId: Number(statementTxnId),
      adjustmentType: adjustmentType || "BANK_CHARGES",
      contraAccountId: Number(contraAccountId),
      narration,
      customAmount: customAmount !== undefined && customAmount !== null ? Number(customAmount) : null,
      customDirection: customDirection || null,
      user: req.user,
    });
    res.status(201).json(result);
  } catch (e) {
    next(e);
  }
};

// 7. Workflow: Submit, Approve (Lock), Reject, Reopen & Audit Log
export const submitReconciliation = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const recon = await getScopedRecon(id, req);
    if (Number(recon.is_locked) === 1) throw httpError(400, "RECON_LOCKED", "Reconciliation is already approved/locked");

    const dash = await computeReconciliationDashboard(
      recon.id,
      recon.company_id,
      req.scope.branchId,
      req.scope.branchIdsStr,
    );
    const overrideReason = String(req.body?.overrideReason || "").trim();

    if (!dash.balances.statementBalanceValid && !overrideReason) {
      throw httpError(
        400,
        "STATEMENT_IMBALANCE",
        `Statement balance difference of ${dash.balances.statementBalanceDifference.toFixed(2)} must be resolved or formally explained before submission`,
      );
    }
    if (!dash.balances.isReconciled && !overrideReason) {
      throw httpError(
        400,
        "RECON_IMBALANCE",
        `Reconciliation has an unexplained difference of ${dash.balances.finalReconciliationDifference.toFixed(2)}. Resolve exceptions or provide an authorised exception reason.`,
      );
    }

    const userId = Number(req.user?.sub || req.user?.id || 0) || null;
    await query(
      `UPDATE fin_bank_reconciliations
          SET workflow_status = 'READY_FOR_APPROVAL',
              submitted_by = :userId,
              submitted_at = NOW(),
              exception_override_reason = COALESCE(:overrideReason, exception_override_reason)
        WHERE id = :id`,
      { id: recon.id, userId, overrideReason: overrideReason || null },
    );

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "RECONCILIATION_SUBMITTED",
      entityType: "RECONCILIATION",
      entityId: recon.id,
      after: { workflow_status: "READY_FOR_APPROVAL", finalDiff: dash.balances.finalReconciliationDifference },
      reason: overrideReason || "Submitted for approval",
      user: req.user,
    });

    res.json({ ok: true, workflow_status: "READY_FOR_APPROVAL" });
  } catch (e) {
    next(e);
  }
};

export const approveReconciliation = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const recon = await getScopedRecon(id, req);
    if (Number(recon.is_locked) === 1) throw httpError(400, "RECON_LOCKED", "Reconciliation is already approved");

    const userId = Number(req.user?.sub || req.user?.id || 0) || null;
    const allowSelfApprove = Boolean(req.body?.allowSelfApprove);
    if (recon.submitted_by && Number(recon.submitted_by) === userId && !allowSelfApprove) {
      // Check if user is super-admin (id=1) — otherwise enforce segregation of duties
      if (userId !== 1) {
        throw httpError(
          403,
          "SEGREGATION_OF_DUTIES",
          "Segregation of duties: the submitter cannot approve their own bank reconciliation",
        );
      }
    }

    const approvalNotes = String(req.body?.notes || "").trim();
    await query(
      `UPDATE fin_bank_reconciliations
          SET status = 'COMPLETED',
              workflow_status = 'APPROVED',
              is_locked = 1,
              approved_by = :userId,
              approved_at = NOW(),
              approval_notes = :notes
        WHERE id = :id`,
      { id: recon.id, userId, notes: approvalNotes || null },
    );

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "RECONCILIATION_APPROVED_AND_LOCKED",
      entityType: "RECONCILIATION",
      entityId: recon.id,
      after: { status: "COMPLETED", workflow_status: "APPROVED", is_locked: 1 },
      reason: approvalNotes || "Approved and period locked",
      user: req.user,
    });

    res.json({ ok: true, status: "COMPLETED", workflow_status: "APPROVED", is_locked: 1 });
  } catch (e) {
    next(e);
  }
};

export const rejectReconciliation = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const recon = await getScopedRecon(id, req);
    const reason = String(req.body?.reason || "").trim();
    if (!reason) throw httpError(400, "VALIDATION_ERROR", "Rejection reason is required");
    const userId = Number(req.user?.sub || req.user?.id || 0) || null;

    await query(
      `UPDATE fin_bank_reconciliations
          SET workflow_status = 'REJECTED',
              status = 'DRAFT',
              is_locked = 0,
              rejected_by = :userId,
              rejected_at = NOW(),
              approval_notes = :reason
        WHERE id = :id`,
      { id: recon.id, userId, reason },
    );

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "RECONCILIATION_REJECTED",
      entityType: "RECONCILIATION",
      entityId: recon.id,
      reason,
      user: req.user,
    });

    res.json({ ok: true, workflow_status: "REJECTED" });
  } catch (e) {
    next(e);
  }
};

export const reopenReconciliation = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const recon = await getScopedRecon(id, req);
    const reason = String(req.body?.reason || "").trim();
    if (!reason) throw httpError(400, "VALIDATION_ERROR", "A mandatory reason is required to reopen an approved reconciliation");
    const userId = Number(req.user?.sub || req.user?.id || 0) || null;

    await query(
      `UPDATE fin_bank_reconciliations
          SET status = 'DRAFT',
              workflow_status = 'PENDING_ACCOUNTANT_REVIEW',
              is_locked = 0,
              reopened_by = :userId,
              reopened_at = NOW(),
              reopen_reason = :reason
        WHERE id = :id`,
      { id: recon.id, userId, reason },
    );

    await recordReconAudit({
      companyId: recon.company_id,
      branchId: recon.branch_id,
      reconciliationId: recon.id,
      action: "RECONCILIATION_REOPENED",
      entityType: "RECONCILIATION",
      entityId: recon.id,
      before: { status: recon.status, workflow_status: recon.workflow_status, is_locked: recon.is_locked },
      after: { status: "DRAFT", workflow_status: "PENDING_ACCOUNTANT_REVIEW", is_locked: 0 },
      reason,
      user: req.user,
    });

    res.json({ ok: true, status: "DRAFT", workflow_status: "PENDING_ACCOUNTANT_REVIEW", is_locked: 0 });
  } catch (e) {
    next(e);
  }
};

export const listAuditLog = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    await getScopedRecon(id, req);
    const items = await query(
      `SELECT * FROM fin_bank_reconciliation_audit
        WHERE reconciliation_id = :id
        ORDER BY created_at DESC, id DESC`,
      { id },
    );
    res.json({ items: items || [] });
  } catch (e) {
    next(e);
  }
};

// 8. Bank Statement Format Profiles CRUD
export const listStatementFormats = async (req, res, next) => {
  try {
    const companyId = req.scope.companyId;
    const items = await query(
      `SELECT * FROM fin_bank_statement_formats
        WHERE company_id = :companyId AND is_active = 1
        ORDER BY bank_name ASC`,
      { companyId },
    );
    res.json({ items: items || [] });
  } catch (e) {
    next(e);
  }
};

export const createStatementFormat = async (req, res, next) => {
  try {
    const companyId = req.scope.companyId;
    const b = req.body || {};
    if (!b.bank_name || !b.format_code) {
      throw httpError(400, "VALIDATION_ERROR", "bank_name and format_code are required");
    }
    const userId = Number(req.user?.sub || req.user?.id || 0) || null;
    const ins = await query(
      `INSERT INTO fin_bank_statement_formats
         (company_id, bank_name, format_code, description, date_format, amount_mode,
          decimal_separator, thousands_separator, currency_default, config_json, created_by)
       VALUES
         (:companyId, :bankName, :code, :desc, :dateFmt, :amtMode,
          :decSep, :thouSep, :cur, :cfg, :userId)`,
      {
        companyId,
        bankName: String(b.bank_name).trim(),
        code: String(b.format_code).trim().toUpperCase(),
        desc: b.description || null,
        dateFmt: b.date_format || "DD/MM/YYYY",
        amtMode: b.amount_mode || "SEPARATE_DEBIT_CREDIT",
        decSep: b.decimal_separator || ".",
        thouSep: b.thousands_separator || ",",
        cur: b.currency_default || "GHS",
        cfg: b.config_json ? (typeof b.config_json === "string" ? b.config_json : JSON.stringify(b.config_json)) : null,
        userId,
      },
    );
    res.status(201).json({ id: ins.insertId });
  } catch (e) {
    next(e);
  }
};

export const updateStatementFormat = async (req, res, next) => {
  try {
    const companyId = req.scope.companyId;
    const id = Number(req.params.id || 0);
    const b = req.body || {};
    await query(
      `UPDATE fin_bank_statement_formats
          SET bank_name = COALESCE(:bankName, bank_name),
              description = COALESCE(:desc, description),
              date_format = COALESCE(:dateFmt, date_format),
              amount_mode = COALESCE(:amtMode, amount_mode),
              decimal_separator = COALESCE(:decSep, decimal_separator),
              thousands_separator = COALESCE(:thouSep, thousands_separator),
              currency_default = COALESCE(:cur, currency_default),
              config_json = COALESCE(:cfg, config_json)
        WHERE id = :id AND company_id = :companyId`,
      {
        id,
        companyId,
        bankName: b.bank_name || null,
        desc: b.description !== undefined ? b.description : null,
        dateFmt: b.date_format || null,
        amtMode: b.amount_mode || null,
        decSep: b.decimal_separator || null,
        thouSep: b.thousands_separator || null,
        cur: b.currency_default || null,
        cfg: b.config_json ? (typeof b.config_json === "string" ? b.config_json : JSON.stringify(b.config_json)) : null,
      },
    );
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
};

export const deleteStatementFormat = async (req, res, next) => {
  try {
    const companyId = req.scope.companyId;
    const id = Number(req.params.id || 0);
    await query(
      `UPDATE fin_bank_statement_formats SET is_active = 0 WHERE id = :id AND company_id = :companyId`,
      { id, companyId },
    );
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
};

// Temporary diagnostic endpoint: explains row-by-row why statement & ERP transactions matched or did not match
export const debugBankReconciliationMatching = async (req, res, next) => {
  try {
    const id = Number(req.params.id || 0);
    const recon = await getScopedRecon(id, req);
    const { companyId, branchId = null, branchIdsStr = "" } = req.scope || {};
    const tol = Number(recon.date_tolerance_days || 3);

    const [recInfoRows, stmtRows, allocRows, allErpRows] = await Promise.all([
      query(
        `SELECT r.id,
                DATE_FORMAT(r.statement_from, '%Y-%m-%d') AS statement_from,
                DATE_FORMAT(r.statement_to, '%Y-%m-%d') AS statement_to,
                r.date_tolerance_days,
                COALESCE(c.code, r.currency_code, 'GHS') AS currency_code,
                ba.id AS bank_account_id, ba.name AS bank_account_name, ba.account_number,
                ba.gl_account_id, a.code AS gl_account_code, a.name AS gl_account_name
           FROM fin_bank_reconciliations r
           JOIN fin_bank_accounts ba ON ba.id = r.bank_account_id
           LEFT JOIN fin_accounts a ON a.id = ba.gl_account_id
           LEFT JOIN fin_currencies c ON c.id = ba.currency_id
          WHERE r.id = :id AND r.company_id = :companyId
          LIMIT 1`,
        { id, companyId },
      ),
      query(
        `SELECT t.*, DATE_FORMAT(t.txn_date, '%Y-%m-%d') AS txn_date,
                DATE_FORMAT(t.value_date, '%Y-%m-%d') AS value_date
           FROM fin_bank_statement_transactions t
           JOIN fin_bank_statement_uploads u ON u.id = t.statement_upload_id
          WHERE t.reconciliation_id = :id AND u.is_active_version = 1
          ORDER BY t.txn_date ASC, t.line_seq ASC`,
        { id },
      ),
      query(
        `SELECT a.*, v.voucher_no, DATE_FORMAT(v.voucher_date, '%Y-%m-%d') AS voucher_date
           FROM fin_bank_reconciliation_allocations a
           LEFT JOIN fin_vouchers v ON v.id = a.voucher_id
          WHERE a.reconciliation_id = :id
            AND a.status IN ('ACTIVE', 'SUGGESTED')
          ORDER BY a.id ASC`,
        { id },
      ),
      query(
        `SELECT vl.id AS voucher_line_id,
                v.id AS voucher_id,
                v.voucher_no,
                DATE_FORMAT(v.voucher_date, '%Y-%m-%d') AS voucher_date,
                vt.code AS voucher_type_code,
                COALESCE(vl.description, v.narration, '') AS description,
                COALESCE(vl.reference_no, '') AS reference_no,
                COALESCE(vl.cheque_number, '') AS cheque_no,
                COALESCE(vl.debit, 0) AS erp_debit,
                COALESCE(vl.credit, 0) AS erp_credit,
                GREATEST(COALESCE(vl.debit, 0), COALESCE(vl.credit, 0)) AS txn_amount,
                COALESCE(v.status, 'DRAFT') AS posting_status,
                COALESCE(c.code, :recCurrency) AS currency_code,
                COALESCE(bc.code, 'GHS') AS base_currency_code,
                COALESCE(vl.exchange_rate, v.exchange_rate, 1) AS exchange_rate,
                COALESCE((
                  SELECT SUM(a.allocated_amount)
                    FROM fin_bank_reconciliation_allocations a
                    JOIN fin_bank_reconciliations r2 ON r2.id = a.reconciliation_id
                   WHERE a.status = 'ACTIVE'
                     AND (
                       a.reconciliation_id = :id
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
                     AND a.reconciliation_id = :id
                     AND (a.voucher_line_id = vl.id OR (a.voucher_line_id IS NULL AND a.voucher_id = v.id))
                ), 0) AS allocated_this_period,
                CASE WHEN EXISTS (
                  SELECT 1
                    FROM fin_bank_reconciliation_lines brl
                    JOIN fin_bank_reconciliations r2 ON r2.id = brl.reconciliation_id
                   WHERE brl.voucher_id = v.id
                     AND brl.cleared = 1
                     AND brl.reconciliation_id <> :id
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
          WHERE v.company_id = :companyId
            AND (:branchId IS NULL OR (:branchIdsStr = '' OR FIND_IN_SET(v.branch_id, :branchIdsStr)) OR v.branch_id IS NULL)
            AND vl.account_id = :glAccountId
          ORDER BY v.voucher_date DESC, v.id DESC
          LIMIT 250`,
        {
          id,
          companyId,
          branchId: branchId || null,
          branchIdsStr: branchIdsStr || "",
          glAccountId: Number(recon.gl_account_id || 0),
          recCurrency: recon.currency_code || "GHS",
        },
      ),
    ]);

    const recInfo = recInfoRows?.[0] || {};
    const fromStr = recInfo.statement_from || String(recon.statement_from || "").slice(0, 10) || null;
    const toStr = recInfo.statement_to || String(recon.statement_to || "").slice(0, 10) || null;
    const fromMs = fromStr ? new Date(`${fromStr}T00:00:00Z`).getTime() : null;
    const toMs = toStr ? new Date(`${toStr}T00:00:00Z`).getTime() : null;

    const dateDiff = (d1, d2) => {
      if (!d1 || !d2) return 9999;
      const t1 = new Date(`${String(d1).slice(0, 10)}T00:00:00Z`).getTime();
      const t2 = new Date(`${String(d2).slice(0, 10)}T00:00:00Z`).getTime();
      if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 9999;
      return Math.round(Math.abs(t1 - t2) / 86400000);
    };

    const enrichedErp = (allErpRows || []).map((e) => {
      const txnAmount = Math.round(Number(e.txn_amount || 0) * 100) / 100;
      const allocatedAll = Math.round(Number(e.total_allocated_all_periods || 0) * 100) / 100;
      const remaining = Math.max(0, Math.round((txnAmount - allocatedAll) * 100) / 100);
      const ineligibleReasons = [];
      const st = String(e.posting_status || "DRAFT").toUpperCase();
      if (!["POSTED", "APPROVED"].includes(st)) {
        ineligibleReasons.push(`Voucher status is "${st}" (must be APPROVED or POSTED)`);
      }
      if (e.voucher_date) {
        const vMs = new Date(`${e.voucher_date}T00:00:00Z`).getTime();
        if (Number.isFinite(vMs)) {
          if (fromMs && vMs < fromMs) {
            ineligibleReasons.push(`Voucher date (${e.voucher_date}) is before Statement From (${fromStr})`);
          }
          if (toMs && vMs > toMs) {
            ineligibleReasons.push(`Voucher date (${e.voucher_date}) is after Statement To (${toStr})`);
          }
        }
      }
      if (Number(e.manually_cleared_prior) === 1 && Number(e.allocated_this_period || 0) <= 0) {
        ineligibleReasons.push("Already manually cleared in a previous reconciliation");
      }
      if (remaining <= 0.009) {
        ineligibleReasons.push(`Already fully allocated/matched (remaining: 0.00)`);
      }
      return {
        ...e,
        erp_debit: Math.round(Number(e.erp_debit || 0) * 100) / 100,
        erp_credit: Math.round(Number(e.erp_credit || 0) * 100) / 100,
        txn_amount: txnAmount,
        remaining_amount: remaining,
        normalized_reference: normalizeReference(e.reference_no || e.voucher_no),
        normalized_cheque: normalizeReference(e.cheque_no),
        normalized_voucher_no: normalizeReference(e.voucher_no),
        is_eligible: ineligibleReasons.length === 0,
        ineligible_reasons: ineligibleReasons,
      };
    });

    const diagnosePair = (st, erp) => {
      const reasons = [...(erp.ineligible_reasons || [])];
      const stmtDr = Math.round(Number(st.debit_amount || 0) * 100) / 100;
      const stmtCr = Math.round(Number(st.credit_amount || 0) * 100) / 100;
      const stmtAmt = stmtDr > 0 ? stmtDr : stmtCr;
      const stmtRem = Math.max(0, Math.round((stmtAmt - Number(st.allocated_amount || 0)) * 100) / 100);
      const stmtIsDebit = stmtDr > 0 && stmtCr === 0;
      const stmtIsCredit = stmtCr > 0 && stmtDr === 0;
      const erpIsDebit = erp.erp_debit > 0 && erp.erp_credit === 0;
      const erpIsCredit = erp.erp_credit > 0 && erp.erp_debit === 0;

      if (stmtRem <= 0.009) {
        reasons.push("Statement transaction is already fully matched/allocated");
      }
      const directionOk = (stmtIsDebit && erpIsCredit) || (stmtIsCredit && erpIsDebit);
      if (!directionOk) {
        reasons.push(
          `Accounting direction mismatch: Bank is ${stmtIsDebit ? "DEBIT (money out)" : "CREDIT (money in)"} while ERP is ${erpIsDebit ? "DEBIT (money in)" : erpIsCredit ? "CREDIT (money out)" : "zero/both"} (expected ERP ${stmtIsDebit ? "CREDIT" : "DEBIT"})`,
        );
      }
      const stmtCur = String(st.currency_code || recInfo.currency_code || "GHS").toUpperCase();
      const erpCur = String(erp.currency_code || "GHS").toUpperCase();
      if (stmtCur !== erpCur) {
        reasons.push(`Currency mismatch: Bank is ${stmtCur} vs ERP is ${erpCur} (rate: ${erp.exchange_rate})`);
      } else {
        const diff = Math.round(Math.abs(stmtRem - erp.remaining_amount) * 100) / 100;
        const fullDiff = Math.round(Math.abs(stmtAmt - erp.txn_amount) * 100) / 100;
        if (diff > 0.01 && fullDiff > 0.01) {
          reasons.push(`Amount mismatch: Bank ${stmtAmt.toFixed(2)} vs ERP ${erp.txn_amount.toFixed(2)} (diff: ${fullDiff.toFixed(2)})`);
        }
      }
      const dDiff = dateDiff(st.txn_date, erp.voucher_date);
      const stmtCheque = normalizeReference(st.cheque_no);
      const chequeOk = Boolean(stmtCheque && erp.normalized_cheque && stmtCheque === erp.normalized_cheque);
      const maxDays = chequeOk ? 180 : Math.max(tol * 4, 14);
      if (dDiff > maxDays) {
        reasons.push(`Date gap too large: ${st.txn_date || "?"} vs ${erp.voucher_date || "?"} (${dDiff} days apart; max allowed is ${maxDays} days)`);
      }

      const scored = erp.is_eligible ? scoreCandidatePair(st, erp, tol) : null;
      if (scored) {
        if (scored.score < 60) {
          reasons.push(`Score too low (${scored.score}/100; needs >= 60 for suggestion, >= 85 for auto-match)`);
        } else if (scored.score < 85) {
          reasons.push(`Score is ${scored.score}/100 (MEDIUM — suggested only, needs >= 85 with ref/cheque match to auto-confirm)`);
        }
      }

      if (st.validation_status !== "VALID") {
        reasons.push(`Statement row validation_status is "${st.validation_status}" (blocks auto-confirm)`);
      }
      if (st.extraction_status === "NEEDS_REVIEW") {
        reasons.push(`Statement row extraction_status is "NEEDS_REVIEW" (blocks auto-confirm)`);
      }
      if (Number(st.confidence_score || 0) < 80) {
        reasons.push(`PDF extraction confidence is ${Number(st.confidence_score || 0)}% (needs >= 80% for auto-confirm)`);
      }
      if (Number(st.is_duplicate_flag || 0) === 1) {
        reasons.push("Statement row is flagged as a possible duplicate (blocks auto-confirm)");
      }

      return {
        voucher_line_id: erp.voucher_line_id,
        voucher_id: erp.voucher_id,
        voucher_no: erp.voucher_no,
        voucher_date: erp.voucher_date,
        posting_status: erp.posting_status,
        erp_debit: erp.erp_debit,
        erp_credit: erp.erp_credit,
        txn_amount: erp.txn_amount,
        remaining_amount: erp.remaining_amount,
        description: erp.description,
        reference_no: erp.reference_no,
        cheque_no: erp.cheque_no,
        date_diff_days: dDiff,
        score: scored?.score ?? 0,
        confidence_level: scored?.confidenceLevel || "NONE",
        evidence: scored?.evidence || [],
        reasons,
      };
    };

    const allocByStmt = new Map();
    for (const a of allocRows || []) {
      const k = Number(a.statement_txn_id);
      if (!allocByStmt.has(k)) allocByStmt.set(k, []);
      allocByStmt.get(k).push(a);
    }

    const statementDebug = (stmtRows || []).map((st) => {
      const stmtDr = Math.round(Number(st.debit_amount || 0) * 100) / 100;
      const stmtCr = Math.round(Number(st.credit_amount || 0) * 100) / 100;
      const stmtAmt = stmtDr > 0 ? stmtDr : stmtCr;
      const allocs = allocByStmt.get(Number(st.id)) || [];

      const extractionWarnings = [];
      if (st.validation_status !== "VALID") extractionWarnings.push(`Validation: ${st.validation_status}`);
      if (st.extraction_status === "NEEDS_REVIEW") extractionWarnings.push("Extraction needs review");
      if (Number(st.confidence_score || 0) < 80) extractionWarnings.push(`Low OCR/PDF confidence (${st.confidence_score || 0}%)`);
      if (Number(st.is_duplicate_flag || 0) === 1) extractionWarnings.push("Duplicate flag set");

      // Pick top 3 closest ERP candidates (exact amount match first, then closest score/amount/date)
      const ranked = enrichedErp
        .map((erp) => {
          const diag = diagnosePair(st, erp);
          const amtDiff = Math.abs(stmtAmt - erp.txn_amount);
          return { diag, amtDiff };
        })
        .sort((a, b) => {
          if (b.diag.score !== a.diag.score) return b.diag.score - a.diag.score;
          const aExact = a.amtDiff <= 0.01 ? 0 : 1;
          const bExact = b.amtDiff <= 0.01 ? 0 : 1;
          if (aExact !== bExact) return aExact - bExact;
          if (a.amtDiff !== b.amtDiff) return a.amtDiff - b.amtDiff;
          return a.diag.date_diff_days - b.diag.date_diff_days;
        })
        .slice(0, 3)
        .map((x) => x.diag);

      return {
        id: st.id,
        txn_date: st.txn_date,
        description: st.description,
        debit_amount: stmtDr,
        credit_amount: stmtCr,
        amount: stmtAmt,
        direction: stmtDr > 0 ? "DEBIT" : "CREDIT",
        currency_code: st.currency_code || recInfo.currency_code || "GHS",
        reference_no: st.reference_no || "",
        cheque_no: st.cheque_no || "",
        matching_status: st.matching_status,
        validation_status: st.validation_status,
        confidence_score: Number(st.confidence_score || 0),
        allocated_amount: Number(st.allocated_amount || 0),
        extraction_warnings: extractionWarnings,
        allocations: allocs.map((a) => ({
          id: a.id,
          status: a.status,
          voucher_no: a.voucher_no,
          voucher_date: a.voucher_date,
          allocated_amount: Number(a.allocated_amount || 0),
          confidence_score: Number(a.confidence_score || 0),
          match_method: a.match_method,
        })),
        closest_erp_candidates: ranked,
      };
    });

    res.json({
      context: {
        reconciliationId: id,
        bankAccountName: recInfo.bank_account_name || "",
        glAccountId: recInfo.gl_account_id || null,
        glAccountCode: recInfo.gl_account_code || "",
        glAccountName: recInfo.gl_account_name || "",
        statementFrom: recInfo.statement_from || "",
        statementTo: recInfo.statement_to || "",
        dateToleranceDays: tol,
        currencyCode: recInfo.currency_code || "GHS",
        totalStatementTxns: statementDebug.length,
        totalErpLinesOnGl: enrichedErp.length,
        eligibleErpCount: enrichedErp.filter((e) => e.is_eligible).length,
        ineligibleErpCount: enrichedErp.filter((e) => !e.is_eligible).length,
      },
      statementTxns: statementDebug,
      erpTxns: enrichedErp,
    });
  } catch (e) {
    next(e);
  }
};
