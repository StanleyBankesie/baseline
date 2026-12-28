import { query } from "../db/pool.js";
import { shouldAutoApproveOnSave } from "../utils/workflowResolution.js";

const RESOURCE_MAP = {
  // Purchase
  "purchase/orders": {
    table: "pur_orders",
    docRouteBase: "/purchase/purchase-orders-local",
    typeSynonyms: ["PURCHASE_ORDER", "Purchase Order", "LOCAL_PURCHASE_ORDER", "IMPORT_PURCHASE_ORDER"],
  },
  "purchase/direct-purchases": {
    table: "pur_direct_purchases",
    docRouteBase: "/purchase/direct-purchase",
    typeSynonyms: ["DIRECT_PURCHASE", "Direct Purchase"],
  },
  "purchase/general-requisitions": {
    table: "pur_general_requisitions",
    docRouteBase: "/purchase/general-requisition",
    typeSynonyms: ["GENERAL_REQUISITION", "General Requisition"],
  },
  "purchase/bills": {
    table: "pur_bills",
    docRouteBase: "/purchase/purchase-bills-local",
    typeSynonyms: ["PURCHASE_BILL", "Purchase Bill"],
  },
  "purchase/quotations": {
    table: "pur_supplier_quotations",
    docRouteBase: "/purchase/supplier-quotations",
    typeSynonyms: ["SUPPLIER_QUOTATION", "Supplier Quotation"],
  },
  "purchase/supplier-quotations": {
    table: "pur_supplier_quotations",
    docRouteBase: "/purchase/supplier-quotations",
    typeSynonyms: ["SUPPLIER_QUOTATION", "Supplier Quotation"],
  },
  "purchase/service-requests": {
    table: "pur_service_requests",
    docRouteBase: "/purchase/service-request",
    typeSynonyms: ["SERVICE_REQUEST", "Service Request"],
  },
  "purchase/grns": {
    table: "inv_goods_receipt_notes",
    docRouteBase: "/inventory/grn-local",
    typeSynonyms: ["GOODS_RECEIPT", "GRN", "Goods Receipt Note"],
  },
  // Sales
  "sales/orders": {
    table: "sal_orders",
    docRouteBase: "/sales/sales-orders",
    typeSynonyms: ["SALES_ORDER", "Sales Order"],
  },
  "sales/invoices": {
    table: "sal_invoices",
    docRouteBase: "/sales/invoices",
    typeSynonyms: ["SALES_INVOICE", "Sales Invoice", "INVOICE"],
  },
  "sales/quotations": {
    table: "sal_quotations",
    docRouteBase: "/sales/quotations",
    typeSynonyms: ["SALES_QUOTATION", "Sales Quotation", "QUOTATION"],
  },
  "sales/prospect-customers": {
    table: "sal_prospect_customers",
    docRouteBase: "/sales/potential-customers",
    typeSynonyms: ["CUSTOMER_PROSPECT", "Customer Prospect"],
  },
  // Inventory
  "inventory/material-requisitions": {
    table: "inv_material_requisitions",
    docRouteBase: "/inventory/material-requisitions",
    typeSynonyms: ["MATERIAL_REQUISITION", "Material Requisition"],
  },
  "inventory/stock-adjustments": {
    table: "inv_stock_adjustments",
    docRouteBase: "/inventory/stock-adjustment",
    typeSynonyms: ["STOCK_ADJUSTMENT", "Stock Adjustment", "STOCK_UPDATION"],
  },
  "inventory/stock-updation": {
    table: "inv_stock_adjustments",
    docRouteBase: "/inventory/stock-updation",
    typeSynonyms: ["STOCK_UPDATION", "Stock Updation", "STOCK_ADJUSTMENT"],
  },
  "inventory/stock-verification": {
    table: "inv_stock_verifications",
    docRouteBase: "/inventory/stock-verification",
    typeSynonyms: ["STOCK_VERIFICATION", "Stock Verification"],
  },
  "inventory/grn": {
    table: "inv_goods_receipt_notes",
    docRouteBase: "/inventory/grn-local",
    typeSynonyms: ["GOODS_RECEIPT", "GRN", "Goods Receipt Note"],
  },
  "inventory/return-to-stores": {
    table: "inv_return_to_stores",
    docRouteBase: "/inventory/return-to-stores",
    typeSynonyms: ["RETURN_TO_STORES", "Return to Stores"],
  },
  "inventory/stock-transfers": {
    table: "inv_stock_transfers",
    docRouteBase: "/inventory/stock-transfers",
    typeSynonyms: ["STOCK_TRANSFER", "Stock Transfer"],
  },
  // Maintenance & Facilities
  "maintenance/requests": {
    table: "maint_requests",
    docRouteBase: "/maintenance/requests",
    typeSynonyms: ["MAINT_REQUEST", "Maintenance Request"],
  },
  "facilities/purchase-requisitions": {
    table: "fm_purchase_requisitions",
    docRouteBase: "/facilities/purchase-requisitions",
    typeSynonyms: ["FM_PURCHASE_REQUISITION", "FM Purchase Requisition"],
  },
};

