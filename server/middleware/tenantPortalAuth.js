import jwt from "jsonwebtoken";
import { query } from "../db/pool.js";
import { httpError } from "../utils/httpError.js";

const JWT_SECRET = process.env.JWT_SECRET || "omnisuite_default_jwt_secret_key_change_in_prod";

export async function requireTenantPortalAuth(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    } else if (req.cookies && req.cookies.tenant_portal_token) {
      token = req.cookies.tenant_portal_token;
    }

    if (!token) {
      throw httpError(401, "UNAUTHORIZED", "Authentication required for Tenant Portal");
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      throw httpError(401, "INVALID_TOKEN", "Session expired or invalid. Please log in again.");
    }

    if (decoded.scope !== "tenant_portal") {
      throw httpError(403, "FORBIDDEN", "Invalid token scope for tenant portal");
    }

    const customerId = Number(decoded.customerId || decoded.id);
    if (!customerId) {
      throw httpError(401, "INVALID_TOKEN", "Invalid token payload");
    }

    const [customer] = await query(
      `SELECT c.id, c.customer_name, c.customer_code, c.email, c.phone, c.mobile, c.company_id, c.is_active
         FROM sal_customers c
        WHERE c.id = ? LIMIT 1`,
      [customerId]
    );

    if (!customer) {
      throw httpError(403, "CUSTOMER_NOT_FOUND", "Customer account not found.");
    }

    if (customer.is_active === 0) {
      throw httpError(403, "ACCOUNT_INACTIVE", "This customer account is inactive.");
    }

    const [authRec] = await query(
      `SELECT password_setup, is_locked FROM fm_tenant_portal_auth WHERE customer_id = ? LIMIT 1`,
      [customerId]
    ).catch(() => []);

    if (authRec && authRec.is_locked) {
      throw httpError(403, "ACCOUNT_LOCKED", "Your tenant portal access has been locked.");
    }

    req.tenantUser = {
      customerId: customer.id,
      companyId: customer.company_id || 1,
      customerName: customer.customer_name,
      customerEmail: customer.email,
      customerPhone: customer.phone || customer.mobile,
      password_setup: authRec ? Boolean(authRec.password_setup) : false,
      customer,
    };

    req.scope = {
      companyId: req.tenantUser.companyId,
      branchId: null,
      branchIdsStr: "",
    };

    next();
  } catch (err) {
    next(err);
  }
}
