/**
 * @fileoverview Automated System Backup Scheduler
 * Runs inside the Express server process and checks every 60 seconds whether
 * the configured backup schedule matches the current local server time.
 *
 * Defaults:
 *   - Enabled: true (`BACKUP_AUTO_ENABLED` !== '0')
 *   - Frequency: DAILY (`BACKUP_SCHEDULE_FREQUENCY` = 'DAILY' | 'WEEKLY' | 'MONTHLY')
 *   - Time: 00:00 (12:00 AM) (`BACKUP_SCHEDULE_TIME` = 'HH:MM')
 *   - Retention: 7 days (`BACKUP_RETENTION_DAYS` = '7')
 *   - Mode: BOTH (`BACKUP_MODE` = 'BOTH' | 'CLOUD_ONLY' | 'LOCAL_ONLY')
 */

import { query } from "../db/pool.js";
import { loadBackupDbConfig, runBackup } from "../scripts/backup.js";

let schedulerInterval = null;
let backupInProgress = false;
let lastTriggeredSlotKey = "";

async function upsertBackupStatusSetting(key, value) {
  try {
    const existing = await query(
      `SELECT id FROM adm_system_settings
        WHERE (company_id = 1 OR company_id IS NULL)
          AND branch_id IS NULL
          AND setting_key = :key
        ORDER BY id DESC LIMIT 1`,
      { key },
    );
    if (existing && existing.length > 0) {
      await query(
        `UPDATE adm_system_settings SET setting_value = :value WHERE id = :id`,
        { id: existing[0].id, value: String(value) },
      );
    } else {
      await query(
        `INSERT INTO adm_system_settings (company_id, branch_id, setting_key, setting_value)
         VALUES (1, NULL, :key, :value)`,
        { key, value: String(value) },
      );
    }
  } catch {
    // Non-fatal
  }
}

function parseScheduleTime(timeStr) {
  const m = String(timeStr || "00:00")
    .trim()
    .match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return { hour: 0, minute: 0 };
  const hour = Math.min(23, Math.max(0, parseInt(m[1], 10)));
  const minute = Math.min(59, Math.max(0, parseInt(m[2], 10)));
  return { hour, minute };
}

async function checkAndRunScheduledBackup() {
  if (backupInProgress) return;
  try {
    const cfg = await loadBackupDbConfig();
    const enabled =
      cfg.BACKUP_AUTO_ENABLED === undefined || cfg.BACKUP_AUTO_ENABLED === ""
        ? true
        : cfg.BACKUP_AUTO_ENABLED === "1" || cfg.BACKUP_AUTO_ENABLED === "true";
    if (!enabled) return;

    const frequency = String(cfg.BACKUP_SCHEDULE_FREQUENCY || "DAILY").toUpperCase();
    const { hour, minute } = parseScheduleTime(cfg.BACKUP_SCHEDULE_TIME || "00:00");
    const scheduleDay = parseInt(cfg.BACKUP_SCHEDULE_DAY || "0", 10) || 0;
    const mode = String(cfg.BACKUP_MODE || "BOTH").toUpperCase();

    const now = new Date();
    if (now.getHours() !== hour || now.getMinutes() !== minute) return;

    if (frequency === "WEEKLY" && now.getDay() !== scheduleDay) return;
    if (frequency === "MONTHLY" && now.getDate() !== Math.max(1, Math.min(28, scheduleDay || 1))) {
      return;
    }

    const slotKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}_${hour}:${minute}`;
    if (lastTriggeredSlotKey === slotKey) return;
    lastTriggeredSlotKey = slotKey;

    backupInProgress = true;
    console.log(
      `[BackupScheduler] Triggering scheduled ${frequency} backup at ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} (mode=${mode})`,
    );

    const localOnly = mode === "LOCAL_ONLY";
    const cloudOnly = mode === "CLOUD_ONLY";

    try {
      const res = await runBackup(false, localOnly, cloudOnly);
      await upsertBackupStatusSetting("BACKUP_LAST_RUN_AT", new Date().toISOString());
      await upsertBackupStatusSetting("BACKUP_LAST_STATUS", "SUCCESS");
      await upsertBackupStatusSetting(
        "BACKUP_LAST_MESSAGE",
        `Uploaded to: ${(res.providers || []).join(", ") || "Local Only"}${res.warnings?.length ? ` (Warnings: ${res.warnings.join("; ")})` : ""}`,
      );
    } catch (err) {
      await upsertBackupStatusSetting("BACKUP_LAST_RUN_AT", new Date().toISOString());
      await upsertBackupStatusSetting("BACKUP_LAST_STATUS", "FAILED");
      await upsertBackupStatusSetting(
        "BACKUP_LAST_MESSAGE",
        String(err?.message || err).slice(0, 400),
      );
    } finally {
      backupInProgress = false;
    }
  } catch (err) {
    backupInProgress = false;
    console.error("[BackupScheduler] Tick error:", err?.message || err);
  }
}

export function startBackupScheduler() {
  if (schedulerInterval) return;
  console.log("[BackupScheduler] Initialized (default: Daily at 00:00 / 12:00 AM, 7-day retention).");
  // Check every 60 seconds
  schedulerInterval = setInterval(checkAndRunScheduledBackup, 60 * 1000);
}
