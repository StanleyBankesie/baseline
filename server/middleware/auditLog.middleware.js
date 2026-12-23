/**
 * @fileoverview Global Express Audit Log Middleware.
 * Automatically captures all mutating API requests (POST, PUT, PATCH, DELETE)
 * across every OmniSuite ERP module, resolves before-snapshots for known core
 * entities, extracts reference numbers/IDs from responses, computes field diffs,
 * and persists tamper-evident audit entries asynchronously after response finish.
 */

import { query } from "../db/pool.js";
import { recordAuditLog } from "../services/auditLog.service.js";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Non-mutating or noisy endpoints excluded from write audit logging
const EXCLUDED_PATH_PATTERNS = [
  /^\/(api\/)?health/i,
  /^\/(api\/)?documents\/[^/]+\/[^/]+\/render/i,
  /^\/(api\/)?auth\/refresh/i,
  /^\/(api\/)?refresh/i,
  /^\/(api\/)?push\//i,
  /^\/(api\/)?chat\//i,
  /^\/(api\/)?ai\//i,
  /^\/(api\/)?admin\/reports\//i,
  /^\/(api\/)?admin\/audit-logs/i,
  /^\/(api\/)?administration\/audit-logs/i,
];

// Map route prefixes to human-readable module names
const MODULE_MAP = {
  purchase: "Procurement",
  inventory: "Inventory",
  sales: "Sales",
  finance: "Finance",
  admin: "Administration",
  administration: "Administration",
  workflows: "Workflows",
  hr: "Human Resources",
  maintenance: "Maintenance",
  facilities: "Facilities",
  "property-management": "Property Management",
  assets: "Asset Management",
  "asset-management": "Asset Management",
  projects: "Project Management",
  construction: "Construction",
  production: "Production",
  pos: "Point of Sale",
  "service-management": "Service Management",
  services: "Service Management",
  "srv-invoices": "Service Management",
  transport: "Transport",
  visitors: "Visitors",
  login: "Authentication",
  logout: "Authentication",
  "forgot-password": "Authentication",
  "reset-password": "Authentication",
  access: "Access Control",
  templates: "Templates",
  backups: "Backups",
};

// Map core route patterns -> database table for automatic "before" snapshot capture
const ENTITY_TABLE_MAP = [
  { re: /^purchase\/pipelines\/(\d+)/i, table: "pur_pipelines", entity: "Procurement Pipeline", refCol: "pipeline_no" },
  { re: /^purchase\/import-shipments\/(\d+)/i, table: "pur_import_shipments", entity: "Import Shipment", refCol: "shipment_no" },
  { re: /^purchase\/suppliers\/(\d+)/i, table: "pur_suppliers", entity: "Supplier", refCol: "supplier_name" },
  { re: /^purchase\/orders\/(\d+)/i, table: "pur_orders", entity: "Purchase Order", refCol: "po_no" },
  { re: /^purchase\/bills\/(\d+)/i, table: "pur_bills", entity: "Purchase Bill", refCol: "bill_no" },
  { re: /^purchase\/rfqs\/(\d+)/i, table: "pur_rfqs", entity: "RFQ", refCol: "rfq_no" },
  { re: /^purchase\/ports\/(\d+)/i, table: "pur_ports", entity: "Port", refCol: "port_name" },
  { re: /^purchase\/countries\/(\d+)/i, table: "pur_countries", entity: "Country of Origin", refCol: "country_name" },
  { re: /^purchase\/shipping-agents\/(\d+)/i, table: "pur_shipping_agents", entity: "Shipping Agent", refCol: "agent_name" },
  { re: /^inventory\/grn\/(\d+)/i, table: "inv_goods_receipt_notes", entity: "Material Receipt (GRN)", refCol: "grn_no" },
  { re: /^inventory\/items\/(\d+)/i, table: "inv_items", entity: "Inventory Item", refCol: "item_code" },
  { re: /^inventory\/warehouses\/(\d+)/i, table: "inv_warehouses", entity: "Warehouse", refCol: "warehouse_name" },
  { re: /^sales\/quotations\/(\d+)/i, table: "sal_quotations", entity: "Quotation", refCol: "quotation_no" },
  { re: /^sales\/orders\/(\d+)/i, table: "sal_orders", entity: "Sales Order", refCol: "order_no" },
  { re: /^sales\/invoices\/(\d+)/i, table: "sal_invoices", entity: "Sales Invoice", refCol: "invoice_no" },
  { re: /^sales\/customers\/(\d+)/i, table: "sal_customers", entity: "Customer", refCol: "customer_name" },
  { re: /^finance\/vouchers\/(\d+)/i, table: "fin_vouchers", entity: "Voucher", refCol: "voucher_no" },
  { re: /^finance\/accounts\/(\d+)/i, table: "fin_accounts", entity: "GL Account", refCol: "code" },
  { re: /^(?:admin|administration)\/users\/(\d+)/i, table: "adm_users", entity: "User", refCol: "username" },
  { re: /^(?:admin|administration)\/roles\/(\d+)/i, table: "adm_roles", entity: "Role", refCol: "name" },
  { re: /^hr\/employees\/(\d+)/i, table: "hr_employees", entity: "Employee", refCol: "emp_code" },
];

