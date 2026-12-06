import pool from "../db/pool.js";
import { sendExternalNotification } from "../utils/externalNotification.js";

/**
 * Evaluates a single contract row and sends Email / SMS / WhatsApp alerts
 * to configured users in adm_notification_settings (System Admin -> Settings -> Notifications).
 */
async function dispatchContractExpiryAlert(c) {
  if (!c || !c.end_date) return;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const endDate = new Date(c.end_date);
  endDate.setHours(0, 0, 0, 0);

  const alertDays = Number(c.renewal_alert_days || 30);
  const diffDays = Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));

  if (diffDays > alertDays) return;

  const isExpired = diffDays < 0;
  const trigger = isExpired ? "EXPIRED" : "EXPIRING_SOON";

  const [settings] = await pool.query(
    `SELECT * FROM adm_notification_settings
     WHERE module_code = 'SUPPLIER_CONTRACT' AND status_trigger = ? AND company_id = ?`,
    [trigger, c.company_id]
  );

  if (!settings || settings.length === 0) return;
  const config = settings[0];
  if (config.send_email !== "Y" && config.send_sms !== "Y" && config.send_whatsapp !== "Y") return;
  if (!config.recipients || config.recipients.trim() === "") return;

  const userIds = config.recipients.split(",").map((r) => r.trim()).filter(Boolean);
  if (userIds.length === 0) return;

  const [users] = await pool.query(
    `SELECT email, telephone, full_name, username FROM adm_users
     WHERE id IN (?) AND is_active = 1`,
    [userIds]
  );
  if (!users || users.length === 0) return;

  const titleLabel = c.contract_title ? `${c.contract_title} (${c.contract_no})` : c.contract_no;
  const supplierLabel = c.supplier_name || "Supplier";
  const endDateStr = endDate.toISOString().slice(0, 10);
  const statusDesc = isExpired
    ? `expired on ${endDateStr}`
    : `expiring in ${diffDays} day(s) on ${endDateStr}`;

  const subject = isExpired
    ? `Supplier Contract Expired: ${titleLabel}`
    : `Supplier Contract Expiring Soon: ${titleLabel}`;
  const text = `Alert: Supplier contract "${titleLabel}" with ${supplierLabel} is ${statusDesc}. Please review and take action.`;
  const html = `<p><strong>Supplier Contract Expiry Alert</strong></p><p>Contract <strong>${titleLabel}</strong> with <strong>${supplierLabel}</strong> is ${statusDesc}.</p><p>Please review and take action.</p>`;

  for (const user of users) {
    if (user.email && config.send_email === "Y") {
      await sendExternalNotification({
        type: "email",
        recipientEmail: user.email,
        subject,
        text,
        html,
      }).catch((err) => console.error("[ContractExpiry] Email error:", err?.message || err));
    }

    if (user.telephone) {
      if (config.send_sms === "Y") {
        await sendExternalNotification({
          type: "sms",
          recipientPhone: user.telephone,
          subject,
          text,
        }).catch((err) => console.error("[ContractExpiry] SMS error:", err?.message || err));
      }
      if (config.send_whatsapp === "Y") {
        await sendExternalNotification({
          type: "whatsapp",
          recipientPhone: user.telephone,
          subject,
          text,
        }).catch((err) => console.error("[ContractExpiry] WhatsApp error:", err?.message || err));
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  await pool.query(`UPDATE maint_contracts SET last_notified = NOW() WHERE id = ?`, [c.id]);
}

export async function notifyContractExpiryIfNeeded(contractId) {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM maint_contracts WHERE id = ? AND status != 'CANCELLED' LIMIT 1`,
      [contractId]
    );
    if (rows && rows.length > 0) {
      await dispatchContractExpiryAlert(rows[0]);
    }
  } catch (err) {
    console.error("[ContractExpiry] Error notifying contract:", err?.message || err);
  }
}

export async function runContractExpiryNotifications() {
  console.log("[Cron] Running supplier contract expiry notifications check...");
  try {
    const [contracts] = await pool.query(`
      SELECT *
      FROM maint_contracts
      WHERE end_date IS NOT NULL
        AND status IN ('ACTIVE', 'EXPIRED')
        AND DATEDIFF(end_date, CURDATE()) <= COALESCE(renewal_alert_days, 30)
        AND (last_notified IS NULL OR DATEDIFF(CURDATE(), DATE(last_notified)) >= 2)
    `);

    if (!contracts || contracts.length === 0) {
      console.log("[Cron] No supplier contracts require expiry notifications at this time.");
      return;
    }

    console.log(`[Cron] Found ${contracts.length} supplier contract(s) to notify.`);
    for (const c of contracts) {
      await dispatchContractExpiryAlert(c);
    }
    console.log("[Cron] Supplier contract expiry notifications check completed.");
  } catch (err) {
    console.error("[Cron] Error running supplier contract expiry notifications:", err);
  }
}
