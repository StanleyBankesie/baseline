/**
 * @file 009-procurement-pipelines-import-shipments.js
 * @description Creates and ensures database tables and columns for
 * Pipeline-Based Procurement and Import Shipments, plus integration columns
 * on inv_goods_receipt_notes, inv_goods_receipt_note_details, and pur_bills.
 */

import { pool, query } from "../pool.js";
import { fileURLToPath } from "url";

let ensured = false;
let ensurePromise = null;

async function hasColumn(tableName, columnName) {
  const rows = await query(
    `SELECT 1
       FROM information_schema.columns
      WHERE table_schema = DATABASE()
        AND table_name = :tableName
        AND column_name = :columnName
      LIMIT 1`,
    { tableName, columnName },
  );
  return rows.length > 0;
}

async function hasIndex(tableName, indexName) {
  const rows = await query(
    `SELECT 1
       FROM information_schema.statistics
      WHERE table_schema = DATABASE()
        AND table_name = :tableName
        AND index_name = :indexName
      LIMIT 1`,
    { tableName, indexName },
  );
  return rows.length > 0;
}

export async function ensurePipelineShipmentTables() {
  if (ensured) return;
  if (ensurePromise) return ensurePromise;

  ensurePromise = (async () => {
    // 1. pur_pipelines
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pur_pipelines (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        company_id BIGINT UNSIGNED NOT NULL,
        branch_id BIGINT UNSIGNED NOT NULL,
        pipeline_no VARCHAR(50) NOT NULL,
        title VARCHAR(255) NOT NULL,
        financial_year VARCHAR(30) NOT NULL,
        supplier_id BIGINT UNSIGNED NOT NULL,
        pipeline_date DATE NOT NULL,
        supply_period_type ENUM('MONTHLY','QUARTERLY','ANNUAL','IRREGULAR') NOT NULL DEFAULT 'IRREGULAR',
        expected_supply_period VARCHAR(100) NULL,
        currency_id BIGINT UNSIGNED NULL,
        exchange_rate DECIMAL(18,6) NOT NULL DEFAULT 1.000000,
        total_projected_qty DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        total_estimated_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
        status ENUM('DRAFT','PENDING_APPROVAL','APPROVED','SUBMITTED','PARTIALLY_SUPPLIED','FULLY_SUPPLIED','CLOSED','CANCELLED') NOT NULL DEFAULT 'DRAFT',
        revision_no INT NOT NULL DEFAULT 1,
        demand_forecast_ref VARCHAR(100) NULL,
        remarks TEXT NULL,
        submitted_by BIGINT UNSIGNED NULL,
        submitted_at DATETIME NULL,
        created_by BIGINT UNSIGNED NULL,
        updated_by BIGINT UNSIGNED NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        is_active ENUM('Y','N') NOT NULL DEFAULT 'Y',
        deleted_at DATETIME NULL,
        PRIMARY KEY (id),
        UNIQUE KEY uq_pur_pipeline_no (company_id, pipeline_no),
        KEY idx_pp_scope (company_id, branch_id),
        KEY idx_pp_supplier (supplier_id),
        KEY idx_pp_status (status),
        KEY idx_pp_fy (financial_year),
        KEY idx_pp_active (is_active, deleted_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 2. pur_pipeline_items
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pur_pipeline_items (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        pipeline_id BIGINT UNSIGNED NOT NULL,
        item_id BIGINT UNSIGNED NOT NULL,
        item_description VARCHAR(500) NULL,
        projected_qty DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        uom VARCHAR(30) NOT NULL DEFAULT 'PCS',
        estimated_unit_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        estimated_total_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
        supply_period_label VARCHAR(100) NULL,
        period_allocations JSON NULL,
        remarks VARCHAR(500) NULL,
        created_by BIGINT UNSIGNED NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_ppi_pipeline (pipeline_id),
        KEY idx_ppi_item (item_id),
        CONSTRAINT fk_ppi_pipeline FOREIGN KEY (pipeline_id) REFERENCES pur_pipelines(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 3. pur_pipeline_revisions
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pur_pipeline_revisions (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        pipeline_id BIGINT UNSIGNED NOT NULL,
        revision_no INT NOT NULL,
        status VARCHAR(40) NOT NULL,
        change_summary VARCHAR(500) NULL,
        snapshot_json LONGTEXT NOT NULL,
        revised_by BIGINT UNSIGNED NULL,
        revised_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_ppr_pipeline (pipeline_id, revision_no),
        CONSTRAINT fk_ppr_pipeline FOREIGN KEY (pipeline_id) REFERENCES pur_pipelines(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 4. pur_import_shipments
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pur_import_shipments (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        company_id BIGINT UNSIGNED NOT NULL,
        branch_id BIGINT UNSIGNED NOT NULL,
        shipment_no VARCHAR(50) NOT NULL,
        pipeline_id BIGINT UNSIGNED NOT NULL,
        supplier_id BIGINT UNSIGNED NOT NULL,
        shipment_date DATE NOT NULL,
        shipment_method ENUM('SEA','AIR','LAND') NOT NULL DEFAULT 'SEA',
        supplier_shipment_ref VARCHAR(100) NULL,
        bill_of_lading_no VARCHAR(120) NULL,
        bl_awb_date DATE NULL,
        vessel_flight_no VARCHAR(120) NULL,
        container_numbers VARCHAR(255) NULL,
        port_of_loading VARCHAR(150) NULL,
        port_of_destination VARCHAR(150) NULL,
        country_of_origin VARCHAR(100) NULL,
        estimated_arrival_date DATE NULL,
        etd_date DATE NULL,
        actual_arrival_date DATE NULL,
        shipping_agent VARCHAR(150) NULL,
        over_shipment_approved TINYINT(1) NOT NULL DEFAULT 0,
        over_shipment_approved_by BIGINT UNSIGNED NULL,
        over_shipment_reason VARCHAR(500) NULL,
        status ENUM(
          'DRAFT',
          'PREPARED',
          'SHIPPED',
          'IN_TRANSIT',
          'ARRIVED_AT_PORT',
          'CUSTOMS_CLEARANCE',
          'PARTIALLY_RECEIVED',
          'FULLY_RECEIVED',
          'CANCELLED'
        ) NOT NULL DEFAULT 'DRAFT',
        remarks TEXT NULL,
        created_by BIGINT UNSIGNED NULL,
        updated_by BIGINT UNSIGNED NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        is_active ENUM('Y','N') NOT NULL DEFAULT 'Y',
        deleted_at DATETIME NULL,
        PRIMARY KEY (id),
        UNIQUE KEY uq_pur_ish_no (company_id, shipment_no),
        KEY idx_ish_scope (company_id, branch_id),
        KEY idx_ish_pipeline (pipeline_id),
        KEY idx_ish_supplier (supplier_id),
        KEY idx_ish_status (status),
        KEY idx_ish_eta (estimated_arrival_date),
        CONSTRAINT fk_ish_pipeline FOREIGN KEY (pipeline_id) REFERENCES pur_pipelines(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 5. pur_import_shipment_items
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pur_import_shipment_items (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        shipment_id BIGINT UNSIGNED NOT NULL,
        pipeline_item_id BIGINT UNSIGNED NULL,
        item_id BIGINT UNSIGNED NOT NULL,
        pipeline_qty DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        previously_shipped_qty DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        shipped_qty DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        uom VARCHAR(30) NOT NULL DEFAULT 'PCS',
        unit_price DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        received_qty DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        accepted_qty DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        rejected_qty DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
        remarks VARCHAR(500) NULL,
        created_by BIGINT UNSIGNED NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_pisi_shipment (shipment_id),
        KEY idx_pisi_pipeline_item (pipeline_item_id),
        KEY idx_pisi_item (item_id),
        CONSTRAINT fk_pisi_shipment FOREIGN KEY (shipment_id) REFERENCES pur_import_shipments(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 5b. pur_ports (Purchase Setup: Ports of Loading & Destination)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pur_ports (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        company_id BIGINT UNSIGNED NOT NULL,
        port_code VARCHAR(30) NOT NULL,
        port_name VARCHAR(150) NOT NULL,
        port_type ENUM('LOADING','DESTINATION','BOTH') NOT NULL DEFAULT 'BOTH',
        country VARCHAR(100) NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_by BIGINT UNSIGNED NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_pur_ports_code (company_id, port_code),
        KEY idx_pur_ports_company (company_id, is_active)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 5c. pur_countries (Purchase Setup: Countries of Origin)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pur_countries (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        company_id BIGINT UNSIGNED NOT NULL,
        country_code VARCHAR(20) NOT NULL,
        country_name VARCHAR(150) NOT NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_by BIGINT UNSIGNED NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_pur_countries_code (company_id, country_code),
        KEY idx_pur_countries_company (company_id, is_active)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 5d. pur_shipping_agents (Purchase Setup: Shipping Agents / Freight Forwarders)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pur_shipping_agents (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        company_id BIGINT UNSIGNED NOT NULL,
        agent_code VARCHAR(30) NOT NULL,
        agent_name VARCHAR(150) NOT NULL,
        contact_person VARCHAR(150) NULL,
        phone VARCHAR(60) NULL,
        email VARCHAR(150) NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_by BIGINT UNSIGNED NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_pur_shipping_agents_code (company_id, agent_code),
        KEY idx_pur_shipping_agents_company (company_id, is_active)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    if (!(await hasColumn("pur_import_shipments", "etd_date"))) {
      await pool.query(
        `ALTER TABLE pur_import_shipments ADD COLUMN etd_date DATE NULL AFTER estimated_arrival_date`,
      ).catch(() => {});
    }
    if (!(await hasColumn("pur_import_shipments", "bl_awb_date"))) {
      await pool.query(
        `ALTER TABLE pur_import_shipments ADD COLUMN bl_awb_date DATE NULL AFTER bill_of_lading_no`,
      ).catch(() => {});
    }

    // 6. Extend inv_goods_receipt_notes
    if (!(await hasColumn("inv_goods_receipt_notes", "import_shipment_id"))) {
      await pool.query(
        `ALTER TABLE inv_goods_receipt_notes ADD COLUMN import_shipment_id BIGINT UNSIGNED NULL AFTER port_clearance_id`,
      );
    }
    if (!(await hasColumn("inv_goods_receipt_notes", "pipeline_id"))) {
      await pool.query(
        `ALTER TABLE inv_goods_receipt_notes ADD COLUMN pipeline_id BIGINT UNSIGNED NULL AFTER import_shipment_id`,
      );
    }
    if (!(await hasIndex("inv_goods_receipt_notes", "idx_grn_import_shipment"))) {
      await pool.query(
        `ALTER TABLE inv_goods_receipt_notes ADD KEY idx_grn_import_shipment (import_shipment_id)`,
      ).catch(() => {});
    }

    // 7. Extend inv_goods_receipt_note_details
    if (!(await hasColumn("inv_goods_receipt_note_details", "import_shipment_item_id"))) {
      await pool.query(
        `ALTER TABLE inv_goods_receipt_note_details ADD COLUMN import_shipment_item_id BIGINT UNSIGNED NULL AFTER item_id`,
      );
    }
    if (!(await hasIndex("inv_goods_receipt_note_details", "idx_grnd_ish_item"))) {
      await pool.query(
        `ALTER TABLE inv_goods_receipt_note_details ADD KEY idx_grnd_ish_item (import_shipment_item_id)`,
      ).catch(() => {});
    }

    // 8. Extend pur_bills
    if (!(await hasColumn("pur_bills", "pipeline_id"))) {
      await pool.query(
        `ALTER TABLE pur_bills ADD COLUMN pipeline_id BIGINT UNSIGNED NULL AFTER po_id`,
      );
    }
    if (!(await hasColumn("pur_bills", "import_shipment_id"))) {
      await pool.query(
        `ALTER TABLE pur_bills ADD COLUMN import_shipment_id BIGINT UNSIGNED NULL AFTER pipeline_id`,
      );
    }
    if (!(await hasIndex("pur_bills", "idx_bill_import_shipment"))) {
      await pool.query(
        `ALTER TABLE pur_bills ADD KEY idx_bill_import_shipment (import_shipment_id)`,
      ).catch(() => {});
    }

    // Ensure IRREGULAR and APPROVED/PENDING_APPROVAL are supported on existing pur_pipelines tables
    await pool.query(
      `ALTER TABLE pur_pipelines MODIFY COLUMN supply_period_type ENUM('MONTHLY','QUARTERLY','ANNUAL','IRREGULAR') NOT NULL DEFAULT 'IRREGULAR'`,
    ).catch(() => {});
    await pool.query(
      `ALTER TABLE pur_pipelines MODIFY COLUMN status ENUM('DRAFT','PENDING_APPROVAL','APPROVED','SUBMITTED','PARTIALLY_SUPPLIED','FULLY_SUPPLIED','CLOSED','CANCELLED') NOT NULL DEFAULT 'DRAFT'`,
    ).catch(() => {});

    ensured = true;
  })().catch((err) => {
    ensurePromise = null;
    throw err;
  });

  return ensurePromise;
}

const __filename = fileURLToPath(import.meta.url);
if (process.argv[1] && process.argv[1] === __filename) {
  ensurePipelineShipmentTables()
    .then(() => {
      console.log("Migration 009-procurement-pipelines-import-shipments completed successfully.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Migration 009 failed:", err);
      process.exit(1);
    });
}
