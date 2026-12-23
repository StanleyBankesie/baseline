/**
 * @fileoverview Centralized Tamper-Evident Audit Logging Service.
 * Handles schema initialization, sensitive field redaction, before/after diffing,
 * SHA-256 hash chaining, persistence, querying, and chain integrity verification.
 */

import crypto from "crypto";
import { query, pool } from "../db/pool.js";

let tableEnsured = false;

export async function ensureAuditLogTable() {
  if (tableEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS adm_audit_logs (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      company_id BIGINT UNSIGNED NULL,
      branch_id BIGINT UNSIGNED NULL,
      user_id BIGINT UNSIGNED NULL,
      username VARCHAR(120) NULL,
      module_name VARCHAR(80) NOT NULL,
      entity_type VARCHAR(100) NULL,
      entity_id VARCHAR(100) NULL,
      ref_no VARCHAR(120) NULL,
      action VARCHAR(50) NOT NULL,
      http_method VARCHAR(10) NULL,
      url_path VARCHAR(255) NULL,
      status_code INT NULL,
      is_success TINYINT(1) NOT NULL DEFAULT 1,
      summary VARCHAR(500) NULL,
      old_values JSON NULL,
      new_values JSON NULL,
      changed_fields JSON NULL,
      ip_address VARCHAR(100) NULL,
      user_agent VARCHAR(255) NULL,
      duration_ms INT UNSIGNED NULL,
      prev_hash CHAR(64) NULL,
      entry_hash CHAR(64) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      INDEX idx_audit_company_created (company_id, created_at),
      INDEX idx_audit_module_action (company_id, module_name, action),
      INDEX idx_audit_entity (company_id, entity_type, entity_id),
      INDEX idx_audit_user (company_id, user_id, created_at),
      INDEX idx_audit_ref (company_id, ref_no)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  tableEnsured = true;
}

const SENSITIVE_KEY_RE =
  /password|passwd|pwd|secret|token|api[_-]?key|authorization|jwt|pin|otp|cvv|card[_-]?number|private[_-]?key|refresh/i;

const MAX_JSON_BYTES = 60000;

/**
 * Recursively redact sensitive keys and truncate overly large payloads.
 */
export function sanitizePayload(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 5) return "[TRUNCATED]";
  if (typeof value === "string") {
    if (value.length > 2000) return value.slice(0, 2000) + "...[TRUNCATED]";
    return value;
  }
  if (typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value)) return `[BUFFER ${value.length}B]`;
  if (Array.isArray(value)) {
    return value.slice(0, 100).map((v) => sanitizePayload(v, depth + 1));
  }
  const out = {};
  const keys = Object.keys(value);
  for (let i = 0; i < Math.min(keys.length, 150); i++) {
    const k = keys[i];
    if (SENSITIVE_KEY_RE.test(k)) {
      out[k] = "[REDACTED]";
    } else {
      out[k] = sanitizePayload(value[k], depth + 1);
    }
  }
  return out;
}

function safeJsonStringify(obj) {
  if (obj === null || obj === undefined) return null;
  try {
    const str = JSON.stringify(obj);
    if (str.length > MAX_JSON_BYTES) {
      return JSON.stringify({ _truncated: true, preview: str.slice(0, 4000) });
    }
    return str;
  } catch {
    return null;
  }
}

function normalizeComparable(v) {
  if (v === undefined || v === null || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 19);
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const trimmed = v.trim();
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(trimmed)) {
      return trimmed.slice(0, 19);
    }
    if (trimmed !== "" && !Number.isNaN(Number(trimmed)) && trimmed.length < 18) {
      return Number(trimmed);
    }
    return trimmed;
  }
  return v;
}

/**
 * Compute field-by-field diff between oldRow and newValues.
 */