function stripApiPrefix(urlPath) {
  return String(urlPath || "")
    .split("?")[0]
    .replace(/^\/api\//i, "")
    .replace(/^\/+/, "");
}

function inferMetadata(method, urlPath) {
  const clean = stripApiPrefix(urlPath);
  const segs = clean.split("/").filter(Boolean);
  const root = (segs[0] || "system").toLowerCase();
  const moduleName = MODULE_MAP[root] || root.charAt(0).toUpperCase() + root.slice(1);

  // Check if path matches a known entity table
  let tableMatch = null;
  for (const m of ENTITY_TABLE_MAP) {
    const match = clean.match(m.re);
    if (match) {
      tableMatch = { ...m, id: match[1] };
      break;
    }
  }

  // Infer entity_type & entity_id
  let entityType = tableMatch?.entity || null;
  let entityId = tableMatch?.id || null;

  if (!entityType) {
    const resourceSeg = segs[1] || segs[0] || "record";
    entityType = resourceSeg
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  if (!entityId) {
    const numericSeg = segs.find((s) => /^\d+$/.test(s));
    if (numericSeg) entityId = numericSeg;
  }

  // Infer semantic action from method + trailing action segment
  const lastSeg = (segs[segs.length - 1] || "").toLowerCase();
  let action =
    method === "POST"
      ? "CREATE"
      : method === "PUT" || method === "PATCH"
        ? "UPDATE"
        : "DELETE";

  if (root === "login" || lastSeg === "login") action = "LOGIN";
  else if (root === "logout" || lastSeg === "logout") action = "LOGOUT";
  else if (lastSeg === "approve") action = "APPROVE";
  else if (lastSeg === "reject") action = "REJECT";
  else if (lastSeg === "cancel") action = "CANCEL";
  else if (lastSeg === "submit") action = "SUBMIT";
  else if (lastSeg === "post") action = "POST";
  else if (lastSeg === "reverse") action = "REVERSE";
  else if (lastSeg === "status") action = "STATUS_CHANGE";
  else if (lastSeg === "reset-password" || lastSeg === "change-password") action = "PASSWORD_CHANGE";

  return { moduleName, entityType, entityId, action, tableMatch, clean };
}

function extractResponseDetails(body) {
  if (!body || typeof body !== "object") return { entityId: null, refNo: null };
  const target = body.item || body.data?.item || body.data || body;
  if (!target || typeof target !== "object") return { entityId: null, refNo: null };

  const entityId = target.id ?? body.id ?? null;
  const refNo =
    target.pipeline_no ||
    target.shipment_no ||
    target.grn_no ||
    target.po_no ||
    target.bill_no ||
    target.invoice_no ||
    target.order_no ||
    target.quotation_no ||
    target.voucher_no ||
    target.rfq_no ||
    target.supplier_name ||
    target.customer_name ||
    target.username ||
    body.grn_no ||
    body.pipeline_no ||
    body.shipment_no ||
    body.voucher_no ||
    null;

  return { entityId, refNo };
}

function getClientIp(req) {
  const xff = req.headers["x-forwarded-for"];
  if (xff) return String(xff).split(",")[0].trim();
  return req.ip || req.socket?.remoteAddress || null;
}

export async function auditLogMiddleware(req, res, next) {
  const method = String(req.method || "").toUpperCase();
  if (!WRITE_METHODS.has(method)) return next();

  const originalUrl = req.originalUrl || req.url || "";
  const urlPath = originalUrl.split("?")[0];

  if (EXCLUDED_PATH_PATTERNS.some((re) => re.test(urlPath))) {
    return next();
  }

  const startMs = Date.now();
  const meta = inferMetadata(method, urlPath);

  // Capture "before" snapshot for UPDATE / DELETE on known core tables
  let oldSnapshot = null;
  if ((method === "PUT" || method === "PATCH" || method === "DELETE") && meta.tableMatch) {
    try {
      const rows = await query(
        `SELECT * FROM ${meta.tableMatch.table} WHERE id = :id LIMIT 1`,
        { id: Number(meta.tableMatch.id) },
      );
      if (rows?.[0]) {
        oldSnapshot = rows[0];
      }
    } catch {
      // Non-fatal: table or column might not exist yet
    }
  }

  // Capture response JSON body lightly to extract created ID / reference number
  let responseBody = null;
  const origJson = res.json.bind(res);
  res.json = function patchedJson(body) {
    responseBody = body;
    return origJson(body);
  };

  res.on("finish", () => {
    const durationMs = Date.now() - startMs;
    const statusCode = res.statusCode;
    const isSuccess = statusCode >= 200 && statusCode < 400;

    const user = req.user || {};
    const scope = req.scope || {};
    const userId = user.sub ?? user.id ?? null;
    const username =
      user.username ||
      user.email ||
      (meta.action === "LOGIN" ? req.body?.username || req.body?.email || null : null);
    const companyId =
      scope.companyId ??
      (req.headers["x-company-id"] ? Number(req.headers["x-company-id"]) : null) ??
      (Array.isArray(user.companyIds) ? user.companyIds[0] : null) ??
      oldSnapshot?.company_id ??
      null;
    const branchId =
      scope.branchId ??
      (req.headers["x-branch-id"] ? Number(req.headers["x-branch-id"]) : null) ??
      (Array.isArray(user.branchIds) ? user.branchIds[0] : null) ??
      oldSnapshot?.branch_id ??
      null;

    // Skip unauthenticated non-login 401/404 noise unless it's a login attempt
    if (!userId && meta.action !== "LOGIN" && statusCode === 404) return;

    const respInfo = extractResponseDetails(responseBody);
    const entityId = meta.entityId || respInfo.entityId || null;
    const refNo =
      respInfo.refNo ||
      (meta.tableMatch?.refCol && oldSnapshot?.[meta.tableMatch.refCol]) ||
      req.body?.pipeline_no ||
      req.body?.shipment_no ||
      req.body?.grn_no ||
      req.body?.po_no ||
      req.body?.bill_no ||
      req.body?.invoice_no ||
      req.body?.supplier_name ||
      req.body?.customer_name ||
      null;

    const summaryParts = [
      `${meta.action} ${meta.entityType}`,
      refNo ? `(${refNo})` : entityId ? `#${entityId}` : "",
      !isSuccess ? `[FAILED ${statusCode}]` : "",
    ].filter(Boolean);

    // Fire-and-forget async persistence
    recordAuditLog({
      company_id: companyId,
      branch_id: branchId,
      user_id: userId,
      username,
      module_name: meta.moduleName,
      entity_type: meta.entityType,
      entity_id: entityId,
      ref_no: refNo,
      action: meta.action,
      http_method: method,
      url_path: urlPath,
      status_code: statusCode,
      is_success: isSuccess,
      summary: summaryParts.join(" "),
      old_values: oldSnapshot,
      new_values: method === "DELETE" ? null : req.body || null,
      ip_address: getClientIp(req),
      user_agent: req.headers["user-agent"] || null,
      duration_ms: durationMs,
    });
  });

  next();
}