/**
 * When a user edits and saves a REVERSED (or DRAFT/RETURNED) document that has no active workflow,
 * automatically update its status to APPROVED after the PUT handler succeeds.
 */
export async function autoApproveOnUpdateMiddleware(req, res, next) {
  if (req.method !== "PUT") return next();
  const pathStr = String(req.path || req.originalUrl || "").split("?")[0];
  const match = pathStr.match(
    /^\/api\/(purchase|sales|inventory|maintenance|projects|facilities|service-management|transport)\/([a-z0-9-]+)\/(\d+)\/?$/i,
  );
  if (!match) return next();

  const key = `${match[1].toLowerCase()}/${match[2].toLowerCase()}`;
  const meta = RESOURCE_MAP[key];
  if (!meta) return next();

  const docId = Number(match[3]);
  if (!docId) return next();

  const explicitStatus = req.body?.status ? String(req.body.status).toUpperCase() : null;
  if (explicitStatus && ["CANCELLED", "REVERSED"].includes(explicitStatus)) {
    return next();
  }

  let prevStatus = "";
  let prevCompanyId = null;
  try {
    const rows = await query(
      `SELECT status, company_id FROM ${meta.table} WHERE id = :id LIMIT 1`,
      { id: docId },
    );
    prevStatus = String(rows?.[0]?.status || "").toUpperCase();
    prevCompanyId = rows?.[0]?.company_id ? Number(rows[0].company_id) : null;
  } catch {
    return next();
  }

  if (!["REVERSED", "DRAFT", "RETURNED"].includes(prevStatus)) {
    return next();
  }

  const origJson = res.json.bind(res);
  res.json = function wrappedJson(body) {
    if (res.statusCode >= 400) {
      return origJson(body);
    }
    const companyId =
      Number(req.scope?.companyId || req.user?.company_id || prevCompanyId || 0) || null;
    const amount =
      req.body?.total_amount ??
      req.body?.totalAmount ??
      req.body?.net_amount ??
      req.body?.grand_total ??
      null;

    Promise.resolve()
      .then(async () => {
        if (!companyId) return;
        const shouldApprove = await shouldAutoApproveOnSave({
          companyId,
          docRouteBase: meta.docRouteBase,
          typeSynonyms: meta.typeSynonyms,
          amount,
        });
        if (shouldApprove) {
          await query(
            `UPDATE ${meta.table} SET status = 'APPROVED' WHERE id = :id AND company_id = :companyId`,
            { id: docId, companyId },
          );
          if (body && typeof body === "object" && "status" in body) {
            body.status = "APPROVED";
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        origJson(body);
      });
    return res;
  };

  return next();
}