export function computeChangedFields(oldObj, newObj) {
  if (!oldObj || typeof oldObj !== "object" || !newObj || typeof newObj !== "object") {
    return null;
  }
  const ignored = new Set([
    "updated_at",
    "created_at",
    "updated_by",
    "created_by",
    "password_hash",
    "password",
  ]);
  const diffs = {};
  let count = 0;
  for (const key of Object.keys(newObj)) {
    if (ignored.has(key) || SENSITIVE_KEY_RE.test(key)) continue;
    if (!(key in oldObj)) continue;
    const beforeVal = oldObj[key];
    const afterVal = newObj[key];
    if (typeof afterVal === "object" && afterVal !== null) continue;
    const normBefore = normalizeComparable(beforeVal);
    const normAfter = normalizeComparable(afterVal);
    if (normBefore !== normAfter) {
      diffs[key] = {
        from: beforeVal === undefined ? null : beforeVal,
        to: afterVal === undefined ? null : afterVal,
      };
      count++;
    }
  }
  return count > 0 ? diffs : null;
}

export function computeEntryHash(prevHash, record) {
  const payload = JSON.stringify({
    prev_hash: prevHash || "GENESIS",
    company_id: record.company_id ?? null,
    user_id: record.user_id ?? null,
    module_name: record.module_name || "",
    entity_type: record.entity_type || null,
    entity_id: record.entity_id || null,
    action: record.action || "",
    url_path: record.url_path || null,
    status_code: record.status_code ?? null,
    old_values: record.old_values_str || null,
    new_values: record.new_values_str || null,
    changed_fields: record.changed_fields_str || null,
  });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

/**
 * Persist an audit log entry with SHA-256 hash chaining.
 * Designed to be fail-safe (never throws to callers).
 */
export async function recordAuditLog(entry) {
  try {
    await ensureAuditLogTable();

    const companyId = entry.company_id ? Number(entry.company_id) : null;
    const branchId = entry.branch_id ? Number(entry.branch_id) : null;
    const userId = entry.user_id ? Number(entry.user_id) : null;

    const sanitizedOld = entry.old_values ? sanitizePayload(entry.old_values) : null;
    const sanitizedNew = entry.new_values ? sanitizePayload(entry.new_values) : null;
    const diffs =
      entry.changed_fields ||
      (sanitizedOld && sanitizedNew
        ? computeChangedFields(sanitizedOld, sanitizedNew)
        : null);

    const oldStr = safeJsonStringify(sanitizedOld);
    const newStr = safeJsonStringify(sanitizedNew);
    const diffStr = safeJsonStringify(diffs);

    // Fetch previous hash for tamper-evident chain
    let prevHash = "GENESIS";
    const prevRows = await query(
      companyId
        ? `SELECT entry_hash FROM adm_audit_logs WHERE company_id = :companyId ORDER BY id DESC LIMIT 1`
        : `SELECT entry_hash FROM adm_audit_logs WHERE company_id IS NULL ORDER BY id DESC LIMIT 1`,
      companyId ? { companyId } : {},
    );
    if (prevRows?.[0]?.entry_hash) {
      prevHash = prevRows[0].entry_hash;
    }

    const entryHash = computeEntryHash(prevHash, {
      company_id: companyId,
      user_id: userId,
      module_name: entry.module_name || "System",
      entity_type: entry.entity_type || null,
      entity_id: entry.entity_id != null ? String(entry.entity_id) : null,
      action: entry.action || "UNKNOWN",
      url_path: entry.url_path || null,
      status_code: entry.status_code ?? null,
      old_values_str: oldStr,
      new_values_str: newStr,
      changed_fields_str: diffStr,
    });

    await query(
      `INSERT INTO adm_audit_logs (
        company_id, branch_id, user_id, username, module_name,
        entity_type, entity_id, ref_no, action, http_method,
        url_path, status_code, is_success, summary,
        old_values, new_values, changed_fields,
        ip_address, user_agent, duration_ms, prev_hash, entry_hash
      ) VALUES (
        :companyId, :branchId, :userId, :username, :moduleName,
        :entityType, :entityId, :refNo, :action, :httpMethod,
        :urlPath, :statusCode, :isSuccess, :summary,
        :oldValues, :newValues, :changedFields,
        :ipAddress, :userAgent, :durationMs, :prevHash, :entryHash
      )`,
      {
        companyId,
        branchId,
        userId,
        username: entry.username ? String(entry.username).slice(0, 120) : null,
        moduleName: String(entry.module_name || "System").slice(0, 80),
        entityType: entry.entity_type ? String(entry.entity_type).slice(0, 100) : null,
        entityId: entry.entity_id != null ? String(entry.entity_id).slice(0, 100) : null,
        refNo: entry.ref_no ? String(entry.ref_no).slice(0, 120) : null,
        action: String(entry.action || "ACTION").slice(0, 50),
        httpMethod: entry.http_method ? String(entry.http_method).slice(0, 10) : null,
        urlPath: entry.url_path ? String(entry.url_path).slice(0, 255) : null,
        statusCode: entry.status_code != null ? Number(entry.status_code) : null,
        isSuccess: entry.is_success === false ? 0 : 1,
        summary: entry.summary ? String(entry.summary).slice(0, 500) : null,
        oldValues: oldStr,
        newValues: newStr,
        changedFields: diffStr,
        ipAddress: entry.ip_address ? String(entry.ip_address).slice(0, 100) : null,
        userAgent: entry.user_agent ? String(entry.user_agent).slice(0, 255) : null,
        durationMs: entry.duration_ms != null ? Math.max(0, Math.trunc(Number(entry.duration_ms))) : null,
        prevHash,
        entryHash,
      },
    );
  } catch (err) {
    if (String(process.env.DEBUG_AUDIT || "") === "1") {
      console.error("[AUDIT-LOG] Failed to record audit entry:", err?.message || err);
    }
  }
}

/**
 * Verify hash-chain integrity for a company's recent audit log entries.
 */
export async function verifyAuditChain(companyId, limit = 500) {
  await ensureAuditLogTable();
  const rows = await query(
    `SELECT id, company_id, user_id, module_name, entity_type, entity_id,
            action, url_path, status_code, old_values, new_values, changed_fields,
            prev_hash, entry_hash, created_at
       FROM adm_audit_logs
      WHERE (:companyId IS NULL AND company_id IS NULL) OR company_id = :companyId
      ORDER BY id ASC
      LIMIT :limit`,
    { companyId: companyId ? Number(companyId) : null, limit: Number(limit) || 500 },
  );

  let expectedPrev = "GENESIS";
  let brokenAtId = null;
  let checked = 0;

  for (const r of rows || []) {
    checked++;
    if (r.prev_hash !== expectedPrev) {
      brokenAtId = r.id;
      break;
    }
    const oldStr =
      r.old_values == null
        ? null
        : typeof r.old_values === "string"
          ? r.old_values
          : JSON.stringify(r.old_values);
    const newStr =
      r.new_values == null
        ? null
        : typeof r.new_values === "string"
          ? r.new_values
          : JSON.stringify(r.new_values);
    const diffStr =
      r.changed_fields == null
        ? null
        : typeof r.changed_fields === "string"
          ? r.changed_fields
          : JSON.stringify(r.changed_fields);

    const recomputed = computeEntryHash(r.prev_hash, {
      company_id: r.company_id ?? null,
      user_id: r.user_id ?? null,
      module_name: r.module_name || "",
      entity_type: r.entity_type || null,
      entity_id: r.entity_id || null,
      action: r.action || "",
      url_path: r.url_path || null,
      status_code: r.status_code ?? null,
      old_values_str: oldStr,
      new_values_str: newStr,
      changed_fields_str: diffStr,
    });

    if (recomputed !== r.entry_hash) {
      brokenAtId = r.id;
      break;
    }
    expectedPrev = r.entry_hash;
  }

  return {
    valid: brokenAtId === null,
    checkedCount: checked,
    brokenAtId,
  };
}
