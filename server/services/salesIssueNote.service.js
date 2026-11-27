/**
 * @fileoverview Sales Issue Note (SIN) database schema & core reconciliation helpers.
 */
import { query } from "../db/pool.js";

let tablesEnsured = false;

async function hasColumn(tableName, colName) {
  const rows = await query(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :tableName AND COLUMN_NAME = :colName
     LIMIT 1`,
    { tableName, colName },
  ).catch(() => []);
  return rows.length > 0;
}

export async function ensureSalesIssueNoteTables() {
  if (tablesEnsured) return;

  await query(`
    CREATE TABLE IF NOT EXISTS sal_issue_notes (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      company_id BIGINT UNSIGNED NOT NULL,
      branch_id BIGINT UNSIGNED NULL,
      sin_no VARCHAR(40) NOT NULL,
      issue_date DATE NOT NULL,
      issue_time VARCHAR(16) NULL,
      customer_id BIGINT UNSIGNED NULL,
      delivery_address TEXT NULL,
      warehouse_id BIGINT UNSIGNED NOT NULL,
      issue_category VARCHAR(40) NOT NULL DEFAULT 'CUSTOMER_SALES',
      reference_no VARCHAR(100) NULL,
      reason TEXT NULL,
      remarks TEXT NULL,
      requested_by VARCHAR(150) NULL,
      requested_by_id BIGINT UNSIGNED NULL,
      authorized_by VARCHAR(150) NULL,
      authorized_by_id BIGINT UNSIGNED NULL,
      authorization_date DATE NULL,
      issued_by VARCHAR(150) NULL,
      issued_by_id BIGINT UNSIGNED NULL,
      received_by VARCHAR(150) NULL,
      recipient_contact VARCHAR(100) NULL,
      emergency_release TINYINT(1) NOT NULL DEFAULT 0,
      ratified_by BIGINT UNSIGNED NULL,
      ratified_at DATETIME NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
      under_investigation TINYINT(1) NOT NULL DEFAULT 0,
      investigation_notes TEXT NULL,
      is_reversed TINYINT(1) NOT NULL DEFAULT 0,
      reversal_reason TEXT NULL,
      reversed_by BIGINT UNSIGNED NULL,
      reversed_at DATETIME NULL,
      attachments_json LONGTEXT NULL,
      total_expected_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
      created_by BIGINT UNSIGNED NULL,
      updated_by BIGINT UNSIGNED NULL,
      approved_by BIGINT UNSIGNED NULL,
      approved_at DATETIME NULL,
      rejected_by BIGINT UNSIGNED NULL,
      rejected_at DATETIME NULL,
      rejection_reason TEXT NULL,
      posted_by BIGINT UNSIGNED NULL,
      posted_at DATETIME NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_sal_sin_company_no (company_id, sin_no),
      INDEX idx_sal_sin_company_status (company_id, status),
      INDEX idx_sal_sin_customer (company_id, customer_id),
      INDEX idx_sal_sin_warehouse (company_id, warehouse_id),
      INDEX idx_sal_sin_category (company_id, issue_category),
      INDEX idx_sal_sin_issue_date (company_id, issue_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS sal_issue_note_lines (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      sin_id BIGINT UNSIGNED NOT NULL,
      item_id BIGINT UNSIGNED NOT NULL,
      uom VARCHAR(40) NULL,
      available_stock_snapshot DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
      qty_requested DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
      qty_approved DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
      qty_issued DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
      unit_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
      expected_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
      qty_converted_so DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
      qty_invoiced DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
      batch_id BIGINT UNSIGNED NULL,
      remarks TEXT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_sal_sin_line_sin (sin_id),
      INDEX idx_sal_sin_line_item (item_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS sal_issue_note_allocations (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      company_id BIGINT UNSIGNED NOT NULL,
      sin_id BIGINT UNSIGNED NOT NULL,
      sin_line_id BIGINT UNSIGNED NOT NULL,
      conversion_type VARCHAR(30) NOT NULL,
      sales_order_id BIGINT UNSIGNED NULL,
      sales_order_line_id BIGINT UNSIGNED NULL,
      invoice_id BIGINT UNSIGNED NULL,
      invoice_line_id BIGINT UNSIGNED NULL,
      allocated_qty DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
      created_by BIGINT UNSIGNED NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_sin_alloc_sin (sin_id),
      INDEX idx_sin_alloc_line (sin_line_id),
      INDEX idx_sin_alloc_so (sales_order_id),
      INDEX idx_sin_alloc_inv (invoice_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS sal_issue_note_escalations (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      company_id BIGINT UNSIGNED NOT NULL,
      sin_id BIGINT UNSIGNED NOT NULL,
      threshold_days INT NOT NULL,
      recipient_role VARCHAR(100) NULL,
      notified_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_sin_escalation (sin_id, threshold_days)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS sal_issue_note_settings (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      company_id BIGINT UNSIGNED NOT NULL,
      escalation_rules_json LONGTEXT NULL,
      allow_negative_stock TINYINT(1) NOT NULL DEFAULT 0,
      require_approval TINYINT(1) NOT NULL DEFAULT 1,
      updated_by BIGINT UNSIGNED NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_sin_settings_company (company_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Non-breaking traceability columns on existing Sales tables
  const extensions = [
    ["sal_orders", "sin_id", "BIGINT UNSIGNED NULL"],
    ["sal_orders", "pre_issued_from_sin", "TINYINT(1) NOT NULL DEFAULT 0"],
    ["sal_invoices", "sin_id", "BIGINT UNSIGNED NULL"],
    ["sal_invoices", "pre_issued_from_sin", "TINYINT(1) NOT NULL DEFAULT 0"],
    ["sal_deliveries", "sin_id", "BIGINT UNSIGNED NULL"],
    ["sal_deliveries", "pre_issued_from_sin", "TINYINT(1) NOT NULL DEFAULT 0"],
  ];
  for (const [tbl, col, def] of extensions) {
    if (!(await hasColumn(tbl, col))) {
      await query(`ALTER TABLE ${tbl} ADD COLUMN ${col} ${def}`).catch(() => {});
    }
  }

  tablesEnsured = true;
}

/**
 * Generates next 6-digit SIN number per company: SIN-000001, SIN-000002, ...
 */
export async function nextSinNoTx(conn, { companyId }) {
  const [rows] = await conn.execute(
    `SELECT sin_no
       FROM sal_issue_notes
      WHERE company_id = :companyId
        AND sin_no REGEXP '^SIN-[0-9]{6}$'
      ORDER BY CAST(SUBSTRING(sin_no, 5) AS UNSIGNED) DESC
      LIMIT 1
      FOR UPDATE`,
    { companyId },
  );
  let nextNum = 1;
  if (rows && rows.length > 0) {
    const numPart = parseInt(String(rows[0].sin_no).slice(4), 10);
    if (Number.isFinite(numPart)) nextNum = numPart + 1;
  }
  return `SIN-${String(nextNum).padStart(6, "0")}`;
}

/**
 * Derives the documentation reconciliation status from actual transaction quantities.
 */
export function computeSinDerivedStatus(sin, lines = []) {
  const rawStatus = String(sin.status || "").toUpperCase();
  if (Number(sin.is_reversed) === 1 || rawStatus === "REVERSED") return "REVERSED";
  if (rawStatus === "CANCELLED") return "CANCELLED";
  if (Number(sin.under_investigation) === 1) return "UNDER_INVESTIGATION";
  if (rawStatus !== "POSTED") return rawStatus;

  const totalIssued = lines.reduce((s, l) => s + Number(l.qty_issued || 0), 0);
  const totalConvertedSo = lines.reduce((s, l) => s + Number(l.qty_converted_so || 0), 0);
  const totalInvoiced = lines.reduce((s, l) => s + Number(l.qty_invoiced || 0), 0);

  if (totalIssued <= 0) return "PENDING_SALES_ORDER";
  if (totalInvoiced >= totalIssued - 0.0001) return "FULLY_INVOICED";
  if (totalInvoiced > 0.0001) return "PARTIALLY_INVOICED";
  if (totalConvertedSo >= totalIssued - 0.0001) return "SALES_ORDER_CREATED";
  if (totalConvertedSo > 0.0001) return "PARTIALLY_CONVERTED";

  // Check if overdue (> 3 days or configurable)
  if (Number(sin.days_outstanding || 0) > 3) return "OVERDUE";
  return "PENDING_SALES_ORDER";
}

export const DEFAULT_ESCALATION_RULES = [
  { threshold_days: 0, recipient_role: "SALES_DEPARTMENT", label: "Same day: Sales Department" },
  { threshold_days: 1, recipient_role: "SALES_OFFICER", label: "After 1 day: Responsible Sales Officer" },
  { threshold_days: 3, recipient_role: "SALES_MANAGER", label: "After 3 days: Sales Manager" },
  { threshold_days: 5, recipient_role: "FINANCE_MANAGER", label: "After 5 days: Finance Manager" },
  { threshold_days: 7, recipient_role: "GENERAL_MANAGER", label: "After 7 days: General Manager" },
];
