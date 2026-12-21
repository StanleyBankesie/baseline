import jwt from "jsonwebtoken";
import { query } from "../db/pool.js";
import { httpError } from "../utils/httpError.js";
import { ensurePropertyManagementTables } from "../utils/propertyManagementTables.js";

const JWT_SECRET = process.env.JWT_SECRET || "omnisuite_default_jwt_secret_key_change_in_prod";

export async function requireOwnerPortalAuth(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    } else if (req.cookies && req.cookies.owner_portal_token) {
      token = req.cookies.owner_portal_token;
    }

    if (!token) {
      throw httpError(401, "UNAUTHORIZED", "Authentication required for Owner Portal");
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch {
      throw httpError(401, "INVALID_TOKEN", "Session expired or invalid. Please log in again.");
    }

    if (decoded.scope !== "owner_portal") {
      throw httpError(403, "FORBIDDEN", "Invalid token scope for owner portal");
    }

    const ownerId = Number(decoded.ownerId || decoded.id);
    if (!ownerId) {
      throw httpError(401, "INVALID_TOKEN", "Invalid token payload");
    }

    const [owner] = await query(
      `SELECT id, company_id, owner_code, owner_type, owner_name, email, phone, address,
              bank_name, bank_account_no, portal_enabled, portal_password_setup, portal_locked, status
       FROM pm_property_owners
       WHERE id = ? LIMIT 1`,
      [ownerId]
    );

    if (!owner) {
      throw httpError(403, "OWNER_NOT_FOUND", "Owner account not found.");
    }
    if (owner.status !== "ACTIVE" || !owner.portal_enabled) {
      throw httpError(403, "PORTAL_DISABLED", "Owner portal access is disabled for this account.");
    }
    if (owner.portal_locked) {
      throw httpError(403, "ACCOUNT_LOCKED", "Your owner portal access has been locked.");
    }

    req.ownerUser = {
      ownerId: owner.id,
      companyId: owner.company_id || 1,
      ownerName: owner.owner_name,
      email: owner.email,
      owner,
    };
    next();
  } catch (err) {
    next(err);
  }
}
