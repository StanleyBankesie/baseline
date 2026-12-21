import { pool, query } from "../db/pool.js";
import { httpError } from "../utils/httpError.js";
import { syncProperty } from "../services/assetSyncService.js";

// Helper to sanitize numeric values
function toNum(val, defaultVal = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : defaultVal;
}

// Helper to get safe companyId and branchId
function getScope(req) {
  const companyId = req.scope?.companyId || req.user?.company_id || req.user?.companyId || 1;
  const branchId = req.scope?.branchId || req.user?.branch_id || req.user?.branchId || null;
  const userId = req.scope?.userId || req.user?.id || req.user?.userId || null;
  return { companyId, branchId, userId };
}

// Helper to format date-time string
function toIsoDate(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 19).replace('T', ' ');
}

/* =========================================================================
   1. PROPERTY & MULTI-TIER HIERARCHY CONTROLLERS
   ========================================================================= */

/**
 * List all properties with high-level statistics (buildings, zones, spaces, assets count)
 */
export async function listProperties(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { clientId, propertyType, status, search } = req.query;

    const conditions = ["p.company_id = ?"];
    const params = [companyId];

    if (clientId) {
      conditions.push("p.client_id = ?");
      params.push(clientId);
    }
    if (propertyType) {
      conditions.push("p.property_type = ?");
      params.push(propertyType);
    }
    if (status) {
      conditions.push("p.status = ?");
      params.push(status);
    }
    if (search) {
      conditions.push("(p.property_name LIKE ? OR p.property_code LIKE ? OR p.city LIKE ? OR p.address LIKE ?)");
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    const sql = `
      SELECT 
        p.*,
        c.customer_name AS client_name,
        c.customer_code AS client_code,
        (SELECT COUNT(*) FROM fm_buildings b WHERE b.property_id = p.id) AS building_count,
        (SELECT COUNT(*) FROM fm_zones z WHERE z.property_id = p.id) AS zone_count,
        (SELECT COUNT(*) FROM fm_spaces s WHERE s.property_id = p.id) AS space_count,
        (SELECT COUNT(*) FROM maint_assets a WHERE a.property_id = p.id) AS asset_count,
        (SELECT COUNT(*) FROM maint_requests r WHERE r.property_id = p.id AND r.status NOT IN ('COMPLETED', 'CLOSED', 'CANCELLED')) AS open_tickets_count
      FROM fm_properties p
      LEFT JOIN sal_customers c ON c.id = p.client_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY p.property_name ASC
    `;

    const properties = await query(sql, params);
    res.json({ success: true, data: properties });
  } catch (err) {
    next(err);
  }
}

/**
 * Get detailed property with its nested hierarchy (buildings, zones, spaces)
 */
export async function getPropertyById(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { id } = req.params;

    const [props] = await pool.query(
      `SELECT p.*, c.customer_name AS client_name, c.customer_code AS client_code
       FROM fm_properties p
       LEFT JOIN sal_customers c ON c.id = p.client_id
       WHERE p.id = ? AND p.company_id = ?`,
      [id, companyId]
    );

    if (props.length === 0) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }

    const property = props[0];

    // Fetch buildings
    const buildings = await query(
      "SELECT * FROM fm_buildings WHERE property_id = ? ORDER BY building_name ASC",
      [id]
    );

    // Fetch zones
    const zones = await query(
      "SELECT * FROM fm_zones WHERE property_id = ? ORDER BY floor_number ASC, zone_name ASC",
      [id]
    );

    // Fetch spaces
    const spaces = await query(
      "SELECT * FROM fm_spaces WHERE property_id = ? ORDER BY space_name ASC",
      [id]
    );

    // Fetch assets at this property
    const assets = await query(
      `SELECT id, asset_no, asset_name, category, make, model, capacity_rating, status, criticality, building_id, zone_id, space_id
       FROM maint_assets WHERE property_id = ? ORDER BY asset_name ASC`,
      [id]
    );

    res.json({
      success: true,
      data: {
        ...property,
        buildings,
        zones,
        spaces,
        assets
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Get full visual tree hierarchy for a property
 */
export async function getPropertyHierarchy(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { id } = req.params;

    const [props] = await pool.query(
      "SELECT * FROM fm_properties WHERE id = ? AND company_id = ?",
      [id, companyId]
    );
    if (!props.length) return res.status(404).json({ success: false, message: "Property not found" });

    const property = props[0];
    const buildings = await query("SELECT * FROM fm_buildings WHERE property_id = ?", [id]);
    const zones = await query("SELECT * FROM fm_zones WHERE property_id = ?", [id]);
    const spaces = await query("SELECT * FROM fm_spaces WHERE property_id = ?", [id]);
    const assets = await query("SELECT * FROM maint_assets WHERE property_id = ?", [id]);

    // Map a space and recursively nest its child spaces (e.g. rooms under a unit)
    const mapSpace = (sp) => {
      const spAssets = assets.filter(a => Number(a.space_id) === Number(sp.id));
      return {
        id: sp.id,
        code: sp.space_code,
        name: sp.space_name,
        type: "SPACE",
        space_type: sp.space_type,
        occupant: sp.occupant_tenant_name,
        parent_space_id: sp.parent_space_id || null,
        assets: spAssets.map(ast => ({
          id: ast.id,
          code: ast.asset_no,
          name: ast.asset_name,
          category: ast.category,
          criticality: ast.criticality,
          status: ast.status,
          type: "ASSET"
        })),
        spaces: spaces
          .filter(child => Number(child.parent_space_id) === Number(sp.id))
          .map(mapSpace)
      };
    };

    const mapZone = (zn) => ({
      id: zn.id,
      code: zn.zone_code,
      name: zn.zone_name,
      floor: zn.floor_number,
      type: "ZONE",
      spaces: spaces
        .filter(sp => Number(sp.zone_id) === Number(zn.id) && !sp.parent_space_id)
        .map(mapSpace)
    });

    const buildingIds = new Set(buildings.map(b => Number(b.id)));

    // Build nested tree structure
    const tree = {
      id: property.id,
      code: property.property_code,
      name: property.property_name,
      type: "PROPERTY",
      property_type: property.property_type,
      buildings: buildings.map(bld => ({
        id: bld.id,
        code: bld.building_code,
        name: bld.building_name,
        type: "BUILDING",
        zones: zones
          .filter(z => Number(z.building_id) === Number(bld.id))
          .map(mapZone)
      })),
      // Floors/zones without a building (used by Standalone properties)
      directZones: zones
        .filter(z => !z.building_id || !buildingIds.has(Number(z.building_id)))
        .map(mapZone)
    };

    res.json({ success: true, data: tree });
  } catch (err) {
    next(err);
  }
}

/**
 * Create a new Property
 */
export async function createProperty(req, res, next) {
  try {
    const { companyId, branchId } = getScope(req);
    const {
      client_id,
      property_code,
      property_name,
      property_type = 'COMMERCIAL_OFFICE',
      address,
      city,
      state,
      country = 'Ghana',
      postal_code,
      gps_lat,
      gps_lng,
      total_area_sqm,
      contact_person_name,
      contact_person_phone,
      contact_person_email,
      property_manager_id,
      property_manager_name,
      status = 'ACTIVE',
      notes,
      ownership_mode = 'OWNER_MANAGED',
      portfolio_group,
      has_hierarchy = 1,
      acquisition_date,
      acquisition_cost = 0,
      book_value = 0,
      market_valuation = 0,
      valuation_date,
      insurance_provider,
      insurance_policy_no,
      insurance_expiry,
      is_listed_for_letting = 0,
    } = req.body;

    if (!property_name?.trim()) {
      return res.status(400).json({ success: false, message: "Property name is required" });
    }

    // Generate property code if omitted
    let finalCode = property_code?.trim();
    if (!finalCode) {
      const prefix = "PROP-";
      const [countResult] = await pool.query(
        "SELECT COUNT(*) AS count FROM fm_properties WHERE company_id = ?",
        [companyId]
      );
      finalCode = `${prefix}${String((countResult[0]?.count || 0) + 1).padStart(4, '0')}`;
    }

    const [result] = await pool.query(
      `INSERT INTO fm_properties 
       (company_id, branch_id, client_id, property_code, property_name, property_type, address, city, state, country, postal_code, gps_lat, gps_lng, total_area_sqm, contact_person_name, contact_person_phone, contact_person_email, property_manager_id, property_manager_name, status, notes, ownership_mode, portfolio_group, has_hierarchy, acquisition_date, acquisition_cost, book_value, market_valuation, valuation_date, insurance_provider, insurance_policy_no, insurance_expiry, is_listed_for_letting, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        branchId || null,
        client_id || null,
        finalCode,
        property_name.trim(),
        property_type,
        address || null,
        city || null,
        state || null,
        country || 'Ghana',
        postal_code || null,
        toNum(gps_lat) || null,
        toNum(gps_lng) || null,
        toNum(total_area_sqm) || null,
        contact_person_name || null,
        contact_person_phone || null,
        contact_person_email || null,
        property_manager_id || null,
        property_manager_name || null,
        status,
        notes || null,
        ownership_mode || 'OWNER_MANAGED',
        portfolio_group || null,
        has_hierarchy ? 1 : 0,
        acquisition_date || null,
        toNum(acquisition_cost),
        toNum(book_value),
        toNum(market_valuation),
        valuation_date || null,
        insurance_provider || null,
        insurance_policy_no || null,
        insurance_expiry || null,
        is_listed_for_letting ? 1 : 0,
        req.user?.id || null
      ]
    );

    // Sync with Asset Management
    syncProperty({
      source: 'FM',
      sourceId: result.insertId,
      companyId,
      branchId: branchId || 1,
      property_code: finalCode,
      property_name: property_name.trim(),
      property_type,
      address,
      city,
      action: 'UPSERT'
    }).catch(e => console.error("FM createProperty sync error:", e.message));

    res.status(201).json({
      success: true,
      message: "Property created successfully",
      propertyId: result.insertId,
      property_code: finalCode
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Update an existing Property
 */
export async function updateProperty(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { id } = req.params;

    const updates = req.body;
    const allowedFields = [
      'client_id', 'property_code', 'property_name', 'property_type', 'address',
      'city', 'state', 'country', 'postal_code', 'gps_lat', 'gps_lng',
      'total_area_sqm', 'contact_person_name', 'contact_person_phone',
      'contact_person_email', 'property_manager_id', 'property_manager_name',
      'status', 'notes', 'ownership_mode', 'portfolio_group', 'has_hierarchy',
      'acquisition_date', 'acquisition_cost', 'book_value', 'market_valuation',
      'valuation_date', 'insurance_provider', 'insurance_policy_no',
      'insurance_expiry', 'is_listed_for_letting', 'disposal_date', 'disposal_amount'
    ];

    const setClauses = [];
    const params = [];

    for (const key of allowedFields) {
      if (updates[key] !== undefined) {
        setClauses.push(`\`${key}\` = ?`);
        params.push(updates[key]);
      }
    }

    if (setClauses.length === 0) {
      return res.status(400).json({ success: false, message: "No valid fields provided for update" });
    }

    params.push(id, companyId);
    await pool.query(
      `UPDATE fm_properties SET ${setClauses.join(", ")} WHERE id = ? AND company_id = ?`,
      params
    );

    // Sync updated property to Asset Management
    const [currentRows] = await pool.query(
      "SELECT property_code, property_name, property_type, address, city, status FROM fm_properties WHERE id = ? AND company_id = ?",
      [id, companyId]
    ).catch(() => [[]]);
    if (currentRows && currentRows.length > 0) {
      const p = currentRows[0];
      syncProperty({
        source: 'FM',
        sourceId: id,
        companyId,
        property_code: p.property_code,
        property_name: p.property_name,
        property_type: p.property_type,
        address: p.address,
        city: p.city,
        action: p.status === 'INACTIVE' ? 'DEACTIVATE' : 'UPSERT'
      }).catch(e => console.error("FM updateProperty sync error:", e.message));
    }

    res.json({ success: true, message: "Property updated successfully" });
  } catch (err) {
    next(err);
  }
}

/**
 * Buildings CRUD
 */
export async function createBuilding(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { property_id, building_code, building_name, total_floors = 1, basement_floors = 0, gross_floor_area_sqm, status = 'ACTIVE' } = req.body;

    if (!property_id || !building_name) {
      return res.status(400).json({ success: false, message: "property_id and building_name are required" });
    }

    const code = building_code || `BLD-${Date.now().toString().slice(-4)}`;
    const [result] = await pool.query(
      `INSERT INTO fm_buildings (company_id, property_id, building_code, building_name, total_floors, basement_floors, gross_floor_area_sqm, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [companyId, property_id, code, building_name, toNum(total_floors, 1), toNum(basement_floors, 0), toNum(gross_floor_area_sqm) || null, status]
    );

    res.status(201).json({ success: true, buildingId: result.insertId });
  } catch (err) {
    next(err);
  }
}

export async function updateBuilding(req, res, next) {
  try {
    const { id } = req.params;
    const { building_name, building_code, total_floors, basement_floors, gross_floor_area_sqm, status } = req.body;
    await pool.query(
      `UPDATE fm_buildings SET building_name = COALESCE(?, building_name), building_code = COALESCE(?, building_code), total_floors = COALESCE(?, total_floors), basement_floors = COALESCE(?, basement_floors), gross_floor_area_sqm = COALESCE(?, gross_floor_area_sqm), status = COALESCE(?, status) WHERE id = ?`,
      [building_name, building_code, total_floors, basement_floors, gross_floor_area_sqm, status, id]
    );
    res.json({ success: true, message: "Building updated" });
  } catch (err) {
    next(err);
  }
}

export async function deleteBuilding(req, res, next) {
  try {
    const { id } = req.params;
    await pool.query("DELETE FROM fm_buildings WHERE id = ?", [id]);
    res.json({ success: true, message: "Building deleted" });
  } catch (err) {
    next(err);
  }
}

/**
 * Zones CRUD
 */
export async function createZone(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { property_id, building_id, zone_code, zone_name, floor_number = 0, zone_type = 'FLOOR', status = 'ACTIVE' } = req.body;
    if (!property_id || !zone_name) {
      return res.status(400).json({ success: false, message: "property_id and zone_name are required" });
    }

    const code = zone_code || `ZN-${Date.now().toString().slice(-4)}`;
    const [result] = await pool.query(
      `INSERT INTO fm_zones (company_id, property_id, building_id, zone_code, zone_name, floor_number, zone_type, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [companyId, property_id, building_id || null, code, zone_name, toNum(floor_number, 0), zone_type, status]
    );

    res.status(201).json({ success: true, zoneId: result.insertId });
  } catch (err) {
    next(err);
  }
}

export async function updateZone(req, res, next) {
  try {
    const { id } = req.params;
    const { zone_name, zone_code, floor_number, zone_type, status } = req.body;
    await pool.query(
      `UPDATE fm_zones SET zone_name = COALESCE(?, zone_name), zone_code = COALESCE(?, zone_code), floor_number = COALESCE(?, floor_number), zone_type = COALESCE(?, zone_type), status = COALESCE(?, status) WHERE id = ?`,
      [zone_name, zone_code, floor_number, zone_type, status, id]
    );
    res.json({ success: true, message: "Zone updated" });
  } catch (err) {
    next(err);
  }
}

export async function deleteZone(req, res, next) {
  try {
    const { id } = req.params;
    await pool.query("DELETE FROM fm_zones WHERE id = ?", [id]);
    res.json({ success: true, message: "Zone deleted" });
  } catch (err) {
    next(err);
  }
}

/**
 * Spaces CRUD
 */
