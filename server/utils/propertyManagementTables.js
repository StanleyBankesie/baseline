/**
 * @file propertyManagementTables.js
 * @description Idempotent schema extensions and missing PMS tables for OmniSuite Property Management.
 * Reuses existing fm_* tables and extends them safely without destructive migrations.
 */

import { query } from "../db/pool.js";

async function addColumnIfMissing(tableName, columnName, columnDef) {
  const tableRows = await query(
    `SELECT 1 FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1`,
    [tableName]
  );
  if (!tableRows || tableRows.length === 0) return; // table not present in this environment yet
  const rows = await query(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [tableName, columnName]
  );
  if (!rows || rows.length === 0) {
    await query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${columnDef}`);
  }
}

let _pmTablesPromise = null;

export async function ensurePropertyManagementTables() {
  if (_pmTablesPromise) return _pmTablesPromise;
  _pmTablesPromise = (async () => {
    // 1. Extend fm_properties
    await addColumnIfMissing("fm_properties", "ownership_mode", "VARCHAR(30) DEFAULT 'OWNER_MANAGED'");
    await addColumnIfMissing("fm_properties", "portfolio_group", "VARCHAR(100) NULL");
    await addColumnIfMissing("fm_properties", "has_hierarchy", "TINYINT(1) DEFAULT 1");
    await addColumnIfMissing("fm_properties", "acquisition_date", "DATE NULL");
    await addColumnIfMissing("fm_properties", "acquisition_cost", "DECIMAL(16,2) DEFAULT 0");
    await addColumnIfMissing("fm_properties", "book_value", "DECIMAL(16,2) DEFAULT 0");
    await addColumnIfMissing("fm_properties", "market_valuation", "DECIMAL(16,2) DEFAULT 0");
    await addColumnIfMissing("fm_properties", "valuation_date", "DATE NULL");
    await addColumnIfMissing("fm_properties", "insurance_provider", "VARCHAR(150) NULL");
    await addColumnIfMissing("fm_properties", "insurance_policy_no", "VARCHAR(100) NULL");
    await addColumnIfMissing("fm_properties", "insurance_expiry", "DATE NULL");
    await addColumnIfMissing("fm_properties", "is_listed_for_letting", "TINYINT(1) DEFAULT 0");
    await addColumnIfMissing("fm_properties", "disposal_date", "DATE NULL");
    await addColumnIfMissing("fm_properties", "disposal_amount", "DECIMAL(16,2) NULL");

    // 2. Extend fm_spaces
    await addColumnIfMissing("fm_spaces", "block_name", "VARCHAR(100) NULL");
    await addColumnIfMissing("fm_spaces", "floor_number", "VARCHAR(30) NULL");
    await addColumnIfMissing("fm_spaces", "unit_category", "VARCHAR(50) DEFAULT 'OFFICE'");
    await addColumnIfMissing("fm_spaces", "bedrooms", "INT DEFAULT 0");
    await addColumnIfMissing("fm_spaces", "bathrooms", "INT DEFAULT 0");
    await addColumnIfMissing("fm_spaces", "monthly_rent", "DECIMAL(14,2) DEFAULT 0");
    await addColumnIfMissing("fm_spaces", "security_deposit_amount", "DECIMAL(14,2) DEFAULT 0");
    await addColumnIfMissing("fm_spaces", "is_listed", "TINYINT(1) DEFAULT 0");
    await addColumnIfMissing("fm_spaces", "amenities_json", "TEXT NULL");
    await addColumnIfMissing("fm_spaces", "parking_slots", "INT DEFAULT 0");
    // Links a space (e.g. room) to a parent space (e.g. unit) for standalone Floor -> Unit -> Space structures
    await addColumnIfMissing("fm_spaces", "parent_space_id", "INT NULL");

    // 3. Extend fm_tenant_records
    await addColumnIfMissing("fm_tenant_records", "tenant_type", "VARCHAR(30) DEFAULT 'INDIVIDUAL'");
    await addColumnIfMissing("fm_tenant_records", "id_number", "VARCHAR(100) NULL");
    await addColumnIfMissing("fm_tenant_records", "tax_id", "VARCHAR(100) NULL");
    await addColumnIfMissing("fm_tenant_records", "emergency_contact_name", "VARCHAR(150) NULL");
    await addColumnIfMissing("fm_tenant_records", "emergency_contact_phone", "VARCHAR(50) NULL");
    await addColumnIfMissing("fm_tenant_records", "guarantor_name", "VARCHAR(150) NULL");
    await addColumnIfMissing("fm_tenant_records", "guarantor_phone", "VARCHAR(50) NULL");
    await addColumnIfMissing("fm_tenant_records", "guarantor_email", "VARCHAR(150) NULL");
    await addColumnIfMissing("fm_tenant_records", "space_id", "INT NULL");
    await addColumnIfMissing("fm_tenant_records", "lease_ref", "VARCHAR(60) NULL");
    await addColumnIfMissing("fm_tenant_records", "lease_type", "VARCHAR(40) DEFAULT 'COMMERCIAL'");
    await addColumnIfMissing("fm_tenant_records", "billing_frequency", "VARCHAR(30) DEFAULT 'MONTHLY'");
    await addColumnIfMissing("fm_tenant_records", "monthly_rent", "DECIMAL(14,2) DEFAULT 0");
    await addColumnIfMissing("fm_tenant_records", "security_deposit", "DECIMAL(14,2) DEFAULT 0");
    await addColumnIfMissing("fm_tenant_records", "advance_rent_months", "INT DEFAULT 0");
    await addColumnIfMissing("fm_tenant_records", "rent_free_days", "INT DEFAULT 0");
    await addColumnIfMissing("fm_tenant_records", "escalation_pct", "DECIMAL(6,2) DEFAULT 0");
    await addColumnIfMissing("fm_tenant_records", "payment_due_day", "INT DEFAULT 5");
    await addColumnIfMissing("fm_tenant_records", "notice_period_days", "INT DEFAULT 30");
    await addColumnIfMissing("fm_tenant_records", "termination_date", "DATE NULL");
    await addColumnIfMissing("fm_tenant_records", "termination_reason", "TEXT NULL");
    await addColumnIfMissing("fm_tenant_records", "exit_status", "VARCHAR(30) NULL");
    await addColumnIfMissing("fm_tenant_records", "portal_enabled", "TINYINT(1) DEFAULT 0");

    // 4. Extend fm_service_bills
    await addColumnIfMissing("fm_service_bills", "tenant_id", "INT NULL");
    await addColumnIfMissing("fm_service_bills", "owner_id", "INT NULL");
    await addColumnIfMissing("fm_service_bills", "space_id", "INT NULL");
    await addColumnIfMissing("fm_service_bills", "bill_category", "VARCHAR(40) DEFAULT 'SERVICE_CHARGE'");
    await addColumnIfMissing("fm_service_bills", "billing_period", "VARCHAR(20) NULL");
    await addColumnIfMissing("fm_service_bills", "late_fee_amount", "DECIMAL(14,2) DEFAULT 0");
    await addColumnIfMissing("fm_service_bills", "gl_posted", "TINYINT(1) DEFAULT 0");
    await addColumnIfMissing("fm_service_bills", "journal_entry_id", "INT NULL");

    // 4b. Extend fm_property_onboarding with the property owner link & checklist template link
    await addColumnIfMissing("fm_property_onboarding", "owner_id", "INT NULL");
    await addColumnIfMissing("fm_property_onboarding", "checklist_template_id", "INT NULL");

    // 5. Create genuinely missing PMS tables
    await query(`
      CREATE TABLE IF NOT EXISTS pm_property_owners (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        branch_id INT NULL,
        owner_code VARCHAR(50) NULL,
        owner_type ENUM('INDIVIDUAL','CORPORATE') DEFAULT 'INDIVIDUAL',
        owner_name VARCHAR(200) NOT NULL,
        email VARCHAR(150) NULL,
        phone VARCHAR(50) NULL,
        id_or_reg_no VARCHAR(100) NULL,
        tax_id VARCHAR(100) NULL,
        address TEXT NULL,
        bank_name VARCHAR(150) NULL,
        bank_account_no VARCHAR(100) NULL,
        portal_enabled TINYINT(1) DEFAULT 0,
        status ENUM('ACTIVE','INACTIVE') DEFAULT 'ACTIVE',
        notes TEXT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pm_owners_company (company_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS pm_property_ownerships (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        property_id INT NOT NULL,
        owner_id INT NOT NULL,
        ownership_pct DECIMAL(6,2) NOT NULL DEFAULT 100.00,
        management_fee_type ENUM('PERCENTAGE','FIXED') DEFAULT 'PERCENTAGE',
        management_fee_value DECIMAL(12,2) DEFAULT 0,
        agreement_ref VARCHAR(100) NULL,
        start_date DATE NULL,
        end_date DATE NULL,
        is_primary TINYINT(1) DEFAULT 0,
        status ENUM('ACTIVE','ENDED') DEFAULT 'ACTIVE',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pm_own_prop (company_id, property_id),
        INDEX idx_pm_own_owner (company_id, owner_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS pm_property_valuations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        property_id INT NOT NULL,
        valuation_date DATE NOT NULL,
        market_value DECIMAL(16,2) NOT NULL DEFAULT 0,
        book_value DECIMAL(16,2) NULL,
        valuer_name VARCHAR(150) NULL,
        valuation_method VARCHAR(100) NULL,
        notes TEXT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pm_val_prop (company_id, property_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS pm_property_documents (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        entity_type ENUM('PROPERTY','SPACE','TENANT','LEASE','OWNER','INSPECTION') NOT NULL DEFAULT 'PROPERTY',
        entity_id INT NOT NULL,
        category VARCHAR(80) DEFAULT 'GENERAL',
        title VARCHAR(200) NOT NULL,
        file_url TEXT NOT NULL,
        expiry_date DATE NULL,
        uploaded_by VARCHAR(150) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pm_docs_entity (company_id, entity_type, entity_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS pm_letting_applications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        branch_id INT NULL,
        application_no VARCHAR(50) NULL,
        property_id INT NOT NULL,
        space_id INT NULL,
        applicant_type ENUM('INDIVIDUAL','CORPORATE') DEFAULT 'INDIVIDUAL',
        applicant_name VARCHAR(200) NOT NULL,
        applicant_email VARCHAR(150) NULL,
        applicant_phone VARCHAR(50) NULL,
        stage ENUM('ENQUIRY','VIEWING','APPLICATION','SCREENING','OFFER','ACCEPTED','CONVERTED','REJECTED') DEFAULT 'ENQUIRY',
        viewing_date DATETIME NULL,
        desired_move_in DATE NULL,
        offered_rent DECIMAL(14,2) DEFAULT 0,
        screening_status ENUM('PENDING','PASSED','FAILED','WAIVED') DEFAULT 'PENDING',
        screening_notes TEXT NULL,
        guarantor_name VARCHAR(150) NULL,
        guarantor_phone VARCHAR(50) NULL,
        converted_tenant_id INT NULL,
        notes TEXT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pm_let_comp (company_id, property_id, stage)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS pm_security_deposits (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        branch_id INT NULL,
        property_id INT NOT NULL,
        tenant_id INT NOT NULL,
        space_id INT NULL,
        txn_type ENUM('RECEIVED','DEDUCTION','REFUND','TRANSFER') NOT NULL DEFAULT 'RECEIVED',
        amount DECIMAL(14,2) NOT NULL DEFAULT 0,
        reason VARCHAR(255) NULL,
        txn_date DATE NOT NULL,
        reference_no VARCHAR(100) NULL,
        gl_posted TINYINT(1) DEFAULT 0,
        created_by VARCHAR(100) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pm_dep_tenant (company_id, tenant_id),
        INDEX idx_pm_dep_prop (company_id, property_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS pm_lease_amendments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        tenant_id INT NOT NULL,
        property_id INT NOT NULL,
        amendment_type ENUM('RENEWAL','ESCALATION','AMENDMENT','TERMINATION') NOT NULL DEFAULT 'RENEWAL',
        previous_end_date DATE NULL,
        new_end_date DATE NULL,
        previous_rent DECIMAL(14,2) DEFAULT 0,
        new_rent DECIMAL(14,2) DEFAULT 0,
        escalation_pct DECIMAL(6,2) DEFAULT 0,
        notes TEXT NULL,
        created_by VARCHAR(100) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pm_lease_amend (company_id, tenant_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS pm_tenant_communications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        tenant_id INT NOT NULL,
        property_id INT NULL,
        comm_type ENUM('NOTICE','COMPLAINT','DISPUTE','REMINDER','GENERAL') DEFAULT 'GENERAL',
        subject VARCHAR(255) NOT NULL,
        message TEXT NULL,
        status ENUM('OPEN','IN_PROGRESS','RESOLVED','SENT') DEFAULT 'OPEN',
        created_by VARCHAR(100) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pm_comm_tenant (company_id, tenant_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS pm_owner_distributions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        property_id INT NOT NULL,
        owner_id INT NOT NULL,
        period_month VARCHAR(20) NOT NULL,
        gross_income DECIMAL(16,2) DEFAULT 0,
        total_expenses DECIMAL(16,2) DEFAULT 0,
        management_fee DECIMAL(16,2) DEFAULT 0,
        ownership_pct DECIMAL(6,2) DEFAULT 100,
        net_distribution DECIMAL(16,2) DEFAULT 0,
        status ENUM('DRAFT','APPROVED','PAID') DEFAULT 'DRAFT',
        paid_date DATE NULL,
        reference_no VARCHAR(100) NULL,
        notes TEXT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pm_dist_owner (company_id, owner_id, period_month)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS pm_settings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        branch_id INT NULL,
        setting_key VARCHAR(100) NOT NULL,
        setting_value TEXT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_pm_setting (company_id, setting_key)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await addColumnIfMissing("pm_property_owners", "fin_account_id", "INT NULL");
    await addColumnIfMissing("pm_property_owners", "fin_account_code", "VARCHAR(50) NULL");
    await addColumnIfMissing("pm_owner_distributions", "fin_voucher_id", "INT NULL");
    await addColumnIfMissing("pm_owner_distributions", "fin_voucher_no", "VARCHAR(60) NULL");
    await addColumnIfMissing("pm_owner_distributions", "gl_posted", "TINYINT(1) DEFAULT 0");

    // 6. Extend fm_helpdesk_tickets for PM maintenance chargebacks & costs
    await addColumnIfMissing("fm_helpdesk_tickets", "tenant_id", "INT NULL");
    await addColumnIfMissing("fm_helpdesk_tickets", "charge_to", "VARCHAR(30) DEFAULT 'OWNER'");
    await addColumnIfMissing("fm_helpdesk_tickets", "estimated_cost", "DECIMAL(14,2) DEFAULT 0");
    await addColumnIfMissing("fm_helpdesk_tickets", "actual_cost", "DECIMAL(14,2) DEFAULT 0");
    await addColumnIfMissing("fm_helpdesk_tickets", "vendor_name", "VARCHAR(150) NULL");

    // 7. Property & Unit Condition Inspections (Move-In / Move-Out / Routine)
    await query(`
      CREATE TABLE IF NOT EXISTS pm_inspections (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        branch_id INT NULL,
        inspection_no VARCHAR(50) NOT NULL,
        property_id INT NOT NULL,
        space_id INT NULL,
        tenant_id INT NULL,
        inspection_type ENUM('MOVE_IN','MOVE_OUT','ROUTINE','PRE_LEASE','HANDOVER') NOT NULL DEFAULT 'ROUTINE',
        scheduled_date DATE NOT NULL,
        completed_date DATE NULL,
        inspector_name VARCHAR(150) NULL,
        tenant_present TINYINT(1) DEFAULT 0,
        overall_condition ENUM('EXCELLENT','GOOD','FAIR','POOR','CRITICAL') DEFAULT 'GOOD',
        status ENUM('SCHEDULED','IN_PROGRESS','COMPLETED','SIGNED_OFF','CANCELLED') DEFAULT 'SCHEDULED',
        checklist_items_json LONGTEXT NULL,
        total_damage_cost DECIMAL(14,2) DEFAULT 0,
        deposit_deduction_id INT NULL,
        summary_notes TEXT NULL,
        created_by VARCHAR(100) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pm_insp_comp (company_id, property_id, status),
        INDEX idx_pm_insp_tenant (company_id, tenant_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 8. Property Operating Expenses & CAM / Utility Recovery
    await query(`
      CREATE TABLE IF NOT EXISTS pm_property_expenses (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        branch_id INT NULL,
        expense_no VARCHAR(50) NOT NULL,
        property_id INT NOT NULL,
        space_id INT NULL,
        owner_id INT NULL,
        category VARCHAR(80) NOT NULL DEFAULT 'MAINTENANCE',
        vendor_name VARCHAR(150) NULL,
        description VARCHAR(255) NOT NULL,
        expense_date DATE NOT NULL,
        amount DECIMAL(14,2) NOT NULL DEFAULT 0,
        recoverable_from_tenants TINYINT(1) DEFAULT 0,
        allocation_method ENUM('EQUAL','BY_AREA','DIRECT_TENANT') DEFAULT 'EQUAL',
        target_tenant_id INT NULL,
        billed_to_tenants TINYINT(1) DEFAULT 0,
        status ENUM('DRAFT','APPROVED','PAID','RECOVERED') DEFAULT 'APPROVED',
        reference_no VARCHAR(100) NULL,
        notes TEXT NULL,
        created_by VARCHAR(100) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pm_exp_comp (company_id, property_id, expense_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS pm_electricity_purchases (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL,
        branch_id INT NULL,
        property_id INT NOT NULL,
        meter_id INT NULL,
        purchase_date DATE NOT NULL,
        amount_paid DECIMAL(14,2) NOT NULL,
        units_purchased DECIMAL(14,3) NOT NULL,
        reference_no VARCHAR(100) NULL,
        notes TEXT NULL,
        created_by VARCHAR(100) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pm_elec_purchase_company_date (company_id, purchase_date),
        INDEX idx_pm_elec_purchase_property_date (company_id, property_id, purchase_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 9. Extend existing FM utility & Finance budget tables (no duplicate tables)
    await addColumnIfMissing("fm_utility_meters", "space_id", "INT NULL").catch(() => {});
    await addColumnIfMissing("fm_utility_meters", "tenant_id", "INT NULL").catch(() => {});
    await addColumnIfMissing("fm_utility_meters", "meter_scope", "VARCHAR(20) DEFAULT 'MAIN'").catch(() => {});
    await addColumnIfMissing("fm_utility_readings", "billed", "TINYINT(1) DEFAULT 0").catch(() => {});
    await addColumnIfMissing("fm_utility_readings", "service_bill_id", "INT NULL").catch(() => {});
    await addColumnIfMissing("fin_budgets", "property_id", "INT NULL").catch(() => {});

    // 10. Extend owner & document tables
    await addColumnIfMissing("pm_property_documents", "insurer_company", "VARCHAR(150) NULL");
    await addColumnIfMissing("pm_property_documents", "policy_type", "VARCHAR(100) NULL");
    await addColumnIfMissing("pm_property_documents", "reference_no", "VARCHAR(100) NULL");
    await addColumnIfMissing("pm_property_documents", "issuing_authority", "VARCHAR(150) NULL");
    await addColumnIfMissing("pm_property_documents", "issue_date", "DATE NULL");
    await addColumnIfMissing("pm_property_documents", "coverage_amount", "DECIMAL(16,2) DEFAULT 0");
    await addColumnIfMissing("pm_property_documents", "premium_amount", "DECIMAL(14,2) DEFAULT 0");
    await addColumnIfMissing("pm_property_documents", "reminder_days", "INT DEFAULT 60");
    await addColumnIfMissing("pm_property_documents", "notes", "TEXT NULL");

    // 10b. Extend owner tables for WHT & standalone Owner Portal auth
    await addColumnIfMissing("pm_property_ownerships", "wht_pct", "DECIMAL(6,2) DEFAULT 0");
    await addColumnIfMissing("pm_owner_distributions", "wht_pct", "DECIMAL(6,2) DEFAULT 0");
    await addColumnIfMissing("pm_owner_distributions", "wht_amount", "DECIMAL(16,2) DEFAULT 0");
    await addColumnIfMissing("pm_property_owners", "portal_password_hash", "VARCHAR(255) NULL");
    await addColumnIfMissing("pm_property_owners", "portal_password_setup", "TINYINT(1) DEFAULT 0");
    await addColumnIfMissing("pm_property_owners", "portal_locked", "TINYINT(1) DEFAULT 0");
    await addColumnIfMissing("pm_property_owners", "last_login_at", "DATETIME NULL");

    // 11. Keys, Parking Bays & Access Cards Register
    await query(`
      CREATE TABLE IF NOT EXISTS pm_keys_access (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        branch_id INT NULL,
        property_id INT NOT NULL,
        space_id INT NULL,
        tenant_id INT NULL,
        item_type ENUM('KEY','ACCESS_CARD','PARKING_BAY','REMOTE_GATE') NOT NULL DEFAULT 'KEY',
        item_code VARCHAR(80) NOT NULL,
        description VARCHAR(255) NULL,
        holder_name VARCHAR(150) NULL,
        issued_date DATE NULL,
        returned_date DATE NULL,
        deposit_amount DECIMAL(12,2) DEFAULT 0,
        status ENUM('AVAILABLE','ISSUED','RETURNED','LOST') DEFAULT 'AVAILABLE',
        notes TEXT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pm_keys_comp (company_id, property_id, status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 12. Tenant Credit Notes, Concessions & Write-Offs
    await query(`
      CREATE TABLE IF NOT EXISTS pm_credit_notes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        branch_id INT NULL,
        credit_note_no VARCHAR(60) NOT NULL,
        property_id INT NOT NULL,
        tenant_id INT NOT NULL,
        bill_id INT NULL,
        reason_type ENUM('RENT_FREE','CONCESSION','BILLING_ADJUSTMENT','WRITE_OFF','DAMAGE_WAIVER') DEFAULT 'CONCESSION',
        amount DECIMAL(14,2) NOT NULL DEFAULT 0,
        credit_date DATE NOT NULL,
        notes TEXT NULL,
        status ENUM('DRAFT','POSTED','CANCELLED') DEFAULT 'POSTED',
        created_by VARCHAR(100) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pm_cn_comp (company_id, property_id, tenant_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 13. Lease & Notice Document Templates
    await query(`
      CREATE TABLE IF NOT EXISTS pm_document_templates (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        template_code VARCHAR(60) NOT NULL,
        template_name VARCHAR(150) NOT NULL,
        template_type ENUM('LEASE_AGREEMENT','RENEWAL_ADDENDUM','ARREARS_NOTICE','TERMINATION_NOTICE','HANDOVER_CERTIFICATE') DEFAULT 'LEASE_AGREEMENT',
        body_html LONGTEXT NOT NULL,
        is_active TINYINT(1) DEFAULT 1,
        updated_by VARCHAR(100) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pm_tpl_comp (company_id, template_type)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 14. Billing Automation & Scheduler Job Logs
    await query(`
      CREATE TABLE IF NOT EXISTS pm_automation_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        job_type VARCHAR(80) NOT NULL,
        trigger_mode ENUM('SCHEDULED','MANUAL') DEFAULT 'SCHEDULED',
        items_processed INT DEFAULT 0,
        summary TEXT NULL,
        status ENUM('SUCCESS','PARTIAL','FAILED') DEFAULT 'SUCCESS',
        ran_by VARCHAR(100) NULL,
        ran_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pm_auto_comp (company_id, ran_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 15. Onboarding Checklist Templates (created on Property Setup, selected during Onboarding)
    await query(`
      CREATE TABLE IF NOT EXISTS pm_onboarding_checklists (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL DEFAULT 1,
        name VARCHAR(200) NOT NULL,
        description TEXT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pm_ob_checklists_comp (company_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS pm_onboarding_checklist_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        checklist_id INT NOT NULL,
        category VARCHAR(60) DEFAULT 'ASSET_INVENTORY',
        title VARCHAR(255) NOT NULL,
        description TEXT NULL,
        is_mandatory TINYINT(1) DEFAULT 1,
        sort_order INT DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pm_ob_checklist_items_cl (checklist_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  })().catch((err) => {
    _pmTablesPromise = null;
    throw err;
  });

  return _pmTablesPromise;
}
