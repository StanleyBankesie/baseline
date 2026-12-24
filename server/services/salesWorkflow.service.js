/**
 * @fileoverview Shared Sales Process Flow configuration, audit logging,
 * and cross-document quantity reconciliation service.
 */
import { query } from "../db/pool.js";

export const SALES_PROCESS_FLOWS = {
  INVOICE_BEFORE_DELIVERY: "INVOICE_BEFORE_DELIVERY",
  DELIVERY_BEFORE_INVOICE: "DELIVERY_BEFORE_INVOICE",
  SIN_FIRST: "SIN_FIRST",
};

export const VALID_SALES_PROCESS_FLOWS = new Set(Object.values(SALES_PROCESS_FLOWS));

let ensured = false;

async function hasColumn(tableName, colName) {
  const rows = await query(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :tableName AND COLUMN_NAME = :colName
     LIMIT 1`,
    { tableName, colName },
  ).catch(() => []);
  return rows.length > 0;
}

export async function ensureSalesWorkflowInfrastructure() {
  if (ensured) return;

  await query(`
    CREATE TABLE IF NOT EXISTS adm_sales_process_audit_logs (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      company_id BIGINT UNSIGNED NOT NULL,
      user_id BIGINT UNSIGNED NULL,
      username VARCHAR(150) NULL,
      previous_flow VARCHAR(50) NULL,
      new_flow VARCHAR(50) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_sales_flow_audit_company (company_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  const cols = [
    ["sal_orders", "workflow_mode", "VARCHAR(40) NULL"],
    ["sal_deliveries", "workflow_mode", "VARCHAR(40) NULL"],
    ["sal_invoices", "workflow_mode", "VARCHAR(40) NULL"],
    ["sal_invoices", "delivery_id", "BIGINT UNSIGNED NULL"],
    ["sal_invoices", "delivery_ids_json", "TEXT NULL"],
  ];
  for (const [tbl, col, def] of cols) {
    if (!(await hasColumn(tbl, col))) {
      await query(`ALTER TABLE ${tbl} ADD COLUMN ${col} ${def}`).catch(() => {});
    }
  }

  ensured = true;
}

export async function getCompanySalesProcessFlow(companyId) {
  const rows = await query(
    `SELECT setting_value
       FROM adm_system_settings
      WHERE (company_id = :companyId OR company_id IS NULL)
        AND setting_key = 'SALES_PROCESS_FLOW'
      ORDER BY company_id DESC
      LIMIT 1`,
    { companyId: companyId ?? null },
  ).catch(() => []);

  const val = String(rows?.[0]?.setting_value || "").trim().toUpperCase();
  if (VALID_SALES_PROCESS_FLOWS.has(val)) return val;
  return SALES_PROCESS_FLOWS.INVOICE_BEFORE_DELIVERY;
}

export async function getCompanySinHybridEnabled(companyId) {
  const rows = await query(
    `SELECT setting_value
       FROM adm_system_settings
      WHERE (company_id = :companyId OR company_id IS NULL)
        AND setting_key = 'SALES_ENABLE_SIN_HYBRID'
      ORDER BY company_id DESC
      LIMIT 1`,
    { companyId: companyId ?? null },
  ).catch(() => []);
  if (!rows?.length) return true; // Default enabled so SIN works hand-in-hand with Option 1 or 2
  const v = String(rows[0].setting_value || "").trim().toLowerCase();
  return v === "1" || v === "true";
}

export const VALID_SIN_CONVERSION_TARGETS = new Set(["BOTH", "SALES_ORDER", "INVOICE"]);

export async function getCompanySinConversionTarget(companyId) {
  const rows = await query(
    `SELECT setting_value
       FROM adm_system_settings
      WHERE (company_id = :companyId OR company_id IS NULL)
        AND setting_key = 'SALES_SIN_CONVERSION_TARGET'
      ORDER BY company_id DESC
      LIMIT 1`,
    { companyId: companyId ?? null },
  ).catch(() => []);
  const val = String(rows?.[0]?.setting_value || "").trim().toUpperCase();
  if (VALID_SIN_CONVERSION_TARGETS.has(val)) return val;
  return "BOTH";
}

/**
 * Computes line-level quantity reconciliation and related documents for a Sales Order.
 */
export async function getSalesOrderReconciliation(companyId, orderId, conn = null) {
  const exec = (sql, params) =>
    conn ? conn.execute(sql, params).then((r) => r[0]) : query(sql, params);

  const [order] = await exec(
    `SELECT o.*, c.customer_name, w.warehouse_name
       FROM sal_orders o
       LEFT JOIN sal_customers c ON c.id = o.customer_id
       LEFT JOIN inv_warehouses w ON w.id = o.warehouse_id
      WHERE o.id = :orderId AND o.company_id = :companyId
      LIMIT 1`,
    { orderId, companyId },
  );
  if (!order) return null;

  const orderLines = await exec(
    `SELECT sod.*, i.item_code, i.item_name, i.uom AS master_uom
       FROM sal_order_details sod
       LEFT JOIN inv_items i ON i.id = sod.item_id
      WHERE sod.order_id = :orderId
      ORDER BY sod.id ASC`,
    { orderId },
  );

  const sinRows = await exec(
    `SELECT DISTINCT s.id, s.sin_no, s.issue_date, s.status, s.is_reversed
       FROM sal_issue_note_allocations a
       JOIN sal_issue_notes s ON s.id = a.sin_id
      WHERE a.sales_order_id = :orderId AND s.company_id = :companyId`,
    { orderId, companyId },
  ).catch(() => []);

  const deliveryRows = await exec(
    `SELECT id, delivery_no, delivery_date, status, pre_issued_from_sin, sin_id, invoice_id
       FROM sal_deliveries
      WHERE sales_order_id = :orderId AND company_id = :companyId AND status != 'CANCELLED'
      ORDER BY id ASC`,
    { orderId, companyId },
  ).catch(() => []);

  const invoiceRows = await exec(
    `SELECT id, invoice_no, invoice_date, status, payment_status, net_amount, pre_issued_from_sin, sin_id, delivery_id
       FROM sal_invoices
      WHERE sales_order_id = :orderId AND company_id = :companyId AND status != 'CANCELLED'
      ORDER BY id ASC`,
    { orderId, companyId },
  ).catch(() => []);

  const sinAllocByItem = await exec(
    `SELECT l.item_id, COALESCE(SUM(a.allocated_qty), 0) AS qty
       FROM sal_issue_note_allocations a
       JOIN sal_issue_note_lines l ON l.id = a.sin_line_id
       JOIN sal_issue_notes s ON s.id = a.sin_id
      WHERE a.sales_order_id = :orderId AND s.is_reversed = 0
      GROUP BY l.item_id`,
    { orderId },
  ).catch(() => []);

  const delivByItem = await exec(
    `SELECT dd.item_id,
            COALESCE(SUM(CASE WHEN COALESCE(d.pre_issued_from_sin, 0) = 0 THEN dd.quantity ELSE 0 END), 0) AS direct_delivered_qty,
            COALESCE(SUM(CASE WHEN COALESCE(d.pre_issued_from_sin, 0) = 1 THEN dd.quantity ELSE 0 END), 0) AS sin_delivered_qty
       FROM sal_delivery_details dd
       JOIN sal_deliveries d ON d.id = dd.delivery_id
      WHERE d.sales_order_id = :orderId AND d.company_id = :companyId AND d.status != 'CANCELLED'
      GROUP BY dd.item_id`,
    { orderId, companyId },
  ).catch(() => []);

  const invByItem = await exec(
    `SELECT idet.item_id, COALESCE(SUM(idet.quantity), 0) AS invoiced_qty
       FROM sal_invoice_details idet
       JOIN sal_invoices inv ON inv.id = idet.invoice_id
      WHERE inv.sales_order_id = :orderId AND inv.company_id = :companyId AND inv.status != 'CANCELLED'
      GROUP BY idet.item_id`,
    { orderId, companyId },
  ).catch(() => []);

  const sinMap = new Map(sinAllocByItem.map((r) => [Number(r.item_id), Number(r.qty || 0)]));
  const delMap = new Map(delivByItem.map((r) => [Number(r.item_id), r]));
  const invMap = new Map(invByItem.map((r) => [Number(r.item_id), Number(r.invoiced_qty || 0)]));

  const lines = (orderLines || []).map((l) => {
    const itemId = Number(l.item_id);
    const ordered = Number(l.qty || 0);
    const sinIssued = sinMap.get(itemId) || (Number(order.pre_issued_from_sin) === 1 ? ordered : 0);
    const dInfo = delMap.get(itemId);
    const deliveredDirect = Number(dInfo?.direct_delivered_qty || 0);
    const totalPhysicalIssued = Math.max(sinIssued, 0) + deliveredDirect;
    const invoiced = invMap.get(itemId) || 0;
    const outstandingToDeliver = Math.max(0, ordered - totalPhysicalIssued);
    const outstandingToInvoice = Math.max(0, ordered - invoiced);
    return {
      order_line_id: l.id,
      item_id: itemId,
      item_code: l.item_code,
      item_name: l.item_name,
      uom: l.uom || l.master_uom || "PCS",
      unit_price: Number(l.unit_price || 0),
      discount_percent: Number(l.discount_percent || 0),
      ordered_qty: ordered,
      sin_issued_qty: sinIssued,
      delivered_qty: deliveredDirect,
      total_physical_issued_qty: totalPhysicalIssued,
      invoiced_qty: invoiced,
      outstanding_to_deliver: outstandingToDeliver,
      outstanding_to_invoice: outstandingToInvoice,
    };
  });

  return {
    order,
    lines,
    related_documents: {
      sales_issue_notes: sinRows || [],
      deliveries: deliveryRows || [],
      invoices: invoiceRows || [],
    },
  };
}
