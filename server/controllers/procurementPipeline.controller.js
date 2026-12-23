/**
 * @file procurementPipeline.controller.js
 * @description Controller for Pipeline-Based Procurement and Import Shipments:
 * - Procurement Pipelines (annual/periodic manufacturer requirements + period allocations + revision history)
 * - Import Shipments (multi-batch shipments against pipelines, over-shipment controls, logistics tracking)
 * - Reconciliation helpers for Material Receipts (GRN) and Pipeline Fulfilment Dashboard/Reports
 */

import { pool, query } from "../db/pool.js";
import { httpError } from "../utils/httpError.js";
import { ensurePipelineShipmentTables } from "../db/migrations/009-procurement-pipelines-import-shipments.js";

function toNumber(v, fallback = null) {
  if (v === "" || v === null || v === undefined) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toDateOnly(v) {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  if (!s) return null;
  return s.slice(0, 10);
}

function isAuthorizedForOverShipment(req) {
  const user = req.user || {};
  const userId = Number(user.sub || user.id || 0);
  const role = String(user.role || user.role_name || "").toLowerCase();
  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  if (
    userId === 1 ||
    Boolean(user.isSuperAdmin) ||
    Boolean(user.is_super_admin) ||
    Number(user.roleId || user.role_id) === 1 ||
    ["admin", "superadmin", "super_admin", "manager", "procurement_manager"].includes(role) ||
    perms.includes("*") ||
    perms.includes("PURCHASE.PIPELINE.OVER_SHIPMENT") ||
    perms.includes("PURCHASE.ORDER.APPROVE")
  ) {
    return true;
  }
  return false;
}

async function execQuery(conn, sql, params = {}) {
  if (conn && typeof conn.execute === "function") {
    const [rows] = await conn.execute(sql, params);
    return rows;
  }
  return query(sql, params);
}

export async function convertQtyToTargetUom(
  conn,
  { companyId, itemId, qty, fromUom, toUom },
) {
  const numericQty = Number(qty || 0);
  if (!Number.isFinite(numericQty) || numericQty === 0) return 0;
  const src = String(fromUom || "").trim().toUpperCase();
  const dst = String(toUom || "").trim().toUpperCase();
  if (!src || !dst || src === dst || !itemId) return numericQty;

  const direct = await execQuery(
    conn,
    `SELECT conversion_factor
       FROM inv_unit_conversions
      WHERE company_id = :companyId
        AND item_id = :itemId
        AND UPPER(from_uom) = :src
        AND UPPER(to_uom) = :dst
        AND is_active = 1
      LIMIT 1`,
    { companyId, itemId, src, dst },
  );
  if (direct?.length && Number(direct[0].conversion_factor) > 0) {
    return numericQty * Number(direct[0].conversion_factor);
  }

  const inverse = await execQuery(
    conn,
    `SELECT conversion_factor
       FROM inv_unit_conversions
      WHERE company_id = :companyId
        AND item_id = :itemId
        AND UPPER(from_uom) = :dst
        AND UPPER(to_uom) = :src
        AND is_active = 1
      LIMIT 1`,
    { companyId, itemId, src, dst },
  );
  if (inverse?.length && Number(inverse[0].conversion_factor) > 0) {
    return numericQty / Number(inverse[0].conversion_factor);
  }

  return numericQty;
}

async function nextSequentialDocNo(conn, { table, column, prefix, companyId }) {
  const rows = await execQuery(
    conn,
    `SELECT ${column} AS doc_no
       FROM ${table}
      WHERE company_id = :companyId
        AND ${column} LIKE :pattern
      ORDER BY id DESC
      LIMIT 25`,
    { companyId, pattern: `${prefix}-%` },
  );
  let maxNum = 0;
  for (const r of rows || []) {
    const val = String(r.doc_no || "");
    const m = val.match(new RegExp(`^${prefix}-(\\d+)$`, "i"));
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(5, "0")}`;
}

export async function recalculatePipelineStatusTx(conn, pipelineId) {
  if (!pipelineId) return null;
  const pRows = await execQuery(
    conn,
    `SELECT id, company_id, status FROM pur_pipelines WHERE id = :pipelineId LIMIT 1`,
    { pipelineId },
  );
  const pipeline = pRows?.[0];
  if (!pipeline) return null;

  const currentStatus = String(pipeline.status || "DRAFT").toUpperCase();
  if (["DRAFT", "CLOSED", "CANCELLED"].includes(currentStatus)) {
    return currentStatus;
  }

  const pItems = await execQuery(
    conn,
    `SELECT id, item_id, projected_qty, uom FROM pur_pipeline_items WHERE pipeline_id = :pipelineId`,
    { pipelineId },
  );
  if (!pItems?.length) return currentStatus;

  const shippedRows = await execQuery(
    conn,
    `SELECT isi.pipeline_item_id, isi.item_id, isi.shipped_qty, isi.uom
       FROM pur_import_shipment_items isi
       JOIN pur_import_shipments s ON s.id = isi.shipment_id
      WHERE s.pipeline_id = :pipelineId
        AND s.is_active = 'Y'
        AND s.deleted_at IS NULL
        AND s.status NOT IN ('DRAFT', 'CANCELLED')`,
    { pipelineId },
  );

  const shippedByPipelineItem = new Map();
  for (const sr of shippedRows || []) {
    const pItem =
      pItems.find((pi) => Number(pi.id) === Number(sr.pipeline_item_id)) ||
      pItems.find((pi) => Number(pi.item_id) === Number(sr.item_id));
    if (!pItem) continue;
    const convertedQty = await convertQtyToTargetUom(conn, {
      companyId: pipeline.company_id,
      itemId: pItem.item_id,
      qty: sr.shipped_qty,
      fromUom: sr.uom,
      toUom: pItem.uom,
    });
    shippedByPipelineItem.set(
      pItem.id,
      Number(shippedByPipelineItem.get(pItem.id) || 0) + convertedQty,
    );
  }

  let anyShipped = false;
  let allSupplied = true;
  for (const pi of pItems) {
    const proj = Number(pi.projected_qty || 0);
    const shipped = Number(shippedByPipelineItem.get(pi.id) || 0);
    if (shipped > 1e-6) anyShipped = true;
    if (shipped + 1e-6 < proj) allSupplied = false;
  }

  const nextStatus = !anyShipped
    ? (currentStatus === "SUBMITTED" ? "SUBMITTED" : "APPROVED")
    : allSupplied
      ? "FULLY_SUPPLIED"
      : "PARTIALLY_SUPPLIED";

  if (nextStatus !== currentStatus) {
    await execQuery(
      conn,
      `UPDATE pur_pipelines SET status = :nextStatus WHERE id = :pipelineId`,
      { nextStatus, pipelineId },
    );
  }
  return nextStatus;
}

export async function recalculateImportShipmentReceiptStatusTx(conn, shipmentId) {
  if (!shipmentId) return null;
  const sRows = await execQuery(
    conn,
    `SELECT id, company_id, pipeline_id, status
       FROM pur_import_shipments
      WHERE id = :shipmentId
      LIMIT 1`,
    { shipmentId },
  );
  const shipment = sRows?.[0];
  if (!shipment) return null;

  const items = await execQuery(
    conn,
    `SELECT id, item_id, shipped_qty, uom
       FROM pur_import_shipment_items
      WHERE shipment_id = :shipmentId`,
    { shipmentId },
  );

  const grnRows = await execQuery(
    conn,
    `SELECT d.import_shipment_item_id, d.item_id, d.uom,
            d.qty_received, d.qty_accepted, d.qty_rejected
       FROM inv_goods_receipt_note_details d
       JOIN inv_goods_receipt_notes g ON g.id = d.grn_id
      WHERE g.import_shipment_id = :shipmentId
        AND g.status IN ('APPROVED', 'POSTED')`,
    { shipmentId },
  );

  const totalsByShipmentItem = new Map();
  for (const gr of grnRows || []) {
    const targetItem =
      items.find((it) => Number(it.id) === Number(gr.import_shipment_item_id)) ||
      items.find((it) => Number(it.item_id) === Number(gr.item_id));
    if (!targetItem) continue;

    const rec = await convertQtyToTargetUom(conn, {
      companyId: shipment.company_id,
      itemId: targetItem.item_id,
      qty: gr.qty_received,
      fromUom: gr.uom,
      toUom: targetItem.uom,
    });
    const acc = await convertQtyToTargetUom(conn, {
      companyId: shipment.company_id,
      itemId: targetItem.item_id,
      qty: gr.qty_accepted,
      fromUom: gr.uom,
      toUom: targetItem.uom,
    });
    const rej = await convertQtyToTargetUom(conn, {
      companyId: shipment.company_id,
      itemId: targetItem.item_id,
      qty: gr.qty_rejected,
      fromUom: gr.uom,
      toUom: targetItem.uom,
    });

    const cur = totalsByShipmentItem.get(targetItem.id) || {
      received: 0,
      accepted: 0,
      rejected: 0,
    };
    cur.received += rec;
    cur.accepted += acc;
    cur.rejected += rej;
    totalsByShipmentItem.set(targetItem.id, cur);
  }

  let anyReceived = false;
  let allReceived = items.length > 0;
  for (const it of items) {
    const agg = totalsByShipmentItem.get(it.id) || {
      received: 0,
      accepted: 0,
      rejected: 0,
    };
    await execQuery(
      conn,
      `UPDATE pur_import_shipment_items
          SET received_qty = :received,
              accepted_qty = :accepted,
              rejected_qty = :rejected
        WHERE id = :id`,
      {
        id: it.id,
        received: agg.received,
        accepted: agg.accepted,
        rejected: agg.rejected,
      },
    );
    if (agg.received > 1e-6) anyReceived = true;
    if (agg.received + 1e-6 < Number(it.shipped_qty || 0)) allReceived = false;
  }

  const currentStatus = String(shipment.status || "DRAFT").toUpperCase();
  if (!["DRAFT", "CANCELLED"].includes(currentStatus)) {
    let nextStatus = currentStatus;
    if (anyReceived) {
      nextStatus = allReceived ? "FULLY_RECEIVED" : "PARTIALLY_RECEIVED";
    } else if (["PARTIALLY_RECEIVED", "FULLY_RECEIVED"].includes(currentStatus)) {
      nextStatus = "CUSTOMS_CLEARANCE";
    }
    if (nextStatus !== currentStatus) {
      await execQuery(
        conn,
        `UPDATE pur_import_shipments SET status = :nextStatus WHERE id = :shipmentId`,
        { nextStatus, shipmentId },
      );
    }
  }

  await recalculatePipelineStatusTx(conn, shipment.pipeline_id);
  return true;
}

async function recordPipelineRevisionTx(conn, { pipelineId, revisionNo, status, changeSummary, userId }) {
  const [hdrRows] = await conn.execute(
    `SELECT * FROM pur_pipelines WHERE id = :pipelineId LIMIT 1`,
    { pipelineId },
  );
  const [itemRows] = await conn.execute(
    `SELECT * FROM pur_pipeline_items WHERE pipeline_id = :pipelineId ORDER BY id ASC`,
    { pipelineId },
  );
  const snapshot = {
    header: hdrRows?.[0] || null,
    items: itemRows || [],
  };
  await conn.execute(
    `INSERT INTO pur_pipeline_revisions
      (pipeline_id, revision_no, status, change_summary, snapshot_json, revised_by)
     VALUES
      (:pipelineId, :revisionNo, :status, :changeSummary, :snapshotJson, :userId)`,
    {
      pipelineId,
      revisionNo,
      status,
      changeSummary: changeSummary || null,
      snapshotJson: JSON.stringify(snapshot),
      userId: userId || null,
    },
  );
}

// ============================================================================
// PROCUREMENT PIPELINE ENDPOINTS
// ============================================================================

export const getNextPipelineNo = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const next_no = await nextSequentialDocNo(null, {
      table: "pur_pipelines",
      column: "pipeline_no",
      prefix: "PP",
      companyId,
    });
    res.json({ next_no });
  } catch (err) {
    next(err);
  }
};

export const listPipelines = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId, branchIdsStr = "" } = req.scope || {};
    const {
      financial_year,
      supplier_id,
      status,
      search,
      page = 1,
      limit = 50,
    } = req.query || {};

    let where = `WHERE p.company_id = :companyId
                   AND p.is_active = 'Y'
                   AND p.deleted_at IS NULL
                   AND (:branchIdsStr = '' OR FIND_IN_SET(p.branch_id, :branchIdsStr))`;
    const params = { companyId, branchIdsStr };

    if (financial_year) {
      where += ` AND p.financial_year = :financial_year`;
      params.financial_year = String(financial_year);
    }
    if (supplier_id) {
      where += ` AND p.supplier_id = :supplier_id`;
      params.supplier_id = toNumber(supplier_id);
    }
    if (status) {
      where += ` AND p.status = :status`;
      params.status = String(status).toUpperCase();
    }
    if (search) {
      where += ` AND (p.pipeline_no LIKE :q OR p.title LIKE :q OR s.supplier_name LIKE :q)`;
      params.q = `%${String(search).trim()}%`;
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(200, parseInt(limit, 10) || 50));
    const offset = (pageNum - 1) * limitNum;

    const countRows = await query(
      `SELECT COUNT(*) AS total
         FROM pur_pipelines p
         LEFT JOIN pur_suppliers s ON s.id = p.supplier_id
        ${where}`,
      params,
    );
    const total = Number(countRows?.[0]?.total || 0);

    const rows = await query(
      `SELECT p.*,
              s.supplier_name,
              s.supplier_code,
              c.code AS currency_code,
              u.username AS created_by_name,
              COALESCE(sh.shipment_count, 0) AS shipment_count,
              COALESCE(sh.total_shipped_qty, 0) AS total_shipped_qty,
              COALESCE(sh.total_received_qty, 0) AS total_received_qty,
              COALESCE(sh.total_accepted_qty, 0) AS total_accepted_qty,
              COALESCE(sh.total_rejected_qty, 0) AS total_rejected_qty,
              GREATEST(0, p.total_projected_qty - COALESCE(sh.total_shipped_qty, 0)) AS outstanding_qty
         FROM pur_pipelines p
         LEFT JOIN pur_suppliers s ON s.id = p.supplier_id
         LEFT JOIN fin_currencies c ON c.id = p.currency_id
         LEFT JOIN adm_users u ON u.id = p.created_by
         LEFT JOIN (
           SELECT s2.pipeline_id,
                  COUNT(DISTINCT s2.id) AS shipment_count,
                  COALESCE(SUM(isi.shipped_qty), 0) AS total_shipped_qty,
                  COALESCE(SUM(isi.received_qty), 0) AS total_received_qty,
                  COALESCE(SUM(isi.accepted_qty), 0) AS total_accepted_qty,
                  COALESCE(SUM(isi.rejected_qty), 0) AS total_rejected_qty
             FROM pur_import_shipments s2
             LEFT JOIN pur_import_shipment_items isi ON isi.shipment_id = s2.id
            WHERE s2.is_active = 'Y'
              AND s2.deleted_at IS NULL
              AND s2.status NOT IN ('DRAFT', 'CANCELLED')
            GROUP BY s2.pipeline_id
         ) sh ON sh.pipeline_id = p.id
        ${where}
        ORDER BY p.pipeline_date DESC, p.id DESC
        LIMIT :limit OFFSET :offset`,
      { ...params, limit: limitNum, offset },
    );

    res.json({
      items: rows || [],
      pagination: {
        page: pageNum,
        pageSize: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getPipelineById = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId, branchIdsStr = "" } = req.scope || {};
    const id = toNumber(req.params.id);
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid pipeline ID");

    const hdrRows = await query(
      `SELECT p.*,
              s.supplier_name, s.supplier_code, s.email AS supplier_email, s.phone AS supplier_phone, s.country AS supplier_country,
              c.code AS currency_code, c.name AS currency_name,
              u.username AS created_by_name,
              us.username AS submitted_by_name
         FROM pur_pipelines p
         LEFT JOIN pur_suppliers s ON s.id = p.supplier_id
         LEFT JOIN fin_currencies c ON c.id = p.currency_id
         LEFT JOIN adm_users u ON u.id = p.created_by
         LEFT JOIN adm_users us ON us.id = p.submitted_by
        WHERE p.id = :id
          AND p.company_id = :companyId
          AND p.is_active = 'Y'
          AND p.deleted_at IS NULL
          AND (:branchIdsStr = '' OR FIND_IN_SET(p.branch_id, :branchIdsStr))
        LIMIT 1`,
      { id, companyId, branchIdsStr },
    );
    const pipeline = hdrRows?.[0];
    if (!pipeline) throw httpError(404, "NOT_FOUND", "Procurement pipeline not found");

    const rawItems = await query(
      `SELECT pi.*, i.item_code, i.item_name
         FROM pur_pipeline_items pi
         LEFT JOIN inv_items i ON i.id = pi.item_id
        WHERE pi.pipeline_id = :id
        ORDER BY pi.id ASC`,
      { id },
    );

    const shipmentItems = await query(
      `SELECT isi.pipeline_item_id, isi.item_id, isi.uom,
              isi.shipped_qty, isi.received_qty, isi.accepted_qty, isi.rejected_qty
         FROM pur_import_shipment_items isi
         JOIN pur_import_shipments s ON s.id = isi.shipment_id
        WHERE s.pipeline_id = :id
          AND s.is_active = 'Y'
          AND s.deleted_at IS NULL
          AND s.status NOT IN ('DRAFT', 'CANCELLED')`,
      { id },
    );

    const items = [];
    for (const pi of rawItems || []) {
      let shippedQty = 0;
      let receivedQty = 0;
      let acceptedQty = 0;
      let rejectedQty = 0;
      for (const si of shipmentItems || []) {
        const matches =
          (si.pipeline_item_id && Number(si.pipeline_item_id) === Number(pi.id)) ||
          (!si.pipeline_item_id && Number(si.item_id) === Number(pi.item_id));
        if (!matches) continue;
        shippedQty += await convertQtyToTargetUom(null, {
          companyId,
          itemId: pi.item_id,
          qty: si.shipped_qty,
          fromUom: si.uom,
          toUom: pi.uom,
        });
        receivedQty += await convertQtyToTargetUom(null, {
          companyId,
          itemId: pi.item_id,
          qty: si.received_qty,
          fromUom: si.uom,
          toUom: pi.uom,
        });
        acceptedQty += await convertQtyToTargetUom(null, {
          companyId,
          itemId: pi.item_id,
          qty: si.accepted_qty,
          fromUom: si.uom,
          toUom: pi.uom,
        });
        rejectedQty += await convertQtyToTargetUom(null, {
          companyId,
          itemId: pi.item_id,
          qty: si.rejected_qty,
          fromUom: si.uom,
          toUom: pi.uom,
        });
      }
      const projected = Number(pi.projected_qty || 0);
      let parsedAllocations = {};
      if (pi.period_allocations) {
        try {
          parsedAllocations =
            typeof pi.period_allocations === "string"
              ? JSON.parse(pi.period_allocations)
              : pi.period_allocations;
        } catch {
          parsedAllocations = {};
        }
      }
      items.push({
        ...pi,
        period_allocations: parsedAllocations,
        shipped_qty: shippedQty,
        outstanding_qty: Math.max(0, projected - shippedQty),
        received_qty: receivedQty,
        accepted_qty: acceptedQty,
        rejected_qty: rejectedQty,
        in_transit_qty: Math.max(0, shippedQty - receivedQty),
      });
    }

    const shipments = await query(
      `SELECT s.*,
              COALESCE(SUM(isi.shipped_qty), 0) AS total_shipped_qty,
              COALESCE(SUM(isi.received_qty), 0) AS total_received_qty,
              COALESCE(SUM(isi.accepted_qty), 0) AS total_accepted_qty,
              COALESCE(SUM(isi.rejected_qty), 0) AS total_rejected_qty
         FROM pur_import_shipments s
         LEFT JOIN pur_import_shipment_items isi ON isi.shipment_id = s.id
        WHERE s.pipeline_id = :id
          AND s.is_active = 'Y'
          AND s.deleted_at IS NULL
        GROUP BY s.id
        ORDER BY s.shipment_date DESC, s.id DESC`,
      { id },
    );

    const revisions = await query(
      `SELECT r.id, r.pipeline_id, r.revision_no, r.status, r.change_summary, r.revised_by, r.revised_at,
              u.username AS revised_by_name
         FROM pur_pipeline_revisions r
         LEFT JOIN adm_users u ON u.id = r.revised_by
        WHERE r.pipeline_id = :id
        ORDER BY r.revision_no DESC, r.id DESC`,
      { id },
    );

    res.json({
      item: {
        ...pipeline,
        items,
        shipments: shipments || [],
        revisions: revisions || [],
      },
    });
  } catch (err) {
    next(err);
  }
};

export const createPipeline = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await ensurePipelineShipmentTables();
    const { companyId, branchId = 1 } = req.scope || {};
    const userId = toNumber(req.scope?.userId ?? req.user?.sub);
    const body = req.body || {};

    const title = String(body.title || "").trim();
    const pipelineDate = toDateOnly(body.pipeline_date || new Date());
    const financialYear =
      String(body.financial_year || "").trim() ||
      (pipelineDate ? pipelineDate.slice(0, 4) : String(new Date().getFullYear()));
    const supplierId = toNumber(body.supplier_id);
    const supplyPeriodType = ["MONTHLY", "QUARTERLY", "ANNUAL", "IRREGULAR"].includes(
      String(body.supply_period_type || "IRREGULAR").toUpperCase(),
    )
      ? String(body.supply_period_type || "IRREGULAR").toUpperCase()
      : "IRREGULAR";
    const expectedSupplyPeriod = body.expected_supply_period
      ? String(body.expected_supply_period).trim()
      : null;
    const currencyId = toNumber(body.currency_id) || null;
    const exchangeRate = Number(body.exchange_rate || 1) || 1;
    const demandForecastRef = body.demand_forecast_ref
      ? String(body.demand_forecast_ref).trim()
      : null;
    const remarks = body.remarks ? String(body.remarks) : null;
    const items = Array.isArray(body.items) ? body.items : [];

    if (!title || !supplierId || !pipelineDate) {
      throw httpError(
        400,
        "VALIDATION_ERROR",
        "title, supplier_id, and pipeline_date are required",
      );
    }
    if (!items.length) {
      throw httpError(
        400,
        "VALIDATION_ERROR",
        "At least one product line item is required",
      );
    }

    let totalProjectedQty = 0;
    let totalEstimatedAmount = 0;
    const normalizedItems = [];
    for (const row of items) {
      const itemId = toNumber(row.item_id);
      const projectedQty = Number(row.projected_qty || 0);
      const estPrice = Number(row.estimated_unit_price || 0);
      if (!itemId || !(projectedQty > 0)) {
        throw httpError(
          400,
          "VALIDATION_ERROR",
          "Each pipeline item must have a valid item_id and projected_qty > 0",
        );
      }
      const lineTotal = Math.round(projectedQty * estPrice * 100) / 100;
      totalProjectedQty += projectedQty;
      totalEstimatedAmount += lineTotal;
      normalizedItems.push({
        item_id: itemId,
        item_description: row.item_description ? String(row.item_description) : null,
        projected_qty: projectedQty,
        uom: String(row.uom || "PCS").trim(),
        estimated_unit_price: estPrice,
        estimated_total_amount: lineTotal,
        supply_period_label: row.supply_period_label
          ? String(row.supply_period_label)
          : null,
        period_allocations: row.period_allocations
          ? JSON.stringify(row.period_allocations)
          : null,
        remarks: row.remarks ? String(row.remarks) : null,
      });
    }

    // Check if an active approval workflow is configured for Procurement Pipelines
    let hasActiveWorkflow = false;
    try {
      const wfRows = await query(
        `SELECT COUNT(*) AS cnt
           FROM adm_workflows
          WHERE company_id = :companyId
            AND is_active = 1
            AND (
              document_route IN ('/purchase/procurement-pipelines', '/purchase/pipelines')
              OR UPPER(REPLACE(document_type, ' ', '_')) IN ('PROCUREMENT_PIPELINE', 'PURCHASE_PIPELINE', 'PIPELINE')
            )`,
        { companyId },
      );
      hasActiveWorkflow = Number(wfRows?.[0]?.cnt || 0) > 0;
    } catch {
      hasActiveWorkflow = false;
    }

    const requestedStatus = String(body.status || "").toUpperCase();
    const initialStatus =
      requestedStatus === "SUBMITTED"
        ? "SUBMITTED"
        : hasActiveWorkflow
          ? "DRAFT"
          : "APPROVED";

    await conn.beginTransaction();

    const pipelineNo =
      (body.pipeline_no && String(body.pipeline_no).trim()) ||
      (await nextSequentialDocNo(conn, {
        table: "pur_pipelines",
        column: "pipeline_no",
        prefix: "PP",
        companyId,
      }));

    const [hdrRes] = await conn.execute(
      `INSERT INTO pur_pipelines (
        company_id, branch_id, pipeline_no, title, financial_year, supplier_id,
        pipeline_date, supply_period_type, expected_supply_period, currency_id,
        exchange_rate, total_projected_qty, total_estimated_amount, status,
        revision_no, demand_forecast_ref, remarks,
        submitted_by, submitted_at, created_by, updated_by
      ) VALUES (
        :companyId, :branchId, :pipelineNo, :title, :financialYear, :supplierId,
        :pipelineDate, :supplyPeriodType, :expectedSupplyPeriod, :currencyId,
        :exchangeRate, :totalProjectedQty, :totalEstimatedAmount, :status,
        1, :demandForecastRef, :remarks,
        :submittedBy, :submittedAt, :userId, :userId
      )`,
      {
        companyId,
        branchId,
        pipelineNo,
        title,
        financialYear,
        supplierId,
        pipelineDate,
        supplyPeriodType,
        expectedSupplyPeriod,
        currencyId,
        exchangeRate,
        totalProjectedQty,
        totalEstimatedAmount: Math.round(totalEstimatedAmount * 100) / 100,
        status: initialStatus,
        demandForecastRef,
        remarks,
        submittedBy: initialStatus === "SUBMITTED" ? userId : null,
        submittedAt: initialStatus === "SUBMITTED" ? new Date() : null,
        userId,
      },
    );
    const pipelineId = hdrRes.insertId;

    for (const item of normalizedItems) {
      await conn.execute(
        `INSERT INTO pur_pipeline_items (
          pipeline_id, item_id, item_description, projected_qty, uom,
          estimated_unit_price, estimated_total_amount, supply_period_label,
          period_allocations, remarks, created_by
        ) VALUES (
          :pipelineId, :item_id, :item_description, :projected_qty, :uom,
          :estimated_unit_price, :estimated_total_amount, :supply_period_label,
          :period_allocations, :remarks, :userId
        )`,
        { pipelineId, ...item, userId },
      );
    }

    await recordPipelineRevisionTx(conn, {
      pipelineId,
      revisionNo: 1,
      status: initialStatus,
      changeSummary: "Initial pipeline created",
      userId,
    });

    await conn.commit();
    res.status(201).json({ id: pipelineId, pipeline_no: pipelineNo, status: initialStatus });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    next(err);
  } finally {
    if (conn) conn.release();
  }
};

export const updatePipeline = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await ensurePipelineShipmentTables();
    const { companyId, branchIdsStr = "" } = req.scope || {};
    const userId = toNumber(req.scope?.userId ?? req.user?.sub);
    const id = toNumber(req.params.id);
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid pipeline ID");

    const body = req.body || {};
    await conn.beginTransaction();

    const [currRows] = await conn.execute(
      `SELECT * FROM pur_pipelines
        WHERE id = :id
          AND company_id = :companyId
          AND is_active = 'Y'
          AND deleted_at IS NULL
          AND (:branchIdsStr = '' OR FIND_IN_SET(branch_id, :branchIdsStr))
        FOR UPDATE`,
      { id, companyId, branchIdsStr },
    );
    const curr = currRows?.[0];
    if (!curr) throw httpError(404, "NOT_FOUND", "Procurement pipeline not found");
    if (["CLOSED", "CANCELLED"].includes(String(curr.status).toUpperCase())) {
      throw httpError(400, "BAD_REQUEST", "Cannot edit a CLOSED or CANCELLED pipeline");
    }

    const title = String(body.title ?? curr.title).trim();
    const financialYear = String(body.financial_year ?? curr.financial_year).trim();
    const supplierId = toNumber(body.supplier_id ?? curr.supplier_id);
    const pipelineDate = toDateOnly(body.pipeline_date ?? curr.pipeline_date);
    const supplyPeriodType = ["MONTHLY", "QUARTERLY", "ANNUAL", "IRREGULAR"].includes(
      String(body.supply_period_type ?? curr.supply_period_type).toUpperCase(),
    )
      ? String(body.supply_period_type ?? curr.supply_period_type).toUpperCase()
      : "IRREGULAR";
    const expectedSupplyPeriod =
      body.expected_supply_period !== undefined
        ? body.expected_supply_period || null
        : curr.expected_supply_period;
    const currencyId =
      body.currency_id !== undefined ? toNumber(body.currency_id) : curr.currency_id;
    const exchangeRate = Number(body.exchange_rate ?? curr.exchange_rate) || 1;
    const demandForecastRef =
      body.demand_forecast_ref !== undefined
        ? body.demand_forecast_ref || null
        : curr.demand_forecast_ref;
    const remarks = body.remarks !== undefined ? body.remarks : curr.remarks;

    const items = Array.isArray(body.items) ? body.items : null;
    let totalProjectedQty = Number(curr.total_projected_qty || 0);
    let totalEstimatedAmount = Number(curr.total_estimated_amount || 0);

    if (items) {
      if (!items.length) {
        throw httpError(400, "VALIDATION_ERROR", "At least one product item is required");
      }
      totalProjectedQty = 0;
      totalEstimatedAmount = 0;

      // Check existing shipped quantities against each pipeline item so revisions don't drop below already-shipped
      const [existingItems] = await conn.execute(
        `SELECT id, item_id, uom FROM pur_pipeline_items WHERE pipeline_id = :id`,
        { id },
      );
      const existingById = new Map(existingItems.map((r) => [Number(r.id), r]));
      const keepIds = new Set();

      for (const row of items) {
        const rowId = toNumber(row.id);
        const itemId = toNumber(row.item_id);
        const projectedQty = Number(row.projected_qty || 0);
        const estPrice = Number(row.estimated_unit_price || 0);
        if (!itemId || !(projectedQty > 0)) {
          throw httpError(400, "VALIDATION_ERROR", "Valid item_id and projected_qty > 0 required");
        }
        const lineTotal = Math.round(projectedQty * estPrice * 100) / 100;
        totalProjectedQty += projectedQty;
        totalEstimatedAmount += lineTotal;

        const uom = String(row.uom || "PCS").trim();
        const allocJson = row.period_allocations
          ? JSON.stringify(row.period_allocations)
          : null;

        if (rowId && existingById.has(rowId)) {
          keepIds.add(rowId);
          await conn.execute(
            `UPDATE pur_pipeline_items
                SET item_id = :item_id,
                    item_description = :item_description,
                    projected_qty = :projected_qty,
                    uom = :uom,
                    estimated_unit_price = :estimated_unit_price,
                    estimated_total_amount = :estimated_total_amount,
                    supply_period_label = :supply_period_label,
                    period_allocations = :period_allocations,
                    remarks = :remarks
              WHERE id = :rowId AND pipeline_id = :id`,
            {
              rowId,
              id,
              item_id: itemId,
              item_description: row.item_description || null,
              projected_qty: projectedQty,
              uom,
              estimated_unit_price: estPrice,
              estimated_total_amount: lineTotal,
              supply_period_label: row.supply_period_label || null,
              period_allocations: allocJson,
              remarks: row.remarks || null,
            },
          );
        } else {
          const [ins] = await conn.execute(
            `INSERT INTO pur_pipeline_items (
              pipeline_id, item_id, item_description, projected_qty, uom,
              estimated_unit_price, estimated_total_amount, supply_period_label,
              period_allocations, remarks, created_by
            ) VALUES (
              :id, :item_id, :item_description, :projected_qty, :uom,
              :estimated_unit_price, :estimated_total_amount, :supply_period_label,
              :period_allocations, :remarks, :userId
            )`,
            {
              id,
              item_id: itemId,
              item_description: row.item_description || null,
              projected_qty: projectedQty,
              uom,
              estimated_unit_price: estPrice,
              estimated_total_amount: lineTotal,
              supply_period_label: row.supply_period_label || null,
              period_allocations: allocJson,
              remarks: row.remarks || null,
              userId,
            },
          );
          keepIds.add(ins.insertId);
        }
      }

      for (const old of existingItems) {
        if (!keepIds.has(Number(old.id))) {
          const [shippedRefs] = await conn.execute(
            `SELECT COUNT(*) AS cnt
               FROM pur_import_shipment_items isi
               JOIN pur_import_shipments s ON s.id = isi.shipment_id
              WHERE isi.pipeline_item_id = :oldId
                AND s.is_active = 'Y'
                AND s.deleted_at IS NULL
                AND s.status <> 'CANCELLED'`,
            { oldId: old.id },
          );
          if (Number(shippedRefs?.[0]?.cnt || 0) > 0) {
            throw httpError(
              400,
              "VALIDATION_ERROR",
              "Cannot remove a pipeline item that already has active import shipments",
            );
          }
          await conn.execute(`DELETE FROM pur_pipeline_items WHERE id = :oldId`, {
            oldId: old.id,
          });
        }
      }
    }

    const nextRevisionNo = Number(curr.revision_no || 1) + 1;
    await conn.execute(
      `UPDATE pur_pipelines
          SET title = :title,
              financial_year = :financialYear,
              supplier_id = :supplierId,
              pipeline_date = :pipelineDate,
              supply_period_type = :supplyPeriodType,
              expected_supply_period = :expectedSupplyPeriod,
              currency_id = :currencyId,
              exchange_rate = :exchangeRate,
              total_projected_qty = :totalProjectedQty,
              total_estimated_amount = :totalEstimatedAmount,
              revision_no = :nextRevisionNo,
              demand_forecast_ref = :demandForecastRef,
              remarks = :remarks,
              updated_by = :userId
        WHERE id = :id`,
      {
        id,
        title,
        financialYear,
        supplierId,
        pipelineDate,
        supplyPeriodType,
        expectedSupplyPeriod,
        currencyId,
        exchangeRate,
        totalProjectedQty,
        totalEstimatedAmount: Math.round(totalEstimatedAmount * 100) / 100,
        nextRevisionNo,
        demandForecastRef,
        remarks,
        userId,
      },
    );

    const updatedStatus = await recalculatePipelineStatusTx(conn, id);
    await recordPipelineRevisionTx(conn, {
      pipelineId: id,
      revisionNo: nextRevisionNo,
      status: updatedStatus || curr.status,
      changeSummary: body.change_summary || "Pipeline updated",
      userId,
    });

    await conn.commit();
    res.json({ id, revision_no: nextRevisionNo, status: updatedStatus || curr.status });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    next(err);
  } finally {
    if (conn) conn.release();
  }
};

export const submitPipeline = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await ensurePipelineShipmentTables();
    const { companyId, branchIdsStr = "" } = req.scope || {};
    const userId = toNumber(req.scope?.userId ?? req.user?.sub);
    const id = toNumber(req.params.id);
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid pipeline ID");

    await conn.beginTransaction();
    const [rows] = await conn.execute(
      `SELECT * FROM pur_pipelines
        WHERE id = :id AND company_id = :companyId AND is_active = 'Y' AND deleted_at IS NULL
          AND (:branchIdsStr = '' OR FIND_IN_SET(branch_id, :branchIdsStr))
        FOR UPDATE`,
      { id, companyId, branchIdsStr },
    );
    const curr = rows?.[0];
    if (!curr) throw httpError(404, "NOT_FOUND", "Procurement pipeline not found");
    if (String(curr.status).toUpperCase() !== "DRAFT") {
      throw httpError(400, "BAD_REQUEST", "Only DRAFT pipelines can be submitted");
    }

    const nextRev = Number(curr.revision_no || 1) + 1;
    await conn.execute(
      `UPDATE pur_pipelines
          SET status = 'SUBMITTED',
              submitted_by = :userId,
              submitted_at = NOW(),
              revision_no = :nextRev,
              updated_by = :userId
        WHERE id = :id`,
      { id, userId, nextRev },
    );

    await recordPipelineRevisionTx(conn, {
      pipelineId: id,
      revisionNo: nextRev,
      status: "SUBMITTED",
      changeSummary: "Pipeline submitted to manufacturer",
      userId,
    });

    await conn.commit();
    res.json({ id, status: "SUBMITTED", revision_no: nextRev });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    next(err);
  } finally {
    if (conn) conn.release();
  }
};

export const updatePipelineStatus = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await ensurePipelineShipmentTables();
    const { companyId, branchIdsStr = "" } = req.scope || {};
    const userId = toNumber(req.scope?.userId ?? req.user?.sub);
    const id = toNumber(req.params.id);
    const nextStatus = String(req.body?.status || "").toUpperCase();
    const reason = req.body?.reason ? String(req.body.reason) : "";
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid pipeline ID");
    if (!["CLOSED", "CANCELLED"].includes(nextStatus)) {
      throw httpError(400, "VALIDATION_ERROR", "Status must be CLOSED or CANCELLED");
    }

    await conn.beginTransaction();
    const [rows] = await conn.execute(
      `SELECT * FROM pur_pipelines
        WHERE id = :id AND company_id = :companyId AND is_active = 'Y' AND deleted_at IS NULL
          AND (:branchIdsStr = '' OR FIND_IN_SET(branch_id, :branchIdsStr))
        FOR UPDATE`,
      { id, companyId, branchIdsStr },
    );
    const curr = rows?.[0];
    if (!curr) throw httpError(404, "NOT_FOUND", "Procurement pipeline not found");

    if (nextStatus === "CANCELLED") {
      const currStatus = String(curr.status || "").toUpperCase();
      if (["APPROVED", "SUBMITTED", "PARTIALLY_SUPPLIED", "FULLY_SUPPLIED"].includes(currStatus)) {
        const uid = Number(userId || 0);
        let canCancelApproved = uid === 1;
        if (!canCancelApproved && uid > 0) {
          const excRows = await query(
            `SELECT effect, permission_code
               FROM adm_exceptional_permissions
              WHERE user_id = :uid
                AND is_active = 1
                AND permission_code IN ('PURCHASE.PIPELINE.CANCEL', 'PURCHASE.ORDER.CANCEL')`,
            { uid },
          ).catch(() => []);
          const denied = excRows.some((r) => String(r.effect || "").toUpperCase() === "DENY");
          const allowed = excRows.some((r) => String(r.effect || "").toUpperCase() === "ALLOW");
          canCancelApproved = !denied && allowed;
        }
        if (!canCancelApproved) {
          throw httpError(
            403,
            "FORBIDDEN",
            "Exceptional permission (PURCHASE.PIPELINE.CANCEL) is required to cancel an approved procurement pipeline.",
          );
        }
      }

      const [activeShipments] = await conn.execute(
        `SELECT COUNT(*) AS cnt
           FROM pur_import_shipments
          WHERE pipeline_id = :id
            AND is_active = 'Y'
            AND deleted_at IS NULL
            AND status NOT IN ('DRAFT', 'CANCELLED')`,
        { id },
      );
      if (Number(activeShipments?.[0]?.cnt || 0) > 0) {
        throw httpError(
          400,
          "BAD_REQUEST",
          "Cannot cancel a pipeline with active import shipments. Cancel shipments first.",
        );
      }
    }

    const nextRev = Number(curr.revision_no || 1) + 1;
    await conn.execute(
      `UPDATE pur_pipelines
          SET status = :nextStatus,
              revision_no = :nextRev,
              updated_by = :userId
        WHERE id = :id`,
      { id, nextStatus, nextRev, userId },
    );

    await recordPipelineRevisionTx(conn, {
      pipelineId: id,
      revisionNo: nextRev,
      status: nextStatus,
      changeSummary: reason || `Pipeline marked ${nextStatus}`,
      userId,
    });

    await conn.commit();
    res.json({ id, status: nextStatus, revision_no: nextRev });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    next(err);
  } finally {
    if (conn) conn.release();
  }
};

// ============================================================================
// IMPORT SHIPMENT ENDPOINTS
// ============================================================================

export const getNextImportShipmentNo = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const next_no = await nextSequentialDocNo(null, {
      table: "pur_import_shipments",
      column: "shipment_no",
      prefix: "ISH",
      companyId,
    });
    res.json({ next_no });
  } catch (err) {
    next(err);
  }
};

export const listImportShipments = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId, branchIdsStr = "" } = req.scope || {};
    const {
      pipeline_id,
      supplier_id,
      status,
      shipment_method,
      search,
      page = 1,
      limit = 50,
    } = req.query || {};

    let where = `WHERE s.company_id = :companyId
                   AND s.is_active = 'Y'
                   AND s.deleted_at IS NULL
                   AND (:branchIdsStr = '' OR FIND_IN_SET(s.branch_id, :branchIdsStr))`;
    const params = { companyId, branchIdsStr };

    if (pipeline_id) {
      where += ` AND s.pipeline_id = :pipeline_id`;
      params.pipeline_id = toNumber(pipeline_id);
    }
    if (supplier_id) {
      where += ` AND s.supplier_id = :supplier_id`;
      params.supplier_id = toNumber(supplier_id);
    }
    if (status) {
      where += ` AND s.status = :status`;
      params.status = String(status).toUpperCase();
    }
    if (shipment_method) {
      where += ` AND s.shipment_method = :shipment_method`;
      params.shipment_method = String(shipment_method).toUpperCase();
    }
    if (search) {
      where += ` AND (s.shipment_no LIKE :q OR p.pipeline_no LIKE :q OR sup.supplier_name LIKE :q OR s.bill_of_lading_no LIKE :q OR s.vessel_flight_no LIKE :q)`;
      params.q = `%${String(search).trim()}%`;
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(200, parseInt(limit, 10) || 50));
    const offset = (pageNum - 1) * limitNum;

    const countRows = await query(
      `SELECT COUNT(*) AS total
         FROM pur_import_shipments s
         LEFT JOIN pur_pipelines p ON p.id = s.pipeline_id
         LEFT JOIN pur_suppliers sup ON sup.id = s.supplier_id
        ${where}`,
      params,
    );
    const total = Number(countRows?.[0]?.total || 0);

    const rows = await query(
      `SELECT s.*,
              p.pipeline_no,
              p.title AS pipeline_title,
              p.financial_year,
              sup.supplier_name,
              sup.supplier_code,
              u.username AS created_by_name,
              COALESCE(agg.total_shipped_qty, 0) AS total_shipped_qty,
              COALESCE(agg.total_received_qty, 0) AS total_received_qty,
              COALESCE(agg.total_accepted_qty, 0) AS total_accepted_qty,
              COALESCE(agg.total_rejected_qty, 0) AS total_rejected_qty
         FROM pur_import_shipments s
         LEFT JOIN pur_pipelines p ON p.id = s.pipeline_id
         LEFT JOIN pur_suppliers sup ON sup.id = s.supplier_id
         LEFT JOIN adm_users u ON u.id = s.created_by
         LEFT JOIN (
           SELECT shipment_id,
                  COALESCE(SUM(shipped_qty), 0) AS total_shipped_qty,
                  COALESCE(SUM(received_qty), 0) AS total_received_qty,
                  COALESCE(SUM(accepted_qty), 0) AS total_accepted_qty,
                  COALESCE(SUM(rejected_qty), 0) AS total_rejected_qty
             FROM pur_import_shipment_items
            GROUP BY shipment_id
         ) agg ON agg.shipment_id = s.id
        ${where}
        ORDER BY s.shipment_date DESC, s.id DESC
        LIMIT :limit OFFSET :offset`,
      { ...params, limit: limitNum, offset },
    );

    res.json({
      items: rows || [],
      pagination: {
        page: pageNum,
        pageSize: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getImportShipmentById = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId, branchIdsStr = "" } = req.scope || {};
    const id = toNumber(req.params.id);
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid shipment ID");

    const hdrRows = await query(
      `SELECT s.*,
              p.pipeline_no, p.title AS pipeline_title, p.financial_year, p.currency_id, p.exchange_rate,
              c.code AS currency_code,
              sup.supplier_name, sup.supplier_code,
              u.username AS created_by_name
         FROM pur_import_shipments s
         LEFT JOIN pur_pipelines p ON p.id = s.pipeline_id
         LEFT JOIN fin_currencies c ON c.id = p.currency_id
         LEFT JOIN pur_suppliers sup ON sup.id = s.supplier_id
         LEFT JOIN adm_users u ON u.id = s.created_by
        WHERE s.id = :id
          AND s.company_id = :companyId
          AND s.is_active = 'Y'
          AND s.deleted_at IS NULL
          AND (:branchIdsStr = '' OR FIND_IN_SET(s.branch_id, :branchIdsStr))
        LIMIT 1`,
      { id, companyId, branchIdsStr },
    );
    const shipment = hdrRows?.[0];
    if (!shipment) throw httpError(404, "NOT_FOUND", "Import shipment not found");

    const rawItems = await query(
      `SELECT isi.*, i.item_code, i.item_name
         FROM pur_import_shipment_items isi
         LEFT JOIN inv_items i ON i.id = isi.item_id
        WHERE isi.shipment_id = :id
        ORDER BY isi.id ASC`,
      { id },
    );

    // Compute live cumulative shipped & outstanding for each item
    const items = [];
    for (const it of rawItems || []) {
      const otherShippedRows = await query(
        `SELECT isi2.shipped_qty, isi2.uom
           FROM pur_import_shipment_items isi2
           JOIN pur_import_shipments s2 ON s2.id = isi2.shipment_id
          WHERE s2.pipeline_id = :pipelineId
            AND s2.id <> :shipmentId
            AND s2.is_active = 'Y'
            AND s2.deleted_at IS NULL
            AND s2.status NOT IN ('DRAFT', 'CANCELLED')
            AND (
              (:pItemId IS NOT NULL AND isi2.pipeline_item_id = :pItemId)
              OR (:pItemId IS NULL AND isi2.item_id = :itemId)
            )`,
        {
          pipelineId: shipment.pipeline_id,
          shipmentId: id,
          pItemId: it.pipeline_item_id || null,
          itemId: it.item_id,
        },
      );
      let otherShipped = 0;
      for (const os of otherShippedRows || []) {
        otherShipped += await convertQtyToTargetUom(null, {
          companyId,
          itemId: it.item_id,
          qty: os.shipped_qty,
          fromUom: os.uom,
          toUom: it.uom,
        });
      }
      const isConfirmed = !["DRAFT", "CANCELLED"].includes(
        String(shipment.status).toUpperCase(),
      );
      const currentQty = Number(it.shipped_qty || 0);
      const cumulativeShipped = isConfirmed ? otherShipped + currentQty : otherShipped;
      const pipelineQty = Number(it.pipeline_qty || 0);

      items.push({
        ...it,
        previously_shipped_qty: otherShipped,
        cumulative_shipped_qty: cumulativeShipped,
        outstanding_pipeline_qty: Math.max(0, pipelineQty - cumulativeShipped),
        remaining_to_receive_qty: Math.max(0, currentQty - Number(it.received_qty || 0)),
      });
    }

    const grns = await query(
      `SELECT g.id, g.grn_no, g.grn_date, g.status, w.warehouse_name,
              COALESCE(SUM(d.qty_received), 0) AS qty_received,
              COALESCE(SUM(d.qty_accepted), 0) AS qty_accepted,
              COALESCE(SUM(d.qty_rejected), 0) AS qty_rejected
         FROM inv_goods_receipt_notes g
         LEFT JOIN inv_warehouses w ON w.id = g.warehouse_id
         LEFT JOIN inv_goods_receipt_note_details d ON d.grn_id = g.id
        WHERE g.import_shipment_id = :id
        GROUP BY g.id
        ORDER BY g.grn_date DESC, g.id DESC`,
      { id },
    );

    const bills = await query(
      `SELECT b.id, b.bill_no, b.bill_date, b.net_amount, b.status, b.payment_status
         FROM pur_bills b
        WHERE b.import_shipment_id = :id
        ORDER BY b.bill_date DESC, b.id DESC`,
      { id },
    );

    res.json({
      item: {
        ...shipment,
        items,
        grns: grns || [],
        bills: bills || [],
      },
    });
  } catch (err) {
    next(err);
  }
};

export const createImportShipment = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await ensurePipelineShipmentTables();
    const { companyId, branchId = 1 } = req.scope || {};
    const userId = toNumber(req.scope?.userId ?? req.user?.sub);
    const body = req.body || {};

    const pipelineId = toNumber(body.pipeline_id);
    const shipmentDate = toDateOnly(body.shipment_date || new Date());
    const shipmentMethod = ["SEA", "AIR", "LAND"].includes(
      String(body.shipment_method || "SEA").toUpperCase(),
    )
      ? String(body.shipment_method || "SEA").toUpperCase()
      : "SEA";
    const status = String(body.status || "PREPARED").toUpperCase();
    const validStatuses = [
      "DRAFT",
      "PREPARED",
      "SHIPPED",
      "IN_TRANSIT",
      "ARRIVED_AT_PORT",
      "CUSTOMS_CLEARANCE",
    ];
    if (!validStatuses.includes(status)) {
      throw httpError(400, "VALIDATION_ERROR", `Invalid initial shipment status: ${status}`);
    }

    const items = Array.isArray(body.items) ? body.items : [];
    if (!pipelineId || !shipmentDate || !items.length) {
      throw httpError(
        400,
        "VALIDATION_ERROR",
        "pipeline_id, shipment_date, and at least one shipment item are required",
      );
    }

    const overShipmentApproved = Boolean(body.over_shipment_approved);
    if (overShipmentApproved && !isAuthorizedForOverShipment(req)) {
      throw httpError(
        403,
        "FORBIDDEN",
        "You are not authorized to approve over-shipment quantities",
      );
    }

    await conn.beginTransaction();

    // Lock pipeline and its items to prevent concurrent over-shipment race conditions
    const [pRows] = await conn.execute(
      `SELECT * FROM pur_pipelines
        WHERE id = :pipelineId
          AND company_id = :companyId
          AND is_active = 'Y'
          AND deleted_at IS NULL
        FOR UPDATE`,
      { pipelineId, companyId },
    );
    const pipeline = pRows?.[0];
    if (!pipeline) throw httpError(404, "NOT_FOUND", "Procurement pipeline not found");
    if (["DRAFT", "PENDING_APPROVAL", "CLOSED", "CANCELLED"].includes(String(pipeline.status).toUpperCase())) {
      throw httpError(
        400,
        "BAD_REQUEST",
        `Cannot create import shipment against a ${pipeline.status} pipeline. Approve or submit the pipeline first.`,
      );
    }

    const [pItemRows] = await conn.execute(
      `SELECT * FROM pur_pipeline_items WHERE pipeline_id = :pipelineId FOR UPDATE`,
      { pipelineId },
    );
    const pItemById = new Map((pItemRows || []).map((r) => [Number(r.id), r]));
    const pItemByItemId = new Map((pItemRows || []).map((r) => [Number(r.item_id), r]));

    const normalizedItems = [];
    for (const row of items) {
      const itemId = toNumber(row.item_id);
      const pItem =
        (row.pipeline_item_id && pItemById.get(Number(row.pipeline_item_id))) ||
        pItemByItemId.get(itemId);
      if (!pItem) {
        throw httpError(
          400,
          "VALIDATION_ERROR",
          `Item ${itemId} is not part of the selected procurement pipeline`,
        );
      }

      const shippedQty = Number(row.shipped_qty || 0);
      if (!(shippedQty > 0)) continue;

      const uom = String(row.uom || pItem.uom || "PCS").trim();

      // Sum previously confirmed shipped qty for this pipeline item
      const [prevRows] = await conn.execute(
        `SELECT isi.shipped_qty, isi.uom
           FROM pur_import_shipment_items isi
           JOIN pur_import_shipments s ON s.id = isi.shipment_id
          WHERE s.pipeline_id = :pipelineId
            AND s.is_active = 'Y'
            AND s.deleted_at IS NULL
            AND s.status NOT IN ('DRAFT', 'CANCELLED')
            AND (isi.pipeline_item_id = :pItemId OR (isi.pipeline_item_id IS NULL AND isi.item_id = :itemId))`,
        { pipelineId, pItemId: pItem.id, itemId: pItem.item_id },
      );
      let prevShippedInPipelineUom = 0;
      for (const pr of prevRows || []) {
        prevShippedInPipelineUom += await convertQtyToTargetUom(conn, {
          companyId,
          itemId: pItem.item_id,
          qty: pr.shipped_qty,
          fromUom: pr.uom,
          toUom: pItem.uom,
        });
      }

      const currentInPipelineUom = await convertQtyToTargetUom(conn, {
        companyId,
        itemId: pItem.item_id,
        qty: shippedQty,
        fromUom: uom,
        toUom: pItem.uom,
      });

      const pipelineQty = Number(pItem.projected_qty || 0);
      const outstanding = Math.max(0, pipelineQty - prevShippedInPipelineUom);

      if (
        status !== "DRAFT" &&
        prevShippedInPipelineUom + currentInPipelineUom > pipelineQty + 1e-6 &&
        !overShipmentApproved
      ) {
        throw httpError(
          400,
          "OVER_SHIPMENT",
          `Shipped quantity (${currentInPipelineUom} ${pItem.uom}) exceeds outstanding pipeline quantity (${outstanding} ${pItem.uom}). Explicit over-shipment approval is required.`,
        );
      }

      normalizedItems.push({
        pipeline_item_id: pItem.id,
        item_id: pItem.item_id,
        pipeline_qty: pipelineQty,
        previously_shipped_qty: prevShippedInPipelineUom,
        shipped_qty: shippedQty,
        uom,
        unit_price: Number(row.unit_price ?? pItem.estimated_unit_price ?? 0),
        remarks: row.remarks ? String(row.remarks) : null,
      });
    }

    if (!normalizedItems.length) {
      throw httpError(
        400,
        "VALIDATION_ERROR",
        "At least one item with shipped_qty > 0 is required",
      );
    }

    let shipmentNo = body.shipment_no && String(body.shipment_no).trim();
    if (shipmentNo) {
      const [dupRows] = await conn.execute(
        `SELECT id FROM pur_import_shipments WHERE company_id = :companyId AND shipment_no = :shipmentNo LIMIT 1`,
        { companyId, shipmentNo },
      );
      if (dupRows?.length) {
        shipmentNo = null;
      }
    }
    if (!shipmentNo) {
      shipmentNo = await nextSequentialDocNo(conn, {
        table: "pur_import_shipments",
        column: "shipment_no",
        prefix: "ISH",
        companyId,
      });
    }

    const [ins] = await conn.execute(
      `INSERT INTO pur_import_shipments (
        company_id, branch_id, shipment_no, pipeline_id, supplier_id,
        shipment_date, shipment_method, supplier_shipment_ref, bill_of_lading_no, bl_awb_date,
        vessel_flight_no, container_numbers, port_of_loading, port_of_destination,
        country_of_origin, estimated_arrival_date, etd_date, actual_arrival_date,
        shipping_agent, over_shipment_approved, over_shipment_approved_by,
        over_shipment_reason, status, remarks, created_by, updated_by
      ) VALUES (
        :companyId, :branchId, :shipmentNo, :pipelineId, :supplierId,
        :shipmentDate, :shipmentMethod, :supplierShipmentRef, :billOfLadingNo, :blAwbDate,
        :vesselFlightNo, :containerNumbers, :portOfLoading, :portOfDestination,
        :countryOfOrigin, :estimatedArrivalDate, :etdDate, :actualArrivalDate,
        :shippingAgent, :overShipmentApproved, :overShipmentApprovedBy,
        :overShipmentReason, :status, :remarks, :userId, :userId
      )`,
      {
        companyId,
        branchId,
        shipmentNo,
        pipelineId,
        supplierId: pipeline.supplier_id,
        shipmentDate,
        shipmentMethod,
        supplierShipmentRef: body.supplier_shipment_ref || null,
        billOfLadingNo: body.bill_of_lading_no || null,
        blAwbDate: toDateOnly(body.bl_awb_date),
        vesselFlightNo: body.vessel_flight_no || null,
        containerNumbers: body.container_numbers || null,
        portOfLoading: body.port_of_loading || null,
        portOfDestination: body.port_of_destination || null,
        countryOfOrigin: body.country_of_origin || null,
        estimatedArrivalDate: toDateOnly(body.estimated_arrival_date),
        etdDate: toDateOnly(body.etd_date),
        actualArrivalDate: toDateOnly(body.actual_arrival_date),
        shippingAgent: body.shipping_agent || null,
        overShipmentApproved: overShipmentApproved ? 1 : 0,
        overShipmentApprovedBy: overShipmentApproved ? userId : null,
        overShipmentReason: overShipmentApproved ? body.over_shipment_reason || null : null,
        status,
        remarks: body.remarks || null,
        userId,
      },
    );
    const shipmentId = ins.insertId;

    for (const it of normalizedItems) {
      await conn.execute(
        `INSERT INTO pur_import_shipment_items (
          shipment_id, pipeline_item_id, item_id, pipeline_qty,
          previously_shipped_qty, shipped_qty, uom, unit_price, remarks, created_by
        ) VALUES (
          :shipmentId, :pipeline_item_id, :item_id, :pipeline_qty,
          :previously_shipped_qty, :shipped_qty, :uom, :unit_price, :remarks, :userId
        )`,
        { shipmentId, ...it, userId },
      );
    }

    await recalculatePipelineStatusTx(conn, pipelineId);
    await conn.commit();
    res.status(201).json({ id: shipmentId, shipment_no: shipmentNo, status });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    next(err);
  } finally {
    if (conn) conn.release();
  }
};

export const updateImportShipment = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await ensurePipelineShipmentTables();
    const { companyId, branchIdsStr = "" } = req.scope || {};
    const userId = toNumber(req.scope?.userId ?? req.user?.sub);
    const id = toNumber(req.params.id);
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid shipment ID");

    const body = req.body || {};
    await conn.beginTransaction();

    const [currRows] = await conn.execute(
      `SELECT * FROM pur_import_shipments
        WHERE id = :id AND company_id = :companyId AND is_active = 'Y' AND deleted_at IS NULL
          AND (:branchIdsStr = '' OR FIND_IN_SET(branch_id, :branchIdsStr))
        FOR UPDATE`,
      { id, companyId, branchIdsStr },
    );
    const curr = currRows?.[0];
    if (!curr) throw httpError(404, "NOT_FOUND", "Import shipment not found");
    if (String(curr.status).toUpperCase() === "CANCELLED") {
      throw httpError(400, "BAD_REQUEST", "Cannot update a CANCELLED shipment");
    }

    const nextStatus = String(body.status || curr.status).toUpperCase();
    const allowedStatuses = [
      "DRAFT",
      "PREPARED",
      "SHIPPED",
      "IN_TRANSIT",
      "ARRIVED_AT_PORT",
      "CUSTOMS_CLEARANCE",
      "PARTIALLY_RECEIVED",
      "FULLY_RECEIVED",
    ];
    if (!allowedStatuses.includes(nextStatus)) {
      throw httpError(400, "VALIDATION_ERROR", `Invalid shipment status: ${nextStatus}`);
    }

    const overShipmentApproved =
      body.over_shipment_approved !== undefined
        ? Boolean(body.over_shipment_approved)
        : Boolean(curr.over_shipment_approved);

    if (
      body.over_shipment_approved &&
      !curr.over_shipment_approved &&
      !isAuthorizedForOverShipment(req)
    ) {
      throw httpError(
        403,
        "FORBIDDEN",
        "You are not authorized to approve over-shipment quantities",
      );
    }

    // If items are passed, validate & replace (only if not yet partially/fully received)
    if (Array.isArray(body.items)) {
      const [recCheck] = await conn.execute(
        `SELECT COUNT(*) AS cnt
           FROM inv_goods_receipt_notes
          WHERE import_shipment_id = :id AND status IN ('APPROVED', 'POSTED')`,
        { id },
      );
      if (Number(recCheck?.[0]?.cnt || 0) > 0) {
        throw httpError(
          400,
          "BAD_REQUEST",
          "Cannot modify shipment line quantities after goods have been received",
        );
      }

      const [pItemRows] = await conn.execute(
        `SELECT * FROM pur_pipeline_items WHERE pipeline_id = :pipelineId FOR UPDATE`,
        { pipelineId: curr.pipeline_id },
      );
      const pItemById = new Map((pItemRows || []).map((r) => [Number(r.id), r]));
      const pItemByItemId = new Map((pItemRows || []).map((r) => [Number(r.item_id), r]));

      await conn.execute(`DELETE FROM pur_import_shipment_items WHERE shipment_id = :id`, { id });

      for (const row of body.items) {
        const itemId = toNumber(row.item_id);
        const pItem =
          (row.pipeline_item_id && pItemById.get(Number(row.pipeline_item_id))) ||
          pItemByItemId.get(itemId);
        if (!pItem) {
          throw httpError(400, "VALIDATION_ERROR", `Item ${itemId} not found in pipeline`);
        }
        const shippedQty = Number(row.shipped_qty || 0);
        if (!(shippedQty > 0)) continue;
        const uom = String(row.uom || pItem.uom || "PCS").trim();

        const [prevRows] = await conn.execute(
          `SELECT isi.shipped_qty, isi.uom
             FROM pur_import_shipment_items isi
             JOIN pur_import_shipments s ON s.id = isi.shipment_id
            WHERE s.pipeline_id = :pipelineId
              AND s.id <> :id
              AND s.is_active = 'Y'
              AND s.deleted_at IS NULL
              AND s.status NOT IN ('DRAFT', 'CANCELLED')
              AND (isi.pipeline_item_id = :pItemId OR (isi.pipeline_item_id IS NULL AND isi.item_id = :itemId))`,
          { pipelineId: curr.pipeline_id, id, pItemId: pItem.id, itemId: pItem.item_id },
        );
        let prevShippedInPipelineUom = 0;
        for (const pr of prevRows || []) {
          prevShippedInPipelineUom += await convertQtyToTargetUom(conn, {
            companyId,
            itemId: pItem.item_id,
            qty: pr.shipped_qty,
            fromUom: pr.uom,
            toUom: pItem.uom,
          });
        }
        const currentInPipelineUom = await convertQtyToTargetUom(conn, {
          companyId,
          itemId: pItem.item_id,
          qty: shippedQty,
          fromUom: uom,
          toUom: pItem.uom,
        });
        const pipelineQty = Number(pItem.projected_qty || 0);
        const outstanding = Math.max(0, pipelineQty - prevShippedInPipelineUom);

        if (
          nextStatus !== "DRAFT" &&
          prevShippedInPipelineUom + currentInPipelineUom > pipelineQty + 1e-6 &&
          !overShipmentApproved
        ) {
          throw httpError(
            400,
            "OVER_SHIPMENT",
            `Shipped quantity (${currentInPipelineUom} ${pItem.uom}) exceeds outstanding pipeline quantity (${outstanding} ${pItem.uom}).`,
          );
        }

        await conn.execute(
          `INSERT INTO pur_import_shipment_items (
            shipment_id, pipeline_item_id, item_id, pipeline_qty,
            previously_shipped_qty, shipped_qty, uom, unit_price, remarks, created_by
          ) VALUES (
            :id, :pipeline_item_id, :item_id, :pipeline_qty,
            :previously_shipped_qty, :shipped_qty, :uom, :unit_price, :remarks, :userId
          )`,
          {
            id,
            pipeline_item_id: pItem.id,
            item_id: pItem.item_id,
            pipeline_qty: pipelineQty,
            previously_shipped_qty: prevShippedInPipelineUom,
            shipped_qty: shippedQty,
            uom,
            unit_price: Number(row.unit_price ?? pItem.estimated_unit_price ?? 0),
            remarks: row.remarks || null,
            userId,
          },
        );
      }
    }

    await conn.execute(
      `UPDATE pur_import_shipments
          SET shipment_date = :shipmentDate,
              shipment_method = :shipmentMethod,
              supplier_shipment_ref = :supplierShipmentRef,
              bill_of_lading_no = :billOfLadingNo,
              bl_awb_date = :blAwbDate,
              vessel_flight_no = :vesselFlightNo,
              container_numbers = :containerNumbers,
              port_of_loading = :portOfLoading,
              port_of_destination = :portOfDestination,
              country_of_origin = :countryOfOrigin,
              estimated_arrival_date = :estimatedArrivalDate,
              etd_date = :etdDate,
              actual_arrival_date = :actualArrivalDate,
              shipping_agent = :shippingAgent,
              over_shipment_approved = :overShipmentApproved,
              over_shipment_approved_by = :overShipmentApprovedBy,
              over_shipment_reason = :overShipmentReason,
              status = :nextStatus,
              remarks = :remarks,
              updated_by = :userId
        WHERE id = :id`,
      {
        id,
        shipmentDate: toDateOnly(body.shipment_date ?? curr.shipment_date),
        shipmentMethod: ["SEA", "AIR", "LAND"].includes(
          String(body.shipment_method ?? curr.shipment_method).toUpperCase(),
        )
          ? String(body.shipment_method ?? curr.shipment_method).toUpperCase()
          : curr.shipment_method,
        supplierShipmentRef:
          body.supplier_shipment_ref !== undefined
            ? body.supplier_shipment_ref || null
            : curr.supplier_shipment_ref,
        billOfLadingNo:
          body.bill_of_lading_no !== undefined
            ? body.bill_of_lading_no || null
            : curr.bill_of_lading_no,
        blAwbDate:
          body.bl_awb_date !== undefined
            ? toDateOnly(body.bl_awb_date)
            : toDateOnly(curr.bl_awb_date),
        vesselFlightNo:
          body.vessel_flight_no !== undefined
            ? body.vessel_flight_no || null
            : curr.vessel_flight_no,
        containerNumbers:
          body.container_numbers !== undefined
            ? body.container_numbers || null
            : curr.container_numbers,
        portOfLoading:
          body.port_of_loading !== undefined
            ? body.port_of_loading || null
            : curr.port_of_loading,
        portOfDestination:
          body.port_of_destination !== undefined
            ? body.port_of_destination || null
            : curr.port_of_destination,
        countryOfOrigin:
          body.country_of_origin !== undefined
            ? body.country_of_origin || null
            : curr.country_of_origin,
        estimatedArrivalDate:
          body.estimated_arrival_date !== undefined
            ? toDateOnly(body.estimated_arrival_date)
            : toDateOnly(curr.estimated_arrival_date),
        etdDate:
          body.etd_date !== undefined
            ? toDateOnly(body.etd_date)
            : toDateOnly(curr.etd_date),
        actualArrivalDate:
          body.actual_arrival_date !== undefined
            ? toDateOnly(body.actual_arrival_date)
            : toDateOnly(curr.actual_arrival_date),
        shippingAgent:
          body.shipping_agent !== undefined
            ? body.shipping_agent || null
            : curr.shipping_agent,
        overShipmentApproved: overShipmentApproved ? 1 : 0,
        overShipmentApprovedBy: overShipmentApproved
          ? curr.over_shipment_approved_by || userId
          : null,
        overShipmentReason: overShipmentApproved
          ? body.over_shipment_reason ?? curr.over_shipment_reason
          : null,
        nextStatus,
        remarks: body.remarks !== undefined ? body.remarks : curr.remarks,
        userId,
      },
    );

    await recalculatePipelineStatusTx(conn, curr.pipeline_id);
    await conn.commit();
    res.json({ id, status: nextStatus });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    next(err);
  } finally {
    if (conn) conn.release();
  }
};

export const cancelImportShipment = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await ensurePipelineShipmentTables();
    const { companyId, branchIdsStr = "" } = req.scope || {};
    const userId = toNumber(req.scope?.userId ?? req.user?.sub);
    const id = toNumber(req.params.id);
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid shipment ID");

    await conn.beginTransaction();
    const [rows] = await conn.execute(
      `SELECT * FROM pur_import_shipments
        WHERE id = :id AND company_id = :companyId AND is_active = 'Y' AND deleted_at IS NULL
          AND (:branchIdsStr = '' OR FIND_IN_SET(branch_id, :branchIdsStr))
        FOR UPDATE`,
      { id, companyId, branchIdsStr },
    );
    const curr = rows?.[0];
    if (!curr) throw httpError(404, "NOT_FOUND", "Import shipment not found");
    if (String(curr.status).toUpperCase() === "CANCELLED") {
      await conn.commit();
      return res.json({ id, status: "CANCELLED" });
    }

    const [grns] = await conn.execute(
      `SELECT COUNT(*) AS cnt
         FROM inv_goods_receipt_notes
        WHERE import_shipment_id = :id AND status IN ('APPROVED', 'POSTED')`,
      { id },
    );
    if (Number(grns?.[0]?.cnt || 0) > 0) {
      throw httpError(
        400,
        "BAD_REQUEST",
        "Cannot cancel an import shipment that already has approved Material Receipts (GRNs). Reverse/cancel the GRNs first.",
      );
    }

    await conn.execute(
      `UPDATE pur_import_shipments
          SET status = 'CANCELLED',
              updated_by = :userId
        WHERE id = :id`,
      { id, userId },
    );

    await recalculatePipelineStatusTx(conn, curr.pipeline_id);
    await conn.commit();
    res.json({ id, status: "CANCELLED" });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    next(err);
  } finally {
    if (conn) conn.release();
  }
};

// ============================================================================
// DASHBOARD & FULFILMENT REPORT
// ============================================================================

export async function fetchPipelineDashboardAndReport({
  companyId,
  branchIdsStr = "",
  filters = {},
}) {
  await ensurePipelineShipmentTables();
  const {
    financial_year,
    supplier_id,
    item_id,
    pipeline_status,
    shipment_status,
    arrival_from,
    arrival_to,
  } = filters;

  let pWhere = `WHERE p.company_id = :companyId
                    AND p.is_active = 'Y'
                    AND p.deleted_at IS NULL
                    AND (:branchIdsStr = '' OR FIND_IN_SET(p.branch_id, :branchIdsStr))`;
  const params = { companyId, branchIdsStr };

  if (financial_year) {
    pWhere += ` AND p.financial_year = :financial_year`;
    params.financial_year = String(financial_year);
  }
  if (supplier_id) {
    pWhere += ` AND p.supplier_id = :supplier_id`;
    params.supplier_id = toNumber(supplier_id);
  }
  if (pipeline_status) {
    pWhere += ` AND p.status = :pipeline_status`;
    params.pipeline_status = String(pipeline_status).toUpperCase();
  }

  let sWhere = `WHERE s.company_id = :companyId
                    AND s.is_active = 'Y'
                    AND s.deleted_at IS NULL
                    AND (:branchIdsStr = '' OR FIND_IN_SET(s.branch_id, :branchIdsStr))`;
  if (supplier_id) {
    sWhere += ` AND s.supplier_id = :supplier_id`;
  }
  if (shipment_status) {
    sWhere += ` AND s.status = :shipment_status`;
    params.shipment_status = String(shipment_status).toUpperCase();
  }
  if (arrival_from) {
    sWhere += ` AND s.estimated_arrival_date >= :arrival_from`;
    params.arrival_from = toDateOnly(arrival_from);
  }
  if (arrival_to) {
    sWhere += ` AND s.estimated_arrival_date <= :arrival_to`;
    params.arrival_to = toDateOnly(arrival_to);
  }
  if (financial_year) {
    sWhere += ` AND p.financial_year = :financial_year`;
  }
  if (pipeline_status) {
    sWhere += ` AND p.status = :pipeline_status`;
  }

  const pSummaryRows = await query(
    `SELECT COUNT(*) AS total_pipelines,
            SUM(CASE WHEN p.status IN ('APPROVED','SUBMITTED','PARTIALLY_SUPPLIED') THEN 1 ELSE 0 END) AS active_pipelines,
            COALESCE(SUM(CASE WHEN p.status <> 'CANCELLED' THEN p.total_estimated_amount * COALESCE(p.exchange_rate, 1) ELSE 0 END), 0) AS total_pipeline_value,
            COALESCE(SUM(CASE WHEN p.status <> 'CANCELLED' THEN p.total_projected_qty ELSE 0 END), 0) AS total_projected_qty
       FROM pur_pipelines p
      ${pWhere}`,
    params,
  );

  const sSummaryRows = await query(
    `SELECT SUM(CASE WHEN s.status = 'IN_TRANSIT' THEN 1 ELSE 0 END) AS shipments_in_transit,
            SUM(CASE WHEN s.status = 'CUSTOMS_CLEARANCE' THEN 1 ELSE 0 END) AS shipments_customs_clearance,
            SUM(CASE WHEN s.status IN ('SHIPPED','IN_TRANSIT','ARRIVED_AT_PORT','CUSTOMS_CLEARANCE') THEN 1 ELSE 0 END) AS shipments_awaiting_receipt,
            SUM(CASE WHEN s.status = 'PARTIALLY_RECEIVED' THEN 1 ELSE 0 END) AS shipments_partially_received,
            COALESCE(SUM(CASE WHEN s.status NOT IN ('DRAFT','CANCELLED') THEN isi.shipped_qty ELSE 0 END), 0) AS total_shipped_qty,
            COALESCE(SUM(CASE WHEN s.status NOT IN ('DRAFT','CANCELLED') THEN isi.received_qty ELSE 0 END), 0) AS total_received_qty,
            COALESCE(SUM(CASE WHEN s.status NOT IN ('DRAFT','CANCELLED') THEN isi.accepted_qty ELSE 0 END), 0) AS total_accepted_qty,
            COALESCE(SUM(CASE WHEN s.status NOT IN ('DRAFT','CANCELLED') THEN isi.rejected_qty ELSE 0 END), 0) AS total_rejected_qty
       FROM pur_import_shipments s
       JOIN pur_pipelines p ON p.id = s.pipeline_id
       LEFT JOIN pur_import_shipment_items isi ON isi.shipment_id = s.id
      ${sWhere}
      ${item_id ? "AND isi.item_id = :item_id" : ""}`,
    item_id ? { ...params, item_id: toNumber(item_id) } : params,
  );

  let fulfilmentWhere = pWhere;
  const fulfilmentParams = { ...params };
  if (item_id) {
    fulfilmentWhere += ` AND pi.item_id = :item_id`;
    fulfilmentParams.item_id = toNumber(item_id);
  }

  const fulfilmentRows = await query(
    `SELECT p.id AS pipeline_id,
            p.pipeline_no,
            p.title AS pipeline_title,
            p.financial_year,
            p.status AS pipeline_status,
            sup.supplier_name,
            pi.id AS pipeline_item_id,
            pi.item_id,
            i.item_code,
            i.item_name,
            pi.uom,
            pi.projected_qty AS pipeline_qty,
            COALESCE(sh.shipped_qty, 0) AS shipped_qty,
            COALESCE(sh.received_qty, 0) AS received_qty,
            COALESCE(sh.accepted_qty, 0) AS accepted_qty,
            COALESCE(sh.rejected_qty, 0) AS rejected_qty,
            GREATEST(0, pi.projected_qty - COALESCE(sh.shipped_qty, 0)) AS outstanding_shipment_qty,
            GREATEST(0, COALESCE(sh.shipped_qty, 0) - COALESCE(sh.received_qty, 0)) AS in_transit_qty
       FROM pur_pipelines p
       JOIN pur_pipeline_items pi ON pi.pipeline_id = p.id
       LEFT JOIN pur_suppliers sup ON sup.id = p.supplier_id
       LEFT JOIN inv_items i ON i.id = pi.item_id
       LEFT JOIN (
         SELECT isi.pipeline_item_id,
                isi.item_id,
                s.pipeline_id,
                COALESCE(SUM(isi.shipped_qty), 0) AS shipped_qty,
                COALESCE(SUM(isi.received_qty), 0) AS received_qty,
                COALESCE(SUM(isi.accepted_qty), 0) AS accepted_qty,
                COALESCE(SUM(isi.rejected_qty), 0) AS rejected_qty
           FROM pur_import_shipment_items isi
           JOIN pur_import_shipments s ON s.id = isi.shipment_id
          WHERE s.is_active = 'Y'
            AND s.deleted_at IS NULL
            AND s.status NOT IN ('DRAFT', 'CANCELLED')
            ${shipment_status ? "AND s.status = :shipment_status" : ""}
            ${arrival_from ? "AND s.estimated_arrival_date >= :arrival_from" : ""}
            ${arrival_to ? "AND s.estimated_arrival_date <= :arrival_to" : ""}
          GROUP BY isi.pipeline_item_id, isi.item_id, s.pipeline_id
       ) sh ON sh.pipeline_id = p.id
           AND (sh.pipeline_item_id = pi.id OR (sh.pipeline_item_id IS NULL AND sh.item_id = pi.item_id))
      ${fulfilmentWhere}
      ORDER BY p.pipeline_date DESC, p.id DESC, pi.id ASC`,
    fulfilmentParams,
  );

  const pSum = pSummaryRows?.[0] || {};
  const sSum = sSummaryRows?.[0] || {};
  const totalProjected = Number(pSum.total_projected_qty || 0);
  const totalShipped = Number(sSum.total_shipped_qty || 0);

  return {
    pipeline_cards: {
      total_pipeline_value: Number(pSum.total_pipeline_value || 0),
      active_pipelines: Number(pSum.active_pipelines || 0),
      total_pipelines: Number(pSum.total_pipelines || 0),
      total_projected_qty: totalProjected,
      total_shipped_qty: totalShipped,
      total_received_qty: Number(sSum.total_received_qty || 0),
      total_accepted_qty: Number(sSum.total_accepted_qty || 0),
      total_rejected_qty: Number(sSum.total_rejected_qty || 0),
      outstanding_pipeline_qty: Math.max(0, totalProjected - totalShipped),
      shipments_in_transit: Number(sSum.shipments_in_transit || 0),
      shipments_customs_clearance: Number(sSum.shipments_customs_clearance || 0),
      shipments_awaiting_receipt: Number(sSum.shipments_awaiting_receipt || 0),
      shipments_partially_received: Number(sSum.shipments_partially_received || 0),
    },
    fulfilment_report: fulfilmentRows || [],
  };
}

export const getPipelineFulfilmentReport = async (req, res, next) => {
  try {
    const { companyId, branchIdsStr = "" } = req.scope || {};
    const data = await fetchPipelineDashboardAndReport({
      companyId,
      branchIdsStr,
      filters: req.query || {},
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// PURCHASE SETUP: PORTS OF LOADING & DESTINATION
// ============================================================================

export const listPurchasePorts = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const activeOnly = String(req.query?.active || "") === "1";
    const rows = await query(
      `SELECT id, company_id, port_code, port_name, port_type, country, is_active, created_at
         FROM pur_ports
        WHERE company_id = :companyId
          ${activeOnly ? "AND is_active = 1" : ""}
        ORDER BY port_name ASC`,
      { companyId },
    );
    res.json({ items: rows || [] });
  } catch (err) {
    next(err);
  }
};

export const createPurchasePort = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const userId = toNumber(req.scope?.userId ?? req.user?.sub);
    const body = req.body || {};
    const portCode = String(body.port_code || "").trim().toUpperCase();
    const portName = String(body.port_name || "").trim();
    const portType = ["LOADING", "DESTINATION", "BOTH"].includes(
      String(body.port_type || "BOTH").toUpperCase(),
    )
      ? String(body.port_type || "BOTH").toUpperCase()
      : "BOTH";
    const country = body.country ? String(body.country).trim() : null;
    const isActive = body.is_active === undefined ? 1 : Number(body.is_active) ? 1 : 0;

    if (!portCode || !portName) {
      throw httpError(400, "VALIDATION_ERROR", "port_code and port_name are required");
    }

    const [ins] = await pool.execute(
      `INSERT INTO pur_ports (company_id, port_code, port_name, port_type, country, is_active, created_by)
       VALUES (:companyId, :portCode, :portName, :portType, :country, :isActive, :userId)`,
      { companyId, portCode, portName, portType, country, isActive, userId },
    );
    res.status(201).json({ id: ins.insertId, port_code: portCode, port_name: portName, port_type: portType });
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") {
      return next(httpError(409, "DUPLICATE", "A port with this code already exists"));
    }
    next(err);
  }
};

export const updatePurchasePort = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const id = toNumber(req.params.id);
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid port ID");
    const body = req.body || {};
    const portCode = String(body.port_code || "").trim().toUpperCase();
    const portName = String(body.port_name || "").trim();
    const portType = ["LOADING", "DESTINATION", "BOTH"].includes(
      String(body.port_type || "BOTH").toUpperCase(),
    )
      ? String(body.port_type || "BOTH").toUpperCase()
      : "BOTH";
    const country = body.country ? String(body.country).trim() : null;
    const isActive = body.is_active === undefined ? 1 : Number(body.is_active) ? 1 : 0;

    if (!portCode || !portName) {
      throw httpError(400, "VALIDATION_ERROR", "port_code and port_name are required");
    }

    const [upd] = await pool.execute(
      `UPDATE pur_ports
          SET port_code = :portCode,
              port_name = :portName,
              port_type = :portType,
              country = :country,
              is_active = :isActive
        WHERE id = :id AND company_id = :companyId`,
      { id, companyId, portCode, portName, portType, country, isActive },
    );
    if (!upd.affectedRows) throw httpError(404, "NOT_FOUND", "Port not found");
    res.json({ id, port_code: portCode, port_name: portName, port_type: portType });
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") {
      return next(httpError(409, "DUPLICATE", "A port with this code already exists"));
    }
    next(err);
  }
};

export const deletePurchasePort = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const id = toNumber(req.params.id);
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid port ID");
    const [del] = await pool.execute(
      `DELETE FROM pur_ports WHERE id = :id AND company_id = :companyId`,
      { id, companyId },
    );
    if (!del.affectedRows) throw httpError(404, "NOT_FOUND", "Port not found");
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// PURCHASE SETUP: COUNTRIES OF ORIGIN
// ============================================================================

export const listPurchaseCountries = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const activeOnly = String(req.query?.active || "") === "1";
    const rows = await query(
      `SELECT id, company_id, country_code, country_name, is_active, created_at
         FROM pur_countries
        WHERE company_id = :companyId
          ${activeOnly ? "AND is_active = 1" : ""}
        ORDER BY country_name ASC`,
      { companyId },
    );
    res.json({ items: rows || [] });
  } catch (err) {
    next(err);
  }
};

export const createPurchaseCountry = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const userId = toNumber(req.scope?.userId ?? req.user?.sub);
    const body = req.body || {};
    const countryCode = String(body.country_code || "").trim().toUpperCase();
    const countryName = String(body.country_name || "").trim();
    const isActive = body.is_active === undefined ? 1 : Number(body.is_active) ? 1 : 0;

    if (!countryCode || !countryName) {
      throw httpError(400, "VALIDATION_ERROR", "country_code and country_name are required");
    }

    const [ins] = await pool.execute(
      `INSERT INTO pur_countries (company_id, country_code, country_name, is_active, created_by)
       VALUES (:companyId, :countryCode, :countryName, :isActive, :userId)`,
      { companyId, countryCode, countryName, isActive, userId },
    );
    res.status(201).json({ id: ins.insertId, country_code: countryCode, country_name: countryName });
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") {
      return next(httpError(409, "DUPLICATE", "A country with this code already exists"));
    }
    next(err);
  }
};

export const updatePurchaseCountry = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const id = toNumber(req.params.id);
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid country ID");
    const body = req.body || {};
    const countryCode = String(body.country_code || "").trim().toUpperCase();
    const countryName = String(body.country_name || "").trim();
    const isActive = body.is_active === undefined ? 1 : Number(body.is_active) ? 1 : 0;

    if (!countryCode || !countryName) {
      throw httpError(400, "VALIDATION_ERROR", "country_code and country_name are required");
    }

    const [upd] = await pool.execute(
      `UPDATE pur_countries
          SET country_code = :countryCode,
              country_name = :countryName,
              is_active = :isActive
        WHERE id = :id AND company_id = :companyId`,
      { id, companyId, countryCode, countryName, isActive },
    );
    if (!upd.affectedRows) throw httpError(404, "NOT_FOUND", "Country not found");
    res.json({ id, country_code: countryCode, country_name: countryName });
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") {
      return next(httpError(409, "DUPLICATE", "A country with this code already exists"));
    }
    next(err);
  }
};

export const deletePurchaseCountry = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const id = toNumber(req.params.id);
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid country ID");
    const [del] = await pool.execute(
      `DELETE FROM pur_countries WHERE id = :id AND company_id = :companyId`,
      { id, companyId },
    );
    if (!del.affectedRows) throw httpError(404, "NOT_FOUND", "Country not found");
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// PURCHASE SETUP: SHIPPING AGENTS / FREIGHT FORWARDERS
// ============================================================================

export const listPurchaseShippingAgents = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const activeOnly = String(req.query?.active || "") === "1";
    const rows = await query(
      `SELECT id, company_id, agent_code, agent_name, contact_person, phone, email, is_active, created_at
         FROM pur_shipping_agents
        WHERE company_id = :companyId
          ${activeOnly ? "AND is_active = 1" : ""}
        ORDER BY agent_name ASC`,
      { companyId },
    );
    res.json({ items: rows || [] });
  } catch (err) {
    next(err);
  }
};

async function generateAgentCodeFromName(companyId, agentName, excludeId = null) {
  const words = String(agentName || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  let base =
    words.length >= 2
      ? words.map((w) => w[0]).join("").slice(0, 6)
      : (words[0] || "AGT").slice(0, 6);
  if (base.length < 3) base = (base + "AGT").slice(0, 4);

  let candidate = base;
  let seq = 1;
  while (seq <= 999) {
    const existing = await query(
      `SELECT id FROM pur_shipping_agents
        WHERE company_id = :companyId
          AND agent_code = :candidate
          ${excludeId ? "AND id <> :excludeId" : ""}
        LIMIT 1`,
      excludeId ? { companyId, candidate, excludeId } : { companyId, candidate },
    );
    if (!existing.length) return candidate;
    seq += 1;
    candidate = `${base}${String(seq).padStart(2, "0")}`;
  }
  return `${base}${Date.now().toString().slice(-4)}`;
}

export const createPurchaseShippingAgent = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const userId = toNumber(req.scope?.userId ?? req.user?.sub);
    const body = req.body || {};
    const agentName = String(body.agent_name || "").trim();
    if (!agentName) {
      throw httpError(400, "VALIDATION_ERROR", "agent_name is required");
    }
    const agentCode =
      String(body.agent_code || "").trim().toUpperCase() ||
      (await generateAgentCodeFromName(companyId, agentName));
    const contactPerson = body.contact_person ? String(body.contact_person).trim() : null;
    const phone = body.phone ? String(body.phone).trim() : null;
    const email = body.email ? String(body.email).trim() : null;
    const isActive = body.is_active === undefined ? 1 : Number(body.is_active) ? 1 : 0;

    const [ins] = await pool.execute(
      `INSERT INTO pur_shipping_agents
        (company_id, agent_code, agent_name, contact_person, phone, email, is_active, created_by)
       VALUES
        (:companyId, :agentCode, :agentName, :contactPerson, :phone, :email, :isActive, :userId)`,
      { companyId, agentCode, agentName, contactPerson, phone, email, isActive, userId },
    );
    res.status(201).json({ id: ins.insertId, agent_code: agentCode, agent_name: agentName });
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") {
      return next(httpError(409, "DUPLICATE", "A shipping agent with this code already exists"));
    }
    next(err);
  }
};

export const updatePurchaseShippingAgent = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const id = toNumber(req.params.id);
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid shipping agent ID");
    const body = req.body || {};
    const agentName = String(body.agent_name || "").trim();
    if (!agentName) {
      throw httpError(400, "VALIDATION_ERROR", "agent_name is required");
    }
    const [existingRows] = await pool.execute(
      `SELECT agent_code FROM pur_shipping_agents WHERE id = :id AND company_id = :companyId LIMIT 1`,
      { id, companyId },
    );
    if (!existingRows.length) throw httpError(404, "NOT_FOUND", "Shipping agent not found");
    const agentCode =
      String(body.agent_code || "").trim().toUpperCase() ||
      existingRows[0].agent_code ||
      (await generateAgentCodeFromName(companyId, agentName, id));
    const contactPerson = body.contact_person ? String(body.contact_person).trim() : null;
    const phone = body.phone ? String(body.phone).trim() : null;
    const email = body.email ? String(body.email).trim() : null;
    const isActive = body.is_active === undefined ? 1 : Number(body.is_active) ? 1 : 0;

    const [upd] = await pool.execute(
      `UPDATE pur_shipping_agents
          SET agent_code = :agentCode,
              agent_name = :agentName,
              contact_person = :contactPerson,
              phone = :phone,
              email = :email,
              is_active = :isActive
        WHERE id = :id AND company_id = :companyId`,
      { id, companyId, agentCode, agentName, contactPerson, phone, email, isActive },
    );
    if (!upd.affectedRows) throw httpError(404, "NOT_FOUND", "Shipping agent not found");
    res.json({ id, agent_code: agentCode, agent_name: agentName });
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") {
      return next(httpError(409, "DUPLICATE", "A shipping agent with this code already exists"));
    }
    next(err);
  }
};

export const deletePurchaseShippingAgent = async (req, res, next) => {
  try {
    await ensurePipelineShipmentTables();
    const { companyId } = req.scope || {};
    const id = toNumber(req.params.id);
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Invalid shipping agent ID");
    const [del] = await pool.execute(
      `DELETE FROM pur_shipping_agents WHERE id = :id AND company_id = :companyId`,
      { id, companyId },
    );
    if (!del.affectedRows) throw httpError(404, "NOT_FOUND", "Shipping agent not found");
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
};
