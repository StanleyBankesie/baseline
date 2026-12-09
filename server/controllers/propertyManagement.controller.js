/**
 * @file propertyManagement.controller.js
 * @description Enterprise Property Management System (PMS) endpoints:
 * Owners, Co-Ownership, Valuations, Documents, Letting Pipeline,
 * Security Deposits, Lease Amendments/Renewals, Rent Invoicing,
 * Tenant Exit/Closure, Owner Distributions, PMS Settings & Analytics.
 */

import { pool, query } from "../db/pool.js";
import { ensurePropertyManagementTables } from "../utils/propertyManagementTables.js";

function getScope(req) {
  const companyId = Number(req.scope?.companyId || req.user?.company_id || req.user?.companyId || 1);
  const branchId = req.scope?.branchId || req.user?.branch_id || req.user?.branchId || null;
  const userName = req.user?.full_name || req.user?.username || "System";
  return { companyId, branchId, userName };
}

function toNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/* =========================================================================
   1. PROPERTY OWNERS & CO-OWNERSHIP
   ========================================================================= */
async function ensureOwnerFinAccountTx(conn, { companyId, ownerId }) {
  const [[owner]] = await conn.query(
    `SELECT id, owner_code, owner_name, fin_account_id, fin_account_code FROM pm_property_owners WHERE id = ? AND company_id = ? LIMIT 1`,
    [ownerId, companyId]
  );
  if (!owner) return { fin_account_id: null, fin_account_code: null };

  if (owner.fin_account_id) {
    const [chk] = await conn.query(
      `SELECT id, code FROM fin_accounts WHERE id = ? AND company_id = ? LIMIT 1`,
      [owner.fin_account_id, companyId]
    );
    if (chk && chk.length > 0) {
      return { fin_account_id: chk[0].id, fin_account_code: chk[0].code };
    }
  }

  const code = owner.owner_code || `OWN-${String(ownerId).padStart(5, "0")}`;
  const [existingAcc] = await conn.query(
    `SELECT id, code FROM fin_accounts WHERE company_id = ? AND code = ? LIMIT 1`,
    [companyId, code]
  );
  if (existingAcc && existingAcc.length > 0) {
    await conn.query(
      `UPDATE pm_property_owners SET fin_account_id = ?, fin_account_code = ? WHERE id = ?`,
      [existingAcc[0].id, existingAcc[0].code, ownerId]
    );
    return { fin_account_id: existingAcc[0].id, fin_account_code: existingAcc[0].code };
  }

  let groupId = null;
  try {
    const [grpRows] = await conn.query(
      `SELECT id FROM fin_account_groups WHERE company_id = ? AND code IN ('OWNPAY','CREDITORS') ORDER BY FIELD(code,'OWNPAY','CREDITORS') LIMIT 1`,
      [companyId]
    );
    if (grpRows && grpRows.length > 0) {
      groupId = grpRows[0].id;
    } else {
      const [insGrp] = await conn.query(
        `INSERT INTO fin_account_groups (company_id, code, name, nature, is_active) VALUES (?, 'OWNPAY', 'Property Owner Payables', 'LIABILITY', 1)`,
        [companyId]
      );
      groupId = insGrp.insertId;
    }
  } catch {}

  let currencyId = null;
  try {
    const [curRows] = await conn.query(
      `SELECT id FROM fin_currencies WHERE company_id = ? AND is_base = 1 LIMIT 1`,
      [companyId]
    );
    currencyId = curRows?.[0]?.id || null;
  } catch {}

  if (!groupId) return { fin_account_id: null, fin_account_code: null };

  const [insAcc] = await conn.query(
    `INSERT INTO fin_accounts (company_id, group_id, code, name, currency_id, is_control_account, is_postable, is_active)
     VALUES (?, ?, ?, ?, ?, 0, 1, 1)`,
    [companyId, groupId, code, `${owner.owner_name} (Owner)`, currencyId]
  );
  const accId = insAcc.insertId;
  await conn.query(
    `UPDATE pm_property_owners SET fin_account_id = ?, fin_account_code = ? WHERE id = ?`,
    [accId, code, ownerId]
  );
  return { fin_account_id: accId, fin_account_code: code };
}

