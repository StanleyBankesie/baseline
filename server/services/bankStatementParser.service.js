/**
 * @file bankStatementParser.service.js
 * Production PDF Bank Statement Extraction, Local OCR (Tesseract.js), Mixed-PDF,
 * Format Profile, Validation, Classification & Duplicate/Reversal Detection Engine.
 *
 * - Text-based PDFs: Mozilla pdfjs-dist per-page text + (x, y) coordinate table reconstruction.
 * - Scanned PDFs: Local Tesseract.js OCR (zero external cloud APIs) with page rendering.
 * - Mixed PDFs: Per-page text density check — text extraction on text pages, OCR only on scanned pages.
 * - Supports reusable bank format profiles + automatic generic extraction fallback.
 */

import fs from "fs";
import crypto from "crypto";
import path from "path";
import { execFile } from "child_process";
import { fileURLToPath } from "url";

const __parserFilename = fileURLToPath(import.meta.url);
const __parserDirname = path.dirname(__parserFilename);

export const LOCAL_TESSDATA_DIR = path.resolve(__parserDirname, "..", "storage", "tessdata");
export const MAX_PDF_SIZE_BYTES = Number(process.env.BANK_STMT_MAX_SIZE_MB || 25) * 1024 * 1024;
export const MAX_PDF_PAGES = Number(process.env.BANK_STMT_MAX_PAGES || 200);
export const OCR_WORKER_COUNT = Math.max(1, Math.min(6, Number(process.env.OCR_WORKERS || 3)));
export const DEFAULT_OCR_LANGUAGE = String(process.env.OCR_LANGUAGE || "eng").trim() || "eng";

let nativeTesseractChecked = false;
let nativeTesseractAvailable = false;

/**
 * Detect whether native C++ Tesseract OCR is installed on the host server.
 * When present, it provides a 5x-10x faster fast-path for large scanned PDFs.
 */
async function hasNativeTesseract() {
  if (nativeTesseractChecked) return nativeTesseractAvailable;
  nativeTesseractChecked = true;
  nativeTesseractAvailable = await new Promise((resolve) => {
    execFile("tesseract", ["--version"], { timeout: 3000 }, (err) => {
      resolve(!err);
    });
  });
  return nativeTesseractAvailable;
}

/**
 * Run native Tesseract CLI on a PNG buffer (stdin -> stdout) with zero temp files.
 */
function runNativeTesseractOnBuffer(pngBuf, language = "eng") {
  return new Promise((resolve, reject) => {
    const child = execFile(
      "tesseract",
      ["stdin", "stdout", "-l", language, "--psm", "6"],
      { maxBuffer: 10 * 1024 * 1024, timeout: 60000 },
      (err, stdout) => {
        if (err) return reject(err);
        resolve(String(stdout || ""));
      },
    );
    child.stdin.write(pngBuf);
    child.stdin.end();
  });
}

const MONTH_MAP = {
  jan: "01", january: "01",
  feb: "02", february: "02",
  mar: "03", march: "03",
  apr: "04", april: "04",
  may: "05",
  jun: "06", june: "06",
  jul: "07", july: "07",
  aug: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  oct: "10", october: "10",
  nov: "11", november: "11",
  dec: "12", december: "12",
};

/**
 * Compute SHA-256 hash of a file on disk.
 */
export function computeFileSha256(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(buf).digest("hex");
}

/**
 * Validate PDF magic bytes and file size before processing.
 */
export function validatePdfFile(filePath, originalName = "") {
  if (!fs.existsSync(filePath)) {
    throw new Error("Uploaded statement file not found on server");
  }
  const stat = fs.statSync(filePath);
  if (stat.size <= 0) {
    throw new Error("Uploaded PDF file is empty");
  }
  if (stat.size > MAX_PDF_SIZE_BYTES) {
    throw new Error(
      `PDF exceeds maximum allowed size of ${Math.round(MAX_PDF_SIZE_BYTES / (1024 * 1024))} MB`,
    );
  }
  const fd = fs.openSync(filePath, "r");
  const headerBuf = Buffer.alloc(8);
  fs.readSync(fd, headerBuf, 0, 8, 0);
  fs.closeSync(fd);
  const headerStr = headerBuf.toString("ascii");
  if (!headerStr.startsWith("%PDF-")) {
    throw new Error("Invalid file format: file does not have a valid PDF header");
  }
  return { sizeBytes: stat.size, sha256: computeFileSha256(filePath) };
}

/**
 * Normalize a reference string for matching without stripping meaningful digits.
 */
