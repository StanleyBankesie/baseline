import bcrypt from "bcryptjs";
import { pool, query } from "../db/pool.js";
import { ensurePropertyManagementTables } from "../utils/propertyManagementTables.js";
import { ensureTenantPortalTables } from "./tenantPortal.controller.js";

function getScope(req) {
  return {
    companyId: req.scope?.companyId || req.user?.companyId || 1,
    branchId: req.scope?.branchId || req.user?.branchId || null,
    username: req.user?.username || req.user?.name || "System",
    userId: req.user?.id || null,
  };
}

function toNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/* =========================================================================
   1. UTILITY METERING & SUB-METER BILLING (Reuses fm_utility_meters / readings)
   ========================================================================= */
export async function listPmUtilityMeters(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { property_id } = req.query;
    const params = [companyId];
    let where = "m.company_id = ?";
    if (property_id) {
      where += " AND m.property_id = ?";
      params.push(property_id);
    }
    const rows = await query(
      `SELECT m.*, p.property_name, s.space_name, t.tenant_name,
        (SELECT current_reading FROM fm_utility_readings WHERE meter_id = m.id ORDER BY reading_date DESC, id DESC LIMIT 1) AS last_reading,
        (SELECT reading_date FROM fm_utility_readings WHERE meter_id = m.id ORDER BY reading_date DESC, id DESC LIMIT 1) AS last_reading_date
       FROM fm_utility_meters m
       LEFT JOIN fm_properties p ON p.id = m.property_id
       LEFT JOIN fm_spaces s ON s.id = m.space_id
       LEFT JOIN fm_tenant_records t ON t.id = m.tenant_id
       WHERE ${where}
       ORDER BY m.id DESC`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function createPmUtilityMeter(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const b = req.body;
    if (!b.property_id || !b.meter_code) {
      return res.status(400).json({ success: false, message: "property_id and meter_code are required" });
    }
    const [result] = await pool.query(
      `INSERT INTO fm_utility_meters
       (company_id, property_id, space_id, tenant_id, meter_scope, meter_code, utility_type, location_description, meter_serial_number, unit_of_measure, tariff_rate_per_unit, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        b.property_id,
        b.space_id || null,
        b.tenant_id || null,
        b.meter_scope || (b.tenant_id ? "SUBMETER" : "MAIN"),
        b.meter_code,
        b.utility_type || "ELECTRICITY_GRID",
        b.location_description || "",
        b.meter_serial_number || "",
        b.unit_of_measure || "kWh",
        toNum(b.tariff_rate_per_unit, 0),
        b.status || "ACTIVE",
      ]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    next(err);
  }
}

export async function listPmUtilityReadings(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const rows = await query(
      `SELECT r.*, m.meter_code, m.utility_type, m.unit_of_measure, m.tariff_rate_per_unit, m.meter_scope,
              m.property_id, m.tenant_id, p.property_name, t.tenant_name
       FROM fm_utility_readings r
       JOIN fm_utility_meters m ON m.id = r.meter_id
       LEFT JOIN fm_properties p ON p.id = m.property_id
       LEFT JOIN fm_tenant_records t ON t.id = m.tenant_id
       WHERE m.company_id = ?
       ORDER BY r.reading_date DESC, r.id DESC
       LIMIT 200`,
      [companyId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function listPmElectricityPurchases(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { from_date, to_date, property_id } = req.query;
    if ((from_date && !isValidDate(from_date)) || (to_date && !isValidDate(to_date))) {
      return res.status(400).json({ success: false, message: "Date filters must use YYYY-MM-DD format" });
    }
    if (from_date && to_date && from_date > to_date) {
      return res.status(400).json({ success: false, message: "Start date must be on or before end date" });
    }

    const params = [companyId];
    let where = "ep.company_id = ?";
    if (from_date) {
      where += " AND ep.purchase_date >= ?";
      params.push(from_date);
    }
    if (to_date) {
      where += " AND ep.purchase_date <= ?";
      params.push(to_date);
    }
    if (property_id) {
      const propertyId = Number(property_id);
      if (!Number.isInteger(propertyId) || propertyId <= 0) {
        return res.status(400).json({ success: false, message: "property_id must be a positive integer" });
      }
      where += " AND ep.property_id = ?";
      params.push(propertyId);
    }

    const [rows, summaryRows] = await Promise.all([
      query(
        `SELECT ep.*, p.property_name, m.meter_code
         FROM pm_electricity_purchases ep
         LEFT JOIN fm_properties p ON p.id = ep.property_id
         LEFT JOIN fm_utility_meters m ON m.id = ep.meter_id
         WHERE ${where}
         ORDER BY ep.purchase_date DESC, ep.id DESC`,
        params
      ),
      query(
        `SELECT COUNT(*) AS purchase_count,
                COALESCE(SUM(ep.amount_paid), 0) AS total_amount_paid,
                COALESCE(SUM(ep.units_purchased), 0) AS total_units_purchased
         FROM pm_electricity_purchases ep
         WHERE ${where}`,
        params
      ),
    ]);

    res.json({ success: true, data: rows, summary: summaryRows[0] || {} });
  } catch (err) {
    next(err);
  }
}

export async function createPmElectricityPurchase(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId, branchId, username } = getScope(req);
    const b = req.body;
    const propertyId = Number(b.property_id);
    const amountPaid = Number(b.amount_paid);
    const unitsPurchased = Number(b.units_purchased);
    const purchaseDate = b.purchase_date || new Date().toISOString().slice(0, 10);

    if (!Number.isInteger(propertyId) || propertyId <= 0) {
      return res.status(400).json({ success: false, message: "A valid property_id is required" });
    }
    if (!Number.isFinite(amountPaid) || amountPaid <= 0) {
      return res.status(400).json({ success: false, message: "amount_paid must be greater than zero" });
    }
    if (!Number.isFinite(unitsPurchased) || unitsPurchased <= 0) {
      return res.status(400).json({ success: false, message: "units_purchased must be greater than zero" });
    }
    if (!isValidDate(purchaseDate)) {
      return res.status(400).json({ success: false, message: "purchase_date must be a valid YYYY-MM-DD date" });
    }

    const properties = await query(
      "SELECT id FROM fm_properties WHERE id = ? AND company_id = ? LIMIT 1",
      [propertyId, companyId]
    );
    if (!properties.length) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }

    let meterId = null;
    if (b.meter_id) {
      meterId = Number(b.meter_id);
      if (!Number.isInteger(meterId) || meterId <= 0) {
        return res.status(400).json({ success: false, message: "meter_id must be a positive integer" });
      }
      const meters = await query(
        `SELECT id FROM fm_utility_meters
         WHERE id = ? AND company_id = ? AND property_id = ? AND utility_type LIKE 'ELECTRICITY%'
         LIMIT 1`,
        [meterId, companyId, propertyId]
      );
      if (!meters.length) {
        return res.status(400).json({ success: false, message: "Select an electricity meter belonging to this property" });
      }
    }

    const [result] = await pool.query(
      `INSERT INTO pm_electricity_purchases
       (company_id, branch_id, property_id, meter_id, purchase_date, amount_paid, units_purchased, reference_no, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        branchId,
        propertyId,
        meterId,
        purchaseDate,
        amountPaid,
        unitsPurchased,
        b.reference_no?.trim() || null,
        b.notes?.trim() || null,
        username,
      ]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    next(err);
  }
}

export async function createPmUtilityReading(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { username } = getScope(req);
    const b = req.body;
    if (!b.meter_id) {
      return res.status(400).json({ success: false, message: "meter_id is required" });
    }
    const [meter] = await query(`SELECT * FROM fm_utility_meters WHERE id = ? LIMIT 1`, [b.meter_id]);
    const prev = toNum(b.previous_reading, 0);
    const curr = toNum(b.current_reading, 0);
    const consumption = Math.max(0, curr - prev);
    const rate = toNum(b.tariff_rate, toNum(meter?.tariff_rate_per_unit, 0));
    const total_cost = Math.round(consumption * rate * 100) / 100;

    const [result] = await pool.query(
      `INSERT INTO fm_utility_readings
       (meter_id, reading_date, previous_reading, current_reading, consumption, total_cost, recorded_by, notes, billed)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        b.meter_id,
        b.reading_date || new Date().toISOString().slice(0, 10),
        prev,
        curr,
        consumption,
        total_cost,
        b.recorded_by || username,
        b.notes || "",
      ]
    );
    res.status(201).json({ success: true, id: result.insertId, consumption, total_cost });
  } catch (err) {
    next(err);
  }
}

export async function billUtilityReadingsToTenants(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId, branchId } = getScope(req);
    const { reading_ids } = req.body;
    let where = "m.company_id = ? AND m.tenant_id IS NOT NULL AND COALESCE(r.billed, 0) = 0 AND r.total_cost > 0";
    const params = [companyId];
    if (Array.isArray(reading_ids) && reading_ids.length > 0) {
      where += ` AND r.id IN (${reading_ids.map(() => "?").join(",")})`;
      params.push(...reading_ids);
    }
    const readings = await query(
      `SELECT r.*, m.property_id, m.space_id, m.tenant_id, m.meter_code, m.utility_type, m.unit_of_measure,
              t.tenant_name, t.customer_id
       FROM fm_utility_readings r
       JOIN fm_utility_meters m ON m.id = r.meter_id
       JOIN fm_tenant_records t ON t.id = m.tenant_id
       WHERE ${where}`,
      params
    );

    const today = new Date().toISOString().slice(0, 10);
    const dueDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    let billedCount = 0;

    for (const r of readings) {
      const billNo = `FB-UTL-${Date.now().toString().slice(-6)}-${r.id}`;
      const [billRes] = await pool.query(
        `INSERT INTO fm_service_bills
         (company_id, branch_id, bill_no, bill_date, due_date, property_id, tenant_id, space_id, client_id, client_name, bill_category, billing_period, total_amount, paid_amount, balance_due, payment_status, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UTILITY', ?, ?, 0, ?, 'UNPAID', 'POSTED', ?)`,
        [
          companyId,
          branchId,
          billNo,
          today,
          dueDate,
          r.property_id,
          r.tenant_id,
          r.space_id || null,
          r.customer_id || null,
          r.tenant_name,
          String(r.reading_date).slice(0, 7),
          r.total_cost,
          r.total_cost,
          `Sub-meter ${r.meter_code} (${r.utility_type}): ${r.consumption} ${r.unit_of_measure}`,
        ]
      );
      await pool.query(
        `UPDATE fm_utility_readings SET billed = 1, service_bill_id = ? WHERE id = ?`,
        [billRes.insertId, r.id]
      );
      billedCount++;
    }
    res.json({ success: true, billedCount });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   2. KEYS, PARKING BAYS & ACCESS CARDS REGISTER
   ========================================================================= */
export async function listKeysAccess(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const rows = await query(
      `SELECT k.*, p.property_name, s.space_name, t.tenant_name
       FROM pm_keys_access k
       LEFT JOIN fm_properties p ON p.id = k.property_id
       LEFT JOIN fm_spaces s ON s.id = k.space_id
       LEFT JOIN fm_tenant_records t ON t.id = k.tenant_id
       WHERE k.company_id = ?
       ORDER BY k.id DESC`,
      [companyId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function createKeyAccess(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId, branchId } = getScope(req);
    const b = req.body;
    if (!b.property_id || !b.item_code) {
      return res.status(400).json({ success: false, message: "property_id and item_code are required" });
    }
    const [resIns] = await pool.query(
      `INSERT INTO pm_keys_access
       (company_id, branch_id, property_id, space_id, tenant_id, item_type, item_code, description, holder_name, issued_date, deposit_amount, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        branchId,
        b.property_id,
        b.space_id || null,
        b.tenant_id || null,
        b.item_type || "KEY",
        b.item_code,
        b.description || null,
        b.holder_name || null,
        b.issued_date || null,
        toNum(b.deposit_amount, 0),
        b.status || (b.tenant_id || b.holder_name ? "ISSUED" : "AVAILABLE"),
        b.notes || null,
      ]
    );
    res.status(201).json({ success: true, id: resIns.insertId });
  } catch (err) {
    next(err);
  }
}

export async function updateKeyAccess(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { id } = req.params;
    const b = req.body;
    await pool.query(
      `UPDATE pm_keys_access
       SET tenant_id = ?, holder_name = ?, issued_date = ?, returned_date = ?, status = ?, notes = ?
       WHERE id = ? AND company_id = ?`,
      [
        b.tenant_id || null,
        b.holder_name || null,
        b.issued_date || null,
        b.returned_date || null,
        b.status || "AVAILABLE",
        b.notes || null,
        id,
        companyId,
      ]
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function deleteKeyAccess(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    await pool.query(`DELETE FROM pm_keys_access WHERE id = ? AND company_id = ?`, [req.params.id, companyId]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   3. PROPERTY OPEX / CAPEX BUDGETS & VARIANCE (Aligned with Finance fin_budgets)
   ========================================================================= */
export async function listPmPropertyBudgets(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const rows = await query(
      `SELECT b.*, p.property_name, fy.code AS fiscal_year_code, cc.name AS cost_center_name,
              COALESCE(SUM(bl.budget_amount), b.total_budget, 0) AS allocated_total
       FROM fin_budgets b
       LEFT JOIN fm_properties p ON p.id = b.property_id
       LEFT JOIN fin_fiscal_years fy ON fy.id = b.fiscal_year_id
       LEFT JOIN fin_cost_centers cc ON cc.id = b.cost_center_id
       LEFT JOIN fin_budget_lines bl ON bl.budget_id = b.id
       WHERE b.company_id = ? AND b.property_id IS NOT NULL
       GROUP BY b.id
       ORDER BY b.id DESC`,
      [companyId]
    );

    for (const b of rows) {
      const [pmExp] = await query(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM pm_property_expenses WHERE company_id = ? AND property_id = ? AND status IN ('APPROVED','PAID','RECOVERED')`,
        [companyId, b.property_id]
      );
      const [woExp] = await query(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM fm_work_order_expenses WHERE company_id = ? AND property_id = ?`,
        [companyId, b.property_id]
      );
      const actualSpent = toNum(pmExp?.total) + toNum(woExp?.total);
      const allocated = toNum(b.allocated_total);
      b.actual_spent = actualSpent;
      b.variance = allocated - actualSpent;
      b.utilization_pct = allocated > 0 ? Math.round((actualSpent / allocated) * 100) : 0;
    }

    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function createPmPropertyBudget(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId, branchId, userId } = getScope(req);
    const b = req.body;
    if (!b.property_id || !b.budget_name || !b.fiscal_year_id) {
      return res.status(400).json({ success: false, message: "property_id, fiscal_year_id, and budget_name are required" });
    }
    const total = toNum(b.total_budget, 0);
    const code = b.budget_code || `PM-BUD-${Date.now().toString().slice(-6)}`;
    const [resIns] = await pool.query(
      `INSERT INTO fin_budgets
       (company_id, branch_id, fiscal_year_id, property_id, cost_center_id, budget_code, budget_name, budget_type, start_date, end_date, description, total_budget, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'APPROVED', ?)`,
      [
        companyId,
        branchId,
        b.fiscal_year_id,
        b.property_id,
        b.cost_center_id || null,
        code,
        b.budget_name,
        b.budget_type || "OPEX",
        b.start_date || null,
        b.end_date || null,
        b.description || null,
        total,
        userId,
      ]
    );
    res.status(201).json({ success: true, id: resIns.insertId, budget_code: code });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   4. TENANT CREDIT NOTES & RENT CONCESSIONS
   ========================================================================= */
export async function listCreditNotes(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const rows = await query(
      `SELECT cn.*, p.property_name, t.tenant_name, sb.bill_no
       FROM pm_credit_notes cn
       LEFT JOIN fm_properties p ON p.id = cn.property_id
       LEFT JOIN fm_tenant_records t ON t.id = cn.tenant_id
       LEFT JOIN fm_service_bills sb ON sb.id = cn.bill_id
       WHERE cn.company_id = ?
       ORDER BY cn.id DESC`,
      [companyId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function createCreditNote(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId, branchId, username } = getScope(req);
    const b = req.body;
    const amount = toNum(b.amount, 0);
    if (!b.property_id || !b.tenant_id || amount <= 0) {
      return res.status(400).json({ success: false, message: "property_id, tenant_id, and positive amount are required" });
    }
    const cnNo = `PM-CN-${Date.now().toString().slice(-6)}`;
    const [resIns] = await pool.query(
      `INSERT INTO pm_credit_notes
       (company_id, branch_id, credit_note_no, property_id, tenant_id, bill_id, reason_type, amount, credit_date, notes, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'POSTED', ?)`,
      [
        companyId,
        branchId,
        cnNo,
        b.property_id,
        b.tenant_id,
        b.bill_id || null,
        b.reason_type || "CONCESSION",
        amount,
        b.credit_date || new Date().toISOString().slice(0, 10),
        b.notes || null,
        username,
      ]
    );

    if (b.bill_id) {
      const [bill] = await query(`SELECT * FROM fm_service_bills WHERE id = ? AND company_id = ? LIMIT 1`, [b.bill_id, companyId]);
      if (bill) {
        const newBal = Math.max(0, toNum(bill.balance_due) - amount);
        const newPaid = toNum(bill.paid_amount) + amount;
        const payStatus = newBal <= 0 ? "PAID" : "PARTIALLY_PAID";
        await pool.query(
          `UPDATE fm_service_bills SET paid_amount = ?, balance_due = ?, payment_status = ? WHERE id = ?`,
          [newPaid, newBal, payStatus, b.bill_id]
        );
      }
    }

    res.status(201).json({ success: true, id: resIns.insertId, credit_note_no: cnNo });
  } catch (err) {
    next(err);
  }
}

export async function cancelCreditNote(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    await pool.query(`UPDATE pm_credit_notes SET status = 'CANCELLED' WHERE id = ? AND company_id = ?`, [req.params.id, companyId]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   5. LEASE & NOTICE DOCUMENT TEMPLATES
   ========================================================================= */
const DEFAULT_TEMPLATES = [
  {
    template_code: "STD-LEASE",
    template_name: "Standard Commercial/Residential Lease Agreement",
    template_type: "LEASE_AGREEMENT",
    body_html: `<h2>LEASE AGREEMENT ({{lease_ref}})</h2>
<p>This Lease Agreement is made on <strong>{{today}}</strong> between <strong>{{company_name}}</strong> (Landlord/Managing Agent) and <strong>{{tenant_name}}</strong> (Tenant).</p>
<p><strong>Premises:</strong> {{property_name}} — Unit {{space_name}}</p>
<p><strong>Lease Term:</strong> {{lease_start_date}} to {{lease_end_date}}</p>
<p><strong>Monthly Rent:</strong> {{monthly_rent}} | <strong>Security Deposit:</strong> {{security_deposit}} | <strong>Annual Escalation:</strong> {{escalation_pct}}%</p>
<p>The Tenant agrees to pay rent on or before day {{payment_due_day}} of each billing period and comply with all property rules.</p>`,
  },
  {
    template_code: "RENEWAL-ADD",
    template_name: "Lease Renewal Addendum",
    template_type: "RENEWAL_ADDENDUM",
    body_html: `<h2>LEASE RENEWAL ADDENDUM ({{lease_ref}})</h2>
<p>Dear <strong>{{tenant_name}}</strong>, this addendum confirms the renewal of your tenancy at <strong>{{property_name}}</strong> ({{space_name}}).</p>
<p><strong>New Expiry Date:</strong> {{lease_end_date}} | <strong>Revised Monthly Rent:</strong> {{monthly_rent}}</p>`,
  },
  {
    template_code: "ARREARS-N1",
    template_name: "Rent Arrears Reminder Notice",
    template_type: "ARREARS_NOTICE",
    body_html: `<h2>NOTICE OF OVERDUE RENT</h2>
<p>Date: {{today}}</p>
<p>To: <strong>{{tenant_name}}</strong> ({{property_name}} - {{space_name}})</p>
<p>Our records indicate an overdue balance on your lease ({{lease_ref}}). Kindly remit payment promptly to avoid late payment penalties.</p>`,
  },
  {
    template_code: "HANDOVER-CERT",
    template_name: "Unit Move-In / Move-Out Handover Certificate",
    template_type: "HANDOVER_CERTIFICATE",
    body_html: `<h2>UNIT HANDOVER CERTIFICATE</h2>
<p><strong>Property:</strong> {{property_name}} | <strong>Unit:</strong> {{space_name}}</p>
<p><strong>Tenant:</strong> {{tenant_name}} | <strong>Date:</strong> {{today}}</p>
<p>Keys, access cards, and meter readings have been inspected and acknowledged by both parties.</p>`,
  },
];

export async function listDocumentTemplates(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    let rows = await query(`SELECT * FROM pm_document_templates WHERE company_id = ? ORDER BY id ASC`, [companyId]);
    if (rows.length === 0) {
      for (const tpl of DEFAULT_TEMPLATES) {
        await pool.query(
          `INSERT INTO pm_document_templates (company_id, template_code, template_name, template_type, body_html, is_active)
           VALUES (?, ?, ?, ?, ?, 1)`,
          [companyId, tpl.template_code, tpl.template_name, tpl.template_type, tpl.body_html]
        );
      }
      rows = await query(`SELECT * FROM pm_document_templates WHERE company_id = ? ORDER BY id ASC`, [companyId]);
    }
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function saveDocumentTemplate(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId, username } = getScope(req);
    const b = req.body;
    if (!b.template_name || !b.body_html) {
      return res.status(400).json({ success: false, message: "template_name and body_html are required" });
    }
    if (b.id) {
      await pool.query(
        `UPDATE pm_document_templates SET template_name = ?, template_type = ?, body_html = ?, is_active = ?, updated_by = ? WHERE id = ? AND company_id = ?`,
        [b.template_name, b.template_type || "LEASE_AGREEMENT", b.body_html, b.is_active !== undefined ? (b.is_active ? 1 : 0) : 1, username, b.id, companyId]
      );
      return res.json({ success: true, id: b.id });
    }
    const code = b.template_code || `TPL-${Date.now().toString().slice(-5)}`;
    const [resIns] = await pool.query(
      `INSERT INTO pm_document_templates (company_id, template_code, template_name, template_type, body_html, is_active, updated_by)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [companyId, code, b.template_name, b.template_type || "LEASE_AGREEMENT", b.body_html, username]
    );
    res.status(201).json({ success: true, id: resIns.insertId });
  } catch (err) {
    next(err);
  }
}

export async function deleteDocumentTemplate(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    await pool.query(`DELETE FROM pm_document_templates WHERE id = ? AND company_id = ?`, [req.params.id, companyId]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   6. BILLING AUTOMATION & SCHEDULER LOGS
   ========================================================================= */
export async function executePmAutomationForCompany(companyId, triggerMode = "MANUAL", ranBy = "System") {
  await ensurePropertyManagementTables();
  const settingsRows = await query(`SELECT setting_key, setting_value FROM pm_settings WHERE company_id = ?`, [companyId]);
  const settings = {};
  settingsRows.forEach((r) => {
    try { settings[r.setting_key] = JSON.parse(r.setting_value); } catch { settings[r.setting_key] = r.setting_value; }
  });

  const lateFeePct = toNum(settings.late_fee_pct, 5);
  const graceDays = toNum(settings.grace_period_days, 5);
  let lateFeesApplied = 0;

  if (settings.auto_apply_late_fees !== false) {
    const overdueBills = await query(
      `SELECT id, total_amount, balance_due, late_fee_amount
       FROM fm_service_bills
       WHERE company_id = ? AND balance_due > 0 AND COALESCE(late_fee_amount, 0) = 0
         AND due_date IS NOT NULL AND DATEDIFF(CURDATE(), due_date) > ?`,
      [companyId, graceDays]
    );
    for (const bill of overdueBills) {
      const fee = Math.round(((toNum(bill.balance_due) * lateFeePct) / 100) * 100) / 100;
      if (fee > 0) {
        await pool.query(
          `UPDATE fm_service_bills
           SET late_fee_amount = ?, total_amount = total_amount + ?, balance_due = balance_due + ?
           WHERE id = ?`,
          [fee, fee, fee, bill.id]
        );
        lateFeesApplied++;
      }
    }
  }

  // Auto expiry reminders
  const notifyDays = toNum(settings.auto_notify_expiry_days, 60);
  const expiringTenants = await query(
    `SELECT id, tenant_name, property_id, lease_end_date
     FROM fm_tenant_records
     WHERE company_id = ? AND occupancy_status = 'ACTIVE_OCCUPIED'
       AND lease_end_date IS NOT NULL AND DATEDIFF(lease_end_date, CURDATE()) BETWEEN 0 AND ?`,
    [companyId, notifyDays]
  );
  let remindersCreated = 0;
  for (const t of expiringTenants) {
    const existing = await query(
      `SELECT id FROM pm_tenant_communications
       WHERE company_id = ? AND tenant_id = ? AND comm_type = 'REMINDER' AND subject LIKE 'Lease Expiry%' AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY) LIMIT 1`,
      [companyId, t.id]
    );
    if (existing.length === 0) {
      await pool.query(
        `INSERT INTO pm_tenant_communications (company_id, tenant_id, property_id, comm_type, subject, message, status, created_by)
         VALUES (?, ?, ?, 'REMINDER', ?, ?, 'SENT', ?)`,
        [
          companyId,
          t.id,
          t.property_id,
          `Lease Expiry Reminder (${String(t.lease_end_date).slice(0, 10)})`,
          `Automated reminder: lease expires on ${String(t.lease_end_date).slice(0, 10)}.`,
          ranBy,
        ]
      );
      remindersCreated++;
    }
  }

  const summary = `Late fees applied: ${lateFeesApplied}; Expiry reminders created: ${remindersCreated}`;
  await pool.query(
    `INSERT INTO pm_automation_logs (company_id, job_type, trigger_mode, items_processed, summary, status, ran_by)
     VALUES (?, 'DAILY_BILLING_AND_ALERTS', ?, ?, ?, 'SUCCESS', ?)`,
    [companyId, triggerMode, lateFeesApplied + remindersCreated, summary, ranBy]
  );

  return { lateFeesApplied, remindersCreated, summary };
}

export async function listAutomationLogs(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const rows = await query(
      `SELECT * FROM pm_automation_logs WHERE company_id = ? ORDER BY ran_at DESC LIMIT 100`,
      [companyId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function runAutomationCycle(req, res, next) {
  try {
    const { companyId, username } = getScope(req);
    const result = await executePmAutomationForCompany(companyId, "MANUAL", username);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   7. TENANT & OWNER PORTAL ACCESS MANAGEMENT
   ========================================================================= */
export async function listPortalAccess(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    await ensureTenantPortalTables();
    const { companyId } = getScope(req);

    const tenants = await query(
      `SELECT t.id, t.tenant_name, t.contact_email, t.contact_phone, t.occupancy_status, t.portal_enabled,
              t.client_id, p.property_name, a.password_setup, a.is_locked, a.last_login_at
       FROM fm_tenant_records t
       LEFT JOIN fm_properties p ON p.id = t.property_id
       LEFT JOIN fm_tenant_portal_auth a ON a.customer_id = t.client_id
       WHERE t.company_id = ?
       ORDER BY t.tenant_name ASC`,
      [companyId]
    );

    const owners = await query(
      `SELECT id, owner_code, owner_name, owner_type, email, phone, portal_enabled,
              portal_password_setup, portal_locked, last_login_at, status
       FROM pm_property_owners
       WHERE company_id = ?
       ORDER BY owner_name ASC`,
      [companyId]
    );

    res.json({ success: true, data: { tenants, owners } });
  } catch (err) {
    next(err);
  }
}

export async function toggleTenantPortalAccess(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    await ensureTenantPortalTables();
    const { companyId } = getScope(req);
    const { id } = req.params;
    const { portal_enabled, is_locked } = req.body;

    if (portal_enabled !== undefined) {
      await pool.query(
        `UPDATE fm_tenant_records SET portal_enabled = ? WHERE id = ? AND company_id = ?`,
        [portal_enabled ? 1 : 0, id, companyId]
      );
    }
    if (is_locked !== undefined) {
      const [t] = await query(`SELECT client_id FROM fm_tenant_records WHERE id = ? AND company_id = ? LIMIT 1`, [id, companyId]);
      if (t?.client_id) {
        await pool.query(`UPDATE fm_tenant_portal_auth SET is_locked = ? WHERE customer_id = ?`, [is_locked ? 1 : 0, t.client_id]);
      }
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function toggleOwnerPortalAccess(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { id } = req.params;
    const { portal_enabled, portal_locked, temporary_password } = req.body;

    const updates = [];
    const params = [];
    if (portal_enabled !== undefined) {
      updates.push("portal_enabled = ?");
      params.push(portal_enabled ? 1 : 0);
    }
    if (portal_locked !== undefined) {
      updates.push("portal_locked = ?");
      params.push(portal_locked ? 1 : 0);
    }
    if (temporary_password) {
      const hash = await bcrypt.hash(String(temporary_password), 10);
      updates.push("portal_password_hash = ?", "portal_password_setup = 1", "portal_enabled = 1", "portal_locked = 0");
      params.push(hash);
    }
    if (updates.length > 0) {
      params.push(id, companyId);
      await pool.query(`UPDATE pm_property_owners SET ${updates.join(", ")} WHERE id = ? AND company_id = ?`, params);
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
