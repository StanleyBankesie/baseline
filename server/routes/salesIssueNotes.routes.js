/**
 * @fileoverview Express routes for Sales Issue Notes (SIN) - Goods Issued Before Sales Order.
 */
import express from "express";
import {
  requireAuth,
  requireCompanyScope,
  requireBranchScope,
} from "../middleware/auth.js";
import { requireAnyPermission } from "../middleware/requirePermission.js";
import { query, pool } from "../db/pool.js";
import { httpError } from "../utils/httpError.js";
import { ensureSalesOrderColumns } from "../utils/dbUtils.js";
import { ensureStockBalancesWarehouseInfrastructure } from "../services/stock.service.js";
import { allocateFromBatchesTx } from "./inventory.routes.js";
import { isMailerConfigured, sendMail } from "../utils/mailer.js";
import {
  ensureSalesIssueNoteTables,
  nextSinNoTx,
  computeSinDerivedStatus,
  DEFAULT_ESCALATION_RULES,
} from "../services/salesIssueNote.service.js";

export function createSalesIssueNotesRouter({
  ensureInvoiceTables,
  ensureDeliveryTables,
  nextDeliveryNoTx,
  nextInvoiceNoTx,
  nextSequentialNo,
  createPostedSalesVoucherForInvoiceTx,
}) {
  const toYmd = (v) => {
    if (!v) return new Date().toISOString().slice(0, 10);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    const s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
  };

  const router = express.Router();

  const VIEW_PERMS = ["SAL.SIN.VIEW", "SAL.ORDER.VIEW", "SAL.INVOICE.VIEW"];
  const MANAGE_PERMS = ["SAL.SIN.CREATE", "SAL.SIN.EDIT", "SAL.ORDER.VIEW", "SAL.INVOICE.MANAGE"];
  const APPROVE_PERMS = ["SAL.SIN.APPROVE", "SAL.ORDER.VIEW", "SAL.INVOICE.MANAGE"];
  const POST_PERMS = ["SAL.SIN.POST", "SAL.SIN.CONFIRM_ISSUE", "SAL.ORDER.VIEW", "SAL.INVOICE.MANAGE"];
  const CONVERT_PERMS = ["SAL.SIN.CONVERT", "SAL.ORDER.VIEW", "SAL.INVOICE.MANAGE"];
  const REVERSE_PERMS = ["SAL.SIN.REVERSE", "SAL.INVOICE.MANAGE"];

  /**
   * GET /api/sales/issue-notes/users
   * List active usernames from adm_users for Requested By / Authorized By dropdowns.
   */
  router.get(
    "/users",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(VIEW_PERMS),
    async (req, res, next) => {
      try {
        const { companyId } = req.scope || {};
        const items = await query(
          `SELECT id, username, full_name, email
             FROM adm_users
            WHERE (company_id = :companyId OR company_id IS NULL)
              AND (is_active = 1 OR is_active = 'Y' OR is_active IS NULL)
            ORDER BY username ASC`,
          { companyId },
        );
        res.json({ items: items || [] });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/sales/issue-notes/next-no
   * Preview next 6-digit SIN number (SIN-000001).
   */
  router.get(
    "/next-no",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(VIEW_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};
        const rows = await query(
          `SELECT sin_no FROM sal_issue_notes
           WHERE company_id = :companyId AND sin_no REGEXP '^SIN-[0-9]{6}$'
           ORDER BY CAST(SUBSTRING(sin_no, 5) AS UNSIGNED) DESC
           LIMIT 1`,
          { companyId },
        );
        let nextNum = 1;
        if (rows?.length) {
          const n = parseInt(String(rows[0].sin_no).slice(4), 10);
          if (Number.isFinite(n)) nextNum = n + 1;
        }
        res.json({ sin_no: `SIN-${String(nextNum).padStart(6, "0")}` });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/sales/issue-notes
   * List all Sales Issue Notes with derived documentation status.
   */
  router.get(
    "/",
    requireAuth,
    requireCompanyScope,
    requireBranchScope,
    requireAnyPermission(VIEW_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};
        const { status, issue_category, customer_id, warehouse_id, search, from, to } = req.query;

        const where = ["s.company_id = :companyId"];
        const params = { companyId };

        if (issue_category) {
          where.push("s.issue_category = :issue_category");
          params.issue_category = issue_category;
        }
        if (customer_id) {
          where.push("s.customer_id = :customer_id");
          params.customer_id = Number(customer_id);
        }
        if (warehouse_id) {
          where.push("s.warehouse_id = :warehouse_id");
          params.warehouse_id = Number(warehouse_id);
        }
        if (from) {
          where.push("s.issue_date >= :from");
          params.from = String(from).slice(0, 10);
        }
        if (to) {
          where.push("s.issue_date <= :to");
          params.to = String(to).slice(0, 10);
        }
        if (search) {
          where.push("(s.sin_no LIKE :q OR c.customer_name LIKE :q OR s.reference_no LIKE :q OR s.requested_by LIKE :q)");
          params.q = `%${String(search).trim()}%`;
        }

        const rows = await query(
          `SELECT s.*,
                  c.customer_name,
                  w.warehouse_name,
                  DATEDIFF(CURDATE(), s.issue_date) AS days_outstanding,
                  (SELECT COUNT(*) FROM sal_issue_note_lines l WHERE l.sin_id = s.id) AS line_count,
                  (SELECT COALESCE(SUM(l.qty_issued), 0) FROM sal_issue_note_lines l WHERE l.sin_id = s.id) AS total_qty_issued,
                  (SELECT COALESCE(SUM(l.qty_converted_so), 0) FROM sal_issue_note_lines l WHERE l.sin_id = s.id) AS total_qty_converted_so,
                  (SELECT COALESCE(SUM(l.qty_invoiced), 0) FROM sal_issue_note_lines l WHERE l.sin_id = s.id) AS total_qty_invoiced,
                  (SELECT GROUP_CONCAT(DISTINCT o.order_no ORDER BY o.id SEPARATOR ', ')
                     FROM sal_issue_note_allocations a
                     JOIN sal_orders o ON o.id = a.sales_order_id
                    WHERE a.sin_id = s.id) AS sales_order_refs,
                  (SELECT GROUP_CONCAT(DISTINCT i.invoice_no ORDER BY i.id SEPARATOR ', ')
                     FROM sal_issue_note_allocations a
                     JOIN sal_invoices i ON i.id = a.invoice_id
                    WHERE a.sin_id = s.id) AS invoice_refs
             FROM sal_issue_notes s
             LEFT JOIN sal_customers c ON c.id = s.customer_id
             LEFT JOIN inv_warehouses w ON w.id = s.warehouse_id
            WHERE ${where.join(" AND ")}
            ORDER BY s.id DESC
            LIMIT 500`,
          params,
        );

        let items = (rows || []).map((r) => {
          const derived_status = computeSinDerivedStatus(r, [
            {
              qty_issued: r.total_qty_issued,
              qty_converted_so: r.total_qty_converted_so,
              qty_invoiced: r.total_qty_invoiced,
            },
          ]);
          return { ...r, derived_status };
        });

        if (status) {
          const st = String(status).toUpperCase();
          items = items.filter((it) => it.status === st || it.derived_status === st);
        }

        res.json({ items });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/sales/issue-notes/pending-documentation
   * Dedicated Pending Sales Documentation register for posted CUSTOMER_SALES SINs.
   */
  router.get(
    "/pending-documentation",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(VIEW_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};
        const {
          search,
          from,
          to,
          customer_id,
          warehouse_id,
          requested_by,
          issued_by,
          status,
          ageing,
          include_completed,
        } = req.query;

        const where = [
          "s.company_id = :companyId",
          "s.issue_category = 'CUSTOMER_SALES'",
          "s.status = 'POSTED'",
          "s.is_reversed = 0",
        ];
        const params = { companyId };

        if (customer_id) {
          where.push("s.customer_id = :customer_id");
          params.customer_id = Number(customer_id);
        }
        if (warehouse_id) {
          where.push("s.warehouse_id = :warehouse_id");
          params.warehouse_id = Number(warehouse_id);
        }
        if (requested_by) {
          where.push("s.requested_by LIKE :requested_by");
          params.requested_by = `%${requested_by}%`;
        }
        if (issued_by) {
          where.push("s.issued_by LIKE :issued_by");
          params.issued_by = `%${issued_by}%`;
        }
        if (from) {
          where.push("s.issue_date >= :from");
          params.from = String(from).slice(0, 10);
        }
        if (to) {
          where.push("s.issue_date <= :to");
          params.to = String(to).slice(0, 10);
        }
        if (search) {
          where.push("(s.sin_no LIKE :q OR c.customer_name LIKE :q OR s.reference_no LIKE :q)");
          params.q = `%${String(search).trim()}%`;
        }

        const rows = await query(
          `SELECT s.*,
                  c.customer_name,
                  w.warehouse_name,
                  DATEDIFF(CURDATE(), s.issue_date) AS days_outstanding,
                  (SELECT COUNT(*) FROM sal_issue_note_lines l WHERE l.sin_id = s.id) AS items_issued_count,
                  (SELECT COALESCE(SUM(l.qty_issued), 0) FROM sal_issue_note_lines l WHERE l.sin_id = s.id) AS total_qty_issued,
                  (SELECT COALESCE(SUM(l.qty_converted_so), 0) FROM sal_issue_note_lines l WHERE l.sin_id = s.id) AS total_qty_converted_so,
                  (SELECT COALESCE(SUM(l.qty_invoiced), 0) FROM sal_issue_note_lines l WHERE l.sin_id = s.id) AS total_qty_invoiced,
                  (SELECT GROUP_CONCAT(DISTINCT o.order_no ORDER BY o.id SEPARATOR ', ')
                     FROM sal_issue_note_allocations a
                     JOIN sal_orders o ON o.id = a.sales_order_id
                    WHERE a.sin_id = s.id) AS sales_order_refs,
                  (SELECT GROUP_CONCAT(DISTINCT i.invoice_no ORDER BY i.id SEPARATOR ', ')
                     FROM sal_issue_note_allocations a
                     JOIN sal_invoices i ON i.id = a.invoice_id
                    WHERE a.sin_id = s.id) AS invoice_refs
             FROM sal_issue_notes s
             LEFT JOIN sal_customers c ON c.id = s.customer_id
             LEFT JOIN inv_warehouses w ON w.id = s.warehouse_id
            WHERE ${where.join(" AND ")}
            ORDER BY days_outstanding DESC, s.id DESC`,
          params,
        );

        let items = (rows || []).map((r) => {
          const derived_status = computeSinDerivedStatus(r, [
            {
              qty_issued: r.total_qty_issued,
              qty_converted_so: r.total_qty_converted_so,
              qty_invoiced: r.total_qty_invoiced,
            },
          ]);
          return { ...r, derived_status };
        });

        if (include_completed !== "1" && !status) {
          items = items.filter((it) => it.derived_status !== "FULLY_INVOICED");
        }
        if (status) {
          const st = String(status).toUpperCase();
          items = items.filter((it) => it.derived_status === st);
        }
        if (ageing) {
          items = items.filter((it) => {
            const d = Number(it.days_outstanding || 0);
            if (ageing === "0-1") return d <= 1;
            if (ageing === "2-3") return d >= 2 && d <= 3;
            if (ageing === "4-7") return d >= 4 && d <= 7;
            if (ageing === "7+") return d > 7;
            return true;
          });
        }

        res.json({ items });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/sales/issue-notes/dashboard
   * Sales Issue Control Dashboard KPIs and breakdowns.
   */
  router.get(
    "/dashboard",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(VIEW_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};

        const rows = await query(
          `SELECT s.id, s.sin_no, s.issue_date, s.customer_id, s.warehouse_id,
                  s.requested_by, s.authorized_by, s.issued_by, s.status, s.is_reversed, s.under_investigation,
                  s.total_expected_amount,
                  c.customer_name, w.warehouse_name,
                  DATEDIFF(CURDATE(), s.issue_date) AS days_outstanding,
                  COALESCE(SUM(l.qty_issued), 0) AS total_qty_issued,
                  COALESCE(SUM(l.qty_converted_so), 0) AS total_qty_converted_so,
                  COALESCE(SUM(l.qty_invoiced), 0) AS total_qty_invoiced,
                  COALESCE(SUM(GREATEST(0, l.qty_issued - l.qty_converted_so - l.qty_invoiced) * l.unit_price), 0) AS value_awaiting_so,
                  COALESCE(SUM(GREATEST(0, l.qty_issued - l.qty_invoiced) * l.unit_price), 0) AS value_awaiting_invoice
             FROM sal_issue_notes s
             LEFT JOIN sal_issue_note_lines l ON l.sin_id = s.id
             LEFT JOIN sal_customers c ON c.id = s.customer_id
             LEFT JOIN inv_warehouses w ON w.id = s.warehouse_id
            WHERE s.company_id = :companyId
              AND s.issue_category = 'CUSTOMER_SALES'
              AND s.status = 'POSTED'
              AND s.is_reversed = 0
            GROUP BY s.id`,
          { companyId },
        );

        let totalPosted = 0;
        let totalExpectedValue = 0;
        let valueAwaitingSo = 0;
        let valueAwaitingInvoice = 0;
        let overdueCount = 0;
        let partiallyConvertedCount = 0;
        let partiallyInvoicedCount = 0;

        const byWarehouse = new Map();
        const byOfficer = new Map();
        const byManager = new Map();
        const byCustomer = new Map();

        for (const r of rows || []) {
          const derived = computeSinDerivedStatus(r, [
            {
              qty_issued: r.total_qty_issued,
              qty_converted_so: r.total_qty_converted_so,
              qty_invoiced: r.total_qty_invoiced,
            },
          ]);
          totalPosted += 1;
          const val = Number(r.total_expected_amount || 0);
          totalExpectedValue += val;
          valueAwaitingSo += Number(r.value_awaiting_so || 0);
          valueAwaitingInvoice += Number(r.value_awaiting_invoice || 0);
          if (derived === "OVERDUE") overdueCount += 1;
          if (derived === "PARTIALLY_CONVERTED") partiallyConvertedCount += 1;
          if (derived === "PARTIALLY_INVOICED") partiallyInvoicedCount += 1;

          const whKey = r.warehouse_name || "Unassigned";
          byWarehouse.set(whKey, {
            name: whKey,
            count: (byWarehouse.get(whKey)?.count || 0) + 1,
            value: (byWarehouse.get(whKey)?.value || 0) + val,
          });

          const offKey = r.issued_by || "Unassigned";
          byOfficer.set(offKey, {
            name: offKey,
            count: (byOfficer.get(offKey)?.count || 0) + 1,
            value: (byOfficer.get(offKey)?.value || 0) + val,
          });

          const mgrKey = r.authorized_by || r.requested_by || "Unassigned";
          byManager.set(mgrKey, {
            name: mgrKey,
            count: (byManager.get(mgrKey)?.count || 0) + 1,
            value: (byManager.get(mgrKey)?.value || 0) + val,
          });

          if (derived !== "FULLY_INVOICED") {
            const custKey = r.customer_name || "Unknown";
            byCustomer.set(custKey, {
              customer_id: r.customer_id,
              name: custKey,
              count: (byCustomer.get(custKey)?.count || 0) + 1,
              outstanding_value: (byCustomer.get(custKey)?.outstanding_value || 0) + Number(r.value_awaiting_invoice || 0),
            });
          }
        }

        res.json({
          summary: {
            total_posted_sins: totalPosted,
            total_expected_value: Math.round(totalExpectedValue * 100) / 100,
            value_awaiting_so: Math.round(valueAwaitingSo * 100) / 100,
            value_awaiting_invoice: Math.round(valueAwaitingInvoice * 100) / 100,
            overdue_count: overdueCount,
            partially_converted_count: partiallyConvertedCount,
            partially_invoiced_count: partiallyInvoicedCount,
          },
          by_warehouse: Array.from(byWarehouse.values()),
          by_officer: Array.from(byOfficer.values()),
          by_manager: Array.from(byManager.values()),
          customers_with_outstanding: Array.from(byCustomer.values()).sort(
            (a, b) => b.outstanding_value - a.outstanding_value,
          ),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/sales/issue-notes/escalation-settings
   */
  router.get(
    "/escalation-settings",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(VIEW_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};
        const [row] = await query(
          `SELECT * FROM sal_issue_note_settings WHERE company_id = :companyId LIMIT 1`,
          { companyId },
        );
        let rules = DEFAULT_ESCALATION_RULES;
        if (row?.escalation_rules_json) {
          try {
            rules = JSON.parse(row.escalation_rules_json);
          } catch {}
        }
        res.json({
          escalation_rules: rules,
          allow_negative_stock: Number(row?.allow_negative_stock || 0) === 1,
          require_approval: row ? Number(row.require_approval) === 1 : true,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * PUT /api/sales/issue-notes/escalation-settings
   */
  router.put(
    "/escalation-settings",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(APPROVE_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};
        const userId = req.user?.id || req.user?.sub || null;
        const { escalation_rules, allow_negative_stock, require_approval } = req.body || {};
        await query(
          `INSERT INTO sal_issue_note_settings (company_id, escalation_rules_json, allow_negative_stock, require_approval, updated_by)
           VALUES (:companyId, :rulesJson, :allowNeg, :reqApp, :userId)
           ON DUPLICATE KEY UPDATE
             escalation_rules_json = VALUES(escalation_rules_json),
             allow_negative_stock = VALUES(allow_negative_stock),
             require_approval = VALUES(require_approval),
             updated_by = VALUES(updated_by)`,
          {
            companyId,
            rulesJson: JSON.stringify(Array.isArray(escalation_rules) ? escalation_rules : DEFAULT_ESCALATION_RULES),
            allowNeg: allow_negative_stock ? 1 : 0,
            reqApp: require_approval === false ? 0 : 1,
            userId,
          },
        );
        res.json({ status: "success" });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /api/sales/issue-notes/run-escalations
   * Sends deduplicated escalation notifications for overdue posted CUSTOMER_SALES SINs.
   */
  router.post(
    "/run-escalations",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(VIEW_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};
        const [setting] = await query(
          `SELECT escalation_rules_json FROM sal_issue_note_settings WHERE company_id = :companyId LIMIT 1`,
          { companyId },
        );
        let rules = DEFAULT_ESCALATION_RULES;
        if (setting?.escalation_rules_json) {
          try {
            rules = JSON.parse(setting.escalation_rules_json);
          } catch {}
        }

        const pending = await query(
          `SELECT s.id, s.sin_no, s.issue_date, s.total_expected_amount, s.created_by,
                  c.customer_name, DATEDIFF(CURDATE(), s.issue_date) AS days_outstanding,
                  COALESCE(SUM(l.qty_issued), 0) AS total_issued,
                  COALESCE(SUM(l.qty_invoiced), 0) AS total_invoiced
             FROM sal_issue_notes s
             LEFT JOIN sal_issue_note_lines l ON l.sin_id = s.id
             LEFT JOIN sal_customers c ON c.id = s.customer_id
            WHERE s.company_id = :companyId
              AND s.issue_category = 'CUSTOMER_SALES'
              AND s.status = 'POSTED'
              AND s.is_reversed = 0
            GROUP BY s.id
            HAVING total_issued > total_invoiced`,
          { companyId },
        );

        let sentCount = 0;
        const users = await query(
          `SELECT id, email, username FROM adm_users WHERE company_id = :companyId AND is_active = 1 LIMIT 20`,
          { companyId },
        ).catch(() => []);

        for (const sin of pending || []) {
          const days = Number(sin.days_outstanding || 0);
          for (const rule of rules) {
            const threshold = Number(rule.threshold_days || 0);
            if (days < threshold) continue;
            const [already] = await query(
              `SELECT id FROM sal_issue_note_escalations WHERE sin_id = :sinId AND threshold_days = :threshold LIMIT 1`,
              { sinId: sin.id, threshold },
            );
            if (already) continue;

            await query(
              `INSERT IGNORE INTO sal_issue_note_escalations (company_id, sin_id, threshold_days, recipient_role)
               VALUES (:companyId, :sinId, :threshold, :role)`,
              { companyId, sinId: sin.id, threshold, role: rule.recipient_role || "SALES_DEPARTMENT" },
            );

            const title = `SIN Documentation Pending (${days}d): ${sin.sin_no}`;
            const message = `${sin.sin_no} for ${sin.customer_name || "Customer"} (GH₵${Number(sin.total_expected_amount || 0).toFixed(2)}) has been outstanding for ${days} day(s). Threshold: ${rule.label || `${threshold} days`}.`;

            for (const u of users) {
              await query(
                `INSERT INTO adm_notifications (company_id, user_id, title, message, link, is_read)
                 VALUES (:companyId, :userId, :title, :message, :link, 0)`,
                {
                  companyId,
                  userId: u.id,
                  title,
                  message,
                  link: `/sales/issue-notes/${sin.id}`,
                },
              ).catch(() => {});
            }

            if (isMailerConfigured() && rule.recipient_email) {
              await sendMail({
                to: rule.recipient_email,
                subject: title,
                text: message,
              }).catch(() => {});
            }
            sentCount += 1;
          }
        }

        res.json({ status: "success", escalations_triggered: sentCount });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/sales/issue-notes/reports
   */
  router.get(
    "/reports",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(VIEW_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};
        const { type = "register", from, to } = req.query;

        const where = ["s.company_id = :companyId"];
        const params = { companyId };
        if (from) {
          where.push("s.issue_date >= :from");
          params.from = String(from).slice(0, 10);
        }
        if (to) {
          where.push("s.issue_date <= :to");
          params.to = String(to).slice(0, 10);
        }

        const rows = await query(
          `SELECT s.*, c.customer_name, w.warehouse_name,
                  DATEDIFF(CURDATE(), s.issue_date) AS days_outstanding,
                  COALESCE(SUM(l.qty_issued), 0) AS total_qty_issued,
                  COALESCE(SUM(l.qty_converted_so), 0) AS total_qty_converted_so,
                  COALESCE(SUM(l.qty_invoiced), 0) AS total_qty_invoiced
             FROM sal_issue_notes s
             LEFT JOIN sal_issue_note_lines l ON l.sin_id = s.id
             LEFT JOIN sal_customers c ON c.id = s.customer_id
             LEFT JOIN inv_warehouses w ON w.id = s.warehouse_id
            WHERE ${where.join(" AND ")}
            GROUP BY s.id
            ORDER BY s.id DESC`,
          params,
        );

        const enriched = (rows || []).map((r) => ({
          ...r,
          derived_status: computeSinDerivedStatus(r, [
            {
              qty_issued: r.total_qty_issued,
              qty_converted_so: r.total_qty_converted_so,
              qty_invoiced: r.total_qty_invoiced,
            },
          ]),
        }));

        let result = enriched;
        if (type === "awaiting-so") {
          result = enriched.filter(
            (r) => r.status === "POSTED" && !r.is_reversed && r.issue_category === "CUSTOMER_SALES" && Number(r.total_qty_issued) > Number(r.total_qty_converted_so) + Number(r.total_qty_invoiced),
          );
        } else if (type === "awaiting-invoice") {
          result = enriched.filter(
            (r) => r.status === "POSTED" && !r.is_reversed && r.issue_category === "CUSTOMER_SALES" && Number(r.total_qty_issued) > Number(r.total_qty_invoiced),
          );
        } else if (type === "ageing") {
          result = enriched
            .filter((r) => r.status === "POSTED" && !r.is_reversed && r.derived_status !== "FULLY_INVOICED")
            .sort((a, b) => Number(b.days_outstanding) - Number(a.days_outstanding));
        } else if (type === "reversed") {
          result = enriched.filter((r) => Number(r.is_reversed) === 1 || r.status === "REVERSED");
        }

        res.json({ type, items: result });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/sales/issue-notes/:id
   * Full SIN detail with lines, allocations, linked docs, and inventory movements.
   */
  router.get(
    "/:id",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(VIEW_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};
        const id = Number(req.params.id);
        if (!Number.isFinite(id)) throw httpError(400, "VALIDATION_ERROR", "Invalid SIN id");

        const [sin] = await query(
          `SELECT s.*, c.customer_name, c.address AS customer_address, c.phone AS customer_phone,
                  w.warehouse_name,
                  DATEDIFF(CURDATE(), s.issue_date) AS days_outstanding,
                  u_cr.username AS created_by_name,
                  u_ap.username AS approved_by_name,
                  u_po.username AS posted_by_name,
                  u_rv.username AS reversed_by_name
             FROM sal_issue_notes s
             LEFT JOIN sal_customers c ON c.id = s.customer_id
             LEFT JOIN inv_warehouses w ON w.id = s.warehouse_id
             LEFT JOIN adm_users u_cr ON u_cr.id = s.created_by
             LEFT JOIN adm_users u_ap ON u_ap.id = s.approved_by
             LEFT JOIN adm_users u_po ON u_po.id = s.posted_by
             LEFT JOIN adm_users u_rv ON u_rv.id = s.reversed_by
            WHERE s.id = :id AND s.company_id = :companyId
            LIMIT 1`,
          { id, companyId },
        );
        if (!sin) throw httpError(404, "NOT_FOUND", "Sales Issue Note not found");

        const lines = await query(
          `SELECT l.*, i.item_code, i.item_name, i.uom AS master_uom,
                  COALESCE(sb.qty, 0) AS current_warehouse_stock
             FROM sal_issue_note_lines l
             JOIN inv_items i ON i.id = l.item_id
             LEFT JOIN inv_stock_balances sb
               ON sb.item_id = l.item_id AND sb.warehouse_id = :warehouseId AND sb.company_id = :companyId
            WHERE l.sin_id = :id
            ORDER BY l.id ASC`,
          { id, warehouseId: sin.warehouse_id, companyId },
        );

        const allocations = await query(
          `SELECT a.*, o.order_no, o.status AS order_status, inv.invoice_no, inv.status AS invoice_status
             FROM sal_issue_note_allocations a
             LEFT JOIN sal_orders o ON o.id = a.sales_order_id
             LEFT JOIN sal_invoices inv ON inv.id = a.invoice_id
            WHERE a.sin_id = :id
            ORDER BY a.id ASC`,
          { id },
        );

        const deliveries = await query(
          `SELECT id, delivery_no, delivery_date, status, sales_order_id, invoice_id, pre_issued_from_sin
             FROM sal_deliveries
            WHERE sin_id = :id AND company_id = :companyId`,
          { id, companyId },
        ).catch(() => []);

        const movements = await query(
          `SELECT m.*, i.item_code, i.item_name, b.batch_no
             FROM inv_batch_movements m
             LEFT JOIN inv_items i ON i.id = m.item_id
             LEFT JOIN inv_item_batches b ON b.id = m.batch_id
            WHERE m.company_id = :companyId AND m.ref_type IN ('SIN', 'SIN_REVERSAL') AND m.ref_id = :id
            ORDER BY m.id ASC`,
          { companyId, id },
        ).catch(() => []);

        let attachments = [];
        if (sin.attachments_json) {
          try {
            attachments = JSON.parse(sin.attachments_json);
          } catch {}
        }

        const derived_status = computeSinDerivedStatus(sin, lines);
        res.json({
          ...sin,
          derived_status,
          attachments,
          lines,
          allocations,
          deliveries,
          movements,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /api/sales/issue-notes
   * Create a Draft Sales Issue Note (no inventory deduction).
   */
  router.post(
    "/",
    requireAuth,
    requireCompanyScope,
    requireBranchScope,
    requireAnyPermission(MANAGE_PERMS),
    async (req, res, next) => {
      await ensureSalesIssueNoteTables();
      const conn = await pool.getConnection();
      try {
        const { companyId, branchId = null } = req.scope || {};
        const userId = req.user?.id || req.user?.sub || null;
        const body = req.body || {};

        if (!body.warehouse_id) throw httpError(400, "VALIDATION_ERROR", "Warehouse is required");
        if (!Array.isArray(body.lines) || body.lines.length === 0) {
          throw httpError(400, "VALIDATION_ERROR", "At least one item line is required");
        }

        await conn.beginTransaction();
        const sinNo = body.sin_no?.trim() || (await nextSinNoTx(conn, { companyId }));
        let issuedByName = body.issued_by || req.user?.username || req.user?.name || null;
        if (!issuedByName && userId) {
          const [uRows] = await conn.execute(
            `SELECT username FROM adm_users WHERE id = :userId LIMIT 1`,
            { userId },
          );
          issuedByName = uRows?.[0]?.username || null;
        }
        const totalExpected = (body.lines || []).reduce(
          (sum, l) => sum + Number(l.qty_issued || l.qty_approved || l.qty_requested || 0) * Number(l.unit_price || 0),
          0,
        );

        const [ins] = await conn.execute(
          `INSERT INTO sal_issue_notes
             (company_id, branch_id, sin_no, issue_date, issue_time, customer_id, delivery_address, warehouse_id,
              issue_category, reference_no, reason, remarks, requested_by, authorized_by, authorization_date,
              issued_by, issued_by_id, received_by, recipient_contact, attachments_json, total_expected_amount, emergency_release, status, created_by)
           VALUES
             (:companyId, :branchId, :sinNo, DATE(:issueDate), :issueTime, :customerId, :deliveryAddress, :warehouseId,
              :issueCategory, :referenceNo, :reason, :remarks, :requestedBy, :authorizedBy, :authDate,
              :issuedBy, :userId, :receivedBy, :recipientContact, :attachmentsJson, :totalExpected, :emergencyRelease, 'DRAFT', :userId)`,
          {
            companyId,
            branchId,
            sinNo,
            issueDate: body.issue_date || new Date().toISOString().slice(0, 10),
            issueTime: body.issue_time || new Date().toTimeString().slice(0, 5),
            customerId: body.customer_id ? Number(body.customer_id) : null,
            deliveryAddress: body.delivery_address || null,
            warehouseId: Number(body.warehouse_id),
            issueCategory: body.issue_category || "CUSTOMER_SALES",
            referenceNo: body.reference_no || null,
            reason: body.reason || null,
            remarks: body.remarks || null,
            requestedBy: body.requested_by || null,
            authorizedBy: body.authorized_by || null,
            authDate: body.authorization_date ? String(body.authorization_date).slice(0, 10) : null,
            issuedBy: issuedByName,
            receivedBy: body.received_by || null,
            recipientContact: body.recipient_contact || null,
            attachmentsJson: JSON.stringify(Array.isArray(body.attachments) ? body.attachments : []),
            totalExpected: Math.round(totalExpected * 100) / 100,
            emergencyRelease: body.emergency_release ? 1 : 0,
            userId,
          },
        );
        const sinId = ins.insertId;

        for (const l of body.lines) {
          if (!l.item_id) continue;
          const qtyReq = Number(l.qty_requested || 0);
          const qtyApp = Number(l.qty_approved ?? qtyReq);
          const qtyIss = Number(l.qty_issued ?? qtyApp);
          const unitPrice = Number(l.unit_price || 0);
          await conn.execute(
            `INSERT INTO sal_issue_note_lines
               (sin_id, item_id, uom, available_stock_snapshot, qty_requested, qty_approved, qty_issued, unit_price, expected_amount, batch_id, remarks)
             VALUES
               (:sinId, :itemId, :uom, :avail, :qtyReq, :qtyApp, :qtyIss, :unitPrice, :expAmt, :batchId, :remarks)`,
            {
              sinId,
              itemId: Number(l.item_id),
              uom: l.uom || "PCS",
              avail: Number(l.available_stock_snapshot || 0),
              qtyReq,
              qtyApp,
              qtyIss,
              unitPrice,
              expAmt: Math.round(qtyIss * unitPrice * 100) / 100,
              batchId: l.batch_id ? Number(l.batch_id) : null,
              remarks: l.remarks || null,
            },
          );
        }

        await conn.commit();
        res.status(201).json({ id: sinId, sin_no: sinNo, status: "DRAFT" });
      } catch (err) {
        await conn.rollback().catch(() => {});
        next(err);
      } finally {
        conn.release();
      }
    },
  );

  /**
   * PUT /api/sales/issue-notes/:id
   * Update Draft/Rejected SIN (cannot edit posted SIN).
   */
  router.put(
    "/:id",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(MANAGE_PERMS),
    async (req, res, next) => {
      await ensureSalesIssueNoteTables();
      const conn = await pool.getConnection();
      try {
        const { companyId } = req.scope || {};
        const id = Number(req.params.id);
        const userId = req.user?.id || req.user?.sub || null;
        const body = req.body || {};

        await conn.beginTransaction();
        const [existingRows] = await conn.execute(
          `SELECT * FROM sal_issue_notes WHERE id = :id AND company_id = :companyId LIMIT 1 FOR UPDATE`,
          { id, companyId },
        );
        const existing = existingRows?.[0];
        if (!existing) throw httpError(404, "NOT_FOUND", "Sales Issue Note not found");
        if (!["DRAFT", "REJECTED", "REVERSED"].includes(existing.status)) {
          throw httpError(400, "INVALID_STATE", "Only Draft, Rejected, or Reversed Sales Issue Notes can be edited");
        }

        const totalExpected = (body.lines || []).reduce(
          (sum, l) => sum + Number(l.qty_issued || l.qty_approved || l.qty_requested || 0) * Number(l.unit_price || 0),
          0,
        );

        await conn.execute(
          `UPDATE sal_issue_notes
              SET issue_date = DATE(:issueDate),
                  issue_time = :issueTime,
                  customer_id = :customerId,
                  delivery_address = :deliveryAddress,
                  warehouse_id = :warehouseId,
                  issue_category = :issueCategory,
                  reference_no = :referenceNo,
                  reason = :reason,
                  remarks = :remarks,
                  requested_by = :requestedBy,
                  authorized_by = :authorizedBy,
                  authorization_date = :authDate,
                  issued_by = :issuedBy,
                  received_by = :receivedBy,
                  recipient_contact = :recipientContact,
                  attachments_json = :attachmentsJson,
                  total_expected_amount = :totalExpected,
                  emergency_release = :emergencyRelease,
                  status = IF(status = 'REVERSED', 'DRAFT', status),
                  is_reversed = IF(status = 'REVERSED', 0, is_reversed),
                  updated_by = :userId
            WHERE id = :id AND company_id = :companyId`,
          {
            id,
            companyId,
            issueDate: body.issue_date || existing.issue_date,
            issueTime: body.issue_time ?? existing.issue_time,
            customerId: body.customer_id ? Number(body.customer_id) : null,
            deliveryAddress: body.delivery_address || null,
            warehouseId: Number(body.warehouse_id || existing.warehouse_id),
            issueCategory: body.issue_category || existing.issue_category,
            referenceNo: body.reference_no || null,
            reason: body.reason || null,
            remarks: body.remarks || null,
            requestedBy: body.requested_by || null,
            authorizedBy: body.authorized_by || null,
            authDate: body.authorization_date ? String(body.authorization_date).slice(0, 10) : null,
            issuedBy: body.issued_by || null,
            receivedBy: body.received_by || null,
            recipientContact: body.recipient_contact || null,
            attachmentsJson: JSON.stringify(Array.isArray(body.attachments) ? body.attachments : []),
            totalExpected: Math.round(totalExpected * 100) / 100,
            emergencyRelease: body.emergency_release !== undefined ? (body.emergency_release ? 1 : 0) : Number(existing.emergency_release || 0),
            userId,
          },
        );

        if (Array.isArray(body.lines)) {
          await conn.execute(`DELETE FROM sal_issue_note_lines WHERE sin_id = :id`, { id });
          for (const l of body.lines) {
            if (!l.item_id) continue;
            const qtyReq = Number(l.qty_requested || 0);
            const qtyApp = Number(l.qty_approved ?? qtyReq);
            const qtyIss = Number(l.qty_issued ?? qtyApp);
            const unitPrice = Number(l.unit_price || 0);
            await conn.execute(
              `INSERT INTO sal_issue_note_lines
                 (sin_id, item_id, uom, available_stock_snapshot, qty_requested, qty_approved, qty_issued, unit_price, expected_amount, batch_id, remarks)
               VALUES
                 (:sinId, :itemId, :uom, :avail, :qtyReq, :qtyApp, :qtyIss, :unitPrice, :expAmt, :batchId, :remarks)`,
              {
                sinId: id,
                itemId: Number(l.item_id),
                uom: l.uom || "PCS",
                avail: Number(l.available_stock_snapshot || 0),
                qtyReq,
                qtyApp,
                qtyIss,
                unitPrice,
                expAmt: Math.round(qtyIss * unitPrice * 100) / 100,
                batchId: l.batch_id ? Number(l.batch_id) : null,
                remarks: l.remarks || null,
              },
            );
          }
        }

        await conn.commit();
        res.json({ id, status: existing.status });
      } catch (err) {
        await conn.rollback().catch(() => {});
        next(err);
      } finally {
        conn.release();
      }
    },
  );

  /**
   * POST /api/sales/issue-notes/:id/submit
   */
  router.post(
    "/:id/submit",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(MANAGE_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};
        const id = Number(req.params.id);
        const [sin] = await query(
          `SELECT id, status FROM sal_issue_notes WHERE id = :id AND company_id = :companyId LIMIT 1`,
          { id, companyId },
        );
        if (!sin) throw httpError(404, "NOT_FOUND", "Sales Issue Note not found");
        if (!["DRAFT", "REJECTED"].includes(sin.status)) {
          throw httpError(400, "INVALID_STATE", "Only Draft or Rejected SINs can be submitted");
        }
        await query(
          `UPDATE sal_issue_notes SET status = 'SUBMITTED', rejection_reason = NULL WHERE id = :id AND company_id = :companyId`,
          { id, companyId },
        );
        res.json({ id, status: "SUBMITTED" });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /api/sales/issue-notes/:id/approve
   */
  router.post(
    "/:id/approve",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(APPROVE_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};
        const userId = req.user?.id || req.user?.sub || null;
        const id = Number(req.params.id);
        const [sin] = await query(
          `SELECT id, status, created_by FROM sal_issue_notes WHERE id = :id AND company_id = :companyId LIMIT 1`,
          { id, companyId },
        );
        if (!sin) throw httpError(404, "NOT_FOUND", "Sales Issue Note not found");
        if (sin.status !== "SUBMITTED") {
          throw httpError(400, "INVALID_STATE", "Only Submitted SINs can be approved");
        }
        await query(
          `UPDATE sal_issue_notes
              SET status = 'APPROVED',
                  approved_by = :userId,
                  approved_at = NOW(),
                  authorized_by = COALESCE(authorized_by, :authName),
                  authorization_date = COALESCE(authorization_date, CURDATE())
            WHERE id = :id AND company_id = :companyId`,
          { id, companyId, userId, authName: req.user?.username || req.user?.name || "Approver" },
        );
        res.json({ id, status: "APPROVED" });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /api/sales/issue-notes/:id/reject
   */
  router.post(
    "/:id/reject",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(APPROVE_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};
        const userId = req.user?.id || req.user?.sub || null;
        const id = Number(req.params.id);
        const reason = String(req.body?.reason || "").trim();
        if (!reason) throw httpError(400, "VALIDATION_ERROR", "Rejection reason is required");

        await query(
          `UPDATE sal_issue_notes
              SET status = 'REJECTED', rejected_by = :userId, rejected_at = NOW(), rejection_reason = :reason
            WHERE id = :id AND company_id = :companyId AND status = 'SUBMITTED'`,
          { id, companyId, userId, reason },
        );
        res.json({ id, status: "REJECTED" });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /api/sales/issue-notes/:id/post
   * Confirm warehouse physical release & deduct inventory ONCE via allocateFromBatchesTx.
   */
  router.post(
    "/:id/post",
    requireAuth,
    requireCompanyScope,
    requireBranchScope,
    requireAnyPermission(POST_PERMS),
    async (req, res, next) => {
      await ensureSalesIssueNoteTables();
      await ensureStockBalancesWarehouseInfrastructure();
      const conn = await pool.getConnection();
      try {
        const { companyId, branchId = null } = req.scope || {};
        const userId = req.user?.id || req.user?.sub || null;
        const id = Number(req.params.id);
        const { lines: confirmedLines, issued_by, received_by, recipient_contact, emergency_release } = req.body || {};

        await conn.beginTransaction();
        const [sinRows] = await conn.execute(
          `SELECT * FROM sal_issue_notes WHERE id = :id AND company_id = :companyId LIMIT 1 FOR UPDATE`,
          { id, companyId },
        );
        const sin = sinRows?.[0];
        if (!sin) throw httpError(404, "NOT_FOUND", "Sales Issue Note not found");
        if (sin.status === "POSTED") throw httpError(400, "ALREADY_POSTED", "Sales Issue Note is already posted");

        if (sin.status !== "APPROVED" && !emergency_release) {
          throw httpError(400, "APPROVAL_REQUIRED", "SIN must be approved before warehouse issue and posting");
        }

        const [settingsRows] = await conn.execute(
          `SELECT allow_negative_stock FROM sal_issue_note_settings WHERE company_id = :companyId LIMIT 1`,
          { companyId },
        );
        const allowNeg = Number(settingsRows?.[0]?.allow_negative_stock || 0) === 1;

        const [lineRows] = await conn.execute(
          `SELECT * FROM sal_issue_note_lines WHERE sin_id = :id ORDER BY id ASC FOR UPDATE`,
          { id },
        );

        let totalExpected = 0;
        for (const l of lineRows) {
          const override = Array.isArray(confirmedLines)
            ? confirmedLines.find((cl) => Number(cl.id) === Number(l.id))
            : null;
          const qtyIssued = override ? Number(override.qty_issued ?? l.qty_issued) : Number(l.qty_issued);
          if (qtyIssued <= 0) continue;

          if (!allowNeg) {
            const [sbRows] = await conn.execute(
              `SELECT COALESCE(qty, 0) AS qty FROM inv_stock_balances
                WHERE company_id = :companyId AND warehouse_id = :warehouseId AND item_id = :itemId
                LIMIT 1 FOR UPDATE`,
              { companyId, warehouseId: sin.warehouse_id, itemId: l.item_id },
            );
            const avail = Number(sbRows?.[0]?.qty || 0);
            if (avail < qtyIssued) {
              throw httpError(
                400,
                "INSUFFICIENT_STOCK",
                `Insufficient warehouse stock for item #${l.item_id}. Available: ${avail}, Requested to issue: ${qtyIssued}`,
              );
            }
          }

          const expAmt = Math.round(qtyIssued * Number(l.unit_price || 0) * 100) / 100;
          totalExpected += expAmt;

          await conn.execute(
            `UPDATE sal_issue_note_lines SET qty_issued = :qtyIssued, expected_amount = :expAmt WHERE id = :lineId`,
            { qtyIssued, expAmt, lineId: l.id },
          );

          await allocateFromBatchesTx(conn, {
            companyId,
            branchId: sin.branch_id || branchId,
            warehouseId: sin.warehouse_id,
            itemId: l.item_id,
            qty: qtyIssued,
            refType: "SIN",
            refId: sin.id,
            refDate: toYmd(sin.issue_date),
            preferredBatchId: l.batch_id || null,
          });
        }

        await conn.execute(
          `UPDATE sal_issue_notes
              SET status = 'POSTED',
                  issued_by = COALESCE(:issuedBy, issued_by),
                  issued_by_id = COALESCE(issued_by_id, :userId),
                  received_by = COALESCE(:receivedBy, received_by),
                  recipient_contact = COALESCE(:recipientContact, recipient_contact),
                  emergency_release = :emergencyRelease,
                  total_expected_amount = :totalExpected,
                  posted_by = :userId,
                  posted_at = NOW()
            WHERE id = :id AND company_id = :companyId`,
          {
            id,
            companyId,
            issuedBy: issued_by || req.user?.username || null,
            receivedBy: received_by || null,
            recipientContact: recipient_contact || null,
            emergencyRelease: emergency_release ? 1 : 0,
            totalExpected: Math.round(totalExpected * 100) / 100,
            userId,
          },
        );

        await conn.commit();
        res.json({ id, status: "POSTED" });
      } catch (err) {
        await conn.rollback().catch(() => {});
        next(err);
      } finally {
        conn.release();
      }
    },
  );

  /**
   * POST /api/sales/issue-notes/:id/convert-to-order
   * Converts full or partial issued quantities into a Sales Order + pre-fulfilled Delivery Note
   * WITHOUT deducting inventory a second time.
   */
  router.post(
    "/:id/convert-to-order",
    requireAuth,
    requireCompanyScope,
    requireBranchScope,
    requireAnyPermission(CONVERT_PERMS),
    async (req, res, next) => {
      await ensureSalesIssueNoteTables();
      await ensureSalesOrderColumns();
      await ensureDeliveryTables();
      const conn = await pool.getConnection();
      try {
        const { companyId, branchId = null, branchIdsStr = "" } = req.scope || {};
        const userId = req.user?.id || req.user?.sub || null;
        const id = Number(req.params.id);
        const body = req.body || {};

        await conn.beginTransaction();
        const [sinRows] = await conn.execute(
          `SELECT * FROM sal_issue_notes WHERE id = :id AND company_id = :companyId LIMIT 1 FOR UPDATE`,
          { id, companyId },
        );
        const sin = sinRows?.[0];
        if (!sin) throw httpError(404, "NOT_FOUND", "Sales Issue Note not found");
        if (sin.status !== "POSTED" || Number(sin.is_reversed) === 1) {
          throw httpError(400, "INVALID_STATE", "Only active posted SINs can be converted to a Sales Order");
        }
        if (!sin.customer_id && !body.customer_id) {
          throw httpError(400, "VALIDATION_ERROR", "Customer is required to convert to a Sales Order");
        }

        const [lineRows] = await conn.execute(
          `SELECT l.*,
                  COALESCE((SELECT SUM(a.allocated_qty) FROM sal_issue_note_allocations a WHERE a.sin_line_id = l.id AND a.conversion_type IN ('SALES_ORDER', 'DIRECT_INVOICE')), 0) AS allocated_qty
             FROM sal_issue_note_lines l
            WHERE l.sin_id = :id
            ORDER BY l.id ASC
            FOR UPDATE`,
          { id },
        );

        const reqLines = Array.isArray(body.lines) && body.lines.length > 0 ? body.lines : null;
        const convertItems = [];
        for (const l of lineRows) {
          const remaining = Math.max(0, Number(l.qty_issued) - Number(l.allocated_qty || 0));
          if (remaining <= 0) continue;
          const reqMatch = reqLines ? reqLines.find((rl) => Number(rl.sin_line_id) === Number(l.id)) : null;
          if (reqLines && !reqMatch) continue;
          const qtyToConvert = reqMatch ? Number(reqMatch.qty || 0) : remaining;
          if (qtyToConvert <= 0) continue;
          if (qtyToConvert > remaining + 0.0001) {
            throw httpError(
              400,
              "EXCEEDS_ISSUED_QTY",
              `Cannot convert ${qtyToConvert} for item #${l.item_id}; only ${remaining} remaining.`,
            );
          }
          const unitPrice = reqMatch?.unit_price != null ? Number(reqMatch.unit_price) : Number(l.unit_price || 0);
          const discountPercent = Number(reqMatch?.discount_percent || 0);
          const taxAmt = Number(reqMatch?.tax_amount || 0);
          const net = qtyToConvert * unitPrice * (1 - discountPercent / 100);
          convertItems.push({
            sinLine: l,
            qty: qtyToConvert,
            unit_price: unitPrice,
            discount_percent: discountPercent,
            net_amount: net,
            tax_amount: taxAmt,
            total_amount: net + taxAmt,
          });
        }

        if (convertItems.length === 0) {
          throw httpError(400, "NOTHING_TO_CONVERT", "No remaining issued quantities available to convert");
        }

        const subTotal = convertItems.reduce((s, x) => s + x.net_amount, 0);
        const taxTotal = convertItems.reduce((s, x) => s + x.tax_amount, 0);
        const totalAmount = subTotal + taxTotal;

        const orderNo = await nextSequentialNo("sal_orders", "order_no", "SO", conn);
        const orderDate = body.order_date || new Date().toISOString().slice(0, 10);
        const customerId = Number(body.customer_id || sin.customer_id);

        const [soIns] = await conn.execute(
          `INSERT INTO sal_orders
             (company_id, branch_id, order_no, order_date, customer_id, status, total_amount, sub_total, tax_amount,
              currency_id, exchange_rate, price_type, payment_type, warehouse_id, remarks, sin_id, pre_issued_from_sin, created_by)
           VALUES
             (:companyId, :branchId, :orderNo, DATE(:orderDate), :customerId, 'CONFIRMED', :totalAmount, :subTotal, :taxAmount,
              :currencyId, :exchangeRate, :priceType, :paymentType, :warehouseId, :remarks, :sinId, 1, :userId)`,
          {
            companyId,
            branchId: sin.branch_id || branchId,
            orderNo,
            orderDate,
            customerId,
            totalAmount,
            subTotal,
            taxAmount: taxTotal,
            currencyId: body.currency_id ? Number(body.currency_id) : 4,
            exchangeRate: body.exchange_rate != null ? Number(body.exchange_rate) : 1,
            priceType: body.price_type || "RETAIL",
            paymentType: body.payment_type || "CREDIT",
            warehouseId: sin.warehouse_id,
            remarks: body.remarks || `Converted from ${sin.sin_no}`,
            sinId: sin.id,
            userId,
          },
        );
        const orderId = soIns.insertId;

        // Pre-fulfilled Delivery Note (pre_issued_from_sin = 1, NO allocateFromBatchesTx!)
        const deliveryNo = await nextDeliveryNoTx(conn, { companyId, branchId: sin.branch_id || branchId, branchIdsStr });
        const [delIns] = await conn.execute(
          `INSERT INTO sal_deliveries
             (company_id, branch_id, delivery_no, delivery_date, customer_id, sales_order_id, sin_id, pre_issued_from_sin, remarks, status, created_by)
           VALUES
             (:companyId, :branchId, :deliveryNo, DATE(:issueDate), :customerId, :orderId, :sinId, 1, :remarks, 'DELIVERED', :userId)`,
          {
            companyId,
            branchId: sin.branch_id || branchId,
            deliveryNo,
            issueDate: toYmd(sin.issue_date),
            customerId,
            orderId,
            sinId: sin.id,
            remarks: `Pre-issued via ${sin.sin_no} (no duplicate stock deduction)`,
            userId,
          },
        );
        const deliveryId = delIns.insertId;

        for (const ci of convertItems) {
          const [sodIns] = await conn.execute(
            `INSERT INTO sal_order_details
               (order_id, item_id, qty, unit_price, discount_percent, total_amount, net_amount, tax_amount, uom)
             VALUES
               (:orderId, :itemId, :qty, :unitPrice, :disc, :totalAmt, :netAmt, :taxAmt, :uom)`,
            {
              orderId,
              itemId: ci.sinLine.item_id,
              qty: ci.qty,
              unitPrice: ci.unit_price,
              disc: ci.discount_percent,
              totalAmt: ci.total_amount,
              netAmt: ci.net_amount,
              taxAmt: ci.tax_amount,
              uom: ci.sinLine.uom || "PCS",
            },
          );

          await conn.execute(
            `INSERT INTO sal_delivery_details (delivery_id, item_id, quantity, unit_price, uom)
             VALUES (:deliveryId, :itemId, :qty, :unitPrice, :uom)`,
            {
              deliveryId,
              itemId: ci.sinLine.item_id,
              qty: ci.qty,
              unitPrice: ci.unit_price,
              uom: ci.sinLine.uom || "PCS",
            },
          );

          await conn.execute(
            `INSERT INTO sal_issue_note_allocations
               (company_id, sin_id, sin_line_id, conversion_type, sales_order_id, sales_order_line_id, allocated_qty, created_by)
             VALUES
               (:companyId, :sinId, :sinLineId, 'SALES_ORDER', :orderId, :orderLineId, :qty, :userId)`,
            {
              companyId,
              sinId: sin.id,
              sinLineId: ci.sinLine.id,
              orderId,
              orderLineId: sodIns.insertId,
              qty: ci.qty,
              userId,
            },
          );

          await conn.execute(
            `UPDATE sal_issue_note_lines
                SET qty_converted_so = qty_converted_so + :qty
              WHERE id = :lineId`,
            { qty: ci.qty, lineId: ci.sinLine.id },
          );
        }

        await conn.commit();
        res.status(201).json({
          status: "success",
          sales_order_id: orderId,
          order_no: orderNo,
          delivery_id: deliveryId,
          delivery_no: deliveryNo,
        });
      } catch (err) {
        await conn.rollback().catch(() => {});
        next(err);
      } finally {
        conn.release();
      }
    },
  );

  /**
   * POST /api/sales/issue-notes/:id/convert-to-invoice
   * Directly converts full or partial issued quantities into a posted Sales Invoice
   * WITHOUT deducting inventory a second time.
   */
  router.post(
    "/:id/convert-to-invoice",
    requireAuth,
    requireCompanyScope,
    requireBranchScope,
    requireAnyPermission(CONVERT_PERMS),
    async (req, res, next) => {
      await ensureSalesIssueNoteTables();
      await ensureInvoiceTables();
      const conn = await pool.getConnection();
      try {
        const { companyId, branchId = null, branchIdsStr = "" } = req.scope || {};
        const userId = req.user?.id || req.user?.sub || null;
        const id = Number(req.params.id);
        const body = req.body || {};

        await conn.beginTransaction();
        const [sinRows] = await conn.execute(
          `SELECT * FROM sal_issue_notes WHERE id = :id AND company_id = :companyId LIMIT 1 FOR UPDATE`,
          { id, companyId },
        );
        const sin = sinRows?.[0];
        if (!sin) throw httpError(404, "NOT_FOUND", "Sales Issue Note not found");
        if (sin.status !== "POSTED" || Number(sin.is_reversed) === 1) {
          throw httpError(400, "INVALID_STATE", "Only active posted SINs can be converted to an Invoice");
        }
        if (!sin.customer_id && !body.customer_id) {
          throw httpError(400, "VALIDATION_ERROR", "Customer is required to generate a Sales Invoice");
        }

        const [lineRows] = await conn.execute(
          `SELECT l.*,
                  COALESCE((SELECT SUM(a.allocated_qty) FROM sal_issue_note_allocations a WHERE a.sin_line_id = l.id AND a.conversion_type IN ('SALES_ORDER', 'DIRECT_INVOICE')), 0) AS allocated_qty
             FROM sal_issue_note_lines l
            WHERE l.sin_id = :id
            ORDER BY l.id ASC
            FOR UPDATE`,
          { id },
        );

        const reqLines = Array.isArray(body.lines) && body.lines.length > 0 ? body.lines : null;
        const invoiceItems = [];
        for (const l of lineRows) {
          const remaining = Math.max(0, Number(l.qty_issued) - Number(l.allocated_qty || 0));
          if (remaining <= 0) continue;
          const reqMatch = reqLines ? reqLines.find((rl) => Number(rl.sin_line_id) === Number(l.id)) : null;
          if (reqLines && !reqMatch) continue;
          const qtyToInvoice = reqMatch ? Number(reqMatch.qty || 0) : remaining;
          if (qtyToInvoice <= 0) continue;
          if (qtyToInvoice > remaining + 0.0001) {
            throw httpError(
              400,
              "EXCEEDS_ISSUED_QTY",
              `Cannot invoice ${qtyToInvoice} for item #${l.item_id}; only ${remaining} unallocated remaining.`,
            );
          }
          const unitPrice = reqMatch?.unit_price != null ? Number(reqMatch.unit_price) : Number(l.unit_price || 0);
          const discountPercent = Number(reqMatch?.discount_percent || 0);
          const taxAmt = Number(reqMatch?.tax_amount || 0);
          const net = qtyToInvoice * unitPrice * (1 - discountPercent / 100);
          invoiceItems.push({
            sinLine: l,
            qty: qtyToInvoice,
            unit_price: unitPrice,
            discount_percent: discountPercent,
            net_amount: net,
            tax_amount: taxAmt,
            total_amount: net + taxAmt,
          });
        }

        if (invoiceItems.length === 0) {
          throw httpError(400, "NOTHING_TO_INVOICE", "No remaining issued quantities available to invoice directly");
        }

        const subTotal = invoiceItems.reduce((s, x) => s + x.net_amount, 0);
        const taxTotal = invoiceItems.reduce((s, x) => s + x.tax_amount, 0);
        const grandTotal = subTotal + taxTotal;
        const discountTotal = invoiceItems.reduce(
          (s, x) => s + (x.qty * x.unit_price * x.discount_percent) / 100,
          0,
        );

        const invoiceNo = await nextInvoiceNoTx(conn, { companyId, branchId: sin.branch_id || branchId, branchIdsStr });
        const invoiceDate = body.invoice_date || new Date().toISOString().slice(0, 10);
        const customerId = Number(body.customer_id || sin.customer_id);
        const pStatus = grandTotal <= 0 ? "PAID" : "UNPAID";

        const [invIns] = await conn.execute(
          `INSERT INTO sal_invoices
             (company_id, branch_id, invoice_no, invoice_date, customer_id, payment_status, status,
              total_amount, net_amount, balance_amount, tax_amount, price_type, payment_type,
              currency_id, exchange_rate, warehouse_id, sin_id, pre_issued_from_sin, remarks, payment_terms, created_by)
           VALUES
             (:companyId, :branchId, :invoiceNo, DATE(:invoiceDate), :customerId, :pStatus, 'POSTED',
              :totalAmt, :netAmt, :balAmt, :taxAmt, :priceType, :paymentType,
              :currencyId, :exchangeRate, :warehouseId, :sinId, 1, :remarks, :paymentTerms, :userId)`,
          {
            companyId,
            branchId: sin.branch_id || branchId,
            invoiceNo,
            invoiceDate,
            customerId,
            pStatus,
            totalAmt: grandTotal,
            netAmt: grandTotal,
            balAmt: grandTotal,
            taxAmt: taxTotal,
            priceType: body.price_type || "RETAIL",
            paymentType: body.payment_type || "CREDIT",
            currencyId: body.currency_id ? Number(body.currency_id) : 4,
            exchangeRate: body.exchange_rate != null ? Number(body.exchange_rate) : 1,
            warehouseId: sin.warehouse_id,
            sinId: sin.id,
            remarks: body.remarks || `Direct invoice from ${sin.sin_no}`,
            paymentTerms: body.payment_terms || "Net 30",
            userId,
          },
        );
        const invoiceId = invIns.insertId;

        for (const ii of invoiceItems) {
          const [invLineIns] = await conn.execute(
            `INSERT INTO sal_invoice_details
               (invoice_id, item_id, quantity, unit_price, discount_percent, tax_amount, total_amount, net_amount)
             VALUES
               (:invoiceId, :itemId, :qty, :unitPrice, :disc, :taxAmt, :totalAmt, :netAmt)`,
            {
              invoiceId,
              itemId: ii.sinLine.item_id,
              qty: ii.qty,
              unitPrice: ii.unit_price,
              disc: ii.discount_percent,
              taxAmt: ii.tax_amount,
              totalAmt: ii.total_amount,
              netAmt: ii.net_amount,
            },
          );

          await conn.execute(
            `INSERT INTO sal_issue_note_allocations
               (company_id, sin_id, sin_line_id, conversion_type, invoice_id, invoice_line_id, allocated_qty, created_by)
             VALUES
               (:companyId, :sinId, :sinLineId, 'DIRECT_INVOICE', :invoiceId, :invoiceLineId, :qty, :userId)`,
            {
              companyId,
              sinId: sin.id,
              sinLineId: ii.sinLine.id,
              invoiceId,
              invoiceLineId: invLineIns.insertId,
              qty: ii.qty,
              userId,
            },
          );

          await conn.execute(
            `UPDATE sal_issue_note_lines
                SET qty_invoiced = qty_invoiced + :qty
              WHERE id = :lineId`,
            { qty: ii.qty, lineId: ii.sinLine.id },
          );
        }

        // Post Revenue / AR / Tax voucher (NO inventory deduction)
        await createPostedSalesVoucherForInvoiceTx(conn, {
          companyId,
          branchId: sin.branch_id || branchId,
          branchIdsStr,
          invoiceId,
          invoiceNo,
          invoiceDate,
          customerId,
          grandTotal,
          baseTotal: subTotal,
          taxTotal,
          discountTotal,
          currencyId: null,
          exchangeRate: 1,
          createdBy: userId,
          lineTaxes: [],
          itemLines: invoiceItems.map((ii) => ({
            item_id: ii.sinLine.item_id,
            quantity: ii.qty,
            unit_price: ii.unit_price,
            discount_percent: ii.discount_percent,
          })),
          remarks: `Direct invoice from ${sin.sin_no}`,
        });

        await conn.commit();
        res.status(201).json({
          status: "success",
          invoice_id: invoiceId,
          invoice_no: invoiceNo,
        });
      } catch (err) {
        await conn.rollback().catch(() => {});
        next(err);
      } finally {
        conn.release();
      }
    },
  );

  /**
   * POST /api/sales/issue-notes/:id/investigate
   */
  router.post(
    "/:id/investigate",
    requireAuth,
    requireCompanyScope,
    requireAnyPermission(APPROVE_PERMS),
    async (req, res, next) => {
      try {
        await ensureSalesIssueNoteTables();
        const { companyId } = req.scope || {};
        const id = Number(req.params.id);
        const { under_investigation, investigation_notes } = req.body || {};
        await query(
          `UPDATE sal_issue_notes
              SET under_investigation = :flag, investigation_notes = :notes
            WHERE id = :id AND company_id = :companyId`,
          { id, companyId, flag: under_investigation ? 1 : 0, notes: investigation_notes || null },
        );
        res.json({ id, under_investigation: Boolean(under_investigation) });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /api/sales/issue-notes/:id/reverse
   * Reverses a posted SIN that has NOT been converted or invoiced, restoring batch & warehouse stock.
   */
  router.post(
    "/:id/reverse",
    requireAuth,
    requireCompanyScope,
    requireBranchScope,
    requireAnyPermission(REVERSE_PERMS),
    async (req, res, next) => {
      await ensureSalesIssueNoteTables();
      const conn = await pool.getConnection();
      try {
        const { companyId, branchId = null } = req.scope || {};
        const userId = req.user?.id || req.user?.sub || null;
        const id = Number(req.params.id);
        const reason = String(req.body?.reason || "").trim();
        if (!reason) throw httpError(400, "VALIDATION_ERROR", "Reversal reason is required");

        await conn.beginTransaction();
        const [sinRows] = await conn.execute(
          `SELECT * FROM sal_issue_notes WHERE id = :id AND company_id = :companyId LIMIT 1 FOR UPDATE`,
          { id, companyId },
        );
        const sin = sinRows?.[0];
        if (!sin) throw httpError(404, "NOT_FOUND", "Sales Issue Note not found");
        if (sin.status !== "POSTED" || Number(sin.is_reversed) === 1) {
          throw httpError(400, "INVALID_STATE", "Only active posted SINs can be reversed");
        }

        const [lineRows] = await conn.execute(
          `SELECT * FROM sal_issue_note_lines WHERE sin_id = :id FOR UPDATE`,
          { id },
        );
        const hasLinkedDocs = lineRows.some(
          (l) => Number(l.qty_converted_so || 0) > 0 || Number(l.qty_invoiced || 0) > 0,
        );
        if (hasLinkedDocs) {
          throw httpError(
            400,
            "HAS_LINKED_DOCS",
            "Cannot reverse SIN with converted Sales Orders or Invoices. Cancel/credit linked documents first.",
          );
        }

        // Restore batch quantities & stock balances from original SIN movements
        const [movs] = await conn.execute(
          `SELECT * FROM inv_batch_movements
            WHERE company_id = :companyId AND ref_type = 'SIN' AND ref_id = :id`,
          { companyId, id },
        );
        for (const m of movs || []) {
          if (m.batch_id) {
            await conn.execute(
              `UPDATE inv_item_batches SET qty = qty + :qty WHERE id = :batchId`,
              { qty: Number(m.qty || 0), batchId: m.batch_id },
            );
          }
          await conn.execute(
            `INSERT INTO inv_batch_movements
               (company_id, branch_id, item_id, batch_id, movement_type, qty, ref_type, ref_id, ref_date, remarks)
             VALUES
               (:companyId, :branchId, :itemId, :batchId, 'IN', :qty, 'SIN_REVERSAL', :id, CURDATE(), :remarks)`,
            {
              companyId,
              branchId: sin.branch_id || branchId,
              itemId: m.item_id,
              batchId: m.batch_id,
              qty: Number(m.qty || 0),
              id,
              remarks: `Reversal of ${sin.sin_no}: ${reason}`,
            },
          );
        }

        for (const l of lineRows) {
          if (Number(l.qty_issued || 0) > 0) {
            await conn.execute(
              `UPDATE inv_stock_balances
                  SET qty = qty + :qty, updated_at = NOW()
                WHERE company_id = :companyId AND warehouse_id = :warehouseId AND item_id = :itemId`,
              { qty: Number(l.qty_issued), companyId, warehouseId: sin.warehouse_id, itemId: l.item_id },
            );
          }
        }

        await conn.execute(
          `UPDATE sal_issue_notes
              SET status = 'REVERSED',
                  is_reversed = 1,
                  reversal_reason = :reason,
                  reversed_by = :userId,
                  reversed_at = NOW()
            WHERE id = :id AND company_id = :companyId`,
          { id, companyId, reason, userId },
        );

        await conn.commit();
        res.json({ id, status: "REVERSED" });
      } catch (err) {
        await conn.rollback().catch(() => {});
        next(err);
      } finally {
        conn.release();
      }
    },
  );

  return router;
}