export async function listOwners(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const rows = await query(
      `SELECT o.*,
        fa.name AS fin_account_name,
        COALESCE(o.fin_account_code, fa.code) AS resolved_fin_account_code,
        (SELECT COUNT(*) FROM pm_property_ownerships po WHERE po.owner_id = o.id AND po.company_id = o.company_id AND po.status = 'ACTIVE') AS property_count,
        (SELECT COUNT(*) FROM fm_service_bills b
         WHERE b.company_id = o.company_id
           AND (b.owner_id = o.id OR b.property_id IN (SELECT po2.property_id FROM pm_property_ownerships po2 WHERE po2.owner_id = o.id AND po2.status = 'ACTIVE'))) AS bills_count
       FROM pm_property_owners o
       LEFT JOIN fin_accounts fa ON fa.id = o.fin_account_id
       WHERE o.company_id = ?
       ORDER BY o.owner_name ASC`,
      [companyId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function createOwner(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await ensurePropertyManagementTables();
    const { companyId, branchId } = getScope(req);
    const {
      owner_type = "INDIVIDUAL",
      owner_name,
      email,
      phone,
      id_or_reg_no,
      tax_id,
      address,
      bank_name,
      bank_account_no,
      portal_enabled = 0,
      notes,
      property_id,
      ownership_pct = 100,
      management_fee_type = "PERCENTAGE",
      management_fee_value = 10,
    } = req.body;
    if (!owner_name?.trim()) {
      return res.status(400).json({ success: false, message: "owner_name is required" });
    }

    await conn.beginTransaction();
    const ownerCode = `OWN-${Date.now().toString().slice(-5)}`;
    const [result] = await conn.query(
      `INSERT INTO pm_property_owners
       (company_id, branch_id, owner_code, owner_type, owner_name, email, phone, id_or_reg_no, tax_id, address, bank_name, bank_account_no, portal_enabled, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        branchId,
        ownerCode,
        owner_type,
        owner_name.trim(),
        email || null,
        phone || null,
        id_or_reg_no || null,
        tax_id || null,
        address || null,
        bank_name || null,
        bank_account_no || null,
        portal_enabled ? 1 : 0,
        notes || null,
      ]
    );

    const ownerId = result.insertId;
    let finAcc = { fin_account_id: null, fin_account_code: null };
    try {
      finAcc = await ensureOwnerFinAccountTx(conn, { companyId, ownerId });
    } catch (finErr) {
      console.warn("Failed to auto-create owner fin account:", finErr.message);
    }

    if (property_id) {
      await conn.query(
        `INSERT INTO pm_property_ownerships
         (company_id, property_id, owner_id, ownership_pct, management_fee_type, management_fee_value, is_primary)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [companyId, Number(property_id), ownerId, toNum(ownership_pct, 100), management_fee_type, toNum(management_fee_value, 10)]
      );
    }

    await conn.commit();
    res.status(201).json({
      success: true,
      id: ownerId,
      owner_code: ownerCode,
      fin_account_id: finAcc.fin_account_id,
      fin_account_code: finAcc.fin_account_code,
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

export async function updateOwner(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { id } = req.params;
    const {
      owner_type,
      owner_name,
      email,
      phone,
      id_or_reg_no,
      tax_id,
      address,
      bank_name,
      bank_account_no,
      portal_enabled,
      status,
      notes,
    } = req.body;
    await pool.query(
      `UPDATE pm_property_owners
       SET owner_type = COALESCE(?, owner_type),
           owner_name = COALESCE(?, owner_name),
           email = COALESCE(?, email),
           phone = COALESCE(?, phone),
           id_or_reg_no = COALESCE(?, id_or_reg_no),
           tax_id = COALESCE(?, tax_id),
           address = COALESCE(?, address),
           bank_name = COALESCE(?, bank_name),
           bank_account_no = COALESCE(?, bank_account_no),
           portal_enabled = COALESCE(?, portal_enabled),
           status = COALESCE(?, status),
           notes = COALESCE(?, notes)
       WHERE id = ? AND company_id = ?`,
      [
        owner_type,
        owner_name,
        email,
        phone,
        id_or_reg_no,
        tax_id,
        address,
        bank_name,
        bank_account_no,
        portal_enabled !== undefined ? (portal_enabled ? 1 : 0) : null,
        status,
        notes,
        id,
        companyId,
      ]
    );
    res.json({ success: true, message: "Owner updated" });
  } catch (err) {
    next(err);
  }
}

export async function deleteOwner(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { id } = req.params;
    await pool.query(`DELETE FROM pm_property_owners WHERE id = ? AND company_id = ?`, [id, companyId]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function getPropertyOwnerships(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { propertyId } = req.params;
    const rows = await query(
      `SELECT po.*, o.owner_name, o.owner_type, o.email, o.phone, o.owner_code
       FROM pm_property_ownerships po
       JOIN pm_property_owners o ON o.id = po.owner_id
       WHERE po.company_id = ? AND po.property_id = ?
       ORDER BY po.is_primary DESC, po.ownership_pct DESC`,
      [companyId, propertyId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function savePropertyOwnership(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { propertyId } = req.params;
    const {
      owner_id,
      ownership_pct = 100,
      management_fee_type = "PERCENTAGE",
      management_fee_value = 0,
      agreement_ref,
      start_date,
      end_date,
      is_primary = 0,
    } = req.body;
    if (!owner_id) {
      return res.status(400).json({ success: false, message: "owner_id is required" });
    }
    const pct = toNum(ownership_pct);
    if (pct <= 0 || pct > 100) {
      return res.status(400).json({ success: false, message: "ownership_pct must be between 1 and 100" });
    }
    const [sumRow] = await query(
      `SELECT COALESCE(SUM(ownership_pct), 0) AS total_pct
       FROM pm_property_ownerships
       WHERE company_id = ? AND property_id = ? AND status = 'ACTIVE'`,
      [companyId, propertyId]
    );
    if (toNum(sumRow?.total_pct) + pct > 100.01) {
      return res.status(400).json({
        success: false,
        message: `Total ownership percentage cannot exceed 100% (currently ${toNum(sumRow?.total_pct)}%)`,
      });
    }
    const [result] = await pool.query(
      `INSERT INTO pm_property_ownerships
       (company_id, property_id, owner_id, ownership_pct, management_fee_type, management_fee_value, agreement_ref, start_date, end_date, is_primary)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        propertyId,
        owner_id,
        pct,
        management_fee_type,
        toNum(management_fee_value),
        agreement_ref || null,
        start_date || null,
        end_date || null,
        is_primary ? 1 : 0,
      ]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    next(err);
  }
}

export async function deletePropertyOwnership(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { id } = req.params;
    await pool.query(`DELETE FROM pm_property_ownerships WHERE id = ? AND company_id = ?`, [id, companyId]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   2. VALUATIONS & DOCUMENTS
   ========================================================================= */
export async function listValuations(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { propertyId } = req.params;
    const rows = await query(
      `SELECT * FROM pm_property_valuations WHERE company_id = ? AND property_id = ? ORDER BY valuation_date DESC`,
      [companyId, propertyId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function createValuation(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { propertyId } = req.params;
    const { valuation_date, market_value, book_value, valuer_name, valuation_method, notes } = req.body;
    if (!valuation_date || market_value === undefined) {
      return res.status(400).json({ success: false, message: "valuation_date and market_value are required" });
    }
    const [result] = await pool.query(
      `INSERT INTO pm_property_valuations (company_id, property_id, valuation_date, market_value, book_value, valuer_name, valuation_method, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [companyId, propertyId, valuation_date, toNum(market_value), book_value != null ? toNum(book_value) : null, valuer_name || null, valuation_method || null, notes || null]
    );
    await pool.query(
      `UPDATE fm_properties SET market_valuation = ?, valuation_date = ?, book_value = COALESCE(?, book_value) WHERE id = ? AND company_id = ?`,
      [toNum(market_value), valuation_date, book_value != null ? toNum(book_value) : null, propertyId, companyId]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    next(err);
  }
}

export async function listDocuments(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { entity_type, entity_id } = req.query;
    const conditions = ["company_id = ?"];
    const params = [companyId];
    if (entity_type) {
      conditions.push("entity_type = ?");
      params.push(entity_type);
    }
    if (entity_id) {
      conditions.push("entity_id = ?");
      params.push(entity_id);
    }
    const rows = await query(
      `SELECT * FROM pm_property_documents WHERE ${conditions.join(" AND ")} ORDER BY created_at DESC`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function createDocument(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId, userName } = getScope(req);
    const { entity_type = "PROPERTY", entity_id, category = "GENERAL", title, file_url, expiry_date } = req.body;
    if (!entity_id || !title || !file_url) {
      return res.status(400).json({ success: false, message: "entity_id, title, and file_url are required" });
    }
    const [result] = await pool.query(
      `INSERT INTO pm_property_documents (company_id, entity_type, entity_id, category, title, file_url, expiry_date, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [companyId, entity_type, entity_id, category, title, file_url, expiry_date || null, userName]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    next(err);
  }
}

export async function deleteDocument(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    await pool.query(`DELETE FROM pm_property_documents WHERE id = ? AND company_id = ?`, [req.params.id, companyId]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   3. PROPERTY MARKETING & LETTING PIPELINE
   ========================================================================= */
export async function listLettingApplications(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { property_id, stage } = req.query;
    const conditions = ["a.company_id = ?"];
    const params = [companyId];
    if (property_id) {
      conditions.push("a.property_id = ?");
      params.push(property_id);
    }
    if (stage) {
      conditions.push("a.stage = ?");
      params.push(stage);
    }
    const rows = await query(
      `SELECT a.*, p.property_name, s.space_name
       FROM pm_letting_applications a
       LEFT JOIN fm_properties p ON p.id = a.property_id
       LEFT JOIN fm_spaces s ON s.id = a.space_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY a.created_at DESC`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function createLettingApplication(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId, branchId } = getScope(req);
    const {
      property_id,
      space_id,
      applicant_type = "INDIVIDUAL",
      applicant_name,
      applicant_email,
      applicant_phone,
      stage = "ENQUIRY",
      viewing_date,
      desired_move_in,
      offered_rent = 0,
      guarantor_name,
      guarantor_phone,
      notes,
    } = req.body;
    if (!property_id || !applicant_name?.trim()) {
      return res.status(400).json({ success: false, message: "property_id and applicant_name are required" });
    }
    const appNo = `APP-${Date.now().toString().slice(-6)}`;
    const [result] = await pool.query(
      `INSERT INTO pm_letting_applications
       (company_id, branch_id, application_no, property_id, space_id, applicant_type, applicant_name, applicant_email, applicant_phone, stage, viewing_date, desired_move_in, offered_rent, guarantor_name, guarantor_phone, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        branchId,
        appNo,
        property_id,
        space_id || null,
        applicant_type,
        applicant_name.trim(),
        applicant_email || null,
        applicant_phone || null,
        stage,
        viewing_date || null,
        desired_move_in || null,
        toNum(offered_rent),
        guarantor_name || null,
        guarantor_phone || null,
        notes || null,
      ]
    );
    res.status(201).json({ success: true, id: result.insertId, application_no: appNo });
  } catch (err) {
    next(err);
  }
}

export async function updateLettingApplication(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { id } = req.params;
    const { stage, viewing_date, desired_move_in, offered_rent, screening_status, screening_notes, notes } = req.body;
    await pool.query(
      `UPDATE pm_letting_applications
       SET stage = COALESCE(?, stage),
           viewing_date = COALESCE(?, viewing_date),
           desired_move_in = COALESCE(?, desired_move_in),
           offered_rent = COALESCE(?, offered_rent),
           screening_status = COALESCE(?, screening_status),
           screening_notes = COALESCE(?, screening_notes),
           notes = COALESCE(?, notes)
       WHERE id = ? AND company_id = ?`,
      [stage, viewing_date, desired_move_in, offered_rent != null ? toNum(offered_rent) : null, screening_status, screening_notes, notes, id, companyId]
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function convertApplicationToTenant(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { id } = req.params;
    const { lease_start_date, lease_end_date, monthly_rent, security_deposit = 0, billing_frequency = "MONTHLY" } = req.body;

    await conn.beginTransaction();
    const [[app]] = await conn.query(
      `SELECT * FROM pm_letting_applications WHERE id = ? AND company_id = ? LIMIT 1`,
      [id, companyId]
    );
    if (!app) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Application not found" });
    }
    if (app.converted_tenant_id) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Application already converted to tenant" });
    }

    const leaseRef = `LSE-${Date.now().toString().slice(-6)}`;
    const rentVal = toNum(monthly_rent ?? app.offered_rent);
    const startDate = lease_start_date || app.desired_move_in || new Date().toISOString().slice(0, 10);

    const [tRes] = await conn.query(
      `INSERT INTO fm_tenant_records
       (company_id, property_id, space_id, tenant_type, tenant_name, contact_email, contact_phone, guarantor_name, guarantor_phone, lease_ref, billing_frequency, lease_start_date, lease_end_date, monthly_rent, monthly_service_charge, security_deposit, occupancy_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE_OCCUPIED')`,
      [
        companyId,
        app.property_id,
        app.space_id || null,
        app.applicant_type || "INDIVIDUAL",
        app.applicant_name,
        app.applicant_email || null,
        app.applicant_phone || null,
        app.guarantor_name || null,
        app.guarantor_phone || null,
        leaseRef,
        billing_frequency,
        startDate,
        lease_end_date || null,
        rentVal,
        rentVal,
        toNum(security_deposit),
      ]
    );

    if (app.space_id) {
      await conn.query(
        `UPDATE fm_spaces SET status = 'OCCUPIED', occupant_tenant_name = ? WHERE id = ? AND company_id = ?`,
        [app.applicant_name, app.space_id, companyId]
      );
    }

    if (toNum(security_deposit) > 0) {
      await conn.query(
        `INSERT INTO pm_security_deposits (company_id, property_id, tenant_id, space_id, txn_type, amount, reason, txn_date, reference_no)
         VALUES (?, ?, ?, ?, 'RECEIVED', ?, 'Initial lease security deposit', ?, ?)`,
        [companyId, app.property_id, tRes.insertId, app.space_id || null, toNum(security_deposit), startDate, leaseRef]
      );
    }

    await conn.query(
      `UPDATE pm_letting_applications SET stage = 'CONVERTED', converted_tenant_id = ? WHERE id = ? AND company_id = ?`,
      [tRes.insertId, id, companyId]
    );

    await conn.commit();
    res.status(201).json({ success: true, tenantId: tRes.insertId, lease_ref: leaseRef });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

/* =========================================================================
   4. SECURITY DEPOSITS (LIABILITY LEDGER)
   ========================================================================= */
export async function listSecurityDeposits(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { tenant_id, property_id } = req.query;
    const conditions = ["d.company_id = ?"];
    const params = [companyId];
    if (tenant_id) {
      conditions.push("d.tenant_id = ?");
      params.push(tenant_id);
    }
    if (property_id) {
      conditions.push("d.property_id = ?");
      params.push(property_id);
    }
    const rows = await query(
      `SELECT d.*, t.tenant_name, p.property_name
       FROM pm_security_deposits d
       LEFT JOIN fm_tenant_records t ON t.id = d.tenant_id
       LEFT JOIN fm_properties p ON p.id = d.property_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY d.txn_date DESC, d.id DESC`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function recordSecurityDeposit(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId, branchId, userName } = getScope(req);
    const { property_id, tenant_id, space_id, txn_type = "RECEIVED", amount, reason, txn_date, reference_no } = req.body;
    if (!property_id || !tenant_id || toNum(amount) <= 0) {
      return res.status(400).json({ success: false, message: "property_id, tenant_id, and positive amount are required" });
    }
    const [result] = await pool.query(
      `INSERT INTO pm_security_deposits (company_id, branch_id, property_id, tenant_id, space_id, txn_type, amount, reason, txn_date, reference_no, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        branchId,
        property_id,
        tenant_id,
        space_id || null,
        txn_type,
        toNum(amount),
        reason || null,
        txn_date || new Date().toISOString().slice(0, 10),
        reference_no || `DEP-${Date.now().toString().slice(-6)}`,
        userName,
      ]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   5. LEASE AMENDMENTS, BULK RENT INVOICING & TENANT EXIT
   ========================================================================= */
export async function listLeaseAmendments(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { tenant_id } = req.query;
    const conditions = ["a.company_id = ?"];
    const params = [companyId];
    if (tenant_id) {
      conditions.push("a.tenant_id = ?");
      params.push(tenant_id);
    }
    const rows = await query(
      `SELECT a.*, t.tenant_name, p.property_name
       FROM pm_lease_amendments a
       LEFT JOIN fm_tenant_records t ON t.id = a.tenant_id
       LEFT JOIN fm_properties p ON p.id = a.property_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY a.created_at DESC`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function renewOrAmendLease(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await ensurePropertyManagementTables();
    const { companyId, userName } = getScope(req);
    const { tenantId } = req.params;
    const { amendment_type = "RENEWAL", new_end_date, new_rent, escalation_pct = 0, notes } = req.body;

    await conn.beginTransaction();
    const [[tenant]] = await conn.query(
      `SELECT * FROM fm_tenant_records WHERE id = ? AND company_id = ? LIMIT 1`,
      [tenantId, companyId]
    );
    if (!tenant) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Tenant lease not found" });
    }

    const prevRent = toNum(tenant.monthly_rent || tenant.monthly_service_charge);
    const nextRent = new_rent != null ? toNum(new_rent) : prevRent;

    await conn.query(
      `INSERT INTO pm_lease_amendments
       (company_id, tenant_id, property_id, amendment_type, previous_end_date, new_end_date, previous_rent, new_rent, escalation_pct, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        tenantId,
        tenant.property_id,
        amendment_type,
        tenant.lease_end_date || null,
        new_end_date || tenant.lease_end_date || null,
        prevRent,
        nextRent,
        toNum(escalation_pct),
        notes || null,
        userName,
      ]
    );

    await conn.query(
      `UPDATE fm_tenant_records
       SET lease_end_date = COALESCE(?, lease_end_date),
           monthly_rent = ?,
           monthly_service_charge = ?,
           occupancy_status = 'ACTIVE_OCCUPIED'
       WHERE id = ? AND company_id = ?`,
      [new_end_date || null, nextRent, nextRent, tenantId, companyId]
    );

    await conn.commit();
    res.json({ success: true, message: "Lease updated and amendment history recorded" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

export async function generateRentInvoices(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await ensurePropertyManagementTables();
    const { companyId, branchId, userName } = getScope(req);
    const { billing_period, property_id, due_days = 15 } = req.body;
    const period = billing_period || new Date().toISOString().slice(0, 7);

    await conn.beginTransaction();
    const conditions = ["company_id = ?", "occupancy_status IN ('ACTIVE_OCCUPIED', 'RENEWAL_PENDING')"];
    const params = [companyId];
    if (property_id) {
      conditions.push("property_id = ?");
      params.push(property_id);
    }

    const [activeTenants] = await conn.query(
      `SELECT * FROM fm_tenant_records WHERE ${conditions.join(" AND ")}`,
      params
    );

    let generated = 0;
    let skipped = 0;
    const today = new Date().toISOString().slice(0, 10);
    const dueDate = new Date(Date.now() + toNum(due_days, 15) * 86400000).toISOString().slice(0, 10);

    for (const t of activeTenants) {
      const amount = toNum(t.monthly_rent || t.monthly_service_charge);
      if (amount <= 0) {
        skipped += 1;
        continue;
      }
      // Prevent duplicate invoices for same tenant + billing_period
      const [existing] = await conn.query(
        `SELECT id FROM fm_service_bills
         WHERE company_id = ? AND tenant_id = ? AND billing_period = ? AND bill_category = 'RENT' AND status != 'CANCELLED'
         LIMIT 1`,
        [companyId, t.id, period]
      );
      if (existing.length > 0) {
        skipped += 1;
        continue;
      }

      const billNo = `RNT-${period.replace("-", "")}-${String(t.id).padStart(4, "0")}`;
      const [bRes] = await conn.query(
        `INSERT INTO fm_service_bills
         (company_id, branch_id, bill_no, bill_date, due_date, property_id, client_id, client_name, tenant_id, space_id, bill_category, billing_period, subtotal, tax_amount, discount_amount, total_amount, paid_amount, balance_due, status, payment_status, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RENT', ?, ?, 0, 0, ?, 0, ?, 'POSTED', 'UNPAID', ?, ?)`,
        [
          companyId,
          branchId,
          billNo,
          today,
          dueDate,
          t.property_id,
          t.client_id || null,
          t.tenant_name,
          t.id,
          t.space_id || null,
          period,
          amount,
          amount,
          amount,
          `Automated rent invoice for ${period}`,
          userName,
        ]
      );

      await conn.query(
        `INSERT INTO fm_service_bill_details (bill_id, item_seq, description, quantity, uom, unit_price, total_amount)
         VALUES (?, 1, ?, 1, 'MONTH', ?, ?)`,
        [bRes.insertId, `Monthly Rent (${period}) - ${t.tenant_name}`, amount, amount]
      );
      generated += 1;
    }

    await conn.commit();
    res.json({ success: true, billing_period: period, generated, skipped });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

export async function closeTenantLease(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await ensurePropertyManagementTables();
    const { companyId, userName } = getScope(req);
    const { tenantId } = req.params;
    const {
      termination_date,
      termination_reason,
      deduction_amount = 0,
      deduction_reason,
      refund_amount = 0,
    } = req.body;

    await conn.beginTransaction();
    const [[tenant]] = await conn.query(
      `SELECT * FROM fm_tenant_records WHERE id = ? AND company_id = ? LIMIT 1`,
      [tenantId, companyId]
    );
    if (!tenant) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Tenant lease not found" });
    }

    const exitDate = termination_date || new Date().toISOString().slice(0, 10);

    await conn.query(
      `INSERT INTO pm_lease_amendments (company_id, tenant_id, property_id, amendment_type, previous_end_date, new_end_date, previous_rent, new_rent, notes, created_by)
       VALUES (?, ?, ?, 'TERMINATION', ?, ?, ?, 0, ?, ?)`,
      [
        companyId,
        tenantId,
        tenant.property_id,
        tenant.lease_end_date || null,
        exitDate,
        toNum(tenant.monthly_rent || tenant.monthly_service_charge),
        termination_reason || "Tenant exit & lease closure",
        userName,
      ]
    );

    if (toNum(deduction_amount) > 0) {
      await conn.query(
        `INSERT INTO pm_security_deposits (company_id, property_id, tenant_id, space_id, txn_type, amount, reason, txn_date, reference_no, created_by)
         VALUES (?, ?, ?, ?, 'DEDUCTION', ?, ?, ?, ?, ?)`,
        [
          companyId,
          tenant.property_id,
          tenantId,
          tenant.space_id || null,
          toNum(deduction_amount),
          deduction_reason || "Move-out damages / outstanding charges",
          exitDate,
          `EXIT-DED-${tenantId}`,
          userName,
        ]
      );
    }

    if (toNum(refund_amount) > 0) {
      await conn.query(
        `INSERT INTO pm_security_deposits (company_id, property_id, tenant_id, space_id, txn_type, amount, reason, txn_date, reference_no, created_by)
         VALUES (?, ?, ?, ?, 'REFUND', ?, 'Final security deposit refund on exit', ?, ?, ?)`,
        [
          companyId,
          tenant.property_id,
          tenantId,
          tenant.space_id || null,
          toNum(refund_amount),
          exitDate,
          `EXIT-REF-${tenantId}`,
          userName,
        ]
      );
    }

    await conn.query(
      `UPDATE fm_tenant_records
       SET occupancy_status = 'VACATED',
           termination_date = ?,
           termination_reason = ?,
           exit_status = 'CLOSED'
       WHERE id = ? AND company_id = ?`,
      [exitDate, termination_reason || null, tenantId, companyId]
    );

    if (tenant.space_id) {
      await conn.query(
        `UPDATE fm_spaces SET status = 'VACANT', occupant_tenant_name = NULL WHERE id = ? AND company_id = ?`,
        [tenant.space_id, companyId]
      );
    }

    await conn.commit();
    res.json({ success: true, message: "Tenancy closed, deposit settled, and unit released to VACANT" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

/* =========================================================================
   6. TENANT COMMUNICATIONS & NOTICES
   ========================================================================= */
export async function listTenantCommunications(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { tenant_id } = req.query;
    const conditions = ["c.company_id = ?"];
    const params = [companyId];
    if (tenant_id) {
      conditions.push("c.tenant_id = ?");
      params.push(tenant_id);
    }
    const rows = await query(
      `SELECT c.*, t.tenant_name
       FROM pm_tenant_communications c
       LEFT JOIN fm_tenant_records t ON t.id = c.tenant_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY c.created_at DESC`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function createTenantCommunication(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId, userName } = getScope(req);
    const { tenant_id, property_id, comm_type = "GENERAL", subject, message, status = "OPEN" } = req.body;
    if (!tenant_id || !subject?.trim()) {
      return res.status(400).json({ success: false, message: "tenant_id and subject are required" });
    }
    const [result] = await pool.query(
      `INSERT INTO pm_tenant_communications (company_id, tenant_id, property_id, comm_type, subject, message, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [companyId, tenant_id, property_id || null, comm_type, subject.trim(), message || null, status, userName]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   7. OWNER DISTRIBUTIONS & LANDLORD STATEMENTS
   ========================================================================= */
export async function listOwnerDistributions(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const rows = await query(
      `SELECT d.*, o.owner_name, p.property_name
       FROM pm_owner_distributions d
       JOIN pm_property_owners o ON o.id = d.owner_id
       JOIN fm_properties p ON p.id = d.property_id
       WHERE d.company_id = ?
       ORDER BY d.period_month DESC, d.id DESC`,
      [companyId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function calculateOwnerDistribution(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { property_id, period_month } = req.body;
    const period = period_month || new Date().toISOString().slice(0, 7);
    if (!property_id) {
      return res.status(400).json({ success: false, message: "property_id is required" });
    }

    const ownerships = await query(
      `SELECT * FROM pm_property_ownerships WHERE company_id = ? AND property_id = ? AND status = 'ACTIVE'`,
      [companyId, property_id]
    );
    if (ownerships.length === 0) {
      return res.status(400).json({ success: false, message: "No active owners assigned to this property" });
    }

    const [incRow] = await query(
      `SELECT COALESCE(SUM(paid_amount), 0) AS collected
       FROM fm_service_bills
       WHERE company_id = ? AND property_id = ? AND DATE_FORMAT(bill_date, '%Y-%m') = ?`,
      [companyId, property_id, period]
    );
    const [expRow] = await query(
      `SELECT COALESCE(SUM(amount), 0) AS expenses
       FROM fm_work_order_expenses
       WHERE company_id = ? AND property_id = ? AND DATE_FORMAT(expense_date, '%Y-%m') = ?`,
      [companyId, property_id, period]
    );

    const grossIncome = toNum(incRow?.collected);
    const totalExpenses = toNum(expRow?.expenses);
    const netBeforeFee = Math.max(0, grossIncome - totalExpenses);
    const created = [];

    for (const own of ownerships) {
      const pct = toNum(own.ownership_pct, 100);
      const ownerGross = (grossIncome * pct) / 100;
      const ownerExp = (totalExpenses * pct) / 100;
      const fee =
        own.management_fee_type === "FIXED"
          ? toNum(own.management_fee_value)
          : (ownerGross * toNum(own.management_fee_value)) / 100;
      const netDist = Math.max(0, (netBeforeFee * pct) / 100 - fee);

      const [ins] = await pool.query(
        `INSERT INTO pm_owner_distributions
         (company_id, property_id, owner_id, period_month, gross_income, total_expenses, management_fee, ownership_pct, net_distribution, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT')`,
        [companyId, property_id, own.owner_id, period, ownerGross, ownerExp, fee, pct, netDist]
      );
      created.push(ins.insertId);
    }

    res.status(201).json({ success: true, createdIds: created });
  } catch (err) {
    next(err);
  }
}

export async function markDistributionPaid(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { id } = req.params;
    const { reference_no, paid_date } = req.body;
    await pool.query(
      `UPDATE pm_owner_distributions SET status = 'PAID', paid_date = ?, reference_no = ? WHERE id = ? AND company_id = ?`,
      [paid_date || new Date().toISOString().slice(0, 10), reference_no || `DIST-${id}`, id, companyId]
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   8. PMS SETTINGS & PORTFOLIO ANALYTICS
   ========================================================================= */
export async function getPmSettings(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const rows = await query(`SELECT setting_key, setting_value FROM pm_settings WHERE company_id = ?`, [companyId]);
    const map = {};
    rows.forEach((r) => {
      try {
        map[r.setting_key] = JSON.parse(r.setting_value);
      } catch {
        map[r.setting_key] = r.setting_value;
      }
    });
    res.json({ success: true, data: map });
  } catch (err) {
    next(err);
  }
}

export async function savePmSettings(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId, branchId } = getScope(req);
    const settings = req.body || {};
    for (const [key, val] of Object.entries(settings)) {
      const strVal = typeof val === "string" ? val : JSON.stringify(val);
      await pool.query(
        `INSERT INTO pm_settings (company_id, branch_id, setting_key, setting_value)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [companyId, branchId, key, strVal]
      );
    }
    res.json({ success: true, message: "Property Management settings saved" });
  } catch (err) {
    next(err);
  }
}

export async function getPmPortfolioAnalytics(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { property_id } = req.query;
    const propFilter = property_id && property_id !== "ALL" ? Number(property_id) : null;

    const [depositRow] = await query(
      `SELECT
        COALESCE(SUM(CASE WHEN txn_type = 'RECEIVED' THEN amount ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN txn_type IN ('DEDUCTION','REFUND','TRANSFER') THEN amount ELSE 0 END), 0) AS net_deposit_liability
       FROM pm_security_deposits
       WHERE company_id = ? ${propFilter ? "AND property_id = ?" : ""}`,
      propFilter ? [companyId, propFilter] : [companyId]
    );

    const [expenseRow] = await query(
      `SELECT COALESCE(SUM(amount), 0) AS total_expenses
       FROM fm_work_order_expenses
       WHERE company_id = ? ${propFilter ? "AND property_id = ?" : ""}`,
      propFilter ? [companyId, propFilter] : [companyId]
    );

    const [valuationRow] = await query(
      `SELECT COALESCE(SUM(market_valuation), 0) AS total_market_valuation,
              COALESCE(SUM(acquisition_cost), 0) AS total_acquisition_cost
       FROM fm_properties
       WHERE company_id = ? ${propFilter ? "AND id = ?" : ""}`,
      propFilter ? [companyId, propFilter] : [companyId]
    );

    const lettingRows = await query(
      `SELECT stage, COUNT(*) AS cnt
       FROM pm_letting_applications
       WHERE company_id = ? ${propFilter ? "AND property_id = ?" : ""}
       GROUP BY stage`,
      propFilter ? [companyId, propFilter] : [companyId]
    );

    const inspectionRows = await query(
      `SELECT status, COUNT(*) AS cnt
       FROM fm_inspection_runs
       WHERE company_id = ? ${propFilter ? "AND property_id = ?" : ""}
       GROUP BY status`,
      propFilter ? [companyId, propFilter] : [companyId]
    );

    res.json({
      success: true,
      data: {
        depositLiability: toNum(depositRow?.net_deposit_liability),
        totalExpenses: toNum(expenseRow?.total_expenses),
        totalMarketValuation: toNum(valuationRow?.total_market_valuation),
        totalAcquisitionCost: toNum(valuationRow?.total_acquisition_cost),
        lettingPipeline: lettingRows,
        inspectionsSummary: inspectionRows,
      },
    });
  } catch (err) {
    next(err);
  }
}


/* =========================================================================
   9. RENT PAYMENT ALLOCATION, LATE FEES & STATEMENTS
   ========================================================================= */
export async function recordBillPayment(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { billId } = req.params;
    const { amount, payment_method = "BANK_TRANSFER", reference_no, notes } = req.body;
    const payAmt = toNum(amount);
    if (payAmt <= 0) {
      return res.status(400).json({ success: false, message: "Positive payment amount is required" });
    }

    await conn.beginTransaction();
    const [[bill]] = await conn.query(
      `SELECT * FROM fm_service_bills WHERE id = ? AND company_id = ? LIMIT 1`,
      [billId, companyId]
    );
    if (!bill) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Service/Rent bill not found" });
    }

    const total = toNum(bill.total_amount);
    const newPaid = toNum(bill.paid_amount) + payAmt;
    const newBalance = Math.max(0, total - newPaid);
    const paymentStatus = newBalance <= 0.01 ? "PAID" : "PARTIALLY_PAID";
    const billStatus = newBalance <= 0.01 ? "PAID" : bill.status === "DRAFT" ? "POSTED" : bill.status;

    const noteLine = `[Payment ${new Date().toISOString().slice(0, 10)}: ${payAmt} via ${payment_method}${reference_no ? ` Ref:${reference_no}` : ""}${notes ? ` - ${notes}` : ""}]`;
    const updatedNotes = bill.notes ? `${bill.notes}\n${noteLine}` : noteLine;

    await conn.query(
      `UPDATE fm_service_bills
       SET paid_amount = ?, balance_due = ?, payment_status = ?, status = ?, payment_method = ?, notes = ?
       WHERE id = ? AND company_id = ?`,
      [newPaid, newBalance, paymentStatus, billStatus, payment_method, updatedNotes, billId, companyId]
    );

    await conn.commit();
    res.json({
      success: true,
      paid_amount: newPaid,
      balance_due: newBalance,
      payment_status: paymentStatus,
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

export async function applyLateFee(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { billId } = req.params;
    const { fee_pct } = req.body;

    await conn.beginTransaction();
    const [[bill]] = await conn.query(
      `SELECT * FROM fm_service_bills WHERE id = ? AND company_id = ? LIMIT 1`,
      [billId, companyId]
    );
    if (!bill) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Bill not found" });
    }
    const balance = toNum(bill.balance_due ?? toNum(bill.total_amount) - toNum(bill.paid_amount));
    if (balance <= 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Bill is already settled" });
    }

    let pct = toNum(fee_pct, -1);
    if (pct < 0) {
      const [settingRow] = await conn.query(
        `SELECT setting_value FROM pm_settings WHERE company_id = ? AND setting_key = 'late_fee_pct' LIMIT 1`,
        [companyId]
      );
      pct = toNum(settingRow?.[0]?.setting_value, 2);
    }

    const lateFee = Math.round(((balance * pct) / 100) * 100) / 100;
    const newTotal = toNum(bill.total_amount) + lateFee;
    const newBalance = balance + lateFee;
    const newLateTotal = toNum(bill.late_fee_amount) + lateFee;

    await conn.query(
      `UPDATE fm_service_bills
       SET late_fee_amount = ?, total_amount = ?, balance_due = ?, status = 'OVERDUE'
       WHERE id = ? AND company_id = ?`,
      [newLateTotal, newTotal, newBalance, billId, companyId]
    );

    await conn.commit();
    res.json({ success: true, late_fee_added: lateFee, total_amount: newTotal, balance_due: newBalance });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

export async function getTenantStatement(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { tenantId } = req.params;
    const [[tenant]] = await pool.query(
      `SELECT t.*, p.property_name FROM fm_tenant_records t LEFT JOIN fm_properties p ON p.id = t.property_id WHERE t.id = ? AND t.company_id = ? LIMIT 1`,
      [tenantId, companyId]
    );
    if (!tenant) return res.status(404).json({ success: false, message: "Tenant not found" });

    const bills = await query(
      `SELECT id, bill_no, bill_date, due_date, bill_category, billing_period, total_amount, paid_amount, balance_due, payment_status, status
       FROM fm_service_bills WHERE company_id = ? AND tenant_id = ? ORDER BY bill_date DESC, id DESC`,
      [companyId, tenantId]
    );
    const deposits = await query(
      `SELECT id, txn_date, txn_type, amount, reason, reference_no
       FROM pm_security_deposits WHERE company_id = ? AND tenant_id = ? ORDER BY txn_date DESC, id DESC`,
      [companyId, tenantId]
    );

    const totalBilled = bills.reduce((s, b) => s + toNum(b.total_amount), 0);
    const totalPaid = bills.reduce((s, b) => s + toNum(b.paid_amount), 0);
    const depositBalance = deposits.reduce(
      (s, d) => (d.txn_type === "RECEIVED" ? s + toNum(d.amount) : s - toNum(d.amount)),
      0
    );

    res.json({
      success: true,
      data: {
        tenant,
        bills,
        deposits,
        summary: {
          totalBilled,
          totalPaid,
          outstandingBalance: Math.max(0, totalBilled - totalPaid),
          depositBalance,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getLandlordStatement(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { ownerId } = req.params;
    const [[owner]] = await pool.query(
      `SELECT * FROM pm_property_owners WHERE id = ? AND company_id = ? LIMIT 1`,
      [ownerId, companyId]
    );
    if (!owner) return res.status(404).json({ success: false, message: "Owner not found" });

    const properties = await query(
      `SELECT po.*, p.property_name, p.property_code, p.property_type, p.market_valuation
       FROM pm_property_ownerships po
       JOIN fm_properties p ON p.id = po.property_id
       WHERE po.company_id = ? AND po.owner_id = ?`,
      [companyId, ownerId]
    );
    const distributions = await query(
      `SELECT d.*, p.property_name
       FROM pm_owner_distributions d
       JOIN fm_properties p ON p.id = d.property_id
       WHERE d.company_id = ? AND d.owner_id = ?
       ORDER BY d.period_month DESC`,
      [companyId, ownerId]
    );

    res.json({ success: true, data: { owner, properties, distributions } });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   10. MAINTENANCE INTEGRATION, PORTALS, NOTIFICATIONS & REPORTS
   ========================================================================= */
export async function createPmMaintenanceRequest(req, res, next) {
  try {
    const { companyId, branchId, userName } = getScope(req);
    const { property_id, space_id, subject, description, priority = "MEDIUM", service_category = "GENERAL_MAINTENANCE", requester_name } = req.body;
    if (!property_id || !subject?.trim()) {
      return res.status(400).json({ success: false, message: "property_id and subject are required" });
    }
    const ticketNo = `TKT-PM-${Date.now().toString().slice(-6)}`;
    const [result] = await pool.query(
      `INSERT INTO fm_helpdesk_tickets
       (company_id, branch_id, ticket_no, source_channel, property_id, space_id, service_category, subject, description, priority, status, requester_name)
       VALUES (?, ?, ?, 'WEB_PORTAL', ?, ?, ?, ?, ?, ?, 'OPEN', ?)`,
      [companyId, branchId, ticketNo, property_id, space_id || null, service_category, subject.trim(), description || null, priority, requester_name || userName]
    );
    res.status(201).json({ success: true, id: result.insertId, ticket_no: ticketNo });
  } catch (err) {
    next(err);
  }
}

export async function runPmNotificationChecks(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const [leadRow] = await query(
      `SELECT setting_value FROM pm_settings WHERE company_id = ? AND setting_key = 'notify_lease_expiry_days' LIMIT 1`,
      [companyId]
    );
    const leadDays = toNum(leadRow?.setting_value, 30);

    const expiringLeases = await query(
      `SELECT id, tenant_name, lease_end_date FROM fm_tenant_records
       WHERE company_id = ? AND occupancy_status IN ('ACTIVE_OCCUPIED','RENEWAL_PENDING')
         AND lease_end_date IS NOT NULL AND lease_end_date <= DATE_ADD(CURDATE(), INTERVAL ? DAY)`,
      [companyId, leadDays]
    );
    const overdueBills = await query(
      `SELECT id, bill_no, client_name, balance_due, due_date FROM fm_service_bills
       WHERE company_id = ? AND balance_due > 0 AND due_date < CURDATE() AND status != 'CANCELLED'`,
      [companyId]
    );
    const expiringInsurance = await query(
      `SELECT id, property_name, insurance_expiry FROM fm_properties
       WHERE company_id = ? AND insurance_expiry IS NOT NULL AND insurance_expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`,
      [companyId]
    );

    res.json({
      success: true,
      alerts: {
        expiringLeasesCount: expiringLeases.length,
        overdueBillsCount: overdueBills.length,
        expiringInsuranceCount: expiringInsurance.length,
        expiringLeases,
        overdueBills,
        expiringInsurance,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getPmReportsData(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { reportType } = req.params;
    const { property_id, from_date, to_date } = req.query;
    const propFilter = property_id && property_id !== "ALL" ? Number(property_id) : null;

    let rows = [];
    switch (reportType) {
      case "property-register":
        rows = await query(
          `SELECT property_code, property_name, property_type, ownership_mode, city, total_area_sqm, acquisition_cost, book_value, market_valuation, status
           FROM fm_properties WHERE company_id = ? ${propFilter ? "AND id = ?" : ""} ORDER BY property_name`,
          propFilter ? [companyId, propFilter] : [companyId]
        );
        break;
      case "ownership":
        rows = await query(
          `SELECT p.property_code, p.property_name, o.owner_name, o.owner_type, po.ownership_pct, po.management_fee_type, po.management_fee_value, po.agreement_ref
           FROM pm_property_ownerships po
           JOIN fm_properties p ON p.id = po.property_id
           JOIN pm_property_owners o ON o.id = po.owner_id
           WHERE po.company_id = ? ${propFilter ? "AND po.property_id = ?" : ""}`,
          propFilter ? [companyId, propFilter] : [companyId]
        );
        break;
      case "valuations":
        rows = await query(
          `SELECT p.property_name, v.valuation_date, v.market_value, v.book_value, v.valuer_name, v.valuation_method
           FROM pm_property_valuations v
           JOIN fm_properties p ON p.id = v.property_id
           WHERE v.company_id = ? ${propFilter ? "AND v.property_id = ?" : ""} ORDER BY v.valuation_date DESC`,
          propFilter ? [companyId, propFilter] : [companyId]
        );
        break;
      case "tenant-register":
        rows = await query(
          `SELECT t.lease_ref, t.tenant_name, t.tenant_type, p.property_name, t.lease_type, t.billing_frequency, t.lease_start_date, t.lease_end_date, t.monthly_rent, t.security_deposit, t.occupancy_status
           FROM fm_tenant_records t LEFT JOIN fm_properties p ON p.id = t.property_id
           WHERE t.company_id = ? ${propFilter ? "AND t.property_id = ?" : ""} ORDER BY t.tenant_name`,
          propFilter ? [companyId, propFilter] : [companyId]
        );
        break;
      case "deposit-liability":
        rows = await query(
          `SELECT p.property_name, t.tenant_name, d.txn_date, d.txn_type, d.amount, d.reason, d.reference_no
           FROM pm_security_deposits d
           LEFT JOIN fm_properties p ON p.id = d.property_id
           LEFT JOIN fm_tenant_records t ON t.id = d.tenant_id
           WHERE d.company_id = ? ${propFilter ? "AND d.property_id = ?" : ""} ORDER BY d.txn_date DESC`,
          propFilter ? [companyId, propFilter] : [companyId]
        );
        break;
      case "income-expenditure":
        rows = await query(
          `SELECT p.property_name,
             COALESCE((SELECT SUM(b.paid_amount) FROM fm_service_bills b WHERE b.property_id = p.id AND b.company_id = p.company_id), 0) AS collected_income,
             COALESCE((SELECT SUM(b.balance_due) FROM fm_service_bills b WHERE b.property_id = p.id AND b.company_id = p.company_id), 0) AS outstanding_receivables,
             COALESCE((SELECT SUM(e.amount) FROM fm_work_order_expenses e WHERE e.property_id = p.id AND e.company_id = p.company_id), 0) AS maintenance_expenses
           FROM fm_properties p WHERE p.company_id = ? ${propFilter ? "AND p.id = ?" : ""}`,
          propFilter ? [companyId, propFilter] : [companyId]
        );
        break;
      case "utility-consumption":
        rows = await query(
          `SELECT p.property_name, m.meter_code, m.utility_type, r.reading_date, r.previous_reading, r.current_reading, r.consumption, r.total_cost
           FROM fm_utility_readings r
           JOIN fm_utility_meters m ON m.id = r.meter_id
           LEFT JOIN fm_properties p ON p.id = m.property_id
           WHERE m.company_id = ? ${propFilter ? "AND m.property_id = ?" : ""} ORDER BY r.reading_date DESC`,
          propFilter ? [companyId, propFilter] : [companyId]
        );
        break;
      case "owner-distributions":
        rows = await query(
          `SELECT d.period_month, o.owner_name, p.property_name, d.ownership_pct, d.gross_income, d.total_expenses, d.management_fee, d.net_distribution, d.status
           FROM pm_owner_distributions d
           JOIN pm_property_owners o ON o.id = d.owner_id
           JOIN fm_properties p ON p.id = d.property_id
           WHERE d.company_id = ? ${propFilter ? "AND d.property_id = ?" : ""} ORDER BY d.period_month DESC`,
          propFilter ? [companyId, propFilter] : [companyId]
        );
        break;
      default:
        rows = await query(
          `SELECT bill_no, bill_date, due_date, client_name, bill_category, total_amount, paid_amount, balance_due, payment_status, status
           FROM fm_service_bills WHERE company_id = ? ${propFilter ? "AND property_id = ?" : ""} ${from_date ? "AND bill_date >= ?" : ""} ${to_date ? "AND bill_date <= ?" : ""} ORDER BY bill_date DESC`,
          [companyId, ...(propFilter ? [propFilter] : []), ...(from_date ? [from_date] : []), ...(to_date ? [to_date] : [])]
        );
        break;
    }

    res.json({ success: true, reportType, data: rows });
  } catch (err) {
    next(err);
  }
}


/* =========================================================================
   11. OWNER <-> PROPERTY <-> BILLS <-> FINANCE INTEGRATION
   ========================================================================= */
export async function listAllOwnerships(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const rows = await query(
      `SELECT po.*, o.owner_name, o.owner_code, o.owner_type, o.fin_account_code,
              p.property_name, p.property_code, p.property_type
       FROM pm_property_ownerships po
       JOIN pm_property_owners o ON o.id = po.owner_id
       JOIN fm_properties p ON p.id = po.property_id
       WHERE po.company_id = ?
       ORDER BY p.property_name ASC, po.ownership_pct DESC`,
      [companyId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function getOwnerFullLedger(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { ownerId } = req.params;

    const [[owner]] = await conn.query(
      `SELECT o.*, fa.name AS fin_account_name, fa.code AS fin_account_code_live
       FROM pm_property_owners o
       LEFT JOIN fin_accounts fa ON fa.id = o.fin_account_id
       WHERE o.id = ? AND o.company_id = ? LIMIT 1`,
      [ownerId, companyId]
    );
    if (!owner) {
      return res.status(404).json({ success: false, message: "Owner not found" });
    }

    // Backfill Finance GL account if owner was created prior to auto-account hook
    if (!owner.fin_account_id) {
      try {
        await conn.beginTransaction();
        const acc = await ensureOwnerFinAccountTx(conn, { companyId, ownerId: owner.id });
        await conn.commit();
        owner.fin_account_id = acc.fin_account_id;
        owner.fin_account_code = acc.fin_account_code;
      } catch {
        await conn.rollback().catch(() => {});
      }
    }

    const properties = await query(
      `SELECT po.*, p.property_name, p.property_code, p.property_type, p.market_valuation
       FROM pm_property_ownerships po
       JOIN fm_properties p ON p.id = po.property_id
       WHERE po.company_id = ? AND po.owner_id = ? AND po.status = 'ACTIVE'`,
      [companyId, ownerId]
    );

    const bills = await query(
      `SELECT b.*, p.property_name
       FROM fm_service_bills b
       LEFT JOIN fm_properties p ON p.id = b.property_id
       WHERE b.company_id = ?
         AND (b.owner_id = ? OR b.property_id IN (SELECT property_id FROM pm_property_ownerships WHERE owner_id = ? AND company_id = ? AND status = 'ACTIVE'))
       ORDER BY b.bill_date DESC, b.id DESC`,
      [companyId, ownerId, ownerId, companyId]
    );

    const distributions = await query(
      `SELECT d.*, p.property_name
       FROM pm_owner_distributions d
       JOIN fm_properties p ON p.id = d.property_id
       WHERE d.company_id = ? AND d.owner_id = ?
       ORDER BY d.period_month DESC, d.id DESC`,
      [companyId, ownerId]
    );

    const totalBilled = bills.reduce((s, b) => s + toNum(b.total_amount), 0);
    const totalCollected = bills.reduce((s, b) => s + toNum(b.paid_amount), 0);
    const totalDistributed = distributions.reduce((s, d) => s + toNum(d.net_distribution), 0);

    res.json({
      success: true,
      data: {
        owner,
        properties,
        bills,
        distributions,
        summary: {
          totalBilled,
          totalCollected,
          totalDistributed,
        },
      },
    });
  } catch (err) {
    next(err);
  } finally {
    conn.release();
  }
}

export async function linkBillToOwner(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const { companyId } = getScope(req);
    const { ownerId } = req.params;
    const { bill_id } = req.body;
    if (!bill_id) {
      return res.status(400).json({ success: false, message: "bill_id is required" });
    }
    await pool.query(
      `UPDATE fm_service_bills SET owner_id = ? WHERE id = ? AND company_id = ?`,
      [ownerId, bill_id, companyId]
    );
    res.json({ success: true, message: "Bill linked to property owner" });
  } catch (err) {
    next(err);
  }
}

export async function postDistributionToFinance(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await ensurePropertyManagementTables();
    const { companyId, branchId } = getScope(req);
    const { id } = req.params;

    await conn.beginTransaction();
    const [[dist]] = await conn.query(
      `SELECT d.*, o.owner_name, o.fin_account_id, o.fin_account_code, p.property_name
       FROM pm_owner_distributions d
       JOIN pm_property_owners o ON o.id = d.owner_id
       JOIN fm_properties p ON p.id = d.property_id
       WHERE d.id = ? AND d.company_id = ? LIMIT 1`,
      [id, companyId]
    );
    if (!dist) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Distribution not found" });
    }
    if (dist.gl_posted) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: `Already posted to Finance (${dist.fin_voucher_no || "GL"})` });
    }

    let ownerAccId = dist.fin_account_id;
    if (!ownerAccId) {
      const acc = await ensureOwnerFinAccountTx(conn, { companyId, ownerId: dist.owner_id });
      ownerAccId = acc.fin_account_id;
    }

    const voucherNo = `JV-OWN-${dist.period_month.replace("-", "")}-${dist.id}`;
    let voucherId = null;

    // Attempt to create Finance Journal Voucher in fin_vouchers if configured
    try {
      const [[vtRow]] = await conn.query(
        `SELECT id FROM fin_voucher_types WHERE company_id = ? AND code IN ('JV','PV') ORDER BY FIELD(code,'JV','PV') LIMIT 1`,
        [companyId]
      );
      const [[fyRow]] = await conn.query(
        `SELECT id FROM fin_fiscal_years WHERE company_id = ? AND is_open = 1 ORDER BY id DESC LIMIT 1`,
        [companyId]
      );
      if (vtRow?.id && fyRow?.id && ownerAccId) {
        const [vIns] = await conn.query(
          `INSERT INTO fin_vouchers (company_id, branch_id, fiscal_year_id, voucher_type_id, voucher_no, voucher_date, narration, total_debit, total_credit, status, created_by)
           VALUES (?, ?, ?, ?, ?, CURDATE(), ?, ?, ?, 'POSTED', ?)`,
          [
            companyId,
            branchId || 1,
            fyRow.id,
            vtRow.id,
            voucherNo,
            `Owner Distribution for ${dist.property_name} (${dist.period_month}) - ${dist.owner_name}`,
            toNum(dist.net_distribution),
            toNum(dist.net_distribution),
            req.user?.id || 1,
          ]
        );
        voucherId = vIns.insertId;
      }
    } catch (finErr) {
      console.warn("Finance voucher creation skipped:", finErr.message);
    }

    await conn.query(
      `UPDATE pm_owner_distributions
       SET gl_posted = 1, fin_voucher_id = ?, fin_voucher_no = ?, status = IF(status = 'DRAFT', 'APPROVED', status)
       WHERE id = ? AND company_id = ?`,
      [voucherId, voucherNo, id, companyId]
    );

    await conn.commit();
    res.json({ success: true, fin_voucher_id: voucherId, fin_voucher_no: voucherNo, fin_account_id: ownerAccId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}