export function normalizeReference(raw, stripPrefixes = []) {
  let s = String(raw || "").trim().toUpperCase();
  if (!s) return "";
  for (const prefix of stripPrefixes || []) {
    const p = String(prefix || "").trim().toUpperCase();
    if (p && s.startsWith(p) && s.length > p.length + 2) {
      s = s.slice(p.length);
    }
  }
  return s.replace(/[\s\-_/.:#]+/g, "").trim();
}

/**
 * Parse diverse bank statement date formats into YYYY-MM-DD.
 */
export function parseStatementDate(raw, preferredFormat = "DD/MM/YYYY") {
  const s = String(raw || "").trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) {
    const [, y, mo, d] = m;
    if (Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }

  // DD MMM YYYY or DD-MMM-YYYY or DD MMM YY
  m = s.match(/^(\d{1,2})[\s\-/]+([A-Za-z]{3,9})[\s\-/,]+(\d{2,4})$/);
  if (m) {
    const d = Number(m[1]);
    const mo = MONTH_MAP[m[2].toLowerCase()];
    let y = Number(m[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    if (mo && d >= 1 && d <= 31) {
      return `${y}-${mo}-${String(d).padStart(2, "0")}`;
    }
  }

  // MMM DD, YYYY
  m = s.match(/^([A-Za-z]{3,9})[\s\-]+(\d{1,2}),?[\s\-]+(\d{2,4})$/);
  if (m) {
    const mo = MONTH_MAP[m[1].toLowerCase()];
    const d = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    if (mo && d >= 1 && d <= 31) {
      return `${y}-${mo}-${String(d).padStart(2, "0")}`;
    }
  }

  // DD/MM/YYYY or MM/DD/YYYY or DD-MM-YY
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    let a = Number(m[1]);
    let b = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    const isUS = String(preferredFormat || "").toUpperCase().startsWith("MM");
    let day = isUS ? b : a;
    let month = isUS ? a : b;
    // Disambiguate automatically if one value > 12
    if (month > 12 && day <= 12) {
      [day, month] = [month, day];
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  return null;
}

/**
 * Parse bank statement amount supporting:
 * - thousands/decimal separators (1,234.56 or 1.234,56)
 * - negative signs (-500.00 or 500.00-)
 * - accounting brackets ((500.00))
 * - DR / CR suffixes
 */
export function parseStatementAmount(raw, decimalSep = ".") {
  let s = String(raw || "").trim();
  if (!s || s === "-" || s === "—" || s === "--") return null;

  let isNegative = false;
  let explicitDir = null; // 'DR' or 'CR'

  if (/\bDR\b/i.test(s)) {
    explicitDir = "DR";
    s = s.replace(/\bDR\b/gi, "").trim();
  } else if (/\bCR\b/i.test(s)) {
    explicitDir = "CR";
    s = s.replace(/\bCR\b/gi, "").trim();
  }

  if (s.startsWith("(") && s.endsWith(")")) {
    isNegative = true;
    s = s.slice(1, -1).trim();
  }
  if (s.startsWith("-") || s.endsWith("-")) {
    isNegative = true;
    s = s.replace(/^-|-$/g, "").trim();
  }

  // Remove currency symbols and spaces
  s = s.replace(/[A-Z]{3}\b/gi, "").replace(/[₵$€£₦¥,\s]/g, (ch) => (ch === "," ? "," : "")).trim();

  // Detect European format (e.g. 1.234,56) vs US/UK format (1,234.56)
  if (decimalSep === "," || (/^\d{1,3}(\.\d{3})+(,\d{1,2})$/.test(s))) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else {
    s = s.replace(/,/g, "");
  }

  if (!/^\d+(\.\d{1,4})?$/.test(s)) return null;
  const num = Number(s);
  if (!Number.isFinite(num)) return null;

  return {
    value: Math.round(num * 100) / 100,
    signedValue: Math.round((isNegative ? -num : num) * 100) / 100,
    isNegative,
    explicitDir,
  };
}

/**
 * Suggest a structured classification category from transaction description.
 */
export function suggestClassificationCategory(description = "", debit = 0, credit = 0) {
  const d = String(description || "").toLowerCase();
  if (/e-?levy|withholding\s*tax|wht\b|vat\s*on\s*charge|nhil|getfund/.test(d)) return "WITHHOLDING_TAX";
  if (/sms\s*(alert|charge|fee)|notification\s*(charge|fee)|e-?alert/.test(d)) return "SMS_CHARGES";
  if (/transfer\s*(fee|charge)|rtgs\s*fee|ach\s*fee|swift\s*(fee|charge)|wire\s*fee|interbank\s*fee/.test(d)) return "TRANSFER_FEES";
  if (/bank\s*charge|cot\b|commission\s*on\s*turnover|maintenance\s*fee|ledger\s*fee|account\s*fee|service\s*charge|monthly\s*fee|cheque\s*book|atm\s*fee|card\s*fee/.test(d)) return "BANK_CHARGES";
  if (/interest\s*(earned|received|credit|paid\s*to)|credit\s*interest/.test(d) || (credit > 0 && /\binterest\b/.test(d))) return "INTEREST_RECEIVED";
  if (/interest\s*(charged|debit|overdraft)|debit\s*interest|overdraft\s*int/.test(d) || (debit > 0 && /\binterest\b/.test(d))) return "INTEREST_CHARGED";
  if (/\breversal\b|\breversed\b|\bcontra\s*rev|\bchargeback\b|\bdishonou?red\b|\bbounced\b/.test(d)) return "REVERSAL";
  if (/inter-?bank|internal\s*transfer|own\s*account|self\s*transfer|sweep\s*transfer|contra\s*transfer/.test(d)) return "PENDING_TRANSFER";
  if (/direct\s*debit|standing\s*order|auto\s*debit/.test(d)) return "DIRECT_DEBIT";
  if (/direct\s*credit|giro\s*credit|inward\s*transfer/.test(d)) return "DIRECT_CREDIT";
  if (/cheque|chq\b|chk\b/.test(d) && debit > 0) return "OUTSTANDING_CHEQUE";
  return null;
}

/**
 * Extract cheque number or reference number from a transaction description.
 */
export function extractReferenceAndCheque(description = "", explicitRef = "") {
  const desc = String(description || "");
  let chequeNo = null;
  let refNo = String(explicitRef || "").trim() || null;

  const chqMatch = desc.match(/\b(?:CHQ|CHK|CHEQUE|CHECK)[\s#:.\-]*([A-Z0-9]{4,14})\b/i);
  if (chqMatch) {
    chequeNo = chqMatch[1].toUpperCase();
  }

  if (!refNo) {
    const refMatch = desc.match(/\b(?:REF|TXN|TRN|FT|TT|RTGS|ACH|UTR|VCH|PV|RV|CV|JV)[\s#:.\-]*([A-Z0-9\/\-]{4,24})\b/i);
    if (refMatch) {
      refNo = `${refMatch[0].replace(/\s+/g, "").slice(0, 40)}`.toUpperCase();
    }
  }

  return { referenceNo: refNo, chequeNo };
}

/**
 * Extract currency code from header text.
 */
function detectCurrency(fullText, fallback = "GHS") {
  const m = fullText.match(/\b(?:CURRENCY|CCY|CURR)[\s:]*([A-Z]{3})\b/i);
  if (m) return m[1].toUpperCase();
  if (/\bGHS\b|GH₵|CEDIS/i.test(fullText)) return "GHS";
  if (/\bUSD\b|US\$/i.test(fullText)) return "USD";
  if (/\bEUR\b|€/i.test(fullText)) return "EUR";
  if (/\bGBP\b|£/i.test(fullText)) return "GBP";
  if (/\bNGN\b|₦/i.test(fullText)) return "NGN";
  return fallback || "GHS";
}

/**
 * Extract statement opening & closing balances from text lines.
 */
function extractHeaderBalances(allLines, decimalSep = ".") {
  let openingBalance = null;
  let closingBalance = null;
  let startDate = null;
  let endDate = null;

  const fullText = allLines.map((l) => l.text).join("\n");

  // Statement period detection
  const periodMatch = fullText.match(
    /(?:STATEMENT\s*PERIOD|PERIOD|FROM)[\s:]*(\d{1,2}[-/.\s][A-Za-z0-9]{2,9}[-/.\s]\d{2,4}|\d{4}-\d{2}-\d{2})\s*(?:TO|[-–])\s*(\d{1,2}[-/.\s][A-Za-z0-9]{2,9}[-/.\s]\d{2,4}|\d{4}-\d{2}-\d{2})/i,
  );
  if (periodMatch) {
    startDate = parseStatementDate(periodMatch[1]);
    endDate = parseStatementDate(periodMatch[2]);
  }

  const amountTokenRe = /(?:\(?-?\s*(?:[A-Z]{3}\s*)?[₵$€£₦]?\s*\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})\)?(?:\s*(?:DR|CR))?)/gi;

  for (const line of allLines) {
    const t = line.text;
    if (
      openingBalance === null &&
      /(?:OPENING\s*BALANCE|BALANCE\s*B\/F|BROUGHT\s*FORWARD|PREVIOUS\s*BALANCE|BEGINNING\s*BALANCE)/i.test(t)
    ) {
      const tokens = t.match(amountTokenRe) || [];
      for (let i = tokens.length - 1; i >= 0; i--) {
        const parsed = parseStatementAmount(tokens[i], decimalSep);
        if (parsed !== null) {
          openingBalance = parsed.explicitDir === "DR" ? -parsed.value : parsed.signedValue;
          break;
        }
      }
    }
    if (
      /(?:CLOSING\s*BALANCE|ENDING\s*BALANCE|BALANCE\s*C\/F|CARRIED\s*FORWARD|CURRENT\s*BALANCE|FINAL\s*BALANCE)/i.test(t)
    ) {
      const tokens = t.match(amountTokenRe) || [];
      for (let i = tokens.length - 1; i >= 0; i--) {
        const parsed = parseStatementAmount(tokens[i], decimalSep);
        if (parsed !== null) {
          closingBalance = parsed.explicitDir === "DR" ? -parsed.value : parsed.signedValue;
          break;
        }
      }
    }
  }

  return { openingBalance, closingBalance, startDate, endDate };
}

/**
 * Group pdfjs text items on a page into visual lines sorted top-to-bottom, left-to-right.
 */
function groupPdfItemsIntoLines(items, pageNum) {
  const rows = [];
  const Y_TOLERANCE = 3.5;

  for (const item of items || []) {
    const str = String(item.str || "");
    if (!str.trim()) continue;
    const x = Number(item.transform?.[4] || 0);
    const y = Number(item.transform?.[5] || 0);
    const width = Number(item.width || 0);

    let row = rows.find((r) => Math.abs(r.y - y) <= Y_TOLERANCE);
    if (!row) {
      row = { y, pageNum, cells: [] };
      rows.push(row);
    }
    row.cells.push({ x, y, width, text: str.trim() });
  }

  // PDF y-axis increases upward, so sort descending by y
  rows.sort((a, b) => b.y - a.y);

  return rows.map((r) => {
    r.cells.sort((a, b) => a.x - b.x);
    return {
      pageNum,
      y: r.y,
      cells: r.cells,
      text: r.cells.map((c) => c.text).join(" ").replace(/\s+/g, " ").trim(),
    };
  });
}

/**
 * Detect column x-positions from a header row (Date, Value Date, Description, Debit, Credit, Balance).
 */
function detectColumnLayout(lines) {
  for (const line of lines) {
    const t = line.text.toLowerCase();
    const hasDate = /\bdate\b/.test(t);
    const hasMoney = /\b(debit|withdrawal|dr|credit|deposit|cr|amount|balance)\b/.test(t);
    if (hasDate && hasMoney && line.cells && line.cells.length >= 3) {
      const cols = {};
      for (const cell of line.cells) {
        const ct = cell.text.toLowerCase();
        if (!cols.txnDate && /\b(trans|txn|post|tx)?\s*date\b/.test(ct)) cols.txnDate = cell.x;
        else if (!cols.valueDate && /\bval(ue)?\s*date\b/.test(ct)) cols.valueDate = cell.x;
        else if (!cols.description && /\b(desc|narration|particular|detail|remark)\b/.test(ct)) cols.description = cell.x;
        else if (!cols.reference && /\b(ref|cheque|chq|doc)\b/.test(ct)) cols.reference = cell.x;
        else if (!cols.debit && /\b(debit|withdrawal|paid\s*out|dr)\b/.test(ct)) cols.debit = cell.x;
        else if (!cols.credit && /\b(credit|deposit|paid\s*in|cr)\b/.test(ct)) cols.credit = cell.x;
        else if (!cols.amount && /\bamount\b/.test(ct)) cols.amount = cell.x;
        else if (!cols.balance && /\b(balance|bal)\b/.test(ct)) cols.balance = cell.x;
      }
      if (cols.debit !== undefined || cols.credit !== undefined || cols.amount !== undefined) {
        return cols;
      }
    }
  }
  return null;
}

/**
 * Ignore repeated page headers, footers, page numbers, and summary lines.
 */
function isHeaderOrFooterLine(text) {
  const t = String(text || "").trim();
  if (!t) return true;
  if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(t)) return true;
  if (/^(date|trans(action)?\s*date)\s+.*(debit|credit|amount|balance)/i.test(t)) return true;
  if (/^(opening\s*balance|closing\s*balance|balance\s*b\/f|balance\s*c\/f|brought\s*forward|carried\s*forward|total\s*debits?|total\s*credits?|statement\s*summary|account\s*summary|continued\s*on\s*next\s*page)/i.test(t)) {
    return true;
  }
  return false;
}

/**
 * Parse extracted lines (from text or OCR) into standardized bank transactions.
 */
export function parseLinesToTransactions(allLines, options = {}) {
  const {
    formatProfile = null,
    currencyFallback = "GHS",
    pageMethods = {},
    pageConfidences = {},
  } = options;

  const profileConfig = (() => {
    if (!formatProfile?.config_json) return {};
    try {
      return typeof formatProfile.config_json === "string"
        ? JSON.parse(formatProfile.config_json)
        : formatProfile.config_json;
    } catch {
      return {};
    }
  })();

  const preferredDateFormat = formatProfile?.date_format || profileConfig.dateFormat || "DD/MM/YYYY";
  const decimalSep = formatProfile?.decimal_separator || profileConfig.decimalSeparator || ".";
  const amountMode = formatProfile?.amount_mode || profileConfig.amountMode || "SEPARATE_DEBIT_CREDIT";
  const stripPrefixes = profileConfig.referenceStripPrefixes || [];

  const fullText = allLines.map((l) => l.text).join("\n");
  const currency = detectCurrency(fullText, formatProfile?.currency_default || currencyFallback);
  const headerMeta = extractHeaderBalances(allLines, decimalSep);
  const colLayout = detectColumnLayout(allLines);

  const datePrefixRe = /^(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[\s\-/]+[A-Za-z]{3,9}[\s\-/,]+\d{2,4})\b/;
  const moneyTokenRe = /(?:\(?-?\d{1,3}(?:,\d{3})*\.\d{2}\)?(?:\s*(?:DR|CR))?|\(?-?\d+\.\d{2}\)?(?:\s*(?:DR|CR))?|\(?-?\d{1,3}(?:\.\d{3})*,\d{2}\)?(?:\s*(?:DR|CR))?)/gi;

  const transactions = [];
  let currentTxn = null;
  let prevBalance = headerMeta.openingBalance;

  const finalizeCurrent = () => {
    if (!currentTxn) return;
    currentTxn.description = currentTxn.description.replace(/\s+/g, " ").trim();
    const { referenceNo, chequeNo } = extractReferenceAndCheque(
      currentTxn.description,
      currentTxn.reference_no,
    );
    currentTxn.reference_no = referenceNo;
    currentTxn.normalized_reference = normalizeReference(referenceNo || chequeNo, stripPrefixes);
    currentTxn.cheque_no = chequeNo;
    currentTxn.classification_suggested = suggestClassificationCategory(
      currentTxn.description,
      currentTxn.debit_amount,
      currentTxn.credit_amount,
    );
    currentTxn.is_reversal_flag = /\b(rev(ersal|ersed)?|chargeback|bounced|dishonou?red)\b/i.test(
      currentTxn.description,
    )
      ? 1
      : 0;
    currentTxn.is_interbank_transfer = /\b(inter-?bank|internal\s*transfer|own\s*account|contra\s*transfer)\b/i.test(
      currentTxn.description,
    )
      ? 1
      : 0;

    // Validate row
    const notes = [];
    if (!currentTxn.txn_date) notes.push("Missing or unreadable transaction date");
    if (currentTxn.debit_amount === 0 && currentTxn.credit_amount === 0) {
      notes.push("Zero or unrecognized transaction amount");
    }
    if (currentTxn.debit_amount > 0 && currentTxn.credit_amount > 0) {
      notes.push("Both debit and credit amounts extracted; review required");
    }

    // Running balance continuity check
    if (prevBalance !== null && currentTxn.running_balance !== null) {
      const expected = Math.round((prevBalance + currentTxn.credit_amount - currentTxn.debit_amount) * 100) / 100;
      const diff = Math.abs(expected - currentTxn.running_balance);
      if (diff > 0.02) {
        // Check if swapping debit/credit makes running balance agree (common in ambiguous 2-column layouts)
        const swapped = Math.round((prevBalance + currentTxn.debit_amount - currentTxn.credit_amount) * 100) / 100;
        if (Math.abs(swapped - currentTxn.running_balance) <= 0.02 && !currentTxn._explicitColumnDir) {
          const tmp = currentTxn.debit_amount;
          currentTxn.debit_amount = currentTxn.credit_amount;
          currentTxn.credit_amount = tmp;
        } else {
          notes.push(`Running balance mismatch (expected ${expected.toFixed(2)}, got ${currentTxn.running_balance.toFixed(2)})`);
        }
      }
    }

    if (currentTxn.running_balance !== null) {
      prevBalance = currentTxn.running_balance;
    }

    if (notes.length > 0) {
      currentTxn.validation_status = currentTxn.txn_date && (currentTxn.debit_amount > 0 || currentTxn.credit_amount > 0) ? "WARNING" : "INVALID";
      currentTxn.extraction_status = "NEEDS_REVIEW";
      currentTxn.validation_notes = notes.join("; ");
      currentTxn.confidence_score = Math.min(currentTxn.confidence_score, 68);
    } else if (currentTxn.confidence_score < 80) {
      currentTxn.extraction_status = "NEEDS_REVIEW";
      currentTxn.validation_status = "WARNING";
      currentTxn.validation_notes = "Low OCR/extraction confidence — manual verification recommended";
    }

    currentTxn.row_fingerprint = crypto
      .createHash("sha256")
      .update(
        `${currentTxn.txn_date || ""}|${currentTxn.debit_amount.toFixed(2)}|${currentTxn.credit_amount.toFixed(2)}|${currentTxn.normalized_reference || ""}|${currentTxn.description.slice(0, 60).toLowerCase()}`,
      )
      .digest("hex");

    delete currentTxn._explicitColumnDir;
    currentTxn.original_extracted_json = JSON.stringify({
      txn_date: currentTxn.txn_date,
      value_date: currentTxn.value_date,
      description: currentTxn.description,
      reference_no: currentTxn.reference_no,
      cheque_no: currentTxn.cheque_no,
      debit_amount: currentTxn.debit_amount,
      credit_amount: currentTxn.credit_amount,
      running_balance: currentTxn.running_balance,
    });

    transactions.push(currentTxn);
    currentTxn = null;
  };

  for (const line of allLines) {
    const text = line.text;
    if (isHeaderOrFooterLine(text)) continue;

    const dm = text.match(datePrefixRe);
    if (dm) {
      const parsedDate = parseStatementDate(dm[1], preferredDateFormat);
      if (parsedDate) {
        finalizeCurrent();

        let rest = text.slice(dm[0].length).trim();
        let valueDate = null;
        const vm = rest.match(datePrefixRe);
        if (vm) {
          const parsedVal = parseStatementDate(vm[1], preferredDateFormat);
          if (parsedVal) {
            valueDate = parsedVal;
            rest = rest.slice(vm[0].length).trim();
          }
        }

        // Extract money tokens from rest
        const rawMoneyTokens = [];
        let m;
        moneyTokenRe.lastIndex = 0;
        while ((m = moneyTokenRe.exec(rest)) !== null) {
          const parsed = parseStatementAmount(m[0], decimalSep);
          if (parsed !== null) {
            rawMoneyTokens.push({ raw: m[0], index: m.index, ...parsed });
          }
        }

        // Determine description (text before first money token)
        const descPart =
          rawMoneyTokens.length > 0 ? rest.slice(0, rawMoneyTokens[0].index).trim() : rest;

        let debit = 0;
        let credit = 0;
        let runningBalance = null;
        let explicitColumnDir = false;

        // If we have x-coordinates and detected column headers, map amounts by x-position!
        if (colLayout && Array.isArray(line.cells) && line.cells.length > 0 && rawMoneyTokens.length > 0) {
          const moneyCells = [];
          for (const cell of line.cells) {
            const p = parseStatementAmount(cell.text, decimalSep);
            if (p !== null && /\d+\.\d{2}|\d+,\d{2}/.test(cell.text)) {
              moneyCells.push({ x: cell.x, ...p });
            }
          }
          if (moneyCells.length > 0) {
            for (const mc of moneyCells) {
              const dists = [];
              if (colLayout.debit !== undefined) dists.push({ col: "debit", d: Math.abs(mc.x - colLayout.debit) });
              if (colLayout.credit !== undefined) dists.push({ col: "credit", d: Math.abs(mc.x - colLayout.credit) });
              if (colLayout.amount !== undefined) dists.push({ col: "amount", d: Math.abs(mc.x - colLayout.amount) });
              if (colLayout.balance !== undefined) dists.push({ col: "balance", d: Math.abs(mc.x - colLayout.balance) });
              dists.sort((a, b) => a.d - b.d);
              const best = dists[0];
              if (best && best.d <= 85) {
                if (best.col === "debit") {
                  debit = mc.value;
                  explicitColumnDir = true;
                } else if (best.col === "credit") {
                  credit = mc.value;
                  explicitColumnDir = true;
                } else if (best.col === "amount") {
                  if (mc.isNegative || mc.explicitDir === "DR") debit = mc.value;
                  else credit = mc.value;
                  explicitColumnDir = true;
                } else if (best.col === "balance") {
                  runningBalance = mc.explicitDir === "DR" ? -mc.value : mc.signedValue;
                }
              }
            }
          }
        }

        // Fallback positional parsing when x-coordinates didn't resolve debit/credit
        if (debit === 0 && credit === 0 && rawMoneyTokens.length > 0) {
          if (rawMoneyTokens.length >= 3) {
            // [Debit, Credit, Balance]
            debit = rawMoneyTokens[0].value;
            credit = rawMoneyTokens[1].value;
            runningBalance = rawMoneyTokens[2].explicitDir === "DR"
              ? -rawMoneyTokens[2].value
              : rawMoneyTokens[2].signedValue;
            explicitColumnDir = true;
          } else if (rawMoneyTokens.length === 2) {
            // [Amount, Balance]
            const amt = rawMoneyTokens[0];
            const bal = rawMoneyTokens[1];
            runningBalance = bal.explicitDir === "DR" ? -bal.value : bal.signedValue;
            if (amountMode === "SIGNED_SINGLE" || amt.isNegative || amt.explicitDir) {
              if (amt.isNegative || amt.explicitDir === "DR") debit = amt.value;
              else credit = amt.value;
              explicitColumnDir = true;
            } else if (prevBalance !== null) {
              if (Math.abs(prevBalance - amt.value - runningBalance) <= 0.02) {
                debit = amt.value;
              } else if (Math.abs(prevBalance + amt.value - runningBalance) <= 0.02) {
                credit = amt.value;
              } else if (runningBalance < prevBalance) {
                debit = amt.value;
              } else {
                credit = amt.value;
              }
            } else {
              // Heuristic from description when opening balance unknown
              if (/\b(credit|deposit|receipt|inward|interest\s*rec|cr\b|payment\s*rec)/i.test(descPart)) {
                credit = amt.value;
              } else {
                debit = amt.value;
              }
            }
          } else if (rawMoneyTokens.length === 1) {
            const amt = rawMoneyTokens[0];
            if (amt.isNegative || amt.explicitDir === "DR") {
              debit = amt.value;
              explicitColumnDir = true;
            } else if (amt.explicitDir === "CR") {
              credit = amt.value;
              explicitColumnDir = true;
            } else if (/\b(credit|deposit|receipt|inward|cr\b)/i.test(descPart)) {
              credit = amt.value;
            } else {
              debit = amt.value;
            }
          }
        }

        const pageMethod = pageMethods[line.pageNum] || "TEXT";
        const baseConf =
          pageConfidences[line.pageNum] != null
            ? Number(pageConfidences[line.pageNum])
            : pageMethod === "OCR"
              ? 82
              : 97;

        currentTxn = {
          line_seq: transactions.length + 1,
          txn_date: parsedDate,
          value_date: valueDate || parsedDate,
          description: descPart,
          reference_no: null,
          normalized_reference: "",
          cheque_no: null,
          debit_amount: debit,
          credit_amount: credit,
          running_balance: runningBalance,
          currency_code: currency,
          source_page: line.pageNum,
          extraction_method: pageMethod,
          confidence_score: Math.round(baseConf * 100) / 100,
          extraction_status: "EXTRACTED",
          validation_status: "VALID",
          validation_notes: null,
          classification_suggested: null,
          is_duplicate_flag: 0,
          is_reversal_flag: 0,
          is_interbank_transfer: 0,
          _explicitColumnDir: explicitColumnDir,
        };
        continue;
      }
    }

    // Continuation row for multi-line description (across lines or pages)
    if (currentTxn && text.length > 1 && !/^\d[\d,.\s]+$/.test(text)) {
      currentTxn.description = `${currentTxn.description} ${text}`.trim();
    }
  }

  finalizeCurrent();

  // Flag duplicate transactions within the same statement
  const fpCounts = new Map();
  for (const t of transactions) {
    fpCounts.set(t.row_fingerprint, (fpCounts.get(t.row_fingerprint) || 0) + 1);
  }
  for (const t of transactions) {
    if ((fpCounts.get(t.row_fingerprint) || 0) > 1) {
      t.is_duplicate_flag = 1;
    }
  }

  // Compute statement balance validation
  const totalDebits = Math.round(transactions.reduce((s, t) => s + Number(t.debit_amount || 0), 0) * 100) / 100;
  const totalCredits = Math.round(transactions.reduce((s, t) => s + Number(t.credit_amount || 0), 0) * 100) / 100;

  let openingBalance = headerMeta.openingBalance;
  let closingBalance = headerMeta.closingBalance;
  if (closingBalance === null && transactions.length > 0 && transactions[transactions.length - 1].running_balance !== null) {
    closingBalance = transactions[transactions.length - 1].running_balance;
  }
  if (openingBalance === null && transactions.length > 0 && transactions[0].running_balance !== null) {
    openingBalance =
      Math.round(
        (transactions[0].running_balance - transactions[0].credit_amount + transactions[0].debit_amount) * 100,
      ) / 100;
  }

  const calculatedClosingBalance =
    openingBalance !== null
      ? Math.round((openingBalance + totalCredits - totalDebits) * 100) / 100
      : null;
  const balanceDifference =
    calculatedClosingBalance !== null && closingBalance !== null
      ? Math.round((closingBalance - calculatedClosingBalance) * 100) / 100
      : null;
  const balanceValid = balanceDifference !== null ? Math.abs(balanceDifference) <= 0.02 : false;

  const txnDates = transactions.map((t) => t.txn_date).filter(Boolean).sort();
  const startDate = headerMeta.startDate || txnDates[0] || null;
  const endDate = headerMeta.endDate || txnDates[txnDates.length - 1] || null;

  const flaggedCount = transactions.filter(
    (t) => t.extraction_status === "NEEDS_REVIEW" || t.validation_status !== "VALID",
  ).length;
  const avgConfidence =
    transactions.length > 0
      ? Math.round(
          (transactions.reduce((s, t) => s + Number(t.confidence_score || 0), 0) / transactions.length) * 100,
        ) / 100
      : 0;

  return {
    currency,
    startDate,
    endDate,
    openingBalance,
    closingBalance,
    calculatedClosingBalance,
    balanceDifference,
    balanceValid,
    totalDebits,
    totalCredits,
    flaggedCount,
    avgConfidence,
    transactions,
  };
}

/**
 * Render scanned PDF pages to PNG buffers using Puppeteer (already installed in server)
 * and run local OCR:
 * - Fast-path: Native C++ Tesseract CLI if installed on the server (5x-10x faster)
 * - Default: Parallel Tesseract.js worker pool (createScheduler) using local offline tessdata
 * - Reports live page-by-page progress via onPageDone(doneCount, totalCount, pageNum)
 */
async function ocrScannedPages(filePath, scannedPageNums, options = {}) {
  const { ocrLanguage = DEFAULT_OCR_LANGUAGE, onPageDone = null, password = "" } = options;
  const results = {}; // pageNum -> { lines: [], confidence: number, engine: string }
  if (!scannedPageNums.length) return results;

  const lang = String(ocrLanguage || DEFAULT_OCR_LANGUAGE).trim() || "eng";
  const useNative = await hasNativeTesseract();

  let browser = null;
  let scheduler = null;
  const workers = [];

  try {
    const [{ default: puppeteer }, tesseractMod] = await Promise.all([
      import("puppeteer"),
      useNative ? Promise.resolve(null) : import("tesseract.js"),
    ]);

    const pdfBase64 = fs.readFileSync(filePath).toString("base64");
    const pdfjsPath = path.resolve(
      process.cwd(),
      "node_modules",
      "pdfjs-dist",
      "legacy",
      "build",
      "pdf.min.mjs",
    );
    const pdfjsWorkerPath = path.resolve(
      process.cwd(),
      "node_modules",
      "pdfjs-dist",
      "legacy",
      "build",
      "pdf.worker.min.mjs",
    );

    browser = await puppeteer.launch({
      headless: "new",
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 2200, deviceScaleFactor: 2 });

    await page.setContent(`
      <!doctype html>
      <html><body style="margin:0;background:#fff;">
        <canvas id="c"></canvas>
      </body></html>
    `);

    // Initialize parallel Tesseract.js worker pool with local offline tessdata if not using native CLI
    if (!useNative && tesseractMod) {
      const { createWorker, createScheduler } = tesseractMod;
      const poolSize = Math.min(OCR_WORKER_COUNT, scannedPageNums.length);
      scheduler = createScheduler();

      // Check if local offline traineddata exists for every requested language token (e.g. "eng" or "eng+fra")
      const langTokens = lang.split("+").map((t) => t.trim()).filter(Boolean);
      const hasAllLocal =
        langTokens.length > 0 &&
        langTokens.every(
          (tok) =>
            fs.existsSync(path.join(LOCAL_TESSDATA_DIR, `${tok}.traineddata.gz`)) ||
            fs.existsSync(path.join(LOCAL_TESSDATA_DIR, `${tok}.traineddata`)),
        );

      const workerOpts = hasAllLocal
        ? { langPath: LOCAL_TESSDATA_DIR, cachePath: LOCAL_TESSDATA_DIR, gzip: true }
        : { cachePath: LOCAL_TESSDATA_DIR };

      for (let i = 0; i < poolSize; i++) {
        const w = await createWorker(lang, 1, workerOpts);
        workers.push(w);
        scheduler.addWorker(w);
      }
    }

    // Step 1: Render scanned pages to PNG buffers in headless browser (sequential per canvas)
    // and dispatch each PNG immediately into the parallel OCR pool so rendering & OCR overlap!
    let completedCount = 0;
    const ocrJobs = [];

    for (const pageNum of scannedPageNums) {
      let pngBuf = null;
      try {
        const dataUrl = await page.evaluate(
          async (b64, pNum, libPath, workerPath, pwd) => {
            try {
              const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
              const pdfjs = await import(/* webpackIgnore: true */ "file:///" + libPath.replace(/\\/g, "/"));
              pdfjs.GlobalWorkerOptions.workerSrc = "file:///" + workerPath.replace(/\\/g, "/");
              const doc = await pdfjs.getDocument({ data: bytes, password: pwd || undefined }).promise;
              const pdfPage = await doc.getPage(pNum);
              const viewport = pdfPage.getViewport({ scale: 2.0 });
              const canvas = document.getElementById("c");
              canvas.width = viewport.width;
              canvas.height = viewport.height;
              const ctx = canvas.getContext("2d");
              await pdfPage.render({ canvasContext: ctx, viewport }).promise;
              return canvas.toDataURL("image/png");
            } catch {
              return null;
            }
          },
          pdfBase64,
          pageNum,
          pdfjsPath,
          pdfjsWorkerPath,
          password || "",
        );
        if (dataUrl) {
          pngBuf = Buffer.from(dataUrl.split(",")[1], "base64");
        }
      } catch (renderErr) {
        console.warn(`[BankStatementOCR] Page ${pageNum} render failed:`, renderErr?.message || renderErr);
      }

      const job = (async () => {
        try {
          if (!pngBuf) {
            results[pageNum] = { lines: [], confidence: 0, engine: useNative ? "native-tesseract" : "tesseract.js" };
          } else if (useNative) {
            const rawText = await runNativeTesseractOnBuffer(pngBuf, lang);
            const ocrLines = rawText
              .split(/\r?\n/)
              .map((t) => t.replace(/\s+/g, " ").trim())
              .filter(Boolean)
              .map((text, idx) => ({ pageNum, y: 10000 - idx * 20, cells: [], text }));
            results[pageNum] = { lines: ocrLines, confidence: ocrLines.length ? 85 : 0, engine: "native-tesseract" };
          } else if (scheduler) {
            const ocrRes = await scheduler.addJob("recognize", pngBuf);
            const rawText = String(ocrRes?.data?.text || "");
            const conf = Number(ocrRes?.data?.confidence || 70);
            const ocrLines = rawText
              .split(/\r?\n/)
              .map((t) => t.replace(/\s+/g, " ").trim())
              .filter(Boolean)
              .map((text, idx) => ({ pageNum, y: 10000 - idx * 20, cells: [], text }));
            results[pageNum] = { lines: ocrLines, confidence: conf, engine: "tesseract.js" };
          }
        } catch (err) {
          console.warn(`[BankStatementOCR] Page ${pageNum} OCR failed:`, err?.message || err);
          results[pageNum] = { lines: [], confidence: 0, engine: useNative ? "native-tesseract" : "tesseract.js" };
        } finally {
          completedCount++;
          if (onPageDone) {
            await onPageDone(completedCount, scannedPageNums.length, pageNum).catch(() => {});
          }
        }
      })();

      ocrJobs.push(job);
    }

    await Promise.all(ocrJobs);
  } catch (err) {
    console.warn("[BankStatementOCR] Local OCR initialization warning:", err?.message || err);
  } finally {
    if (scheduler) {
      await scheduler.terminate().catch(() => {});
    } else {
      for (const w of workers) {
        await w.terminate().catch(() => {});
      }
    }
    if (browser) await browser.close().catch(() => {});
  }
  return results;
}

/**
 * Full PDF Bank Statement Extraction Pipeline:
 * 1. Validates PDF (magic bytes, size, password/corruption).
 * 2. Extracts selectable text page-by-page using Mozilla pdfjs-dist.
 * 3. Detects scanned pages (< 30 non-whitespace chars) and runs local Tesseract.js OCR ONLY on them.
 * 4. Standardizes transactions, validates balances, flags low-confidence/duplicate/reversal items.
 */
export async function extractBankStatementPdf(filePath, options = {}) {
  const {
    formatProfile = null,
    currencyFallback = "GHS",
    password = "",
    ocrLanguage = null,
    onProgress = null,
  } = options;

  const resolvedOcrLang =
    String(ocrLanguage || formatProfile?.ocr_language || DEFAULT_OCR_LANGUAGE).trim() || "eng";

  validatePdfFile(filePath);
  if (onProgress) await onProgress(10, "Validating PDF document");

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const data = new Uint8Array(fs.readFileSync(filePath));

  let pdfDoc;
  try {
    pdfDoc = await pdfjs.getDocument({
      data,
      password: password || undefined,
      useSystemFonts: true,
      disableFontFace: true,
    }).promise;
  } catch (err) {
    const name = String(err?.name || "");
    const msg = String(err?.message || "");
    const isPasswordErr = name === "PasswordException" || /password/i.test(msg);

    // Some bank PDFs have owner-only print/copy restrictions with an empty user password
    if (isPasswordErr && !password) {
      try {
        pdfDoc = await pdfjs.getDocument({
          data: new Uint8Array(fs.readFileSync(filePath)),
          password: "",
          useSystemFonts: true,
          disableFontFace: true,
        }).promise;
      } catch (emptyPwdErr) {
        const e = new Error("PDF is password-protected. Please provide the PDF password to process it.");
        e.code = "PDF_PASSWORD_REQUIRED";
        throw e;
      }
    } else if (isPasswordErr) {
      const e = new Error(
        err?.code === 2 || /incorrect/i.test(msg)
          ? "Incorrect PDF password. Please check the password and try again."
          : "PDF is password-protected. Please provide the PDF password to process it.",
      );
      e.code = err?.code === 2 || /incorrect/i.test(msg) ? "PDF_INCORRECT_PASSWORD" : "PDF_PASSWORD_REQUIRED";
      throw e;
    } else {
      const e = new Error(`Corrupted or unreadable PDF document: ${msg}`);
      e.code = "PDF_CORRUPTED";
      throw e;
    }
  }

  const pageCount = Number(pdfDoc.numPages || 0);
  if (pageCount <= 0) {
    throw new Error("PDF contains zero pages");
  }
  if (pageCount > MAX_PDF_PAGES) {
    throw new Error(`PDF has ${pageCount} pages, exceeding the limit of ${MAX_PDF_PAGES} pages`);
  }

  if (onProgress) await onProgress(25, `Inspecting ${pageCount} PDF page(s)`);

  const allLinesByPage = {};
  const pageMethods = {};
  const pageConfidences = {};
  const scannedPages = [];
  let textPagesCount = 0;

  for (let p = 1; p <= pageCount; p++) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    const lines = groupPdfItemsIntoLines(content.items || [], p);
    const charCount = lines.reduce((sum, l) => sum + l.text.replace(/\s+/g, "").length, 0);

    if (charCount >= 30) {
      allLinesByPage[p] = lines;
      pageMethods[p] = "TEXT";
      pageConfidences[p] = 98;
      textPagesCount++;
    } else {
      scannedPages.push(p);
      allLinesByPage[p] = [];
      pageMethods[p] = "OCR";
      pageConfidences[p] = 75;
    }
  }

  let ocrEngineUsed = null;
  if (scannedPages.length > 0) {
    if (onProgress) {
      await onProgress(35, `Running local OCR (${resolvedOcrLang}) on ${scannedPages.length} scanned page(s)`);
    }
    const ocrResults = await ocrScannedPages(filePath, scannedPages, {
      ocrLanguage: resolvedOcrLang,
      password,
      onPageDone: async (done, total, pNum) => {
        if (onProgress) {
          const pct = Math.min(79, Math.round(35 + (done / total) * 44));
          await onProgress(pct, `OCR completed page ${done} of ${total} (PDF page #${pNum})`);
        }
      },
    });
    for (const p of scannedPages) {
      allLinesByPage[p] = ocrResults[p]?.lines || [];
      pageConfidences[p] = ocrResults[p]?.confidence || 65;
      if (ocrResults[p]?.engine) ocrEngineUsed = ocrResults[p].engine;
    }
  }

  if (onProgress) await onProgress(80, "Standardising & validating extracted transactions");

  const mergedLines = [];
  for (let p = 1; p <= pageCount; p++) {
    mergedLines.push(...(allLinesByPage[p] || []));
  }

  const extractionMethod =
    textPagesCount > 0 && scannedPages.length > 0
      ? "MIXED"
      : scannedPages.length > 0
        ? "OCR"
        : "TEXT";

  const parsed = parseLinesToTransactions(mergedLines, {
    formatProfile,
    currencyFallback,
    pageMethods,
    pageConfidences,
  });

  if (onProgress) await onProgress(100, "Extraction complete");

  return {
    pageCount,
    textPagesCount,
    scannedPagesCount: scannedPages.length,
    scannedPages,
    extractionMethod,
    ocrEngine: ocrEngineUsed,
    ocrLanguage: scannedPages.length > 0 ? resolvedOcrLang : null,
    ...parsed,
  };
}
