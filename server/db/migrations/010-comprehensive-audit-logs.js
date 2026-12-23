/**
 * Migration 010: Comprehensive Tamper-Evident Audit Logs (`adm_audit_logs`)
 *
 * Creates the centralized, append-only audit log table for tracking all
 * create/update/delete/workflow/auth events across every ERP module with
 * before/after JSON snapshots, field-level diffs, and SHA-256 hash chaining.
 */

import { pool } from "../pool.js";

export async function up() {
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
}

// Allow running directly via `node server/db/migrations/010-comprehensive-audit-logs.js`
const isMain =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"));

if (isMain) {
  up()
    .then(() => {
      console.log("Migration 010 (adm_audit_logs) completed successfully.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Migration 010 failed:", err);
      process.exit(1);
    });
}