export async function listSpaces(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { property_id } = req.query;
    let sql = `
      SELECT s.*, p.property_name, b.building_name, z.zone_name 
      FROM fm_spaces s
      LEFT JOIN fm_properties p ON p.id = s.property_id
      LEFT JOIN fm_buildings b ON b.id = s.building_id
      LEFT JOIN fm_zones z ON z.id = s.zone_id
      WHERE s.company_id = ?
    `;
    const params = [companyId];
    if (property_id) {
      sql += " AND s.property_id = ?";
      params.push(property_id);
    }
    sql += " ORDER BY s.space_name ASC, s.id DESC";
    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function createSpace(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const {
      property_id, building_id, zone_id, space_code, space_name, space_type = 'OFFICE_SUITE',
      occupant_tenant_name, area_sqm, capacity, floor_zone, status, occupancy_status,
      block_name, floor_number, unit_category = 'OFFICE', bedrooms = 0, bathrooms = 0,
      monthly_rent = 0, security_deposit_amount = 0, is_listed = 0, parking_slots = 0,
      parent_space_id,
    } = req.body;
    const resolvedStatus = status || occupancy_status || 'VACANT';
    if (!property_id || !space_name) {
      return res.status(400).json({ success: false, message: "property_id and space_name are required" });
    }

    const code = space_code || `SPC-${Date.now().toString().slice(-4)}`;
    const [result] = await pool.query(
      `INSERT INTO fm_spaces (company_id, property_id, building_id, zone_id, space_code, space_name, space_type, occupant_tenant_name, area_sqm, capacity, floor_zone, status, block_name, floor_number, unit_category, bedrooms, bathrooms, monthly_rent, security_deposit_amount, is_listed, parking_slots, parent_space_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId, property_id, building_id || null, zone_id || null, code, space_name, space_type,
        occupant_tenant_name || null, toNum(area_sqm) || null, toNum(capacity) || 0, floor_zone || null, resolvedStatus,
        block_name || null, floor_number || null, unit_category || 'OFFICE', toNum(bedrooms) || 0, toNum(bathrooms) || 0,
        toNum(monthly_rent) || 0, toNum(security_deposit_amount) || 0, is_listed ? 1 : 0, toNum(parking_slots) || 0,
        parent_space_id || null,
      ]
    );

    res.status(201).json({ success: true, spaceId: result.insertId });
  } catch (err) {
    next(err);
  }
}

export async function updateSpace(req, res, next) {
  try {
    const { id } = req.params;
    const {
      space_name, space_code, space_type, occupant_tenant_name, area_sqm, capacity, floor_zone, status,
      block_name, floor_number, unit_category, bedrooms, bathrooms, monthly_rent, security_deposit_amount, is_listed, parking_slots,
    } = req.body;
    await pool.query(
      `UPDATE fm_spaces SET
        space_name = COALESCE(?, space_name),
        space_code = COALESCE(?, space_code),
        space_type = COALESCE(?, space_type),
        occupant_tenant_name = COALESCE(?, occupant_tenant_name),
        area_sqm = COALESCE(?, area_sqm),
        capacity = COALESCE(?, capacity),
        floor_zone = COALESCE(?, floor_zone),
        status = COALESCE(?, status),
        block_name = COALESCE(?, block_name),
        floor_number = COALESCE(?, floor_number),
        unit_category = COALESCE(?, unit_category),
        bedrooms = COALESCE(?, bedrooms),
        bathrooms = COALESCE(?, bathrooms),
        monthly_rent = COALESCE(?, monthly_rent),
        security_deposit_amount = COALESCE(?, security_deposit_amount),
        is_listed = COALESCE(?, is_listed),
        parking_slots = COALESCE(?, parking_slots)
       WHERE id = ?`,
      [
        space_name, space_code, space_type, occupant_tenant_name, area_sqm, capacity, floor_zone, status,
        block_name, floor_number, unit_category, bedrooms, bathrooms, monthly_rent, security_deposit_amount,
        is_listed !== undefined ? (is_listed ? 1 : 0) : null, parking_slots, id,
      ]
    );
    res.json({ success: true, message: "Space updated" });
  } catch (err) {
    next(err);
  }
}

export async function deleteSpace(req, res, next) {
  try {
    const { id } = req.params;
    await pool.query("DELETE FROM fm_spaces WHERE id = ?", [id]);
    res.json({ success: true, message: "Space deleted" });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   2. FACILITIES SERVICE CONTRACTS & SLA ENGINE
   ========================================================================= */

/**
 * List all FM Service Contracts with client info, covered properties count, and SLA specs
 */
export async function listContracts(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { clientId, status } = req.query;

    const conditions = ["ctr.company_id = ?"];
    const params = [companyId];

    if (clientId) {
      conditions.push("ctr.client_id = ?");
      params.push(clientId);
    }
    if (status) {
      conditions.push("ctr.contract_status = ?");
      params.push(status);
    }

    const contracts = await query(
      `SELECT 
        ctr.*,
        c.customer_name AS client_name,
        c.customer_code AS client_code,
        (SELECT COUNT(*) FROM fm_contract_properties cp WHERE cp.contract_id = ctr.id) AS property_count,
        (SELECT COUNT(*) FROM fm_contract_service_lines csl WHERE csl.contract_id = ctr.id AND csl.is_covered = 1) AS covered_service_lines_count,
        (SELECT GROUP_CONCAT(COALESCE(cat.category_name, csl.service_line) SEPARATOR ', ') 
         FROM fm_contract_service_lines csl 
         LEFT JOIN fm_service_categories cat ON (cat.category_code = csl.service_line COLLATE utf8mb4_unicode_ci OR cat.category_name = csl.service_line COLLATE utf8mb4_unicode_ci)
         WHERE csl.contract_id = ctr.id AND csl.is_covered = 1) AS services_names
       FROM fm_service_contracts ctr
       LEFT JOIN sal_customers c ON c.id = ctr.client_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY ctr.end_date DESC`,
      params
    );

    res.json({ success: true, data: contracts });
  } catch (err) {
    next(err);
  }
}

/**
 * Get detailed contract with covered properties and service lines
 */
export async function getContractById(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { id } = req.params;

    const [ctrList] = await pool.query(
      `SELECT ctr.*, c.customer_name AS client_name, c.customer_code AS client_code
       FROM fm_service_contracts ctr
       LEFT JOIN sal_customers c ON c.id = ctr.client_id
       WHERE ctr.id = ? AND ctr.company_id = ?`,
      [id, companyId]
    );

    if (ctrList.length === 0) {
      return res.status(404).json({ success: false, message: "Contract not found" });
    }

    const contract = ctrList[0];

    // Covered properties
    const properties = await query(
      `SELECT cp.id AS link_id, cp.notes, p.id AS property_id, p.property_code, p.property_name, p.property_type, p.city, p.address
       FROM fm_contract_properties cp
       JOIN fm_properties p ON p.id = cp.property_id
       WHERE cp.contract_id = ?`,
      [id]
    );

    // Covered service lines
    const serviceLines = await query(
      "SELECT * FROM fm_contract_service_lines WHERE contract_id = ?",
      [id]
    );

    // Specific SLA policies
    const slaPolicies = await query(
      "SELECT * FROM fm_sla_policies WHERE contract_id = ?",
      [id]
    );

    res.json({
      success: true,
      data: {
        ...contract,
        properties,
        service_lines: serviceLines,
        sla_policies: slaPolicies
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Create a new FM Service Contract
 */
export async function createContract(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { companyId, branchId } = getScope(req);
    const {
      contract_no,
      contract_title,
      client_id,
      start_date,
      end_date,
      billing_frequency = 'MONTHLY',
      billing_amount = 0,
      contract_value = 0,
      payment_terms = '30 Days Net',
      emergency_callout_included = 1,
      emergency_callout_limit = 0,
      sla_standard_response_hours = 4.0,
      sla_standard_resolution_hours = 24.0,
      sla_critical_response_hours = 1.0,
      sla_critical_resolution_hours = 4.0,
      contract_status = 'ACTIVE',
      renewal_reminder_days = 30,
      terms_and_conditions,
      contract_file_url = null,
      property_ids = [],
      service_lines = []
    } = req.body;

    if (!contract_title || !client_id || !start_date || !end_date) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Contract title, client, start date, and end date are required" });
    }

    let finalContractNo = contract_no?.trim();
    if (!finalContractNo) {
      finalContractNo = `FMC-${Date.now().toString().slice(-6)}`;
    }

    const [resHeader] = await conn.query(
      `INSERT INTO fm_service_contracts 
       (company_id, branch_id, contract_no, contract_title, client_id, start_date, end_date, billing_frequency, billing_amount, contract_value, payment_terms, emergency_callout_included, emergency_callout_limit, sla_standard_response_hours, sla_standard_resolution_hours, sla_critical_response_hours, sla_critical_resolution_hours, contract_status, renewal_reminder_days, terms_and_conditions, contract_file_url, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        branchId || null,
        finalContractNo,
        contract_title.trim(),
        client_id,
        start_date,
        end_date,
        billing_frequency,
        toNum(billing_amount),
        toNum(contract_value),
        payment_terms,
        emergency_callout_included ? 1 : 0,
        toNum(emergency_callout_limit, 0),
        toNum(sla_standard_response_hours, 4.0),
        toNum(sla_standard_resolution_hours, 24.0),
        toNum(sla_critical_response_hours, 1.0),
        toNum(sla_critical_resolution_hours, 4.0),
        contract_status,
        toNum(renewal_reminder_days, 30),
        terms_and_conditions || null,
        contract_file_url || null,
        req.user?.id || null
      ]
    );

    const contractId = resHeader.insertId;

    // Insert linked properties
    for (const propId of property_ids) {
      await conn.query(
        "INSERT INTO fm_contract_properties (contract_id, property_id) VALUES (?, ?)",
        [contractId, propId]
      );
    }

    // Insert covered service lines
    for (const sl of service_lines) {
      await conn.query(
        `INSERT INTO fm_contract_service_lines (contract_id, service_line, is_covered, coverage_scope_notes, max_included_labor_hours, parts_included)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          contractId,
          sl.service_line,
          sl.is_covered !== undefined ? (sl.is_covered ? 1 : 0) : 1,
          sl.coverage_scope_notes || null,
          toNum(sl.max_included_labor_hours, 0),
          sl.parts_included ? 1 : 0
        ]
      );
    }

    await conn.commit();
    res.status(201).json({
      success: true,
      message: "FM Service Contract created successfully",
      contractId,
      contract_no: finalContractNo
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

/**
 * Update an existing FM Service Contract
 */
export async function updateContract(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { id } = req.params;
    const {
      contract_title,
      client_id,
      start_date,
      end_date,
      billing_frequency,
      billing_amount,
      contract_value,
      payment_terms,
      emergency_callout_included,
      emergency_callout_limit,
      sla_standard_response_hours,
      sla_standard_resolution_hours,
      sla_critical_response_hours,
      sla_critical_resolution_hours,
      contract_status,
      renewal_reminder_days,
      terms_and_conditions,
      contract_file_url,
      property_ids,
      service_lines
    } = req.body;

    await conn.query(
      `UPDATE fm_service_contracts SET
        contract_title = COALESCE(?, contract_title),
        client_id = COALESCE(?, client_id),
        start_date = COALESCE(?, start_date),
        end_date = COALESCE(?, end_date),
        billing_frequency = COALESCE(?, billing_frequency),
        billing_amount = COALESCE(?, billing_amount),
        contract_value = COALESCE(?, contract_value),
        payment_terms = COALESCE(?, payment_terms),
        emergency_callout_included = COALESCE(?, emergency_callout_included),
        emergency_callout_limit = COALESCE(?, emergency_callout_limit),
        sla_standard_response_hours = COALESCE(?, sla_standard_response_hours),
        sla_standard_resolution_hours = COALESCE(?, sla_standard_resolution_hours),
        sla_critical_response_hours = COALESCE(?, sla_critical_response_hours),
        sla_critical_resolution_hours = COALESCE(?, sla_critical_resolution_hours),
        contract_status = COALESCE(?, contract_status),
        renewal_reminder_days = COALESCE(?, renewal_reminder_days),
        terms_and_conditions = COALESCE(?, terms_and_conditions),
        contract_file_url = COALESCE(?, contract_file_url)
      WHERE id = ?`,
      [
        contract_title?.trim(),
        client_id,
        start_date,
        end_date,
        billing_frequency,
        billing_amount !== undefined ? toNum(billing_amount) : null,
        contract_value !== undefined ? toNum(contract_value) : null,
        payment_terms,
        emergency_callout_included !== undefined ? (emergency_callout_included ? 1 : 0) : null,
        emergency_callout_limit !== undefined ? toNum(emergency_callout_limit, 0) : null,
        sla_standard_response_hours !== undefined ? toNum(sla_standard_response_hours, 4.0) : null,
        sla_standard_resolution_hours !== undefined ? toNum(sla_standard_resolution_hours, 24.0) : null,
        sla_critical_response_hours !== undefined ? toNum(sla_critical_response_hours, 1.0) : null,
        sla_critical_resolution_hours !== undefined ? toNum(sla_critical_resolution_hours, 4.0) : null,
        contract_status,
        renewal_reminder_days !== undefined ? toNum(renewal_reminder_days, 30) : null,
        terms_and_conditions,
        contract_file_url,
        id
      ]
    );

    if (Array.isArray(property_ids)) {
      await conn.query("DELETE FROM fm_contract_properties WHERE contract_id = ?", [id]);
      for (const propId of property_ids) {
        await conn.query(
          "INSERT INTO fm_contract_properties (contract_id, property_id) VALUES (?, ?)",
          [id, propId]
        );
      }
    }

    if (Array.isArray(service_lines)) {
      await conn.query("DELETE FROM fm_contract_service_lines WHERE contract_id = ?", [id]);
      for (const sl of service_lines) {
        await conn.query(
          `INSERT INTO fm_contract_service_lines (contract_id, service_line, is_covered, coverage_scope_notes, max_included_labor_hours, parts_included)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            id,
            sl.service_line,
            sl.is_covered !== undefined ? (sl.is_covered ? 1 : 0) : 1,
            sl.coverage_scope_notes || null,
            toNum(sl.max_included_labor_hours, 0),
            sl.parts_included ? 1 : 0
          ]
        );
      }
    }

    await conn.commit();
    res.json({ success: true, message: "FM Service Contract updated successfully" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

/**
 * Check if a specific service line on a property is covered by an active contract
 */
export async function checkContractCoverage(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { property_id, service_line } = req.query;

    if (!property_id || !service_line) {
      return res.status(400).json({ success: false, message: "property_id and service_line are required" });
    }

    const today = new Date().toISOString().slice(0, 10);
    const sql = `
      SELECT 
        ctr.id AS contract_id,
        ctr.contract_no,
        ctr.contract_title,
        ctr.client_id,
        ctr.emergency_callout_included,
        ctr.emergency_callout_limit,
        ctr.emergency_callouts_used,
        ctr.sla_standard_response_hours,
        ctr.sla_standard_resolution_hours,
        ctr.sla_critical_response_hours,
        ctr.sla_critical_resolution_hours,
        csl.is_covered,
        csl.parts_included,
        csl.max_included_labor_hours,
        csl.coverage_scope_notes
      FROM fm_contract_properties cp
      JOIN fm_service_contracts ctr ON ctr.id = cp.contract_id
      LEFT JOIN fm_contract_service_lines csl ON csl.contract_id = ctr.id AND csl.service_line = ?
      WHERE cp.property_id = ? 
        AND ctr.company_id = ?
        AND ctr.contract_status = 'ACTIVE'
        AND ? BETWEEN ctr.start_date AND ctr.end_date
      LIMIT 1
    `;

    const coverage = await query(sql, [service_line, property_id, companyId, today]);

    if (coverage.length === 0) {
      return res.json({
        success: true,
        covered: false,
        billable_type: 'BILLABLE_EXTRA',
        message: "No active service contract covers this property/service line. Work will be billed separately."
      });
    }

    const c = coverage[0];
    const isCovered = c.is_covered === 1;

    res.json({
      success: true,
      covered: isCovered,
      billable_type: isCovered ? 'CONTRACT_COVERED' : 'BILLABLE_EXTRA',
      contract: {
        id: c.contract_id,
        contract_no: c.contract_no,
        contract_title: c.contract_title,
        client_id: c.client_id,
        parts_included: c.parts_included === 1,
        emergency_callouts_remaining: c.emergency_callout_limit > 0 ? Math.max(0, c.emergency_callout_limit - c.emergency_callouts_used) : 'Unlimited',
        sla_standard_response_hours: c.sla_standard_response_hours,
        sla_standard_resolution_hours: c.sla_standard_resolution_hours,
        sla_critical_response_hours: c.sla_critical_response_hours,
        sla_critical_resolution_hours: c.sla_critical_resolution_hours
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Generate recurring client contract invoice into Finance (srv_service_invoices)
 */
export async function generateContractInvoice(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { companyId, branchId } = getScope(req);
    const { id } = req.params;
    const { billing_period = 'Current Period' } = req.body;

    const [contracts] = await conn.query(
      "SELECT * FROM fm_service_contracts WHERE id = ? AND company_id = ?",
      [id, companyId]
    );

    if (contracts.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Contract not found" });
    }

    const ctr = contracts[0];
    if (toNum(ctr.billing_amount) <= 0) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "Contract billing amount is 0.00" });
    }

    const invNo = `INV-FM-${Date.now().toString().slice(-6)}`;
    const today = new Date().toISOString().slice(0, 10);
    const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const [invRes] = await conn.query(
      `INSERT INTO srv_service_invoices
       (company_id, branch_id, invoice_no, invoice_date, customer_id, due_date, status, remarks, total_amount, net_amount, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?)`,
      [
        companyId,
        branchId || null,
        invNo,
        today,
        ctr.client_id,
        dueDate,
        `Facilities Management Contract Fee (${billing_period}) - Contract #${ctr.contract_no}: ${ctr.contract_title}`,
        ctr.billing_amount,
        ctr.billing_amount,
        req.user?.id || null
      ]
    );

    const invoiceId = invRes.insertId;

    // Insert invoice detail line item
    await conn.query(
      `INSERT INTO srv_service_invoice_details
       (invoice_id, item_id, quantity, unit_price, total_amount, net_amount, uom, remarks, created_by)
       VALUES (?, 0, 1, ?, ?, ?, 'PERIOD', ?, ?)`,
      [
        invoiceId,
        ctr.billing_amount,
        ctr.billing_amount,
        ctr.billing_amount,
        `Facilities Management Service Fee - ${ctr.contract_title}`,
        req.user?.id || null
      ]
    );

    // Also automatically create that invoice into the Facilities Service Billing page (fm_service_bills)
    const [clients] = await conn.query(
      "SELECT id, customer_name, customer_code FROM sal_customers WHERE id = ?",
      [ctr.client_id]
    );
    const clientName = clients[0]?.customer_name || `Client #${ctr.client_id}`;

    // Generate sequential Facilities Service Bill number starting with FINV- (6 digits starting from 1)
    const prefix = "FINV-";
    const [lastBills] = await conn.query(
      `SELECT bill_no FROM fm_service_bills WHERE company_id = ? AND bill_no LIKE ? ORDER BY id DESC LIMIT 1`,
      [companyId, `${prefix}%`]
    );
    let nextNum = 1;
    if (lastBills.length > 0 && lastBills[0].bill_no) {
      const match = lastBills[0].bill_no.match(/FINV-(\d+)/);
      if (match && match[1]) {
        const parsed = parseInt(match[1], 10);
        if (!isNaN(parsed)) nextNum = parsed + 1;
      }
    }
    const billNo = `${prefix}${String(nextNum).padStart(6, "0")}`;

    const [billRes] = await conn.query(
      `INSERT INTO fm_service_bills
       (company_id, branch_id, bill_no, bill_date, due_date, status, payment_status,
        property_id, client_id, client_name, contract_id, contract_no, notes, subtotal, total_amount, paid_amount, balance_due, created_by)
       VALUES (?, ?, ?, ?, ?, 'POSTED', 'UNPAID', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        companyId,
        branchId || null,
        billNo,
        today,
        dueDate,
        ctr.property_id || null,
        ctr.client_id,
        clientName,
        ctr.id,
        ctr.contract_no,
        `Facilities Management Contract Fee (${billing_period}) - Contract #${ctr.contract_no}: ${ctr.contract_title}`,
        ctr.billing_amount,
        ctr.billing_amount,
        ctr.billing_amount,
        req.user?.username || "Admin"
      ]
    );

    const billId = billRes.insertId;

    await conn.query(
      `INSERT INTO fm_service_bill_details
       (bill_id, item_seq, description, quantity, uom, unit_price, total_amount, notes)
       VALUES (?, 1, ?, 1, 'Period', ?, ?, ?)`,
      [
        billId,
        `FM Contract Fee (${billing_period}) - ${ctr.contract_title}`,
        ctr.billing_amount,
        ctr.billing_amount,
        `Contract #${ctr.contract_no}`
      ]
    );

    await conn.commit();
    res.json({
      success: true,
      message: "Contract billing invoice generated and posted to Service Billing successfully",
      invoiceId,
      invoice_no: invNo,
      billId,
      bill_no: billNo
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

/* =========================================================================
   3. FM HELPDESK TICKETS & SLA ENGINE
   ========================================================================= */

/**
 * List FM Service Tickets with SLA countdown and breach calculations
 */
export async function listFMTickets(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { propertyId, status, priority, serviceLine, search } = req.query;

    const conditions = ["r.company_id = ?"];
    const params = [companyId];

    if (propertyId) {
      conditions.push("r.property_id = ?");
      params.push(propertyId);
    }
    if (status) {
      conditions.push("r.status = ?");
      params.push(status);
    }
    if (priority) {
      conditions.push("r.priority = ?");
      params.push(priority);
    }
    if (serviceLine) {
      conditions.push("r.service_line = ?");
      params.push(serviceLine);
    }
    if (search) {
      conditions.push("(r.request_no LIKE ? OR r.description LIKE ? OR r.requester_name LIKE ? OR p.property_name LIKE ?)");
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    const sql = `
      SELECT 
        r.*,
        p.property_name,
        p.property_code,
        b.building_name,
        z.zone_name,
        s.space_name,
        c.customer_name AS client_name,
        (SELECT COUNT(*) FROM maint_job_orders jo WHERE jo.request_id = r.id) AS work_order_count
      FROM maint_requests r
      LEFT JOIN fm_properties p ON p.id = r.property_id
      LEFT JOIN fm_buildings b ON b.id = r.building_id
      LEFT JOIN fm_zones z ON z.id = r.zone_id
      LEFT JOIN fm_spaces s ON s.id = r.space_id
      LEFT JOIN sal_customers c ON c.id = r.client_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY r.id DESC
    `;

    const tickets = await query(sql, params);

    // Compute SLA live compliance status
    const now = new Date();
    const enriched = tickets.map(t => {
      let slaStatus = 'ON_TRACK';
      if (t.status === 'COMPLETED' || t.status === 'CLOSED') {
        slaStatus = t.sla_resolution_breached ? 'BREACHED' : 'MET';
      } else if (t.sla_paused_at) {
        slaStatus = 'PAUSED';
      } else if (t.sla_resolution_due && new Date(t.sla_resolution_due) < now) {
        slaStatus = 'BREACHED';
      } else if (t.sla_resolution_due && (new Date(t.sla_resolution_due).getTime() - now.getTime()) < 2 * 60 * 60 * 1000) {
        slaStatus = 'AT_RISK';
      }
      return { ...t, computed_sla_status: slaStatus };
    });

    res.json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
}

/**
 * Create FM Ticket with SLA response & resolution target calculation
 */
export async function createFMTicket(req, res, next) {
  try {
    const { companyId, branchId } = getScope(req);
    const {
      property_id,
      building_id,
      zone_id,
      space_id,
      client_id,
      contract_id,
      asset_id,
      service_line = 'GENERAL_BUILDING_FABRIC',
      priority = 'MEDIUM',
      requester_name,
      department,
      tenant_contact_name,
      tenant_contact_phone,
      tenant_unit,
      description,
      notes,
      billable_type = 'CONTRACT_COVERED'
    } = req.body;

    if (!description?.trim()) {
      return res.status(400).json({ success: false, message: "Issue description is required" });
    }

    const requestNo = `SR-FM-${Date.now().toString().slice(-6)}`;
    const today = new Date().toISOString().slice(0, 10);

    // Calculate SLA Targets based on Priority (or Contract terms if supplied)
    let responseHours = 4.0;
    let resolutionHours = 24.0;

    if (contract_id) {
      const [ctr] = await pool.query("SELECT * FROM fm_service_contracts WHERE id = ?", [contract_id]);
      if (ctr.length > 0) {
        if (priority === 'EMERGENCY' || priority === 'CRITICAL') {
          responseHours = toNum(ctr[0].sla_critical_response_hours, 1.0);
          resolutionHours = toNum(ctr[0].sla_critical_resolution_hours, 4.0);
        } else {
          responseHours = toNum(ctr[0].sla_standard_response_hours, 4.0);
          resolutionHours = toNum(ctr[0].sla_standard_resolution_hours, 24.0);
        }
      }
    } else {
      switch (priority.toUpperCase()) {
        case 'EMERGENCY':
          responseHours = 1.0;
          resolutionHours = 4.0;
          break;
        case 'CRITICAL':
          responseHours = 2.0;
          resolutionHours = 8.0;
          break;
        case 'HIGH':
          responseHours = 4.0;
          resolutionHours = 16.0;
          break;
        case 'LOW':
          responseHours = 24.0;
          resolutionHours = 48.0;
          break;
        case 'MEDIUM':
        default:
          responseHours = 8.0;
          resolutionHours = 24.0;
          break;
      }
    }

    const nowTime = Date.now();
    const slaResponseDue = new Date(nowTime + responseHours * 3600000).toISOString().slice(0, 19).replace('T', ' ');
    const slaResolutionDue = new Date(nowTime + resolutionHours * 3600000).toISOString().slice(0, 19).replace('T', ' ');

    let assetName = null;
    if (asset_id) {
      const [a] = await pool.query("SELECT asset_name FROM maint_assets WHERE id = ?", [asset_id]);
      assetName = a[0]?.asset_name || null;
    }

    const [result] = await pool.query(
      `INSERT INTO maint_requests 
       (company_id, branch_id, request_no, request_date, property_id, building_id, zone_id, space_id, client_id, contract_id, asset_id, asset_name, service_line, priority, sla_priority, sla_response_due, sla_resolution_due, billable_type, requester_name, department, tenant_contact_name, tenant_contact_phone, tenant_unit, description, notes, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NEW', ?)`,
      [
        companyId,
        branchId || 1,
        requestNo,
        today,
        property_id || null,
        building_id || null,
        zone_id || null,
        space_id || null,
        client_id || null,
        contract_id || null,
        asset_id || null,
        assetName,
        service_line,
        priority,
        priority,
        slaResponseDue,
        slaResolutionDue,
        billable_type,
        requester_name || tenant_contact_name || 'Anonymous',
        department || null,
        tenant_contact_name || null,
        tenant_contact_phone || null,
        tenant_unit || null,
        description.trim(),
        notes || null,
        req.user?.id || null
      ]
    );

    res.status(201).json({
      success: true,
      message: "FM Service Ticket created successfully with SLA targets",
      ticketId: result.insertId,
      request_no: requestNo,
      sla_response_due: slaResponseDue,
      sla_resolution_due: slaResolutionDue
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Pause Ticket SLA Clock (e.g. Awaiting client access, waiting for parts)
 */
export async function pauseTicketSLA(req, res, next) {
  try {
    const { id } = req.params;
    const { pause_reason = 'Awaiting Client Approval / Spare Parts' } = req.body;

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await pool.query(
      `UPDATE maint_requests 
       SET sla_paused_at = ?, sla_pause_reason = ?, status = 'AWAITING_PARTS'
       WHERE id = ? AND sla_paused_at IS NULL`,
      [now, pause_reason, id]
    );

    res.json({ success: true, message: "SLA paused successfully", paused_at: now });
  } catch (err) {
    next(err);
  }
}

/**
 * Resume Ticket SLA Clock (extends targets by paused duration)
 */
export async function resumeTicketSLA(req, res, next) {
  try {
    const { id } = req.params;

    const [tickets] = await pool.query(
      "SELECT sla_paused_at, sla_response_due, sla_resolution_due, total_paused_minutes FROM maint_requests WHERE id = ?",
      [id]
    );

    if (tickets.length === 0 || !tickets[0].sla_paused_at) {
      return res.status(400).json({ success: false, message: "Ticket is not currently paused" });
    }

    const t = tickets[0];
    const pausedTime = new Date(t.sla_paused_at).getTime();
    const resumeTime = Date.now();
    const pausedMinutes = Math.max(0, Math.round((resumeTime - pausedTime) / 60000));
    const totalPaused = (t.total_paused_minutes || 0) + pausedMinutes;

    // Shift targets forward by paused duration
    let newResponseDue = t.sla_response_due;
    if (newResponseDue) {
      newResponseDue = new Date(new Date(t.sla_response_due).getTime() + pausedMinutes * 60000).toISOString().slice(0, 19).replace('T', ' ');
    }
    let newResolutionDue = t.sla_resolution_due;
    if (newResolutionDue) {
      newResolutionDue = new Date(new Date(t.sla_resolution_due).getTime() + pausedMinutes * 60000).toISOString().slice(0, 19).replace('T', ' ');
    }

    await pool.query(
      `UPDATE maint_requests 
       SET sla_paused_at = NULL, 
           sla_resumed_at = CURRENT_TIMESTAMP,
           total_paused_minutes = ?,
           sla_response_due = ?,
           sla_resolution_due = ?,
           status = 'IN_PROGRESS'
       WHERE id = ?`,
      [totalPaused, newResponseDue, newResolutionDue, id]
    );

    res.json({
      success: true,
      message: `SLA resumed. Targets adjusted by ${pausedMinutes} minutes`,
      sla_resolution_due: newResolutionDue
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Convert FM Ticket directly into a Work Order
 */
export async function convertTicketToWorkOrder(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { id } = req.params;
    const { assigned_technician, assigned_team, scheduled_date, estimated_hours = 2.0, instructions } = req.body;

    const [tickets] = await conn.query("SELECT * FROM maint_requests WHERE id = ?", [id]);
    if (tickets.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Ticket not found" });
    }

    const t = tickets[0];
    const orderNo = `WO-FM-${Date.now().toString().slice(-6)}`;
    const today = new Date().toISOString().slice(0, 10);

    const [resWo] = await conn.query(
      `INSERT INTO maint_job_orders 
       (company_id, branch_id, order_no, order_date, request_id, property_id, building_id, zone_id, space_id, client_id, contract_id, asset_id, asset_name, service_line, priority, order_type, job_order_type, assigned_team, assigned_technician, scheduled_date, estimated_hours, instructions, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CORRECTIVE', 'FACILITIES_MAINTENANCE', ?, ?, ?, ?, ?, 'ASSIGNED', ?)`,
      [
        t.company_id,
        t.branch_id || 1,
        orderNo,
        today,
        t.id,
        t.property_id || null,
        t.building_id || null,
        t.zone_id || null,
        t.space_id || null,
        t.client_id || null,
        t.contract_id || null,
        t.asset_id || null,
        t.asset_name || null,
        t.service_line || 'GENERAL_BUILDING_FABRIC',
        t.priority || 'MEDIUM',
        assigned_team || 'Field Operations Team',
        assigned_technician || null,
        scheduled_date || today,
        toNum(estimated_hours, 2.0),
        instructions || t.description,
        req.user?.id || null
      ]
    );

    // Update ticket status to IN_PROGRESS
    await conn.query(
      "UPDATE maint_requests SET status = 'IN_PROGRESS', responded_at = COALESCE(responded_at, CURRENT_TIMESTAMP) WHERE id = ?",
      [id]
    );

    await conn.commit();
    res.status(201).json({
      success: true,
      message: "Work Order created successfully from FM Ticket",
      workOrderId: resWo.insertId,
      order_no: orderNo
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

/* =========================================================================
   4. FIELD TECHNICIAN MOBILE WORKFLOW & SERVICE REPORTS
   ========================================================================= */

/**
 * Get active jobs assigned to technician
 */
export async function getTechnicianJobs(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { technicianName, status } = req.query;

    const conditions = ["jo.company_id = ?"];
    const params = [companyId];

    if (technicianName) {
      conditions.push("jo.assigned_technician = ?");
      params.push(technicianName);
    }
    if (status) {
      conditions.push("jo.status = ?");
      params.push(status);
    } else {
      conditions.push("jo.status NOT IN ('CLOSED', 'CANCELLED')");
    }

    const sql = `
      SELECT 
        jo.*,
        p.property_name,
        p.property_code,
        p.address AS property_address,
        p.gps_lat,
        p.gps_lng,
        b.building_name,
        z.zone_name,
        s.space_name,
        c.customer_name AS client_name,
        r.request_no,
        r.sla_resolution_due
      FROM maint_job_orders jo
      LEFT JOIN fm_properties p ON p.id = jo.property_id
      LEFT JOIN fm_buildings b ON b.id = jo.building_id
      LEFT JOIN fm_zones z ON z.id = jo.zone_id
      LEFT JOIN fm_spaces s ON s.id = jo.space_id
      LEFT JOIN sal_customers c ON c.id = jo.client_id
      LEFT JOIN maint_requests r ON r.id = jo.request_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY jo.id DESC
    `;

    const jobs = await query(sql, params);
    res.json({ success: true, data: jobs });
  } catch (err) {
    next(err);
  }
}

/**
 * Field technician status transitions (ASSIGNED -> TRAVELING -> ON_SITE -> IN_PROGRESS -> COMPLETED)
 */
export async function transitionJobStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { new_status, safety_briefing_acknowledged, risk_assessment_notes, vehicle_id } = req.body;

    const allowed = ['ASSIGNED', 'TRAVELING', 'ON_SITE', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'];
    if (!allowed.includes(new_status)) {
      return res.status(400).json({ success: false, message: `Invalid status: ${new_status}` });
    }

    const updates = ["status = ?"];
    const params = [new_status];
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

    if (new_status === 'TRAVELING') {
      updates.push("travel_start_time = ?");
      params.push(now);
      if (vehicle_id) {
        updates.push("vehicle_id = ?");
        params.push(vehicle_id);
      }
    } else if (new_status === 'ON_SITE') {
      updates.push("arrival_time = ?");
      params.push(now);
    } else if (new_status === 'IN_PROGRESS') {
      updates.push("job_start_time = COALESCE(job_start_time, ?)");
      params.push(now);
      if (safety_briefing_acknowledged) {
        updates.push("safety_briefing_acknowledged = 1");
      }
      if (risk_assessment_notes) {
        updates.push("risk_assessment_notes = ?");
        params.push(risk_assessment_notes);
      }
    } else if (new_status === 'COMPLETED') {
      updates.push("job_end_time = ?");
      params.push(now);
    }

    params.push(id);
    await pool.query(`UPDATE maint_job_orders SET ${updates.join(", ")} WHERE id = ?`, params);

    res.json({ success: true, message: `Work order transitioned to ${new_status}`, status: new_status });
  } catch (err) {
    next(err);
  }
}

/**
 * Complete Field Service Work Order with Customer Sign-off & Report
 */
export async function completeJobWithSignoff(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { id } = req.params;
    const {
      actual_hours = 1.0,
      completion_notes,
      work_performed,
      root_cause,
      corrective_action,
      customer_signature_name,
      customer_signature_data,
      customer_satisfaction_rating = 5,
      customer_feedback,
      before_photos = [],
      after_photos = [],
      total_material_cost = 0
    } = req.body;

    const [wos] = await conn.query("SELECT * FROM maint_job_orders WHERE id = ?", [id]);
    if (wos.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Work order not found" });
    }

    const wo = wos[0];
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

    // Update work order
    await conn.query(
      `UPDATE maint_job_orders 
       SET status = 'COMPLETED',
           actual_hours = ?,
           completion_notes = ?,
           customer_signature_name = ?,
           customer_signature_data = ?,
           customer_satisfaction_rating = ?,
           customer_feedback = ?,
           before_photos = ?,
           after_photos = ?,
           job_end_time = ?
       WHERE id = ?`,
      [
        toNum(actual_hours, 1.0),
        completion_notes || work_performed,
        customer_signature_name || null,
        customer_signature_data || null,
        toNum(customer_satisfaction_rating, 5),
        customer_feedback || null,
        JSON.stringify(before_photos),
        JSON.stringify(after_photos),
        now,
        id
      ]
    );

    // Create formal FM Service Report
    const reportNo = `FSR-${Date.now().toString().slice(-6)}`;
    await conn.query(
      `INSERT INTO fm_service_reports 
       (work_order_id, company_id, report_no, property_id, client_id, technician_name, work_performed, root_cause, corrective_action, safety_protocols_followed, total_labor_hours, total_material_cost, customer_representative_name, customer_signature_data, customer_feedback, customer_rating, signed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        wo.company_id,
        reportNo,
        wo.property_id || null,
        wo.client_id || null,
        wo.assigned_technician || 'Technician',
        work_performed || completion_notes || 'Service successfully completed',
        root_cause || null,
        corrective_action || null,
        toNum(actual_hours, 1.0),
        toNum(total_material_cost, 0),
        customer_signature_name || 'Client Representative',
        customer_signature_data || null,
        customer_feedback || null,
        toNum(customer_satisfaction_rating, 5),
        now
      ]
    );

    // If linked to a request, mark request RESOLVED/COMPLETED
    if (wo.request_id) {
      const [reqs] = await conn.query("SELECT sla_resolution_due FROM maint_requests WHERE id = ?", [wo.request_id]);
      const isBreached = reqs[0]?.sla_resolution_due ? new Date() > new Date(reqs[0].sla_resolution_due) : false;

      await conn.query(
        `UPDATE maint_requests 
         SET status = 'COMPLETED', resolved_at = ?, sla_resolution_breached = ?
         WHERE id = ?`,
        [now, isBreached ? 1 : 0, wo.request_id]
      );
    }

    await conn.commit();
    res.json({
      success: true,
      message: "Job completed with official customer sign-off report",
      report_no: reportNo
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

/* =========================================================================
   5. DIGITAL INSPECTIONS & CHECKLISTS ENGINE
   ========================================================================= */

/**
 * List Checklist Templates
 */
export async function listChecklistTemplates(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { serviceLine } = req.query;

    const conditions = ["company_id = ?", "is_active = 1"];
    const params = [companyId];

    if (serviceLine) {
      conditions.push("service_line = ?");
      params.push(serviceLine);
    }

    const templates = await query(
      `SELECT t.*, (SELECT COUNT(*) FROM fm_checklist_template_items i WHERE i.template_id = t.id) AS item_count
       FROM fm_checklist_templates t
       WHERE ${conditions.join(" AND ")}
       ORDER BY t.template_name ASC`,
      params
    );

    if (templates.length > 0) {
      const tplIds = templates.map((t) => t.id);
      const allItems = await query(
        `SELECT * FROM fm_checklist_template_items WHERE template_id IN (${tplIds.map(() => "?").join(",")}) ORDER BY item_sequence ASC, id ASC`,
        tplIds
      );
      const itemsByTpl = new Map();
      for (const item of allItems) {
        if (!itemsByTpl.has(item.template_id)) itemsByTpl.set(item.template_id, []);
        itemsByTpl.get(item.template_id).push(item);
      }
      for (const tpl of templates) {
        tpl.items = itemsByTpl.get(tpl.id) || [];
      }
    }

    res.json({ success: true, data: templates });
  } catch (err) {
    next(err);
  }
}

/**
 * Get Checklist Template with Items
 */
export async function getChecklistTemplateById(req, res, next) {
  try {
    const { id } = req.params;
    const [templates] = await pool.query("SELECT * FROM fm_checklist_templates WHERE id = ?", [id]);
    if (!templates.length) return res.status(404).json({ success: false, message: "Template not found" });

    const items = await query(
      "SELECT * FROM fm_checklist_template_items WHERE template_id = ? ORDER BY item_sequence ASC, id ASC",
      [id]
    );

    res.json({ success: true, data: { ...templates[0], items } });
  } catch (err) {
    next(err);
  }
}

/**
 * Create Checklist Template with Items
 */
export async function createChecklistTemplate(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { companyId } = getScope(req);
    const { template_code, template_name, service_line, description, items = [] } = req.body;

    if (!template_name || !service_line) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "template_name and service_line are required" });
    }

    const code = template_code || `TPL-${service_line.slice(0, 4)}-${Date.now().toString().slice(-4)}`;

    const [tplRes] = await conn.query(
      `INSERT INTO fm_checklist_templates (company_id, template_code, template_name, service_line, description)
       VALUES (?, ?, ?, ?, ?)`,
      [companyId, code, template_name, service_line, description || null]
    );

    const templateId = tplRes.insertId;

    let seq = 1;
    for (const item of items) {
      await conn.query(
        `INSERT INTO fm_checklist_template_items 
         (template_id, item_sequence, section_header, item_text, field_type, min_reading, max_reading, unit_of_measure, is_critical, failure_action)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          templateId,
          item.item_sequence || seq++,
          item.section_header || null,
          item.item_text,
          item.field_type || 'PASS_FAIL',
          toNum(item.min_reading) || null,
          toNum(item.max_reading) || null,
          item.unit_of_measure || null,
          item.is_critical ? 1 : 0,
          item.failure_action || 'CREATE_WORK_ORDER'
        ]
      );
    }

    await conn.commit();
    res.status(201).json({ success: true, message: "Checklist template created", templateId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

export async function updateChecklistTemplate(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { id } = req.params;
    const { companyId } = getScope(req);
    const { template_name, service_line, description, items = [] } = req.body;

    if (!template_name || !service_line) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "template_name and service_line are required" });
    }

    await conn.query(
      `UPDATE fm_checklist_templates 
       SET template_name = ?, service_line = ?, description = ? 
       WHERE id = ? AND company_id = ?`,
      [template_name, service_line, description || null, id, companyId]
    );

    if (Array.isArray(items) && items.length > 0) {
      await conn.query(`DELETE FROM fm_checklist_template_items WHERE template_id = ?`, [id]);
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        await conn.query(
          `INSERT INTO fm_checklist_template_items 
           (template_id, item_sequence, section_header, item_text, field_type, min_reading, max_reading, unit_of_measure, is_critical, failure_action)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            item.item_sequence || i + 1,
            item.section_header || null,
            item.item_text,
            item.field_type || 'PASS_FAIL',
            toNum(item.min_reading) || null,
            toNum(item.max_reading) || null,
            item.unit_of_measure || null,
            item.is_critical ? 1 : 0,
            item.failure_action || 'CREATE_WORK_ORDER'
          ]
        );
      }
    }

    await conn.commit();
    res.json({ success: true, message: "Checklist template updated successfully" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

export async function deleteChecklistTemplate(req, res, next) {
  try {
    const { id } = req.params;
    const { companyId } = getScope(req);
    await pool.query(`DELETE FROM fm_checklist_template_items WHERE template_id = ?`, [id]);
    const [result] = await pool.query(
      `DELETE FROM fm_checklist_templates WHERE id = ? AND company_id = ?`,
      [id, companyId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: "Checklist template not found" });
    }
    res.json({ success: true, message: "Checklist template deleted" });
  } catch (err) {
    next(err);
  }
}

/**
 * Execute/Submit Inspection Checklist on a Work Order
 * (Evaluates Pass/Fail & Numeric Ranges; triggers corrective Work Order on critical failures!)
 */
export async function executeChecklist(req, res, next) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const {
      work_order_id,
      template_id,
      overall_notes,
      item_values = []
    } = req.body;

    if (!work_order_id || !template_id) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "work_order_id and template_id are required" });
    }

    const [tplList] = await conn.query("SELECT * FROM fm_checklist_templates WHERE id = ?", [template_id]);
    const templateName = tplList[0]?.template_name || "Inspection Checklist";

    // Fetch existing work order info
    const [woList] = await conn.query("SELECT * FROM maint_job_orders WHERE id = ?", [work_order_id]);
    const wo = woList[0] || {};

    let hasCriticalFail = false;
    let anyFail = false;
    const correctiveActionItems = [];

    // Create execution header
    const [clRes] = await conn.query(
      `INSERT INTO fm_work_order_checklists 
       (work_order_id, template_id, template_name, completed_by, completed_at, overall_notes)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`,
      [work_order_id, template_id, templateName, req.user?.id || null, overall_notes || null]
    );

    const checklistId = clRes.insertId;

    // Process each item value
    for (const val of item_values) {
      let isOutOfRange = 0;
      let isItemFailed = false;

      if (val.field_type === 'PASS_FAIL' && val.status_result === 'FAIL') {
        isItemFailed = true;
      } else if (val.field_type === 'YES_NO_NA' && val.status_result === 'NO') {
        isItemFailed = true;
      } else if (val.field_type === 'NUMERIC_READING') {
        const num = toNum(val.numeric_value);
        if (val.min_reading !== undefined && val.min_reading !== null && num < Number(val.min_reading)) {
          isOutOfRange = 1;
          isItemFailed = true;
        }
        if (val.max_reading !== undefined && val.max_reading !== null && num > Number(val.max_reading)) {
          isOutOfRange = 1;
          isItemFailed = true;
        }
      }

      if (isItemFailed) {
        anyFail = true;
        if (val.is_critical) {
          hasCriticalFail = true;
          correctiveActionItems.push(val.item_text);
        }
      }

      await conn.query(
        `INSERT INTO fm_work_order_checklist_values 
         (checklist_id, template_item_id, item_text, field_type, status_result, numeric_value, text_value, photo_url, is_out_of_range)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          checklistId,
          val.template_item_id,
          val.item_text,
          val.field_type,
          val.status_result || null,
          toNum(val.numeric_value) || null,
          val.text_value || null,
          val.photo_url || null,
          isOutOfRange
        ]
      );
    }

    const overallResult = hasCriticalFail ? 'FAIL' : (anyFail ? 'CONDITIONAL_PASS' : 'PASS');
    await conn.query(
      "UPDATE fm_work_order_checklists SET overall_result = ? WHERE id = ?",
      [overallResult, checklistId]
    );

    // Auto-create Corrective Work Order if critical failure occurred!
    let correctiveWorkOrderId = null;
    if (hasCriticalFail && wo.company_id) {
      const correctiveOrderNo = `WO-CORR-${Date.now().toString().slice(-6)}`;
      const today = new Date().toISOString().slice(0, 10);
      const instructions = `CORRECTIVE WORK REQUIRED from Inspection ${templateName} on WO #${wo.order_no}:\nFailed Items:\n- ${correctiveActionItems.join("\n- ")}`;

      const [resCorr] = await conn.query(
        `INSERT INTO maint_job_orders 
         (company_id, branch_id, order_no, order_date, property_id, building_id, zone_id, space_id, client_id, contract_id, asset_id, asset_name, service_line, priority, order_type, job_order_type, assigned_team, scheduled_date, instructions, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CRITICAL', 'CORRECTIVE', 'FACILITIES_MAINTENANCE', ?, ?, ?, 'ASSIGNED', ?)`,
        [
          wo.company_id,
          wo.branch_id || 1,
          correctiveOrderNo,
          today,
          wo.property_id || null,
          wo.building_id || null,
          wo.zone_id || null,
          wo.space_id || null,
          wo.client_id || null,
          wo.contract_id || null,
          wo.asset_id || null,
          wo.asset_name || null,
          wo.service_line || 'GENERAL_BUILDING_FABRIC',
          wo.assigned_team || 'Corrective Action Team',
          today,
          instructions,
          req.user?.id || null
        ]
      );
      correctiveWorkOrderId = resCorr.insertId;
    }

    await conn.commit();
    res.json({
      success: true,
      message: `Checklist recorded with result: ${overallResult}`,
      overall_result: overallResult,
      checklistId,
      corrective_work_order_id: correctiveWorkOrderId
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

/* =========================================================================
   6. SOFT FACILITIES SERVICES LOGS (Janitorial, Security, Pest, Waste)
   ========================================================================= */

// Janitorial Logs
export async function listJanitorialLogs(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { propertyId, fromDate, toDate } = req.query;

    const conditions = ["j.company_id = ?"];
    const params = [companyId];

    if (propertyId) {
      conditions.push("j.property_id = ?");
      params.push(propertyId);
    }
    if (fromDate && toDate) {
      conditions.push("j.log_date BETWEEN ? AND ?");
      params.push(fromDate, toDate);
    }

    const logs = await query(
      `SELECT j.*, p.property_name, s.space_name 
       FROM fm_janitorial_logs j
       LEFT JOIN fm_properties p ON p.id = j.property_id
       LEFT JOIN fm_spaces s ON s.id = j.space_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY j.log_date DESC, j.id DESC`,
      params
    );
    res.json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
}

export async function createJanitorialLog(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { property_id, space_id, cleaner_name, log_date, shift = 'MORNING', restrooms_sanitized = 1, floors_mopped = 1, trash_emptied = 1, soap_paper_restocked = 1, supervisor_rating = 5, supervisor_name, notes, checkpoints_data } = req.body;

    if (!property_id || !cleaner_name || !log_date) {
      return res.status(400).json({ success: false, message: "property_id, cleaner_name, and log_date are required" });
    }

    const jsonCheckpoints = typeof checkpoints_data === "object" ? JSON.stringify(checkpoints_data) : checkpoints_data || null;

    const [resLog] = await pool.query(
      `INSERT INTO fm_janitorial_logs 
       (company_id, property_id, space_id, cleaner_name, log_date, shift, restrooms_sanitized, floors_mopped, trash_emptied, soap_paper_restocked, supervisor_rating, supervisor_name, notes, checkpoints_data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [companyId, property_id, space_id || null, cleaner_name, log_date, shift, restrooms_sanitized ? 1 : 0, floors_mopped ? 1 : 0, trash_emptied ? 1 : 0, soap_paper_restocked ? 1 : 0, toNum(supervisor_rating, 5), supervisor_name || null, notes || null, jsonCheckpoints]
    );

    res.status(201).json({ success: true, message: "Janitorial log recorded", logId: resLog.insertId });
  } catch (err) {
    next(err);
  }
}

// Security Patrol Logs
export async function listSecurityPatrolLogs(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { propertyId, status } = req.query;

    const conditions = ["sec.company_id = ?"];
    const params = [companyId];

    if (propertyId) {
      conditions.push("sec.property_id = ?");
      params.push(propertyId);
    }
    if (status) {
      conditions.push("sec.checkpoint_status = ?");
      params.push(status);
    }

    const logs = await query(
      `SELECT sec.*, p.property_name 
       FROM fm_security_patrol_logs sec
       LEFT JOIN fm_properties p ON p.id = sec.property_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY sec.patrol_time DESC`,
      params
    );
    res.json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
}

export async function createSecurityPatrolLog(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { property_id, guard_name, checkpoint_name, checkpoint_status = 'SECURE', incident_description, action_taken, photo_url } = req.body;

    if (!property_id || !guard_name || !checkpoint_name) {
      return res.status(400).json({ success: false, message: "property_id, guard_name, and checkpoint_name are required" });
    }

    const [resLog] = await pool.query(
      `INSERT INTO fm_security_patrol_logs 
       (company_id, property_id, guard_name, patrol_time, checkpoint_name, checkpoint_status, incident_description, action_taken, photo_url)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?)`,
      [companyId, property_id, guard_name, checkpoint_name, checkpoint_status, incident_description || null, action_taken || null, photo_url || null]
    );

    res.status(201).json({ success: true, message: "Security patrol log recorded", logId: resLog.insertId });
  } catch (err) {
    next(err);
  }
}

// Pest Control Logs
export async function listPestControlLogs(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { propertyId } = req.query;

    const conditions = ["pest.company_id = ?"];
    const params = [companyId];

    if (propertyId) {
      conditions.push("pest.property_id = ?");
      params.push(propertyId);
    }

    const logs = await query(
      `SELECT pest.*, p.property_name 
       FROM fm_pest_control_logs pest
       LEFT JOIN fm_properties p ON p.id = pest.property_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY pest.treatment_date DESC`,
      params
    );
    res.json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
}

export async function createPestControlLog(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { property_id, treatment_date, technician_name, target_pest = 'RODENTS', chemicals_applied, dosage_and_method, bait_stations_checked = 0, bait_stations_activity_detected = 0, risk_level = 'LOW', next_scheduled_date, notes } = req.body;

    if (!property_id || !treatment_date || !technician_name) {
      return res.status(400).json({ success: false, message: "property_id, treatment_date, and technician_name are required" });
    }

    const [resLog] = await pool.query(
      `INSERT INTO fm_pest_control_logs 
       (company_id, property_id, treatment_date, technician_name, target_pest, chemicals_applied, dosage_and_method, bait_stations_checked, bait_stations_activity_detected, risk_level, next_scheduled_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [companyId, property_id, treatment_date, technician_name, target_pest, chemicals_applied || null, dosage_and_method || null, toNum(bait_stations_checked, 0), toNum(bait_stations_activity_detected, 0), risk_level, next_scheduled_date || null, notes || null]
    );

    res.status(201).json({ success: true, message: "Pest control log recorded", logId: resLog.insertId });
  } catch (err) {
    next(err);
  }
}

// Waste Disposal Logs
export async function listWasteDisposalLogs(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { propertyId } = req.query;

    const conditions = ["w.company_id = ?"];
    const params = [companyId];

    if (propertyId) {
      conditions.push("w.property_id = ?");
      params.push(propertyId);
    }

    const logs = await query(
      `SELECT w.*, p.property_name 
       FROM fm_waste_disposal_logs w
       LEFT JOIN fm_properties p ON p.id = w.property_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY w.collection_date DESC`,
      params
    );
    res.json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
}

export async function createWasteDisposalLog(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { property_id, collection_date, waste_type = 'GENERAL_REFUSE', quantity_kg_or_bins = 1, unit = 'BINS', contractor_carrier_name, manifest_reference_no, disposal_facility } = req.body;

    if (!property_id || !collection_date) {
      return res.status(400).json({ success: false, message: "property_id and collection_date are required" });
    }

    const [resLog] = await pool.query(
      `INSERT INTO fm_waste_disposal_logs 
       (company_id, property_id, collection_date, waste_type, quantity_kg_or_bins, unit, contractor_carrier_name, manifest_reference_no, disposal_facility)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [companyId, property_id, collection_date, waste_type, toNum(quantity_kg_or_bins, 1), unit, contractor_carrier_name || null, manifest_reference_no || null, disposal_facility || null]
    );

    res.status(201).json({ success: true, message: "Waste disposal log recorded", logId: resLog.insertId });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   7. FACILITIES OPERATIONS DASHBOARD & LIVE KPI ENGINE
   ========================================================================= */

/**
 * Returns comprehensive Facilities Operations KPIs
 */
export async function getFacilitiesDashboardKPIs(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const today = new Date().toISOString().slice(0, 10);

    const [
      [propStats],
      [contractStats],
      [ticketStats],
      [woStats],
      [assetStats],
      [pmStats],
      [softStats],
      [urgentRows],
      [serviceLineRows],
      [woStatusRows],
      [priorityRows],
      [reqTrendRows],
      [woTrendRows],
      [heatmapRows],
      [complianceRows],
      [billingStats],
      [propertyLoadRows],
      [equipmentStats],
      [contractorStats],
      [inspectionStats],
      [utilityMeterRows],
      [utilityBillStats],
      [generatorStats],
      [rosterStats],
      [helpdeskCategoryRows],
      [helpdeskPriorityRows],
      [serviceContractListRows],
      [contractorContractListRows],
    ] = await Promise.all([
      pool.query(
        `SELECT 
          (SELECT COUNT(*) FROM fm_properties WHERE company_id = ? AND status = 'ACTIVE') AS total_properties,
          (SELECT COUNT(*) FROM fm_buildings WHERE company_id = ?) AS total_buildings,
          (SELECT COUNT(*) FROM fm_spaces WHERE company_id = ?) AS total_spaces`,
        [companyId, companyId, companyId]
      ).catch(() => [[{ total_properties: 0, total_buildings: 0, total_spaces: 0 }]]),

      pool.query(
        `SELECT 
          COUNT(*) AS active_contracts,
          COALESCE(SUM(contract_value), 0) AS total_acv,
          COALESCE(SUM(billing_amount), 0) AS monthly_recurring_billing
         FROM fm_service_contracts
         WHERE company_id = ? AND contract_status = 'ACTIVE'`,
        [companyId]
      ).catch(() => [[{ active_contracts: 0, total_acv: 0, monthly_recurring_billing: 0 }]]),

      pool.query(
        `SELECT 
          COUNT(*) AS total_tickets,
          SUM(CASE WHEN status IN ('NEW', 'PENDING', 'ASSIGNED', 'IN_PROGRESS', 'AWAITING_PARTS') THEN 1 ELSE 0 END) AS open_tickets,
          SUM(CASE WHEN priority IN ('EMERGENCY', 'CRITICAL') AND status NOT IN ('COMPLETED', 'CLOSED') THEN 1 ELSE 0 END) AS critical_open,
          SUM(CASE WHEN sla_resolution_breached = 1 OR (status NOT IN ('COMPLETED', 'CLOSED') AND sla_resolution_due IS NOT NULL AND sla_resolution_due < NOW()) THEN 1 ELSE 0 END) AS breached_slas,
          SUM(CASE WHEN status IN ('COMPLETED', 'CLOSED') AND COALESCE(sla_resolution_breached, 0) = 0 THEN 1 ELSE 0 END) AS met_slas
         FROM maint_requests
         WHERE company_id = ?`,
        [companyId]
      ).catch(() => [[{ total_tickets: 0, open_tickets: 0, critical_open: 0, breached_slas: 0, met_slas: 0 }]]),

      pool.query(
        `SELECT 
          COUNT(*) AS total_work_orders,
          SUM(CASE WHEN status IN ('IN_PROGRESS', 'TRAVELING', 'ON_SITE') THEN 1 ELSE 0 END) AS active_in_field,
          SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed_work_orders
         FROM maint_job_orders
         WHERE company_id = ?`,
        [companyId]
      ).catch(() => [[{ total_work_orders: 0, active_in_field: 0, completed_work_orders: 0 }]]),

      pool.query(
        `SELECT 
          COUNT(*) AS total_assets,
          SUM(CASE WHEN status = 'DOWN' OR status = 'NEEDS_REPAIR' THEN 1 ELSE 0 END) AS assets_down,
          SUM(CASE WHEN criticality = 'CRITICAL' THEN 1 ELSE 0 END) AS critical_assets
         FROM maint_assets
         WHERE company_id = ?`,
        [companyId]
      ).catch(() => [[{ total_assets: 0, assets_down: 0, critical_assets: 0 }]]),

      pool.query(
        `SELECT COUNT(*) AS overdue_pms FROM maint_schedules WHERE company_id = ? AND status = 'OVERDUE'`,
        [companyId]
      ).catch(() => [[{ overdue_pms: 0 }]]),

      pool.query(
        `SELECT 
          (SELECT COUNT(*) FROM fm_janitorial_logs WHERE company_id = ? AND log_date = ?) AS janitorial_logs_today,
          (SELECT COUNT(*) FROM fm_janitorial_logs WHERE company_id = ?) AS janitorial_logs_total,
          (SELECT COUNT(*) FROM fm_security_patrol_logs WHERE company_id = ? AND DATE(patrol_time) = ?) AS patrols_today,
          (SELECT COUNT(*) FROM fm_security_patrol_logs WHERE company_id = ?) AS patrols_total,
          (SELECT COUNT(*) FROM fm_pest_control_logs WHERE company_id = ? AND treatment_date = ?) AS pest_checks_today,
          (SELECT COUNT(*) FROM fm_pest_control_logs WHERE company_id = ?) AS pest_checks_total`,
        [companyId, today, companyId, companyId, today, companyId, companyId, today, companyId]
      ).catch(() => [[{ janitorial_logs_today: 0, janitorial_logs_total: 0, patrols_today: 0, patrols_total: 0, pest_checks_today: 0, pest_checks_total: 0 }]]),

      pool.query(
        `SELECT 
          r.id, r.request_no, r.description, r.priority, r.status, r.service_line,
          r.sla_resolution_due, r.sla_resolution_breached, r.sla_paused_at,
          p.property_name, s.space_name
         FROM maint_requests r
         LEFT JOIN fm_properties p ON p.id = r.property_id
         LEFT JOIN fm_spaces s ON s.id = r.space_id
         WHERE r.company_id = ?
           AND r.status NOT IN ('COMPLETED', 'CLOSED')
           AND (
             r.priority IN ('CRITICAL', 'EMERGENCY')
             OR r.sla_resolution_breached = 1
             OR (r.sla_resolution_due IS NOT NULL AND r.sla_resolution_due <= DATE_ADD(NOW(), INTERVAL 2 HOUR))
           )
         ORDER BY FIELD(r.priority, 'EMERGENCY', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'), r.id DESC
         LIMIT 20`,
        [companyId]
      ).catch(() => [[]]),

      pool.query(
        `SELECT COALESCE(NULLIF(TRIM(service_line), ''), 'GENERAL') AS service_line,
                SUM(CASE WHEN status NOT IN ('COMPLETED', 'CLOSED') THEN 1 ELSE 0 END) AS open_count,
                SUM(CASE WHEN status IN ('COMPLETED', 'CLOSED') THEN 1 ELSE 0 END) AS completed_count
         FROM maint_requests
         WHERE company_id = ?
         GROUP BY COALESCE(NULLIF(TRIM(service_line), ''), 'GENERAL')
         ORDER BY COUNT(*) DESC
         LIMIT 6`,
        [companyId]
      ).catch(() => [[]]),

      pool.query(
        `SELECT COALESCE(status, 'UNKNOWN') AS label, COUNT(*) AS value
         FROM maint_job_orders
         WHERE company_id = ?
         GROUP BY status`,
        [companyId]
      ).catch(() => [[]]),

      pool.query(
        `SELECT COALESCE(priority, 'MEDIUM') AS label, COUNT(*) AS value
         FROM maint_requests
         WHERE company_id = ?
         GROUP BY priority`,
        [companyId]
      ).catch(() => [[]]),

      pool.query(
        `SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym, COUNT(*) AS total
         FROM maint_requests
         WHERE company_id = ? AND created_at >= DATE_SUB(CURDATE(), INTERVAL 5 MONTH)
         GROUP BY ym
         ORDER BY ym ASC`,
        [companyId]
      ).catch(() => [[]]),

      pool.query(
        `SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym,
                SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed
         FROM maint_job_orders
         WHERE company_id = ? AND created_at >= DATE_SUB(CURDATE(), INTERVAL 5 MONTH)
         GROUP BY ym
         ORDER BY ym ASC`,
        [companyId]
      ).catch(() => [[]]),

      pool.query(
        `SELECT DAYOFWEEK(created_at) AS dow, FLOOR(HOUR(created_at) / 6) AS slot, COUNT(*) AS cnt
         FROM maint_requests
         WHERE company_id = ? AND created_at >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
         GROUP BY dow, slot`,
        [companyId]
      ).catch(() => [[]]),

      pool.query(
        `SELECT status, COUNT(*) AS cnt
         FROM fm_compliance_obligations
         WHERE company_id = ?
         GROUP BY status`,
        [companyId]
      ).catch(() => [[]]),

      pool.query(
        `SELECT 
          COALESCE(SUM(total_amount), 0) AS total_billed,
          COALESCE(SUM(paid_amount), 0) AS total_paid,
          COALESCE(SUM(balance_due), 0) AS total_outstanding,
          SUM(CASE WHEN payment_status = 'UNPAID' THEN 1 ELSE 0 END) AS unpaid_count
         FROM fm_service_bills
         WHERE company_id = ? AND status != 'CANCELLED'`,
        [companyId]
      ).catch(() => [[{ total_billed: 0, total_paid: 0, total_outstanding: 0, unpaid_count: 0 }]]),

      pool.query(
        `SELECT p.property_name,
                SUM(CASE WHEN r.status NOT IN ('COMPLETED', 'CLOSED', 'CANCELLED') THEN 1 ELSE 0 END)
                  + COALESCE((SELECT COUNT(*) FROM fm_helpdesk_tickets ht WHERE ht.property_id = p.id AND ht.company_id = p.company_id AND ht.status NOT IN ('COMPLETED', 'CLOSED', 'RESOLVED', 'CANCELLED')), 0) AS open_tickets,
                COUNT(r.id)
                  + COALESCE((SELECT COUNT(*) FROM fm_helpdesk_tickets ht WHERE ht.property_id = p.id AND ht.company_id = p.company_id), 0) AS total_tickets
         FROM fm_properties p
         LEFT JOIN maint_requests r ON r.property_id = p.id AND r.company_id = p.company_id
         WHERE p.company_id = ? AND p.status = 'ACTIVE'
         GROUP BY p.id, p.property_name
         ORDER BY open_tickets DESC, total_tickets DESC
         LIMIT 6`,
        [companyId]
      ).catch(() => [[]]),

      // 1. Equipment under maintenance
      pool.query(
        `SELECT
          COUNT(*) AS total_equipment,
          SUM(CASE WHEN UPPER(COALESCE(status, '')) IN ('UNDER_MAINTENANCE', 'MAINTENANCE', 'DOWN', 'REPAIR', 'OUT_OF_SERVICE') THEN 1 ELSE 0 END) AS equipment_in_maintenance
         FROM maint_equipment
         WHERE company_id = ?`,
        [companyId]
      ).catch(() => [[{ total_equipment: 0, equipment_in_maintenance: 0 }]]),

      // 3. Contractor contracts & suppliers
      pool.query(
        `SELECT
          COUNT(*) AS total_contractor_contracts,
          SUM(CASE WHEN UPPER(COALESCE(status, '')) = 'ACTIVE' THEN 1 ELSE 0 END) AS active_contractor_contracts,
          SUM(CASE WHEN UPPER(COALESCE(status, '')) = 'ACTIVE' AND end_date IS NOT NULL AND DATEDIFF(end_date, CURDATE()) BETWEEN 0 AND COALESCE(renewal_alert_days, 30) THEN 1 ELSE 0 END) AS expiring_contractor_contracts,
          COUNT(DISTINCT COALESCE(supplier_id, supplier_name)) AS distinct_contractors
         FROM maint_contracts
         WHERE company_id = ?`,
        [companyId]
      ).catch(() => [[{ total_contractor_contracts: 0, active_contractor_contracts: 0, expiring_contractor_contracts: 0, distinct_contractors: 0 }]]),

      // 4. Scheduled, Completed & Daily Inspections
      pool.query(
        `SELECT
          COUNT(*) AS total_inspections,
          SUM(CASE WHEN UPPER(COALESCE(status, '')) IN ('SCHEDULED', 'PENDING', 'IN_PROGRESS') THEN 1 ELSE 0 END) AS scheduled_inspections,
          SUM(CASE WHEN UPPER(COALESCE(status, '')) = 'COMPLETED' THEN 1 ELSE 0 END) AS completed_inspections,
          SUM(CASE WHEN UPPER(COALESCE(inspection_type, '')) = 'DAILY' OR DATE(COALESCE(executed_date, scheduled_date)) = CURDATE() THEN 1 ELSE 0 END) AS daily_inspections,
          COALESCE(ROUND(AVG(overall_score_pct), 1), 0) AS avg_score_pct,
          COALESCE(SUM(defects_count), 0) AS total_defects
         FROM fm_inspection_runs
         WHERE company_id = ?`,
        [companyId]
      ).catch(() => [[{ total_inspections: 0, scheduled_inspections: 0, completed_inspections: 0, daily_inspections: 0, avg_score_pct: 0, total_defects: 0 }]]),

      // 5a. Utility Meters by type
      pool.query(
        `SELECT COALESCE(utility_type, 'OTHER') AS utility_type,
                COUNT(*) AS meter_count,
                SUM(CASE WHEN UPPER(COALESCE(status, 'ACTIVE')) = 'ACTIVE' THEN 1 ELSE 0 END) AS active_count
         FROM fm_utility_meters
         WHERE company_id = ?
         GROUP BY utility_type`,
        [companyId]
      ).catch(() => [[]]),

      // 5b. Utility Bills summary
      pool.query(
        `SELECT
          COUNT(*) AS total_bills,
          COALESCE(SUM(total_consumption), 0) AS total_consumption,
          COALESCE(SUM(bill_amount), 0) AS total_utility_spend
         FROM fm_utility_bills
         WHERE company_id = ?`,
        [companyId]
      ).catch(() => [[{ total_bills: 0, total_consumption: 0, total_utility_spend: 0 }]]),

      // 5c. Generator energy logs
      pool.query(
        `SELECT
          COALESCE(SUM(kwh_generated), 0) AS total_kwh_generated,
          COALESCE(SUM(fuel_consumed_liters), 0) AS total_fuel_liters,
          COALESCE(SUM(total_hours_run), 0) AS total_hours_run
         FROM fm_generator_logs`,
        []
      ).catch(() => [[{ total_kwh_generated: 0, total_fuel_liters: 0, total_hours_run: 0 }]]),

      // 6. Assign Employee to Property Roster (Assigned vs Unassigned)
      pool.query(
        `SELECT
          (SELECT COUNT(*) FROM fm_personnel WHERE company_id = ? AND is_active = 1) AS total_employees,
          (SELECT COUNT(DISTINCT COALESCE(CAST(employee_id AS CHAR), employee_name)) FROM fm_workforce_rosters WHERE company_id = ? AND UPPER(COALESCE(status, 'ACTIVE')) NOT IN ('CANCELLED', 'INACTIVE')) AS assigned_employees,
          (SELECT COUNT(*) FROM fm_workforce_rosters WHERE company_id = ?) AS total_roster_shifts`,
        [companyId, companyId, companyId]
      ).catch(() => [[{ total_employees: 0, assigned_employees: 0, total_roster_shifts: 0 }]]),

      // 2a. Service categories & helpdesk tickets
      pool.query(
        `SELECT COALESCE(NULLIF(TRIM(service_category), ''), 'GENERAL') AS category,
                SUM(CASE WHEN status NOT IN ('COMPLETED', 'CLOSED', 'RESOLVED', 'CANCELLED') THEN 1 ELSE 0 END) AS open_count,
                SUM(CASE WHEN status IN ('COMPLETED', 'CLOSED', 'RESOLVED') THEN 1 ELSE 0 END) AS completed_count
         FROM fm_helpdesk_tickets
         WHERE company_id = ?
         GROUP BY COALESCE(NULLIF(TRIM(service_category), ''), 'GENERAL')
         ORDER BY COUNT(*) DESC
         LIMIT 6`,
        [companyId]
      ).catch(() => [[]]),

      // 2b. Helpdesk ticket priorities
      pool.query(
        `SELECT COALESCE(priority, 'MEDIUM') AS label, COUNT(*) AS value
         FROM fm_helpdesk_tickets
         WHERE company_id = ?
         GROUP BY priority`,
        [companyId]
      ).catch(() => [[]]),

      // 3a. Live Service Contracts list
      pool.query(
        `SELECT sc.id, sc.contract_no, sc.contract_title, c.customer_name AS party_name,
                sc.contract_value, sc.billing_amount, sc.billing_frequency,
                sc.start_date, sc.end_date, sc.contract_status AS status, 'SERVICE' AS contract_kind
         FROM fm_service_contracts sc
         LEFT JOIN sal_customers c ON c.id = sc.client_id
         WHERE sc.company_id = ?
         ORDER BY sc.id DESC
         LIMIT 20`,
        [companyId]
      ).catch(() => [[]]),

      // 3b. Live Contractor / Supplier Contracts list
      pool.query(
        `SELECT mc.id, mc.contract_no, mc.contract_title, mc.supplier_name AS party_name,
                mc.contract_value, 0 AS billing_amount, mc.payment_terms AS billing_frequency,
                mc.start_date, mc.end_date, mc.renewal_alert_days, mc.status, 'CONTRACTOR' AS contract_kind
         FROM maint_contracts mc
         WHERE mc.company_id = ?
         ORDER BY mc.id DESC
         LIMIT 20`,
        [companyId]
      ).catch(() => [[]]),
    ]);

    const now = new Date();
    const urgentTickets = (urgentRows || []).map((t) => {
      let computed_sla_status = "ON_TRACK";
      if (t.sla_paused_at) {
        computed_sla_status = "PAUSED";
      } else if (t.sla_resolution_breached || (t.sla_resolution_due && new Date(t.sla_resolution_due) < now)) {
        computed_sla_status = "BREACHED";
      } else if (t.sla_resolution_due && new Date(t.sla_resolution_due).getTime() - now.getTime() < 2 * 60 * 60 * 1000) {
        computed_sla_status = "AT_RISK";
      }
      return { ...t, computed_sla_status };
    });

    const closedCount = Number(ticketStats[0]?.breached_slas || 0) + Number(ticketStats[0]?.met_slas || 0);
    const slaComplianceRate = closedCount > 0 
      ? Math.round((Number(ticketStats[0]?.met_slas || 0) / closedCount) * 100)
      : 100;

    // Build 6-month trend series
    const monthKeys = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthKeys.push({
        ym: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
        label: d.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
      });
    }
    const reqMap = new Map((reqTrendRows || []).map((r) => [r.ym, Number(r.total || 0)]));
    const woMap = new Map((woTrendRows || []).map((r) => [r.ym, Number(r.completed || 0)]));
    const monthlyTrend = monthKeys.map((m) => ({
      label: m.label,
      requests: reqMap.get(m.ym) || 0,
      completed: woMap.get(m.ym) || 0,
    }));

    const compMap = new Map((complianceRows || []).map((r) => [String(r.status || "").toUpperCase(), Number(r.cnt || 0)]));
    const compValid = compMap.get("VALID") || 0;
    const compExpiring = compMap.get("EXPIRING_SOON") || 0;
    const compExpired = compMap.get("EXPIRED") || 0;
    const compTotal = Array.from(compMap.values()).reduce((a, b) => a + b, 0);

    const billedTotal = Number(billingStats[0]?.total_billed || 0);
    const paidTotal = Number(billingStats[0]?.total_paid || 0);
    const outstandingTotal = Number(billingStats[0]?.total_outstanding || 0);

    const totalEmployees = Number(rosterStats[0]?.total_employees || 0);
    const assignedEmployees = Math.min(totalEmployees, Number(rosterStats[0]?.assigned_employees || 0));
    const unassignedEmployees = Math.max(0, totalEmployees - assignedEmployees);

    // Combine service categories from maint_requests and fm_helpdesk_tickets
    const catMap = new Map();
    for (const r of serviceLineRows || []) {
      const k = String(r.service_line || "GENERAL");
      const cur = catMap.get(k) || { service_line: k, open_count: 0, completed_count: 0 };
      cur.open_count += Number(r.open_count || 0);
      cur.completed_count += Number(r.completed_count || 0);
      catMap.set(k, cur);
    }
    for (const r of helpdeskCategoryRows || []) {
      const k = String(r.category || "GENERAL");
      const cur = catMap.get(k) || { service_line: k, open_count: 0, completed_count: 0 };
      cur.open_count += Number(r.open_count || 0);
      cur.completed_count += Number(r.completed_count || 0);
      catMap.set(k, cur);
    }
    const mergedServiceCategories = Array.from(catMap.values())
      .sort((a, b) => (b.open_count + b.completed_count) - (a.open_count + a.completed_count))
      .slice(0, 6);

    // Combine priority counts from maint_requests and fm_helpdesk_tickets
    const priMap = new Map();
    for (const r of [...(priorityRows || []), ...(helpdeskPriorityRows || [])]) {
      const k = String(r.label || "MEDIUM").toUpperCase();
      priMap.set(k, (priMap.get(k) || 0) + Number(r.value || 0));
    }
    const mergedPriorities = Array.from(priMap.entries()).map(([label, value]) => ({ label, value }));

    const totalUtilityMeters = (utilityMeterRows || []).reduce((s, r) => s + Number(r.meter_count || 0), 0);
    const activeUtilityMeters = (utilityMeterRows || []).reduce((s, r) => s + Number(r.active_count || 0), 0);

    res.json({
      success: true,
      data: {
        portfolio: {
          properties: Number(propStats[0]?.total_properties || 0),
          buildings: Number(propStats[0]?.total_buildings || 0),
          spaces: Number(propStats[0]?.total_spaces || 0)
        },
        contracts: {
          active: Number(contractStats[0]?.active_contracts || 0),
          total_acv: Number(contractStats[0]?.total_acv || 0),
          monthly_billing: Number(contractStats[0]?.monthly_recurring_billing || 0),
          contractor_total: Number(contractorStats[0]?.total_contractor_contracts || 0),
          contractor_active: Number(contractorStats[0]?.active_contractor_contracts || 0),
          contractor_expiring: Number(contractorStats[0]?.expiring_contractor_contracts || 0),
          distinct_contractors: Number(contractorStats[0]?.distinct_contractors || 0),
        },
        billing: {
          total_billed: billedTotal,
          total_paid: paidTotal,
          total_outstanding: outstandingTotal,
          unpaid_count: Number(billingStats[0]?.unpaid_count || 0),
          collection_rate: billedTotal > 0 ? Math.round((paidTotal / billedTotal) * 100) : 100,
        },
        compliance: {
          total: compTotal,
          valid: compValid,
          expiring_soon: compExpiring,
          expired: compExpired,
          validity_rate: compTotal > 0 ? Math.round((compValid / compTotal) * 100) : 100,
        },
        helpdesk_tickets: {
          total: Number(ticketStats[0]?.total_tickets || 0),
          open: Number(ticketStats[0]?.open_tickets || 0),
          critical_open: Number(ticketStats[0]?.critical_open || 0),
          breached_count: Number(ticketStats[0]?.breached_slas || 0),
          sla_compliance_rate: slaComplianceRate
        },
        work_orders: {
          total: Number(woStats[0]?.total_work_orders || 0),
          active_in_field: Number(woStats[0]?.active_in_field || 0),
          completed: Number(woStats[0]?.completed_work_orders || 0)
        },
        assets: {
          total: Number(assetStats[0]?.total_assets || 0),
          assets_down: Number(assetStats[0]?.assets_down || 0),
          critical_assets: Number(assetStats[0]?.critical_assets || 0),
          total_equipment: Number(equipmentStats[0]?.total_equipment || 0),
          equipment_in_maintenance: Number(equipmentStats[0]?.equipment_in_maintenance || 0),
        },
        ppm: {
          overdue: Number(pmStats[0]?.overdue_pms || 0)
        },
        inspections: {
          total: Number(inspectionStats[0]?.total_inspections || 0),
          scheduled: Number(inspectionStats[0]?.scheduled_inspections || 0),
          completed: Number(inspectionStats[0]?.completed_inspections || 0),
          daily: Number(inspectionStats[0]?.daily_inspections || 0),
          avg_score_pct: Number(inspectionStats[0]?.avg_score_pct || 0),
          total_defects: Number(inspectionStats[0]?.total_defects || 0),
        },
        utilities: {
          total_meters: totalUtilityMeters,
          active_meters: activeUtilityMeters,
          total_bills: Number(utilityBillStats[0]?.total_bills || 0),
          total_consumption: Number(utilityBillStats[0]?.total_consumption || 0),
          total_spend: Number(utilityBillStats[0]?.total_utility_spend || 0),
          kwh_generated: Number(generatorStats[0]?.total_kwh_generated || 0),
          fuel_liters: Number(generatorStats[0]?.total_fuel_liters || 0),
          generator_hours: Number(generatorStats[0]?.total_hours_run || 0),
        },
        workforce_roster: {
          total_employees: totalEmployees,
          assigned_employees: assignedEmployees,
          unassigned_employees: unassignedEmployees,
          total_shifts: Number(rosterStats[0]?.total_roster_shifts || 0),
        },
        soft_services_today: {
          cleaning: Number(softStats[0]?.janitorial_logs_today || 0),
          cleaning_total: Number(softStats[0]?.janitorial_logs_total || 0),
          security_patrols: Number(softStats[0]?.patrols_today || 0),
          security_patrols_total: Number(softStats[0]?.patrols_total || 0),
          pest_treatments: Number(softStats[0]?.pest_checks_today || 0),
          pest_treatments_total: Number(softStats[0]?.pest_checks_total || 0)
        },
        urgent_tickets: urgentTickets,
        service_lines: mergedServiceCategories,
        contracts_list: [
          ...(serviceContractListRows || []),
          ...(contractorContractListRows || []),
        ],
        charts: {
          wo_status: (woStatusRows || []).map((r) => ({ label: r.label, value: Number(r.value || 0) })),
          ticket_priority: mergedPriorities,
          monthly_trend: monthlyTrend,
          activity_heatmap: (heatmapRows || []).map((r) => ({
            dow: Number(r.dow),
            slot: Number(r.slot),
            cnt: Number(r.cnt || 0),
          })),
          property_load: (propertyLoadRows || []).map((r) => ({
            property_name: r.property_name || "Property",
            open_tickets: Number(r.open_tickets || 0),
            total_tickets: Number(r.total_tickets || 0),
          })),
          compliance_status: (complianceRows || []).map((r) => ({
            label: r.status || "VALID",
            value: Number(r.cnt || 0),
          })),
          utility_meters: (utilityMeterRows || []).map((r) => ({
            label: String(r.utility_type || "OTHER").replace(/_/g, " "),
            value: Number(r.meter_count || 0),
          })),
          contracts_overview: [
            { label: "Service Contracts", value: Number(contractStats[0]?.active_contracts || 0) },
            { label: "Contractor SLAs", value: Number(contractorStats[0]?.active_contractor_contracts || 0) },
            { label: "Expiring Soon", value: Number(contractorStats[0]?.expiring_contractor_contracts || 0) },
          ].filter((x) => x.value > 0),
          inspections_overview: [
            { label: "Scheduled", value: Number(inspectionStats[0]?.scheduled_inspections || 0) },
            { label: "Completed", value: Number(inspectionStats[0]?.completed_inspections || 0) },
            { label: "Daily", value: Number(inspectionStats[0]?.daily_inspections || 0) },
          ],
          roster_assignment: [
            { label: "Assigned", value: assignedEmployees },
            { label: "Unassigned", value: unassignedEmployees },
          ],
        }
      }
    });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   10. INDUSTRY RELEVANT FACILITIES MANAGEMENT REPORT CONTROLLERS
   ========================================================================= */

/**
 * 1. FM SLA Compliance & Performance Report
 */
export async function getFMSLAComplianceReport(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { startDate, endDate, propertyId, clientId, serviceLine, priority } = req.query;

    const conditions = ["(r.company_id = ? OR r.company_id IS NULL)"];
    const params = [companyId || 1];

    if (startDate) {
      conditions.push("DATE(r.created_at) >= ?");
      params.push(startDate);
    }
    if (endDate) {
      conditions.push("DATE(r.created_at) <= ?");
      params.push(endDate);
    }
    if (propertyId) {
      conditions.push("r.property_id = ?");
      params.push(propertyId);
    }
    if (clientId) {
      conditions.push("r.client_id = ?");
      params.push(clientId);
    }
    if (serviceLine) {
      conditions.push("r.service_line = ?");
      params.push(serviceLine);
    }
    if (priority) {
      conditions.push("(r.sla_priority = ? OR r.priority = ?)");
      params.push(priority, priority);
    }

    const whereClause = conditions.join(" AND ");

    const [summaryRows] = await pool.query(`
      SELECT 
        COUNT(*) AS total_requests,
        SUM(CASE WHEN r.status IN ('COMPLETED', 'CLOSED', 'RESOLVED') THEN 1 ELSE 0 END) AS resolved_count,
        SUM(CASE WHEN r.status NOT IN ('COMPLETED', 'CLOSED', 'RESOLVED', 'CANCELLED') THEN 1 ELSE 0 END) AS open_count,
        SUM(CASE WHEN r.responded_at IS NOT NULL OR r.status NOT IN ('NEW', 'PENDING') THEN 1 ELSE 0 END) AS responded_count,
        SUM(CASE WHEN r.sla_response_breached = 1 THEN 1 ELSE 0 END) AS response_breached_count,
        SUM(CASE WHEN r.sla_resolution_breached = 1 OR (r.sla_resolution_due IS NOT NULL AND r.sla_resolution_due < NOW() AND r.status NOT IN ('COMPLETED', 'CLOSED', 'RESOLVED', 'CANCELLED')) THEN 1 ELSE 0 END) AS resolution_breached_count,
        AVG(CASE WHEN r.responded_at IS NOT NULL THEN TIMESTAMPDIFF(MINUTE, r.created_at, r.responded_at) / 60 ELSE NULL END) AS avg_response_hours,
        AVG(CASE WHEN r.resolved_at IS NOT NULL THEN TIMESTAMPDIFF(MINUTE, r.created_at, r.resolved_at) / 60 ELSE NULL END) AS avg_resolution_hours
      FROM maint_requests r
      WHERE ${whereClause}
    `, params);

    const summary = summaryRows[0] || {};
    const totalRequests = Number(summary.total_requests || 0);
    const resolvedCount = Number(summary.resolved_count || 0);
    const resolutionBreaches = Number(summary.resolution_breached_count || 0);
    const responseBreaches = Number(summary.response_breached_count || 0);
    const respondedCount = Number(summary.responded_count || 0);

    const slaCompliancePct = totalRequests > 0 
      ? Math.max(0, Math.min(100, Math.round(((totalRequests - resolutionBreaches) / totalRequests) * 100 * 10) / 10))
      : 100;
    const responseCompliancePct = respondedCount > 0
      ? Math.max(0, Math.min(100, Math.round(((respondedCount - responseBreaches) / respondedCount) * 100 * 10) / 10))
      : 100;

    const priorityBreakdown = await query(`
      SELECT 
        COALESCE(r.sla_priority, r.priority, 'MEDIUM') AS priority_level,
        COUNT(*) AS total_count,
        SUM(CASE WHEN r.status IN ('COMPLETED', 'CLOSED', 'RESOLVED') THEN 1 ELSE 0 END) AS resolved_count,
        SUM(CASE WHEN r.sla_resolution_breached = 1 OR (r.sla_resolution_due IS NOT NULL AND r.sla_resolution_due < NOW() AND r.status NOT IN ('COMPLETED', 'CLOSED', 'RESOLVED', 'CANCELLED')) THEN 1 ELSE 0 END) AS breached_count,
        AVG(CASE WHEN r.resolved_at IS NOT NULL THEN TIMESTAMPDIFF(MINUTE, r.created_at, r.resolved_at) / 60 ELSE NULL END) AS avg_resolution_hours
      FROM maint_requests r
      WHERE ${whereClause}
      GROUP BY priority_level
      ORDER BY 
        CASE priority_level
          WHEN 'EMERGENCY' THEN 1
          WHEN 'CRITICAL' THEN 2
          WHEN 'HIGH' THEN 3
          WHEN 'MEDIUM' THEN 4
          WHEN 'LOW' THEN 5
          ELSE 6
        END ASC
    `, params);

    const propertyBreakdown = await query(`
      SELECT 
        p.id AS property_id,
        COALESCE(p.property_name, 'Unassigned Property') AS property_name,
        p.property_code,
        COUNT(r.id) AS total_requests,
        SUM(CASE WHEN r.status NOT IN ('COMPLETED', 'CLOSED', 'RESOLVED', 'CANCELLED') THEN 1 ELSE 0 END) AS open_requests,
        SUM(CASE WHEN r.sla_resolution_breached = 1 OR (r.sla_resolution_due IS NOT NULL AND r.sla_resolution_due < NOW() AND r.status NOT IN ('COMPLETED', 'CLOSED', 'RESOLVED', 'CANCELLED')) THEN 1 ELSE 0 END) AS breached_requests
      FROM maint_requests r
      LEFT JOIN fm_properties p ON p.id = r.property_id
      WHERE ${whereClause}
      GROUP BY p.id, p.property_name, p.property_code
      ORDER BY total_requests DESC
      LIMIT 15
    `, params);

    const detailedTickets = await query(`
      SELECT 
        r.id,
        r.request_no,
        COALESCE(r.description, 'Maintenance Request') AS subject,
        COALESCE(r.sla_priority, r.priority, 'MEDIUM') AS priority,
        r.status,
        r.service_line,
        r.billable_type,
        r.created_at,
        r.responded_at,
        r.resolved_at,
        r.sla_response_due,
        r.sla_resolution_due,
        r.sla_response_breached,
        r.sla_resolution_breached,
        p.property_name,
        c.customer_name AS client_name,
        CASE 
          WHEN r.status IN ('COMPLETED', 'CLOSED', 'RESOLVED') THEN 
            CASE WHEN r.sla_resolution_breached = 1 THEN 'BREACHED' ELSE 'MET' END
          WHEN r.sla_resolution_due IS NOT NULL AND r.sla_resolution_due < NOW() THEN 'BREACHED'
          WHEN r.sla_resolution_due IS NOT NULL AND TIMESTAMPDIFF(MINUTE, NOW(), r.sla_resolution_due) <= 120 THEN 'AT_RISK'
          ELSE 'ON_TRACK'
        END AS computed_sla_status
      FROM maint_requests r
      LEFT JOIN fm_properties p ON p.id = r.property_id
      LEFT JOIN sal_customers c ON c.id = r.client_id
      WHERE ${whereClause}
      ORDER BY r.created_at DESC
      LIMIT 100
    `, params);

    res.json({
      success: true,
      data: {
        summary: {
          total_requests: totalRequests,
          resolved_count: resolvedCount,
          open_count: Number(summary.open_count || 0),
          sla_compliance_pct: slaCompliancePct,
          response_compliance_pct: responseCompliancePct,
          resolution_breached_count: resolutionBreaches,
          response_breached_count: responseBreaches,
          avg_response_hours: Math.round(Number(summary.avg_response_hours || 0) * 10) / 10,
          avg_resolution_hours: Math.round(Number(summary.avg_resolution_hours || 0) * 10) / 10
        },
        priority_breakdown: priorityBreakdown.map(p => ({
          ...p,
          compliance_pct: Number(p.total_count) > 0 
            ? Math.round(((Number(p.total_count) - Number(p.breached_count)) / Number(p.total_count)) * 100 * 10) / 10
            : 100,
          avg_resolution_hours: Math.round(Number(p.avg_resolution_hours || 0) * 10) / 10
        })),
        property_breakdown: propertyBreakdown.map(p => ({
          ...p,
          compliance_pct: Number(p.total_requests) > 0
            ? Math.round(((Number(p.total_requests) - Number(p.breached_requests)) / Number(p.total_requests)) * 100 * 10) / 10
            : 100
        })),
        detailed_tickets: detailedTickets
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 2. Property Maintenance Cost & Expense Allocation Report
 */
export async function getFMPropertyCostReport(req, res, next) {
  try {
    await ensureWorkOrderExpensesTable();
    const { companyId } = getScope(req);
    const { startDate, endDate, propertyId, clientId, serviceLine } = req.query;

    const conditions = ["(j.company_id = ? OR j.company_id IS NULL)"];
    const params = [companyId || 1];

    if (startDate) {
      conditions.push("DATE(j.created_at) >= ?");
      params.push(startDate);
    }
    if (endDate) {
      conditions.push("DATE(j.created_at) <= ?");
      params.push(endDate);
    }
    if (propertyId) {
      conditions.push("j.property_id = ?");
      params.push(propertyId);
    }
    if (clientId) {
      conditions.push("j.client_id = ?");
      params.push(clientId);
    }
    if (serviceLine) {
      conditions.push("j.service_line = ?");
      params.push(serviceLine);
    }

    const whereClause = conditions.join(" AND ");

    const srSubquery = `
      SELECT work_order_id,
             COALESCE(SUM(total_material_cost), 0) AS sr_material_cost,
             COALESCE(SUM(total_labor_hours), 0) AS sr_labor_hours
      FROM fm_service_reports
      GROUP BY work_order_id
    `;
    const mreqSubquery = `
      SELECT COALESCE(j_wo.id, mr.task_id) AS work_order_id,
             COALESCE(SUM(COALESCE(NULLIF(mi.qty_received, 0), mi.qty_requested, 0) * COALESCE(inv.cost_price, 0)), 0) AS req_material_cost
      FROM fm_material_requisitions mr
      JOIN fm_material_requisition_items mi ON mi.requisition_id = mr.id
      LEFT JOIN inv_items inv ON inv.id = mi.item_id
      LEFT JOIN fm_tasks ft ON ft.id = mr.task_id
      LEFT JOIN maint_job_orders j_wo ON j_wo.order_no = ft.work_order_no
      WHERE mr.task_id IS NOT NULL AND COALESCE(mr.status, '') != 'CANCELLED'
      GROUP BY COALESCE(j_wo.id, mr.task_id)
    `;
    const mutilSubquery = `
      SELECT COALESCE(j_wo.id, mu.task_id) AS work_order_id,
             COALESCE(SUM(COALESCE(ui.required_qty, 0) * COALESCE(NULLIF(ui.cost_price, 0), inv.cost_price, 0)), 0) AS util_material_cost
      FROM fm_material_utilization mu
      JOIN fm_material_utilization_items ui ON ui.utilization_id = mu.id
      LEFT JOIN inv_items inv ON inv.id = ui.item_id
      LEFT JOIN fm_tasks ft ON ft.id = mu.task_id
      LEFT JOIN maint_job_orders j_wo ON j_wo.order_no = ft.work_order_no
      WHERE mu.task_id IS NOT NULL AND COALESCE(mu.status, '') != 'CANCELLED'
      GROUP BY COALESCE(j_wo.id, mu.task_id)
    `;
    const woeSubquery = `
      SELECT work_order_id,
             COALESCE(SUM(amount), 0) AS direct_expense_cost
      FROM fm_work_order_expenses
      WHERE COALESCE(status, '') != 'CANCELLED'
      GROUP BY work_order_id
    `;

    const [summaryRows] = await pool.query(`
      SELECT 
        COUNT(*) AS total_work_orders,
        SUM(CASE WHEN j.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed_orders,
        COALESCE(SUM(COALESCE(sr.sr_labor_hours, j.actual_hours, 0)), 0) AS total_labor_hours,
        COALESCE(SUM(COALESCE(mreq.req_material_cost, 0)), 0) AS total_material_requested_cost,
        COALESCE(SUM(COALESCE(mutil.util_material_cost, 0)), 0) AS total_material_used_cost,
        COALESCE(SUM(COALESCE(sr.sr_material_cost, 0) + COALESCE(mreq.req_material_cost, 0) + COALESCE(mutil.util_material_cost, 0)), 0) AS total_material_cost,
        COALESCE(SUM(COALESCE(woe.direct_expense_cost, 0)), 0) AS total_direct_expense_cost,
        COALESCE(SUM(COALESCE(sr.sr_labor_hours, j.actual_hours, 0) * 25.00), 0) AS total_labor_cost,
        COALESCE(SUM(
          COALESCE(sr.sr_material_cost, 0) +
          COALESCE(mreq.req_material_cost, 0) +
          COALESCE(mutil.util_material_cost, 0) +
          COALESCE(woe.direct_expense_cost, 0) +
          (COALESCE(sr.sr_labor_hours, j.actual_hours, 0) * 25.00)
        ), 0) AS total_cost
      FROM maint_job_orders j
      LEFT JOIN (${srSubquery}) sr ON sr.work_order_id = j.id
      LEFT JOIN (${mreqSubquery}) mreq ON mreq.work_order_id = j.id
      LEFT JOIN (${mutilSubquery}) mutil ON mutil.work_order_id = j.id
      LEFT JOIN (${woeSubquery}) woe ON woe.work_order_id = j.id
      WHERE ${whereClause}
    `, params);

    const summary = summaryRows[0] || {};
    const totalCost = Number(summary.total_cost || 0);

    const [areaRows] = await pool.query(
      `SELECT COALESCE(SUM(total_area_sqm), 0) AS total_area FROM fm_properties WHERE company_id = ? AND status = 'ACTIVE'`,
      [companyId]
    );
    const totalArea = Number(areaRows[0]?.total_area || 0);
    const costPerSqm = totalArea > 0 ? Math.round((totalCost / totalArea) * 100) / 100 : 0;

    const serviceLineCosts = await query(`
      SELECT 
        COALESCE(j.service_line, 'GENERAL_MAINTENANCE') AS service_line,
        COUNT(j.id) AS job_count,
        COALESCE(SUM(COALESCE(sr.sr_labor_hours, j.actual_hours, 0)), 0) AS labor_hours,
        COALESCE(SUM(COALESCE(sr.sr_material_cost, 0) + COALESCE(mreq.req_material_cost, 0) + COALESCE(mutil.util_material_cost, 0)), 0) AS material_cost,
        COALESCE(SUM(COALESCE(woe.direct_expense_cost, 0)), 0) AS direct_expense_cost,
        COALESCE(SUM(
          COALESCE(sr.sr_material_cost, 0) +
          COALESCE(mreq.req_material_cost, 0) +
          COALESCE(mutil.util_material_cost, 0) +
          COALESCE(woe.direct_expense_cost, 0) +
          (COALESCE(sr.sr_labor_hours, j.actual_hours, 0) * 25.00)
        ), 0) AS line_total_cost
      FROM maint_job_orders j
      LEFT JOIN (${srSubquery}) sr ON sr.work_order_id = j.id
      LEFT JOIN (${mreqSubquery}) mreq ON mreq.work_order_id = j.id
      LEFT JOIN (${mutilSubquery}) mutil ON mutil.work_order_id = j.id
      LEFT JOIN (${woeSubquery}) woe ON woe.work_order_id = j.id
      WHERE ${whereClause}
      GROUP BY service_line
      ORDER BY line_total_cost DESC
    `, params);

    const propertyCosts = await query(`
      SELECT 
        p.id AS property_id,
        COALESCE(p.property_name, 'Unassigned Property') AS property_name,
        p.property_type,
        p.city,
        p.total_area_sqm,
        COUNT(j.id) AS job_count,
        COALESCE(SUM(COALESCE(sr.sr_labor_hours, j.actual_hours, 0)), 0) AS labor_hours,
        COALESCE(SUM(COALESCE(sr.sr_material_cost, 0) + COALESCE(mreq.req_material_cost, 0) + COALESCE(mutil.util_material_cost, 0)), 0) AS material_cost,
        COALESCE(SUM(COALESCE(woe.direct_expense_cost, 0)), 0) AS direct_expense_cost,
        COALESCE(SUM(
          COALESCE(sr.sr_material_cost, 0) +
          COALESCE(mreq.req_material_cost, 0) +
          COALESCE(mutil.util_material_cost, 0) +
          COALESCE(woe.direct_expense_cost, 0) +
          (COALESCE(sr.sr_labor_hours, j.actual_hours, 0) * 25.00)
        ), 0) AS property_total_cost
      FROM maint_job_orders j
      LEFT JOIN fm_properties p ON p.id = j.property_id
      LEFT JOIN (${srSubquery}) sr ON sr.work_order_id = j.id
      LEFT JOIN (${mreqSubquery}) mreq ON mreq.work_order_id = j.id
      LEFT JOIN (${mutilSubquery}) mutil ON mutil.work_order_id = j.id
      LEFT JOIN (${woeSubquery}) woe ON woe.work_order_id = j.id
      WHERE ${whereClause}
      GROUP BY p.id, p.property_name, p.property_type, p.city, p.total_area_sqm
      ORDER BY property_total_cost DESC
    `, params);

    const costRecords = await query(`
      SELECT 
        j.id,
        j.order_no AS job_order_no,
        COALESCE(j.instructions, 'Maintenance Job') AS subject,
        j.service_line,
        j.status,
        COALESCE(sr.sr_labor_hours, j.actual_hours, 0) AS actual_hours,
        COALESCE(mreq.req_material_cost, 0) AS material_requested_cost,
        COALESCE(mutil.util_material_cost, 0) AS material_used_cost,
        COALESCE(sr.sr_material_cost, 0) + COALESCE(mreq.req_material_cost, 0) + COALESCE(mutil.util_material_cost, 0) AS material_cost,
        COALESCE(woe.direct_expense_cost, 0) AS direct_expense_cost,
        COALESCE(sr.sr_material_cost, 0) + COALESCE(mreq.req_material_cost, 0) + COALESCE(mutil.util_material_cost, 0) + COALESCE(woe.direct_expense_cost, 0) + (COALESCE(sr.sr_labor_hours, j.actual_hours, 0) * 25.00) AS total_cost,
        p.property_name,
        c.customer_name AS client_name,
        j.created_at
      FROM maint_job_orders j
      LEFT JOIN fm_properties p ON p.id = j.property_id
      LEFT JOIN sal_customers c ON c.id = j.client_id
      LEFT JOIN (${srSubquery}) sr ON sr.work_order_id = j.id
      LEFT JOIN (${mreqSubquery}) mreq ON mreq.work_order_id = j.id
      LEFT JOIN (${mutilSubquery}) mutil ON mutil.work_order_id = j.id
      LEFT JOIN (${woeSubquery}) woe ON woe.work_order_id = j.id
      WHERE ${whereClause}
      ORDER BY j.created_at DESC
      LIMIT 100
    `, params);

    res.json({
      success: true,
      data: {
        summary: {
          total_work_orders: Number(summary.total_work_orders || 0),
          completed_orders: Number(summary.completed_orders || 0),
          total_labor_hours: Math.round(Number(summary.total_labor_hours || 0) * 10) / 10,
          total_labor_cost: Math.round(Number(summary.total_labor_cost || 0) * 100) / 100,
          total_material_requested_cost: Math.round(Number(summary.total_material_requested_cost || 0) * 100) / 100,
          total_material_used_cost: Math.round(Number(summary.total_material_used_cost || 0) * 100) / 100,
          total_material_cost: Math.round(Number(summary.total_material_cost || 0) * 100) / 100,
          total_direct_expense_cost: Math.round(Number(summary.total_direct_expense_cost || 0) * 100) / 100,
          total_cost: Math.round(totalCost * 100) / 100,
          total_managed_sqm: totalArea,
          cost_per_sqm: costPerSqm
        },
        service_lines: serviceLineCosts.map(s => ({
          ...s,
          labor_hours: Math.round(Number(s.labor_hours) * 10) / 10,
          material_cost: Math.round(Number(s.material_cost) * 100) / 100,
          line_total_cost: Math.round(Number(s.line_total_cost) * 100) / 100,
          cost_share_pct: totalCost > 0 ? Math.round((Number(s.line_total_cost) / totalCost) * 100 * 10) / 10 : 0
        })),
        property_costs: propertyCosts.map(p => {
          const pCost = Number(p.property_total_cost || 0);
          const pArea = Number(p.total_area_sqm || 0);
          return {
            ...p,
            labor_hours: Math.round(Number(p.labor_hours) * 10) / 10,
            material_cost: Math.round(Number(p.material_cost) * 100) / 100,
            property_total_cost: Math.round(pCost * 100) / 100,
            cost_per_sqm: pArea > 0 ? Math.round((pCost / pArea) * 100) / 100 : 0
          };
        }),
        cost_records: costRecords
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 3. FM Service Contracts & Recurring Revenue Report
 */
export async function getFMContractProfitabilityReport(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { clientId, propertyId, status } = req.query;

    const conditions = ["c.company_id = ?"];
    const params = [companyId];

    if (clientId) {
      conditions.push("c.client_id = ?");
      params.push(clientId);
    }
    if (status) {
      conditions.push("c.contract_status = ?");
      params.push(status);
    }

    const whereClause = conditions.join(" AND ");

    const contracts = await query(`
      SELECT 
        c.*,
        cust.customer_name AS client_name,
        cust.customer_code AS client_code,
        DATEDIFF(c.end_date, CURDATE()) AS days_to_expiry,
        (
          SELECT COUNT(DISTINCT cp.property_id) 
          FROM fm_contract_properties cp 
          WHERE cp.contract_id = c.id
        ) AS properties_covered_count,
        (
          SELECT COUNT(*) 
          FROM maint_job_orders j 
          WHERE j.contract_id = c.id
        ) AS job_orders_count,
        (
          SELECT COALESCE(SUM(sr.total_material_cost + (COALESCE(j.actual_hours, 1) * 25.00)), SUM(COALESCE(j.actual_hours, 1) * 25.00), 0)
          FROM maint_job_orders j
          LEFT JOIN fm_service_reports sr ON sr.work_order_id = j.id
          WHERE j.contract_id = c.id
        ) AS total_operational_cost
      FROM fm_service_contracts c
      LEFT JOIN sal_customers cust ON cust.id = c.client_id
      WHERE ${whereClause}
      ORDER BY c.end_date ASC
    `, params);

    let totalContractValue = 0;
    let totalMonthlyRevenue = 0;
    let totalOperationalCost = 0;
    let expiringWithin30 = 0;
    let expiringWithin60 = 0;
    let expiringWithin90 = 0;

    const formattedContracts = contracts.map(c => {
      const val = Number(c.contract_value || 0);
      const billAmt = Number(c.billing_amount || 0);
      const opCost = Number(c.total_operational_cost || 0);
      const days = Number(c.days_to_expiry || 0);

      totalContractValue += val;
      if (c.billing_frequency === 'MONTHLY') totalMonthlyRevenue += billAmt;
      else if (c.billing_frequency === 'QUARTERLY') totalMonthlyRevenue += (billAmt / 3);
      else if (c.billing_frequency === 'ANNUALLY') totalMonthlyRevenue += (billAmt / 12);
      else totalMonthlyRevenue += billAmt;

      totalOperationalCost += opCost;

      if (days >= 0 && days <= 30) expiringWithin30++;
      if (days >= 0 && days <= 60) expiringWithin60++;
      if (days >= 0 && days <= 90) expiringWithin90++;

      const grossProfit = val > 0 ? (val - opCost) : (billAmt - opCost);
      const grossMarginPct = val > 0 ? Math.round((grossProfit / val) * 100 * 10) / 10 : 0;

      let renewalStatus = "ACTIVE";
      if (days < 0) renewalStatus = "EXPIRED";
      else if (days <= 30) renewalStatus = "EXPIRING_30_DAYS";
      else if (days <= 60) renewalStatus = "EXPIRING_60_DAYS";
      else if (days <= 90) renewalStatus = "EXPIRING_90_DAYS";

      return {
        ...c,
        contract_value: val,
        billing_amount: billAmt,
        total_operational_cost: Math.round(opCost * 100) / 100,
        gross_profit: Math.round(grossProfit * 100) / 100,
        gross_margin_pct: grossMarginPct,
        renewal_status: renewalStatus
      };
    });

    const totalGrossProfit = totalContractValue - totalOperationalCost;
    const overallGrossMarginPct = totalContractValue > 0
      ? Math.round((totalGrossProfit / totalContractValue) * 100 * 10) / 10
      : 0;

    res.json({
      success: true,
      data: {
        summary: {
          total_contracts: contracts.length,
          total_contract_value: Math.round(totalContractValue * 100) / 100,
          monthly_recurring_revenue: Math.round(totalMonthlyRevenue * 100) / 100,
          annualized_run_rate: Math.round(totalMonthlyRevenue * 12 * 100) / 100,
          total_operational_cost: Math.round(totalOperationalCost * 100) / 100,
          total_gross_profit: Math.round(totalGrossProfit * 100) / 100,
          overall_gross_margin_pct: overallGrossMarginPct,
          expiring_30_days: expiringWithin30,
          expiring_60_days: expiringWithin60,
          expiring_90_days: expiringWithin90
        },
        contracts: formattedContracts
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 4. Soft Facilities Services & Audit Compliance Report
 */
export async function getFMSoftServicesComplianceReport(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { startDate, endDate, propertyId } = req.query;

    const baseParams = [companyId];
    let propFilter = "";

    if (propertyId) {
      propFilter = " AND property_id = ?";
      baseParams.push(propertyId);
    }

    const [janSummary] = await pool.query(`
      SELECT 
        COUNT(*) AS total_audits,
        AVG(supervisor_rating) AS avg_rating,
        SUM(CASE WHEN restrooms_sanitized = 1 THEN 1 ELSE 0 END) AS restrooms_sanitized_count,
        SUM(CASE WHEN floors_mopped = 1 THEN 1 ELSE 0 END) AS floors_mopped_count,
        SUM(CASE WHEN trash_emptied = 1 THEN 1 ELSE 0 END) AS trash_emptied_count,
        SUM(CASE WHEN soap_paper_restocked = 1 THEN 1 ELSE 0 END) AS supplies_restocked_count
      FROM fm_janitorial_logs
      WHERE company_id = ? ${propFilter}
    `, baseParams);

    const janAudits = Number(janSummary[0]?.total_audits || 0);

    const [secSummary] = await pool.query(`
      SELECT 
        COUNT(*) AS total_checkpoints,
        SUM(CASE WHEN checkpoint_status = 'SECURE' THEN 1 ELSE 0 END) AS secure_count,
        SUM(CASE WHEN checkpoint_status != 'SECURE' THEN 1 ELSE 0 END) AS anomaly_count,
        SUM(CASE WHEN checkpoint_status = 'DOOR_UNLOCKED' THEN 1 ELSE 0 END) AS doors_unlocked,
        SUM(CASE WHEN checkpoint_status = 'BREACH_ATTEMPT' THEN 1 ELSE 0 END) AS breach_attempts,
        SUM(CASE WHEN checkpoint_status = 'LIGHT_DEFECTIVE' THEN 1 ELSE 0 END) AS lights_defective
      FROM fm_security_patrol_logs
      WHERE company_id = ? ${propFilter}
    `, baseParams);

    const [pestSummary] = await pool.query(`
      SELECT 
        COUNT(*) AS total_treatments,
        COALESCE(SUM(bait_stations_checked), 0) AS total_bait_stations,
        COALESCE(SUM(bait_stations_activity_detected), 0) AS bait_stations_with_activity,
        SUM(CASE WHEN risk_level IN ('HIGH', 'INFESTATION') THEN 1 ELSE 0 END) AS high_risk_incidents
      FROM fm_pest_control_logs
      WHERE company_id = ? ${propFilter}
    `, baseParams);

    const [wasteSummary] = await pool.query(`
      SELECT 
        COUNT(*) AS total_manifests,
        COALESCE(SUM(CASE WHEN waste_type = 'GENERAL_REFUSE' THEN quantity_kg_or_bins ELSE 0 END), 0) AS general_waste_bins,
        COALESCE(SUM(CASE WHEN waste_type = 'RECYCLABLE_PAPER_PLASTIC' THEN quantity_kg_or_bins ELSE 0 END), 0) AS recyclable_bins,
        COALESCE(SUM(CASE WHEN waste_type = 'HAZARDOUS_CHEMICAL' THEN quantity_kg_or_bins ELSE 0 END), 0) AS hazardous_bins,
        COALESCE(SUM(CASE WHEN waste_type = 'ELECTRONIC_EWASTE' THEN quantity_kg_or_bins ELSE 0 END), 0) AS ewaste_bins
      FROM fm_waste_disposal_logs
      WHERE company_id = ? ${propFilter}
    `, baseParams);

    const propertySummary = await query(`
      SELECT 
        p.id AS property_id,
        p.property_name,
        p.property_code,
        (SELECT COUNT(*) FROM fm_janitorial_logs WHERE property_id = p.id) AS janitorial_count,
        (SELECT AVG(supervisor_rating) FROM fm_janitorial_logs WHERE property_id = p.id) AS avg_janitorial_rating,
        (SELECT COUNT(*) FROM fm_security_patrol_logs WHERE property_id = p.id) AS patrol_count,
        (SELECT SUM(CASE WHEN checkpoint_status != 'SECURE' THEN 1 ELSE 0 END) FROM fm_security_patrol_logs WHERE property_id = p.id) AS security_anomalies,
        (SELECT COUNT(*) FROM fm_pest_control_logs WHERE property_id = p.id) AS pest_treatments,
        (SELECT COUNT(*) FROM fm_waste_disposal_logs WHERE property_id = p.id) AS waste_manifests
      FROM fm_properties p
      WHERE p.company_id = ?
      ORDER BY p.property_name ASC
    `, [companyId]);

    res.json({
      success: true,
      data: {
        janitorial: {
          total_audits: janAudits,
          avg_rating: Math.round(Number(janSummary[0]?.avg_rating || 5) * 10) / 10,
          restroom_sanitization_rate: janAudits > 0 ? Math.round((Number(janSummary[0]?.restrooms_sanitized_count || 0) / janAudits) * 100) : 100,
          floor_mopping_rate: janAudits > 0 ? Math.round((Number(janSummary[0]?.floors_mopped_count || 0) / janAudits) * 100) : 100,
          trash_emptied_rate: janAudits > 0 ? Math.round((Number(janSummary[0]?.trash_emptied_count || 0) / janAudits) * 100) : 100,
          supplies_restocked_rate: janAudits > 0 ? Math.round((Number(janSummary[0]?.supplies_restocked_count || 0) / janAudits) * 100) : 100
        },
        security: {
          total_checkpoints: Number(secSummary[0]?.total_checkpoints || 0),
          secure_count: Number(secSummary[0]?.secure_count || 0),
          anomaly_count: Number(secSummary[0]?.anomaly_count || 0),
          anomaly_rate_pct: Number(secSummary[0]?.total_checkpoints) > 0 
            ? Math.round((Number(secSummary[0]?.anomaly_count) / Number(secSummary[0]?.total_checkpoints)) * 100 * 10) / 10
            : 0,
          doors_unlocked: Number(secSummary[0]?.doors_unlocked || 0),
          breach_attempts: Number(secSummary[0]?.breach_attempts || 0),
          lights_defective: Number(secSummary[0]?.lights_defective || 0)
        },
        pest_control: {
          total_treatments: Number(pestSummary[0]?.total_treatments || 0),
          total_bait_stations: Number(pestSummary[0]?.total_bait_stations || 0),
          activity_detected_count: Number(pestSummary[0]?.bait_stations_with_activity || 0),
          activity_rate_pct: Number(pestSummary[0]?.total_bait_stations) > 0
            ? Math.round((Number(pestSummary[0]?.bait_stations_with_activity) / Number(pestSummary[0]?.total_bait_stations)) * 100 * 10) / 10
            : 0,
          high_risk_incidents: Number(pestSummary[0]?.high_risk_incidents || 0)
        },
        waste: {
          total_manifests: Number(wasteSummary[0]?.total_manifests || 0),
          general_waste_bins: Number(wasteSummary[0]?.general_waste_bins || 0),
          recyclable_bins: Number(wasteSummary[0]?.recyclable_bins || 0),
          hazardous_bins: Number(wasteSummary[0]?.hazardous_bins || 0),
          ewaste_bins: Number(wasteSummary[0]?.ewaste_bins || 0)
        },
        properties: propertySummary
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * 5. Asset PPM Adherence & Inspection Checklists Report
 */
export async function getFMChecklistInspectionsReport(req, res, next) {
  try {
    const { companyId } = getScope(req);
    const { templateId, propertyId } = req.query;

    const conditions = ["1=1"];
    const params = [];

    if (templateId) {
      conditions.push("woc.template_id = ?");
      params.push(templateId);
    }
    if (propertyId) {
      conditions.push("j.property_id = ?");
      params.push(propertyId);
    }

    const whereClause = conditions.join(" AND ");

    const [summaryRows] = await pool.query(`
      SELECT 
        COUNT(woc.id) AS total_executions,
        SUM(CASE WHEN woc.overall_result = 'PASS' THEN 1 ELSE 0 END) AS passed_count,
        SUM(CASE WHEN woc.overall_result = 'FAIL' THEN 1 ELSE 0 END) AS failed_count,
        SUM(CASE WHEN woc.overall_result = 'CONDITIONAL_PASS' THEN 1 ELSE 0 END) AS conditional_count,
        (
          SELECT COUNT(*) 
          FROM fm_work_order_checklist_values val 
          WHERE val.is_out_of_range = 1 OR val.status_result = 'FAIL'
        ) AS total_out_of_range_items
      FROM fm_work_order_checklists woc
      LEFT JOIN maint_job_orders j ON j.id = woc.work_order_id
      WHERE (j.company_id = ? OR j.company_id IS NULL) AND ${whereClause}
    `, [companyId, ...params]);

    const summary = summaryRows[0] || {};
    const totalExecs = Number(summary.total_executions || 0);
    const passedCount = Number(summary.passed_count || 0);
    const passRatePct = totalExecs > 0 ? Math.round((passedCount / totalExecs) * 100 * 10) / 10 : 100;

    const templateBreakdown = await query(`
      SELECT 
        t.id AS template_id,
        t.template_code,
        t.template_name,
        t.service_line,
        COUNT(woc.id) AS times_executed,
        SUM(CASE WHEN woc.overall_result = 'PASS' THEN 1 ELSE 0 END) AS passed_count,
        SUM(CASE WHEN woc.overall_result = 'FAIL' THEN 1 ELSE 0 END) AS failed_count
      FROM fm_checklist_templates t
      LEFT JOIN fm_work_order_checklists woc ON woc.template_id = t.id
      WHERE t.company_id = ?
      GROUP BY t.id, t.template_code, t.template_name, t.service_line
      ORDER BY times_executed DESC
    `, [companyId]);

    const executionLogs = await query(`
      SELECT 
        woc.id,
        woc.work_order_id,
        woc.template_name,
        woc.overall_result,
        woc.overall_notes,
        woc.completed_at,
        j.order_no AS job_order_no,
        p.property_name,
        COALESCE(u.full_name, u.username, 'Technician') AS completed_by_name
      FROM fm_work_order_checklists woc
      LEFT JOIN maint_job_orders j ON j.id = woc.work_order_id
      LEFT JOIN fm_properties p ON p.id = j.property_id
      LEFT JOIN adm_users u ON u.id = woc.completed_by
      WHERE (j.company_id = ? OR j.company_id IS NULL) AND ${whereClause}
      ORDER BY woc.completed_at DESC
      LIMIT 100
    `, [companyId || 1, ...params]);

    res.json({
      success: true,
      data: {
        summary: {
          total_executions: totalExecs,
          passed_count: passedCount,
          failed_count: Number(summary.failed_count || 0),
          conditional_count: Number(summary.conditional_count || 0),
          pass_rate_pct: passRatePct,
          out_of_range_items: Number(summary.total_out_of_range_items || 0)
        },
        templates: templateBreakdown.map(t => ({
          ...t,
          pass_rate: Number(t.times_executed) > 0 
            ? Math.round((Number(t.passed_count) / Number(t.times_executed)) * 100 * 10) / 10 
            : 0
        })),
        execution_logs: executionLogs
      }
    });
  } catch (err) {
    next(err);
  }
}

let workOrderExpensesTableReady = false;
async function ensureWorkOrderExpensesTable() {
  if (workOrderExpensesTableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS fm_work_order_expenses (
      id INT AUTO_INCREMENT PRIMARY KEY,
      company_id INT NOT NULL,
      work_order_id INT NOT NULL,
      property_id INT NULL,
      expense_no VARCHAR(50) NULL,
      expense_date DATE NOT NULL,
      category VARCHAR(100) NOT NULL DEFAULT 'GENERAL',
      description VARCHAR(255) NOT NULL,
      amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
      currency VARCHAR(10) DEFAULT 'GHS',
      supplier_id INT NULL,
      supplier_name VARCHAR(150) NULL,
      payment_method VARCHAR(50) DEFAULT 'Cash',
      payment_account_id INT NULL,
      cost_center_id INT NULL,
      reference_no VARCHAR(100) NULL,
      status ENUM('PENDING', 'APPROVED', 'POSTED', 'CANCELLED') DEFAULT 'PENDING',
      created_by INT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_fm_woe_comp (company_id),
      INDEX idx_fm_woe_wo (work_order_id),
      INDEX idx_fm_woe_prop (property_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
  workOrderExpensesTableReady = true;
}

export async function listWorkOrderExpenses(req, res, next) {
  try {
    await ensureWorkOrderExpensesTable();
    const { companyId } = getScope(req);
    const { work_order_id, property_id, status, search } = req.query;

    const conditions = ["e.company_id = ?"];
    const params = [companyId || 1];

    if (work_order_id) {
      conditions.push("e.work_order_id = ?");
      params.push(work_order_id);
    }
    if (property_id) {
      conditions.push("COALESCE(e.property_id, j.property_id) = ?");
      params.push(property_id);
    }
    if (status) {
      conditions.push("e.status = ?");
      params.push(status);
    }
    if (search && search.trim()) {
      conditions.push("(e.expense_no LIKE ? OR e.description LIKE ? OR e.supplier_name LIKE ? OR j.order_no LIKE ?)");
      const q = `%${search.trim()}%`;
      params.push(q, q, q, q);
    }

    const rows = await query(
      `SELECT e.*,
              j.order_no AS work_order_no,
              j.instructions AS work_order_title,
              j.service_line,
              p.property_name
       FROM fm_work_order_expenses e
       LEFT JOIN maint_job_orders j ON j.id = e.work_order_id
       LEFT JOIN fm_properties p ON p.id = COALESCE(e.property_id, j.property_id)
       WHERE ${conditions.join(" AND ")}
       ORDER BY e.expense_date DESC, e.id DESC`,
      params
    );

    res.json({ success: true, items: rows, data: rows });
  } catch (err) {
    next(err);
  }
}

export async function createWorkOrderExpense(req, res, next) {
  try {
    await ensureWorkOrderExpensesTable();
    const { companyId, userId } = getScope(req);
    const {
      work_order_id,
      property_id,
      expense_date,
      category,
      description,
      amount,
      currency,
      supplier_id,
      supplier_name,
      payment_method,
      payment_account_id,
      cost_center_id,
      reference_no,
      status,
    } = req.body;

    if (!work_order_id || !description || !amount) {
      return res.status(400).json({ success: false, message: "work_order_id, description, and amount are required" });
    }

    let resolvedPropertyId = property_id || null;
    if (!resolvedPropertyId) {
      const [woRows] = await pool.query("SELECT property_id FROM maint_job_orders WHERE id = ?", [work_order_id]);
      resolvedPropertyId = woRows[0]?.property_id || null;
    }

    const [cntRows] = await pool.query(
      "SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM fm_work_order_expenses"
    );
    const expenseNo = `WOE-${String(cntRows[0]?.next_id || 1).padStart(6, "0")}`;

    const [result] = await pool.query(
      `INSERT INTO fm_work_order_expenses
       (company_id, work_order_id, property_id, expense_no, expense_date, category, description, amount, currency,
        supplier_id, supplier_name, payment_method, payment_account_id, cost_center_id, reference_no, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId || 1,
        work_order_id,
        resolvedPropertyId,
        expenseNo,
        expense_date || new Date().toISOString().slice(0, 10),
        category || "GENERAL",
        description,
        toNum(amount, 0),
        currency || "GHS",
        supplier_id || null,
        supplier_name || null,
        payment_method || "Cash",
        payment_account_id || null,
        cost_center_id || null,
        reference_no || null,
        status || "PENDING",
        userId || null,
      ]
    );

    res.status(201).json({ success: true, id: result.insertId, expense_no: expenseNo, message: "Work order expense recorded" });
  } catch (err) {
    next(err);
  }
}

export async function updateWorkOrderExpense(req, res, next) {
  try {
    await ensureWorkOrderExpensesTable();
    const { id } = req.params;
    const { companyId } = getScope(req);
    const [existing] = await pool.query(
      `SELECT status FROM fm_work_order_expenses WHERE id = ? AND company_id = ?`,
      [id, companyId || 1]
    );
    if (!existing.length) {
      return res.status(404).json({ success: false, message: "Work order expense not found" });
    }
    if (["APPROVED", "POSTED", "CANCELLED"].includes(existing[0].status)) {
      return res.status(400).json({ success: false, message: "Approved, posted, or cancelled expenses cannot be edited" });
    }
    const {
      work_order_id,
      property_id,
      expense_date,
      category,
      description,
      amount,
      currency,
      supplier_id,
      supplier_name,
      payment_method,
      payment_account_id,
      cost_center_id,
      reference_no,
      status,
    } = req.body;

    await pool.query(
      `UPDATE fm_work_order_expenses
       SET work_order_id = ?, property_id = ?, expense_date = ?, category = ?, description = ?,
           amount = ?, currency = ?, supplier_id = ?, supplier_name = ?, payment_method = ?,
           payment_account_id = ?, cost_center_id = ?, reference_no = ?, status = ?
       WHERE id = ? AND company_id = ?`,
      [
        work_order_id,
        property_id || null,
        expense_date || new Date().toISOString().slice(0, 10),
        category || "GENERAL",
        description,
        toNum(amount, 0),
        currency || "GHS",
        supplier_id || null,
        supplier_name || null,
        payment_method || "Cash",
        payment_account_id || null,
        cost_center_id || null,
        reference_no || null,
        status || "PENDING",
        id,
        companyId || 1,
      ]
    );

    res.json({ success: true, message: "Work order expense updated" });
  } catch (err) {
    next(err);
  }
}

export async function approveWorkOrderExpense(req, res, next) {
  try {
    await ensureWorkOrderExpensesTable();
    const { id } = req.params;
    const { companyId } = getScope(req);
    await pool.query(
      `UPDATE fm_work_order_expenses SET status = 'APPROVED' WHERE id = ? AND company_id = ?`,
      [id, companyId || 1]
    );
    res.json({ success: true, message: "Work order expense approved" });
  } catch (err) {
    next(err);
  }
}

export async function cancelWorkOrderExpense(req, res, next) {
  try {
    await ensureWorkOrderExpensesTable();
    const { id } = req.params;
    const { companyId, userId } = getScope(req);

    // Enforce exceptional permission MAINTENANCE.WORK_ORDER_EXPENSE.CANCEL
    let allowed = false;
    try {
      const [rows] = await pool.query(
        `SELECT effect FROM adm_exceptional_permissions
         WHERE user_id = ? AND permission_code = 'MAINTENANCE.WORK_ORDER_EXPENSE.CANCEL'
           AND is_active = 1
           AND (effective_from IS NULL OR effective_from <= CURDATE())
           AND (effective_to IS NULL OR effective_to >= CURDATE())`,
        [userId]
      );
      const hasDeny = rows.some((r) => String(r.effect || "").toUpperCase() === "DENY");
      const hasAllow = rows.some((r) => String(r.effect || "").toUpperCase() === "ALLOW");
      allowed = !hasDeny && hasAllow;
    } catch {
      allowed = false;
    }

    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: "Exceptional permission MAINTENANCE.WORK_ORDER_EXPENSE.CANCEL is required to cancel approved or posted vouchers",
      });
    }

    await pool.query(
      `UPDATE fm_work_order_expenses SET status = 'CANCELLED' WHERE id = ? AND company_id = ?`,
      [id, companyId || 1]
    );
    res.json({ success: true, message: "Work order expense cancelled" });
  } catch (err) {
    next(err);
  }
}

export async function deleteWorkOrderExpense(req, res, next) {
  try {
    await ensureWorkOrderExpensesTable();
    const { id } = req.params;
    const { companyId } = getScope(req);
    const [existing] = await pool.query(
      `SELECT status FROM fm_work_order_expenses WHERE id = ? AND company_id = ?`,
      [id, companyId || 1]
    );
    if (!existing.length) {
      return res.status(404).json({ success: false, message: "Work order expense not found" });
    }
    if (["APPROVED", "POSTED", "CANCELLED"].includes(existing[0].status)) {
      return res.status(400).json({ success: false, message: "Approved, posted, or cancelled expenses cannot be deleted" });
    }
    await pool.query(`DELETE FROM fm_work_order_expenses WHERE id = ? AND company_id = ?`, [id, companyId || 1]);
    res.json({ success: true, message: "Work order expense deleted" });
  } catch (err) {
    next(err);
  }
}

