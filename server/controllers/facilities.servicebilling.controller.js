import { pool, query } from "../db/pool.js";
import { ensurePropertyManagementTables } from "../utils/propertyManagementTables.js";
import { httpError } from "../utils/httpError.js";

function getScope(req) {
  const companyId = req.scope?.companyId || req.user?.company_id || 1;
  const branchId = req.scope?.branchId || req.user?.branch_id || null;
  return { companyId, branchId };
}

const TENANT_SERVICE_CATEGORIES = new Set([
  "SANITATION",
  "WASTE",
  "WATER",
  "ELECTRICITY",
  "SECURITY",
  "CLEANING",
  "OTHER",
]);

function isValidDateOnly(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * Generate sequential bill number starting with "FINV-"
 * Format: FINV-XXXXXX (6 digits starting from 1, e.g. FINV-000001)
 */
export async function getNextFMBillNumber(companyId) {
  const prefix = "FINV-";
  const [rows] = await pool.query(
    `SELECT bill_no FROM fm_service_bills 
     WHERE company_id = ? AND bill_no LIKE ? 
     ORDER BY id DESC LIMIT 1`,
    [companyId, `${prefix}%`]
  );
  if (rows.length > 0 && rows[0].bill_no) {
    const match = rows[0].bill_no.match(/FINV-(\d+)/);
    if (match && match[1]) {
      const lastNum = parseInt(match[1], 10);
      if (!isNaN(lastNum)) {
        return `${prefix}${String(lastNum + 1).padStart(6, "0")}`;
      }
    }
  }
  return `${prefix}000001`;
}

export async function getNextFMBillNo(req, res) {
  try {
    const { companyId } = getScope(req);
    const nextNo = await getNextFMBillNumber(companyId);
    res.json({ success: true, bill_no: nextNo, nextNo });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function listFMServiceBills(req, res) {
  try {
    const { companyId } = getScope(req);
    const { status, search, property_id, client_id } = req.query;

    let sql = `
      SELECT b.*, p.property_name,
        (SELECT COUNT(*) FROM fm_service_bill_details WHERE bill_id = b.id) AS item_count
      FROM fm_service_bills b
      LEFT JOIN fm_properties p ON p.id = b.property_id
      WHERE b.company_id = ?
    `;
    const params = [companyId];

    if (status && status !== "ALL") {
      sql += " AND b.status = ?";
      params.push(status);
    }
    if (property_id) {
      sql += " AND b.property_id = ?";
      params.push(property_id);
    }
    if (client_id) {
      sql += " AND b.client_id = ?";
      params.push(client_id);
    }
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      sql += " AND (b.bill_no LIKE ? OR b.client_name LIKE ? OR b.notes LIKE ?)";
      params.push(term, term, term);
    }

    sql += " ORDER BY b.bill_date DESC, b.id DESC LIMIT 200";

    const rows = await query(sql, params);
    res.json({ success: true, data: rows, items: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getFMServiceBillById(req, res) {
  try {
    const { id } = req.params;
    const { companyId } = getScope(req);

    const [bills] = await pool.query(
      `SELECT b.*, p.property_name 
       FROM fm_service_bills b 
       LEFT JOIN fm_properties p ON p.id = b.property_id
       WHERE b.id = ? AND b.company_id = ?`,
      [id, companyId]
    );

    if (bills.length === 0) {
      return res.status(404).json({ success: false, message: "Facilities service bill not found" });
    }

    const bill = bills[0];
    const [details] = await pool.query(
      `SELECT * FROM fm_service_bill_details WHERE bill_id = ? ORDER BY item_seq ASC`,
      [id]
    );

    bill.items = details;
    res.json({ success: true, data: bill, item: bill, details });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createFMServiceBill(req, res) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { companyId, branchId } = getScope(req);
    const b = req.body;

    let billNo = b.bill_no;
    if (!billNo || !billNo.startsWith("FINV-")) {
      billNo = await getNextFMBillNumber(companyId);
    }

    const subtotal = parseFloat(b.subtotal) || 0;
    const taxAmount = parseFloat(b.tax_amount) || 0;
    const discountAmount = parseFloat(b.discount_amount) || 0;
    const totalAmount = parseFloat(b.total_amount) || (subtotal + taxAmount - discountAmount);
    const paidAmount = parseFloat(b.paid_amount) || 0;
    const balanceDue = Math.max(0, totalAmount - paidAmount);

    let paymentStatus = "UNPAID";
    if (paidAmount >= totalAmount && totalAmount > 0) {
      paymentStatus = "PAID";
    } else if (paidAmount > 0) {
      paymentStatus = "PARTIALLY_PAID";
    }

    const [headerResult] = await conn.query(
      `INSERT INTO fm_service_bills (
        company_id, branch_id, bill_no, bill_date, due_date, property_id,
        client_id, client_name, contract_id, contract_no, currency_id, exchange_rate,
        subtotal, tax_amount, discount_amount, total_amount, paid_amount, balance_due,
        status, payment_status, payment_method, payment_terms, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        branchId,
        billNo,
        b.bill_date || new Date().toISOString().slice(0, 10),
        b.due_date || null,
        b.property_id || null,
        b.client_id || null,
        b.client_name || null,
        b.contract_id || null,
        b.contract_no || null,
        b.currency_id || null,
        parseFloat(b.exchange_rate) || 1.0,
        subtotal,
        taxAmount,
        discountAmount,
        totalAmount,
        paidAmount,
        balanceDue,
        b.status || "POSTED",
        paymentStatus,
        b.payment_method || "Bank Transfer",
        b.payment_terms || "Net 30",
        b.notes || null,
        b.created_by || req.user?.username || "Admin",
      ]
    );

    const billId = headerResult.insertId;

    if (Array.isArray(b.items) && b.items.length > 0) {
      for (let i = 0; i < b.items.length; i++) {
        const it = b.items[i];
        const lineQty = parseFloat(it.quantity || it.qty) || 1;
        const linePrice = parseFloat(it.unit_price) || 0;
        const lineDiscount = parseFloat(it.discount_percent) || 0;
        const lineTaxRate = parseFloat(it.tax_rate) || 0;
        const baseLine = lineQty * linePrice * (1 - lineDiscount / 100);
        const lineTax = baseLine * (lineTaxRate / 100);
        const lineTotal = parseFloat(it.total_amount) || (baseLine + lineTax);

        await conn.query(
          `INSERT INTO fm_service_bill_details (
            bill_id, item_seq, service_id, description, quantity, uom,
            unit_price, discount_percent, tax_code_id, tax_rate, tax_amount, total_amount, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            billId,
            i + 1,
            it.service_id || null,
            it.description || it.item_name || "Facility Service Line",
            lineQty,
            it.uom || "Lot",
            linePrice,
            lineDiscount,
            it.tax_code_id || null,
            lineTaxRate,
            lineTax,
            lineTotal,
            it.notes || null,
          ]
        );
      }
    }

    await conn.commit();
    res.status(201).json({ success: true, message: "Facilities service bill created successfully", id: billId, bill_no: billNo });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
}

export async function createTenantServiceBill(req, res, next) {
  let conn;
  let transactionStarted = false;
  try {
    await ensurePropertyManagementTables();
    const { companyId, branchId } = getScope(req);
    const body = req.body || {};
    const tenantId = Number(body.tenant_id);
    const serviceCategory = String(body.service_category || "").trim().toUpperCase();
    const description = String(body.description || "").trim();
    const amount = Number(body.amount);
    const billDate = String(body.bill_date || new Date().toISOString().slice(0, 10));
    const dueDate = String(body.due_date || "").trim() || null;
    const billingPeriod = String(body.billing_period || "").trim() || null;
    const notes = String(body.notes || "").trim() || null;

    if (!Number.isSafeInteger(tenantId) || tenantId <= 0) {
      throw httpError(400, "VALIDATION_ERROR", "Select a valid tenant.");
    }
    if (!TENANT_SERVICE_CATEGORIES.has(serviceCategory)) {
      throw httpError(400, "VALIDATION_ERROR", "Select a supported service category.");
    }
    if (!description || description.length > 255) {
      throw httpError(400, "VALIDATION_ERROR", "Enter a service description of 1 to 255 characters.");
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 999999999999.99) {
      throw httpError(400, "VALIDATION_ERROR", "Enter a valid service amount greater than zero.");
    }
    if (!isValidDateOnly(billDate) || (dueDate && !isValidDateOnly(dueDate))) {
      throw httpError(400, "VALIDATION_ERROR", "Enter valid bill and due dates.");
    }
    if (billingPeriod && billingPeriod.length > 20) {
      throw httpError(400, "VALIDATION_ERROR", "Billing period must be 20 characters or fewer.");
    }

    const [tenants] = await query(
      `SELECT t.id, t.property_id, t.space_id, t.client_id, t.tenant_name
         FROM fm_tenant_records t
        WHERE t.id = ? AND t.company_id = ?
          AND t.occupancy_status IN ('ACTIVE_OCCUPIED', 'RENEWAL_PENDING')
        LIMIT 1`,
      [tenantId, companyId]
    );
    const tenant = tenants[0];
    if (!tenant) {
      throw httpError(404, "TENANT_NOT_FOUND", "The selected tenant is not actively occupying a property.");
    }
    if (!tenant.client_id) {
      throw httpError(409, "TENANT_CUSTOMER_LINK_REQUIRED", "Link this tenant to a customer account before issuing a portal bill.");
    }

    const [customers] = await query(
      "SELECT id FROM sal_customers WHERE id = ? AND company_id = ? LIMIT 1",
      [tenant.client_id, companyId]
    );
    if (!customers[0]) {
      throw httpError(409, "TENANT_CUSTOMER_LINK_REQUIRED", "The tenant's customer account is unavailable.");
    }

    const totalAmount = Math.round(amount * 100) / 100;
    if (totalAmount <= 0) {
      throw httpError(400, "VALIDATION_ERROR", "The service amount must be at least GHS 0.01.");
    }
    const billNo = await getNextFMBillNumber(companyId);
    conn = await pool.getConnection();
    await conn.beginTransaction();
    transactionStarted = true;

    const [billResult] = await conn.query(
      `INSERT INTO fm_service_bills (
        company_id, branch_id, bill_no, bill_date, due_date, property_id,
        client_id, client_name, tenant_id, space_id, bill_category, billing_period,
        subtotal, tax_amount, discount_amount, total_amount, paid_amount, balance_due,
        status, payment_status, payment_method, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 0, ?, 'POSTED', 'UNPAID', 'Online Payment', ?, ?)`,
      [
        companyId,
        branchId,
        billNo,
        billDate,
        dueDate,
        tenant.property_id,
        tenant.client_id,
        tenant.tenant_name,
        tenant.id,
        tenant.space_id || null,
        serviceCategory,
        billingPeriod,
        totalAmount,
        totalAmount,
        notes,
        req.user?.username || req.user?.name || "Admin",
      ]
    );

    await conn.query(
      `INSERT INTO fm_service_bill_details (
        bill_id, item_seq, description, quantity, uom, unit_price,
        discount_percent, tax_amount, total_amount, notes
      ) VALUES (?, 1, ?, 1, 'SERVICE', ?, 0, 0, ?, ?)`,
      [billResult.insertId, description, totalAmount, totalAmount, notes]
    );

    await conn.commit();
    transactionStarted = false;
    res.status(201).json({
      success: true,
      id: billResult.insertId,
      bill_no: billNo,
    });
  } catch (err) {
    if (conn && transactionStarted) await conn.rollback();
    next(err);
  } finally {
    if (conn) conn.release();
  }
}

export async function updateFMServiceBill(req, res) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { id } = req.params;
    const { companyId } = getScope(req);
    const b = req.body;

    const subtotal = parseFloat(b.subtotal) || 0;
    const taxAmount = parseFloat(b.tax_amount) || 0;
    const discountAmount = parseFloat(b.discount_amount) || 0;
    const totalAmount = parseFloat(b.total_amount) || (subtotal + taxAmount - discountAmount);
    const paidAmount = parseFloat(b.paid_amount) || 0;
    const balanceDue = Math.max(0, totalAmount - paidAmount);

    let paymentStatus = b.payment_status || "UNPAID";
    if (paidAmount >= totalAmount && totalAmount > 0) {
      paymentStatus = "PAID";
    } else if (paidAmount > 0) {
      paymentStatus = "PARTIALLY_PAID";
    }

    await conn.query(
      `UPDATE fm_service_bills SET
        bill_date = ?, due_date = ?, property_id = ?, client_id = ?, client_name = ?,
        currency_id = ?, exchange_rate = ?, subtotal = ?, tax_amount = ?, discount_amount = ?,
        total_amount = ?, paid_amount = ?, balance_due = ?, status = ?, payment_status = ?,
        payment_method = ?, payment_terms = ?, notes = ?
      WHERE id = ? AND company_id = ?`,
      [
        b.bill_date,
        b.due_date || null,
        b.property_id || null,
        b.client_id || null,
        b.client_name || null,
        b.currency_id || null,
        parseFloat(b.exchange_rate) || 1.0,
        subtotal,
        taxAmount,
        discountAmount,
        totalAmount,
        paidAmount,
        balanceDue,
        b.status || "POSTED",
        paymentStatus,
        b.payment_method || "Bank Transfer",
        b.payment_terms || "Net 30",
        b.notes || null,
        id,
        companyId,
      ]
    );

    if (Array.isArray(b.items)) {
      await conn.query("DELETE FROM fm_service_bill_details WHERE bill_id = ?", [id]);
      for (let i = 0; i < b.items.length; i++) {
        const it = b.items[i];
        const lineQty = parseFloat(it.quantity || it.qty) || 1;
        const linePrice = parseFloat(it.unit_price) || 0;
        const lineDiscount = parseFloat(it.discount_percent) || 0;
        const lineTaxRate = parseFloat(it.tax_rate) || 0;
        const baseLine = lineQty * linePrice * (1 - lineDiscount / 100);
        const lineTax = baseLine * (lineTaxRate / 100);
        const lineTotal = parseFloat(it.total_amount) || (baseLine + lineTax);

        await conn.query(
          `INSERT INTO fm_service_bill_details (
            bill_id, item_seq, service_id, description, quantity, uom,
            unit_price, discount_percent, tax_code_id, tax_rate, tax_amount, total_amount, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            i + 1,
            it.service_id || null,
            it.description || it.item_name || "Facility Service Line",
            lineQty,
            it.uom || "Lot",
            linePrice,
            lineDiscount,
            it.tax_code_id || null,
            lineTaxRate,
            lineTax,
            lineTotal,
            it.notes || null,
          ]
        );
      }
    }

    await conn.commit();
    res.json({ success: true, message: "Facilities service bill updated successfully" });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
}

export async function deleteFMServiceBill(req, res) {
  try {
    const { id } = req.params;
    const { companyId } = getScope(req);
    await pool.query("DELETE FROM fm_service_bill_details WHERE bill_id = ?", [id]);
    const [result] = await pool.query(
      "DELETE FROM fm_service_bills WHERE id = ? AND company_id = ?",
      [id, companyId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: "Bill not found" });
    }
    res.json({ success: true, message: "Facilities service bill deleted" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}
