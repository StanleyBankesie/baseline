/**
 * @file 011-bank-reconciliation-enhancement.js
 * Non-destructive schema migration enhancing OmniSuite ERP's existing Bank Reconciliation module.
 * - Extends fin_bank_reconciliations with opening balance, workflow/approval/locking & continuity columns
 * - Creates statement format profiles, statement uploads (versioned), extracted statement transactions,
 *   many-to-many reconciliation allocations, exceptions, adjustments (JV link), and reconciliation audit logs.
 */

async function ensureColumn(db, table, column, definitionSql) {
  const rows = await db.query(
    `SELECT COLUMN_NAME
       FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = :table
        AND COLUMN_NAME = :column`,
    { table, column },
  );
  if (!rows || rows.length === 0) {
    await db.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definitionSql}`);
  }
}

export async function up(db) {
  // 1. Non-destructively extend existing fin_bank_reconciliations
  await ensureColumn(db, "fin_bank_reconciliations", "statement_opening_balance", "DECIMAL(18,2) NULL DEFAULT NULL AFTER statement_ending_balance");
  await ensureColumn(db, "fin_bank_reconciliations", "currency_code", "VARCHAR(10) NULL DEFAULT 'GHS' AFTER statement_opening_balance");
  await ensureColumn(db, "fin_bank_reconciliations", "workflow_status", "VARCHAR(40) NOT NULL DEFAULT 'NOT_STARTED' AFTER status");
  await ensureColumn(db, "fin_bank_reconciliations", "date_tolerance_days", "INT NOT NULL DEFAULT 3 AFTER workflow_status");
  await ensureColumn(db, "fin_bank_reconciliations", "is_locked", "TINYINT(1) NOT NULL DEFAULT 0 AFTER date_tolerance_days");
  await ensureColumn(db, "fin_bank_reconciliations", "submitted_by", "BIGINT UNSIGNED NULL AFTER is_locked");
  await ensureColumn(db, "fin_bank_reconciliations", "submitted_at", "DATETIME NULL AFTER submitted_by");
  await ensureColumn(db, "fin_bank_reconciliations", "approved_by", "BIGINT UNSIGNED NULL AFTER submitted_at");
  await ensureColumn(db, "fin_bank_reconciliations", "approved_at", "DATETIME NULL AFTER approved_by");
  await ensureColumn(db, "fin_bank_reconciliations", "rejected_by", "BIGINT UNSIGNED NULL AFTER approved_at");
  await ensureColumn(db, "fin_bank_reconciliations", "rejected_at", "DATETIME NULL AFTER rejected_by");
  await ensureColumn(db, "fin_bank_reconciliations", "approval_notes", "TEXT NULL AFTER rejected_at");
  await ensureColumn(db, "fin_bank_reconciliations", "reopened_by", "BIGINT UNSIGNED NULL AFTER approval_notes");
  await ensureColumn(db, "fin_bank_reconciliations", "reopened_at", "DATETIME NULL AFTER reopened_by");
  await ensureColumn(db, "fin_bank_reconciliations", "reopen_reason", "TEXT NULL AFTER reopened_at");
  await ensureColumn(db, "fin_bank_reconciliations", "previous_reconciliation_id", "BIGINT UNSIGNED NULL AFTER reopen_reason");
  await ensureColumn(db, "fin_bank_reconciliations", "continuity_warning", "TEXT NULL AFTER previous_reconciliation_id");
  await ensureColumn(db, "fin_bank_reconciliations", "exception_override_reason", "TEXT NULL AFTER continuity_warning");
  await ensureColumn(db, "fin_bank_reconciliations", "updated_at", "DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP");

  // 2. Bank Statement Format Profiles
  await db.query(`
    CREATE TABLE IF NOT EXISTS fin_bank_statement_formats (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      company_id BIGINT UNSIGNED NOT NULL,
      bank_name VARCHAR(150) NOT NULL,
      format_code VARCHAR(60) NOT NULL,
      description VARCHAR(255) NULL,
      date_format VARCHAR(40) NOT NULL DEFAULT 'DD/MM/YYYY',
      amount_mode ENUM('SEPARATE_DEBIT_CREDIT','SIGNED_SINGLE') NOT NULL DEFAULT 'SEPARATE_DEBIT_CREDIT',
      decimal_separator VARCHAR(5) NOT NULL DEFAULT '.',
      thousands_separator VARCHAR(5) NOT NULL DEFAULT ',',
      currency_default VARCHAR(10) NOT NULL DEFAULT 'GHS',
      config_json LONGTEXT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_by BIGINT UNSIGNED NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_bs_format_code (company_id, format_code),
      KEY idx_bs_format_company (company_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 3. Bank Statement Uploads (versioned, private secure storage, SHA-256 hash)
  await db.query(`
    CREATE TABLE IF NOT EXISTS fin_bank_statement_uploads (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      company_id BIGINT UNSIGNED NOT NULL,
      branch_id BIGINT UNSIGNED NULL,
      reconciliation_id BIGINT UNSIGNED NOT NULL,
      bank_account_id BIGINT UNSIGNED NOT NULL,
      format_profile_id BIGINT UNSIGNED NULL,
      original_filename VARCHAR(255) NOT NULL,
      stored_filename VARCHAR(255) NOT NULL,
      storage_path VARCHAR(500) NOT NULL,
      mime_type VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
      file_size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
      sha256_hash VARCHAR(64) NOT NULL,
      page_count INT NOT NULL DEFAULT 0,
      extraction_method ENUM('TEXT','OCR','MIXED','UNKNOWN') NOT NULL DEFAULT 'UNKNOWN',
      processing_status ENUM('UPLOADED','PROCESSING','PROCESSING_FAILED','EXTRACTION_REVIEW','EXTRACTION_COMPLETED','READY_FOR_MATCHING') NOT NULL DEFAULT 'UPLOADED',
      processing_progress TINYINT UNSIGNED NOT NULL DEFAULT 0,
      processing_error TEXT NULL,
      statement_start_date DATE NULL,
      statement_end_date DATE NULL,
      extracted_opening_balance DECIMAL(18,2) NULL,
      extracted_closing_balance DECIMAL(18,2) NULL,
      calculated_closing_balance DECIMAL(18,2) NULL,
      balance_difference DECIMAL(18,2) NULL,
      balance_valid TINYINT(1) NOT NULL DEFAULT 0,
      currency_code VARCHAR(10) NULL DEFAULT 'GHS',
      total_extracted_txns INT NOT NULL DEFAULT 0,
      flagged_txns_count INT NOT NULL DEFAULT 0,
      avg_confidence DECIMAL(5,2) NOT NULL DEFAULT 0.00,
      version_no INT NOT NULL DEFAULT 1,
      is_active_version TINYINT(1) NOT NULL DEFAULT 1,
      replaces_upload_id BIGINT UNSIGNED NULL,
      replacement_reason TEXT NULL,
      extraction_summary_json LONGTEXT NULL,
      uploaded_by BIGINT UNSIGNED NULL,
      uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      processed_at DATETIME NULL,
      PRIMARY KEY (id),
      KEY idx_bsu_company (company_id),
      KEY idx_bsu_recon (reconciliation_id),
      KEY idx_bsu_bank (bank_account_id),
      KEY idx_bsu_hash (company_id, bank_account_id, sha256_hash),
      CONSTRAINT fk_bsu_recon FOREIGN KEY (reconciliation_id) REFERENCES fin_bank_reconciliations(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 4. Standardized Bank Statement Transactions
  await db.query(`
    CREATE TABLE IF NOT EXISTS fin_bank_statement_transactions (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      company_id BIGINT UNSIGNED NOT NULL,
      branch_id BIGINT UNSIGNED NULL,
      reconciliation_id BIGINT UNSIGNED NOT NULL,
      statement_upload_id BIGINT UNSIGNED NOT NULL,
      bank_account_id BIGINT UNSIGNED NOT NULL,
      line_seq INT NOT NULL DEFAULT 1,
      txn_date DATE NULL,
      value_date DATE NULL,
      description TEXT NULL,
      reference_no VARCHAR(120) NULL,
      normalized_reference VARCHAR(120) NULL,
      cheque_no VARCHAR(60) NULL,
      debit_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
      credit_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
      running_balance DECIMAL(18,2) NULL,
      currency_code VARCHAR(10) NOT NULL DEFAULT 'GHS',
      source_page INT NOT NULL DEFAULT 1,
      extraction_method ENUM('TEXT','OCR') NOT NULL DEFAULT 'TEXT',
      confidence_score DECIMAL(5,2) NOT NULL DEFAULT 100.00,
      extraction_status ENUM('EXTRACTED','NEEDS_REVIEW','CORRECTED','VERIFIED') NOT NULL DEFAULT 'EXTRACTED',
      validation_status ENUM('VALID','WARNING','INVALID') NOT NULL DEFAULT 'VALID',
      validation_notes TEXT NULL,
      original_extracted_json LONGTEXT NULL,
      corrected_by BIGINT UNSIGNED NULL,
      corrected_at DATETIME NULL,
      classification_category VARCHAR(60) NULL,
      classification_suggested VARCHAR(60) NULL,
      matching_status ENUM('UNMATCHED','SUGGESTED','PARTIALLY_MATCHED','MATCHED','INVESTIGATING','ADJUSTED','EXCLUDED') NOT NULL DEFAULT 'UNMATCHED',
      allocated_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
      is_duplicate_flag TINYINT(1) NOT NULL DEFAULT 0,
      is_reversal_flag TINYINT(1) NOT NULL DEFAULT 0,
      is_interbank_transfer TINYINT(1) NOT NULL DEFAULT 0,
      related_statement_txn_id BIGINT UNSIGNED NULL,
      row_fingerprint VARCHAR(64) NULL,
      notes TEXT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_bst_recon (reconciliation_id),
      KEY idx_bst_upload (statement_upload_id),
      KEY idx_bst_bank_date (bank_account_id, txn_date),
      KEY idx_bst_status (reconciliation_id, matching_status),
      KEY idx_bst_ref (normalized_reference),
      KEY idx_bst_cheque (cheque_no),
      CONSTRAINT fk_bst_recon FOREIGN KEY (reconciliation_id) REFERENCES fin_bank_reconciliations(id) ON DELETE CASCADE,
      CONSTRAINT fk_bst_upload FOREIGN KEY (statement_upload_id) REFERENCES fin_bank_statement_uploads(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 5. Reconciliation Allocations (1-to-1, 1-to-many, many-to-1, partial matching, carry-forward)
  await db.query(`
    CREATE TABLE IF NOT EXISTS fin_bank_reconciliation_allocations (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      company_id BIGINT UNSIGNED NOT NULL,
      branch_id BIGINT UNSIGNED NULL,
      reconciliation_id BIGINT UNSIGNED NOT NULL,
      statement_txn_id BIGINT UNSIGNED NOT NULL,
      voucher_id BIGINT UNSIGNED NOT NULL,
      voucher_line_id BIGINT UNSIGNED NULL,
      allocated_amount DECIMAL(18,2) NOT NULL,
      currency_code VARCHAR(10) NOT NULL DEFAULT 'GHS',
      allocation_date DATE NOT NULL,
      match_method ENUM('AUTO_EXACT','AUTO_RULE','SUGGESTED_ACCEPTED','MANUAL','PARTIAL','INTERBANK') NOT NULL DEFAULT 'MANUAL',
      confidence_level ENUM('HIGH','MEDIUM','LOW','MANUAL') NOT NULL DEFAULT 'MANUAL',
      confidence_score DECIMAL(5,2) NOT NULL DEFAULT 100.00,
      evidence_json LONGTEXT NULL,
      status ENUM('SUGGESTED','ACTIVE','REMOVED') NOT NULL DEFAULT 'ACTIVE',
      created_by BIGINT UNSIGNED NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      removed_by BIGINT UNSIGNED NULL,
      removed_at DATETIME NULL,
      removal_reason TEXT NULL,
      PRIMARY KEY (id),
      KEY idx_bra_recon (reconciliation_id),
      KEY idx_bra_stmt_txn (statement_txn_id, status),
      KEY idx_bra_voucher (voucher_id, status),
      KEY idx_bra_vline (voucher_line_id, status),
      CONSTRAINT fk_bra_recon FOREIGN KEY (reconciliation_id) REFERENCES fin_bank_reconciliations(id) ON DELETE CASCADE,
      CONSTRAINT fk_bra_stmt_txn FOREIGN KEY (statement_txn_id) REFERENCES fin_bank_statement_transactions(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 6. Reconciliation Exceptions
  await db.query(`
    CREATE TABLE IF NOT EXISTS fin_bank_reconciliation_exceptions (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      company_id BIGINT UNSIGNED NOT NULL,
      branch_id BIGINT UNSIGNED NULL,
      reconciliation_id BIGINT UNSIGNED NOT NULL,
      bank_account_id BIGINT UNSIGNED NOT NULL,
      exception_ref VARCHAR(40) NOT NULL,
      statement_txn_id BIGINT UNSIGNED NULL,
      voucher_id BIGINT UNSIGNED NULL,
      category VARCHAR(60) NOT NULL DEFAULT 'UNKNOWN_TRANSACTION',
      amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
      txn_date DATE NULL,
      assigned_to BIGINT UNSIGNED NULL,
      investigation_notes TEXT NULL,
      supporting_evidence TEXT NULL,
      resolution TEXT NULL,
      status ENUM('OPEN','UNDER_INVESTIGATION','RESOLVED','REJECTED') NOT NULL DEFAULT 'OPEN',
      resolved_by BIGINT UNSIGNED NULL,
      resolved_at DATETIME NULL,
      created_by BIGINT UNSIGNED NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_bre_ref (company_id, exception_ref),
      KEY idx_bre_recon (reconciliation_id, status),
      KEY idx_bre_stmt_txn (statement_txn_id),
      CONSTRAINT fk_bre_recon FOREIGN KEY (reconciliation_id) REFERENCES fin_bank_reconciliations(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 7. Reconciliation Adjustments (links statement txn to initiated ERP Journal Voucher; prevents duplicates)
  await db.query(`
    CREATE TABLE IF NOT EXISTS fin_bank_reconciliation_adjustments (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      company_id BIGINT UNSIGNED NOT NULL,
      branch_id BIGINT UNSIGNED NULL,
      reconciliation_id BIGINT UNSIGNED NOT NULL,
      statement_txn_id BIGINT UNSIGNED NOT NULL,
      adjustment_type VARCHAR(60) NOT NULL,
      contra_account_id BIGINT UNSIGNED NOT NULL,
      amount DECIMAL(18,2) NOT NULL,
      direction ENUM('BANK_DEBIT','BANK_CREDIT') NOT NULL,
      narration VARCHAR(255) NOT NULL,
      journal_voucher_id BIGINT UNSIGNED NULL,
      journal_voucher_no VARCHAR(60) NULL,
      status ENUM('INITIATED','PENDING_APPROVAL','POSTED','CANCELLED') NOT NULL DEFAULT 'INITIATED',
      created_by BIGINT UNSIGNED NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_bradj_recon (reconciliation_id),
      KEY idx_bradj_stmt_txn (statement_txn_id, status),
      KEY idx_bradj_jv (journal_voucher_id),
      CONSTRAINT fk_bradj_recon FOREIGN KEY (reconciliation_id) REFERENCES fin_bank_reconciliations(id) ON DELETE CASCADE,
      CONSTRAINT fk_bradj_stmt_txn FOREIGN KEY (statement_txn_id) REFERENCES fin_bank_statement_transactions(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 8. Immutable Reconciliation Audit Log
  await db.query(`
    CREATE TABLE IF NOT EXISTS fin_bank_reconciliation_audit (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      company_id BIGINT UNSIGNED NOT NULL,
      branch_id BIGINT UNSIGNED NULL,
      reconciliation_id BIGINT UNSIGNED NOT NULL,
      action VARCHAR(80) NOT NULL,
      entity_type VARCHAR(60) NOT NULL,
      entity_id BIGINT UNSIGNED NULL,
      before_json LONGTEXT NULL,
      after_json LONGTEXT NULL,
      reason TEXT NULL,
      actor_id BIGINT UNSIGNED NULL,
      actor_name VARCHAR(150) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_braudit_recon (reconciliation_id, created_at),
      KEY idx_braudit_company (company_id, action)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

export async function down(db) {
  await db.query("DROP TABLE IF EXISTS fin_bank_reconciliation_audit");
  await db.query("DROP TABLE IF EXISTS fin_bank_reconciliation_adjustments");
  await db.query("DROP TABLE IF EXISTS fin_bank_reconciliation_exceptions");
  await db.query("DROP TABLE IF EXISTS fin_bank_reconciliation_allocations");
  await db.query("DROP TABLE IF EXISTS fin_bank_statement_transactions");
  await db.query("DROP TABLE IF EXISTS fin_bank_statement_uploads");
  await db.query("DROP TABLE IF EXISTS fin_bank_statement_formats");
}
