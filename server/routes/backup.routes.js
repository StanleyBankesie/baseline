import crypto from "crypto";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { google } from "googleapis";
import { requireAuth } from "../middleware/auth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import {
  runBackup,
  testGoogleDriveConnection,
  testS3Connection,
  testBackblazeConnection,
  loadBackupDbConfig,
  normalizeGoogleDriveCredentials,
  createGoogleDriveOAuthClient,
  upsertBackupSetting,
} from "../scripts/backup.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKUP_DIR = path.resolve(__dirname, "..", "backups");

// Short-lived in-memory store for Google Drive OAuth2 CSRF state tokens (15 min TTL)
const gdriveOAuthStates = new Map();
const GDRIVE_OAUTH_STATE_TTL_MS = 15 * 60 * 1000;

function cleanupExpiredOAuthStates() {
  const now = Date.now();
  for (const [k, v] of gdriveOAuthStates.entries()) {
    if (now - v.createdAt > GDRIVE_OAUTH_STATE_TTL_MS) {
      gdriveOAuthStates.delete(k);
    }
  }
}

function renderOAuthPopupHtml({ ok, email = "", error = "" }) {
  const payload = JSON.stringify({
    type: "GDRIVE_OAUTH_RESULT",
    ok: !!ok,
    email: String(email || ""),
    error: String(error || ""),
  });
  const title = ok
    ? "Google Drive Connected"
    : "Google Drive Connection Failed";
  const body = ok
    ? `Successfully connected Google Drive${email ? ` (${email})` : ""}. You can close this window.`
    : `Could not connect Google Drive: ${String(error || "Unknown error")}`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; background: #f8fafc; color: #0f172a; }
    .card { max-width: 460px; margin: 40px auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); }
    h2 { margin: 0 0 8px; color: ${ok ? "#047857" : "#b91c1c"}; font-size: 18px; }
    p { margin: 0; font-size: 14px; line-height: 1.5; color: #334155; }
  </style>
</head>
<body>
  <div class="card">
    <h2>${title}</h2>
    <p>${body.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>
  </div>
  <script>
    (function () {
      var payload = ${payload};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, "*");
        }
      } catch (e) {}
      if (payload.ok) {
        setTimeout(function () { window.close(); }, 1200);
      }
    })();
  </script>
</body>
</html>`;
}

const router = express.Router();
const requireBackupAdmin = [
  requireAuth,
  requirePermission("ADMIN.BACKUPS.MANAGE"),
];

function resolveSafeBackupPath(filename) {
  const clean = String(filename || "").trim();
  if (
    !clean ||
    clean.includes("/") ||
    clean.includes("\\") ||
    clean.includes("..") ||
    !clean.toLowerCase().endsWith(".zip")
  ) {
    return null;
  }
  const resolvedBase = path.resolve(BACKUP_DIR);
  const resolvedFile = path.resolve(resolvedBase, clean);
  if (!resolvedFile.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedFile;
}

// GET /api/backups - List all available backups
router.get("/", ...requireBackupAdmin, async (req, res) => {
  try {
    if (!fs.existsSync(BACKUP_DIR)) {
      return res.json({ backups: [] });
    }
    
    const files = await fs.promises.readdir(BACKUP_DIR);
    const backups = [];
    
    for (const file of files) {
      if (file.endsWith(".zip")) {
        const filePath = path.join(BACKUP_DIR, file);
        const stats = await fs.promises.stat(filePath);
        backups.push({
          filename: file,
          type: file.startsWith("db_") ? "Database" : "Uploads",
          size: stats.size,
          createdAt: stats.mtime
        });
      }
    }
    
    // Sort newest first
    backups.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    
    res.json({ backups });
  } catch (error) {
    console.error("[Backup API] Error listing backups:", error);
    res.status(500).json({ error: "Failed to list backups" });
  }
});

// POST /api/backups/trigger - Trigger manual backup
router.post("/trigger", ...requireBackupAdmin, async (req, res) => {
  // Allow up to 10 minutes for full DB dump + zip + cloud uploads
  req.setTimeout(10 * 60 * 1000);
  res.setTimeout(10 * 60 * 1000);
  try {
    const { localOnly, cloudOnly } = req.body || {};
    // Run backup synchronously for immediate feedback, or asynchronously
    // We will await it to give a definitive response to the admin
    const result = await runBackup(true, !!localOnly, !!cloudOnly);
    res.json({ message: "Backup completed successfully", ...result });
  } catch (error) {
    console.error("[Backup API] Error triggering backup:", error);
    const statusCode =
      error.message.includes("No cloud storage configurations") ||
      error.message.includes("Missing DB env vars")
        ? 400
        : 500;
    res.status(statusCode).json({ error: "Failed to trigger backup", details: error.message });
  }
});

// POST /api/backups/test-gdrive - Test Google Drive credentials and folder access
router.post("/test-gdrive", ...requireBackupAdmin, async (req, res) => {
  try {
    const result = await testGoogleDriveConnection(req.body || {});
    res.json({ ok: true, ...result });
  } catch (error) {
    console.error("[Backup API] Google Drive test failed:", error);
    res.status(400).json({
      ok: false,
      error: "Google Drive connection failed",
      details: error.message,
    });
  }
});

// POST /api/backups/gdrive/oauth/url - Generate Google OAuth 2.0 consent URL
router.post("/gdrive/oauth/url", ...requireBackupAdmin, async (req, res) => {
  try {
    cleanupExpiredOAuthStates();
    const dbConfig = await loadBackupDbConfig();
    const norm = normalizeGoogleDriveCredentials({
      authMode: "oauth",
      oauthClientId:
        req.body?.client_id ||
        req.body?.oauth_client_id ||
        dbConfig.BACKUP_GDRIVE_OAUTH_CLIENT_ID ||
        process.env.GDRIVE_OAUTH_CLIENT_ID,
      oauthClientSecret:
        req.body?.client_secret ||
        req.body?.oauth_client_secret ||
        dbConfig.BACKUP_GDRIVE_OAUTH_CLIENT_SECRET ||
        process.env.GDRIVE_OAUTH_CLIENT_SECRET,
    });

    if (!norm.oauthClientId || !norm.oauthClientSecret) {
      return res.status(400).json({
        ok: false,
        error:
          "OAuth Client ID and Client Secret are required before connecting Google Drive.",
      });
    }

    const proto = req.headers["x-forwarded-proto"] || req.protocol || "http";
    const host = req.headers["x-forwarded-host"] || req.get("host");
    const defaultRedirectUri = `${proto}://${host}/api/backups/gdrive/oauth/callback`;
    const redirectUri = String(
      req.body?.redirect_uri || defaultRedirectUri,
    ).trim();

    const state = crypto.randomBytes(24).toString("hex");
    gdriveOAuthStates.set(state, {
      clientId: norm.oauthClientId,
      clientSecret: norm.oauthClientSecret,
      redirectUri,
      createdAt: Date.now(),
    });

    const oauth2Client = createGoogleDriveOAuthClient(
      norm.oauthClientId,
      norm.oauthClientSecret,
      redirectUri,
    );

    const authUrl = oauth2Client.generateAuthUrl({
      access_type: "offline",
      prompt: "consent",
      scope: ["https://www.googleapis.com/auth/drive"],
      state,
    });

    res.json({ ok: true, authUrl, redirectUri });
  } catch (error) {
    console.error("[Backup API] Google Drive OAuth URL error:", error);
    res.status(400).json({
      ok: false,
      error: error.message || "Failed to generate Google OAuth URL",
    });
  }
});

// GET /api/backups/gdrive/oauth/callback - Handle Google OAuth 2.0 redirect
router.get("/gdrive/oauth/callback", async (req, res) => {
  try {
    cleanupExpiredOAuthStates();
    const { code, state, error: oauthErr, error_description } = req.query || {};

    if (oauthErr) {
      return res.status(400).send(
        renderOAuthPopupHtml({
          ok: false,
          error: error_description || oauthErr,
        }),
      );
    }

    if (!code || !state || !gdriveOAuthStates.has(String(state))) {
      return res.status(400).send(
        renderOAuthPopupHtml({
          ok: false,
          error:
            "Invalid or expired OAuth state. Please close this window and click 'Connect Google Drive' again.",
        }),
      );
    }

    const pending = gdriveOAuthStates.get(String(state));
    gdriveOAuthStates.delete(String(state));

    const oauth2Client = createGoogleDriveOAuthClient(
      pending.clientId,
      pending.clientSecret,
      pending.redirectUri,
    );

    const { tokens } = await oauth2Client.getToken(String(code));
    oauth2Client.setCredentials(tokens);

    const dbConfig = await loadBackupDbConfig();
    const refreshToken =
      tokens.refresh_token || dbConfig.BACKUP_GDRIVE_OAUTH_REFRESH_TOKEN || "";

    if (!refreshToken) {
      return res.status(400).send(
        renderOAuthPopupHtml({
          ok: false,
          error:
            "Google did not return a Refresh Token. Remove this app from your Google Account permissions (myaccount.google.com/permissions) and try connecting again.",
        }),
      );
    }

    let email = "";
    try {
      const drive = google.drive({ version: "v3", auth: oauth2Client });
      const about = await drive.about.get({ fields: "user(emailAddress)" });
      email = about?.data?.user?.emailAddress || "";
    } catch {
      // Non-fatal
    }

    await upsertBackupSetting("BACKUP_GDRIVE_AUTH_MODE", "oauth");
    await upsertBackupSetting(
      "BACKUP_GDRIVE_OAUTH_CLIENT_ID",
      pending.clientId,
    );
    await upsertBackupSetting(
      "BACKUP_GDRIVE_OAUTH_CLIENT_SECRET",
      pending.clientSecret,
    );
    await upsertBackupSetting(
      "BACKUP_GDRIVE_OAUTH_REFRESH_TOKEN",
      refreshToken,
    );
    if (email) {
      await upsertBackupSetting("BACKUP_GDRIVE_OAUTH_EMAIL", email);
    }

    return res.send(renderOAuthPopupHtml({ ok: true, email }));
  } catch (error) {
    console.error("[Backup API] Google Drive OAuth callback error:", error);
    const msg =
      error?.response?.data?.error_description ||
      error?.response?.data?.error?.message ||
      error?.message ||
      "Failed to exchange Google OAuth code";
    return res.status(400).send(renderOAuthPopupHtml({ ok: false, error: msg }));
  }
});

// POST /api/backups/gdrive/oauth/disconnect - Clear saved Google OAuth refresh token
router.post("/gdrive/oauth/disconnect", ...requireBackupAdmin, async (req, res) => {
  try {
    await upsertBackupSetting("BACKUP_GDRIVE_OAUTH_REFRESH_TOKEN", "");
    await upsertBackupSetting("BACKUP_GDRIVE_OAUTH_EMAIL", "");
    res.json({ ok: true, message: "Google Drive OAuth account disconnected." });
  } catch (error) {
    console.error("[Backup API] Google Drive OAuth disconnect error:", error);
    res.status(500).json({
      ok: false,
      error: error.message || "Failed to disconnect Google Drive",
    });
  }
});

// POST /api/backups/test-s3 - Test AWS S3 credentials and bucket write access
router.post("/test-s3", ...requireBackupAdmin, async (req, res) => {
  try {
    const result = await testS3Connection(req.body || {});
    res.json({ ok: true, ...result });
  } catch (error) {
    console.error("[Backup API] AWS S3 test failed:", error);
    res.status(400).json({
      ok: false,
      error: "AWS S3 connection failed",
      details: error.message,
    });
  }
});

// POST /api/backups/test-b2 - Test Backblaze B2 credentials and bucket write access
router.post("/test-b2", ...requireBackupAdmin, async (req, res) => {
  try {
    const result = await testBackblazeConnection(req.body || {});
    res.json({ ok: true, ...result });
  } catch (error) {
    console.error("[Backup API] Backblaze B2 test failed:", error);
    res.status(400).json({
      ok: false,
      error: "Backblaze B2 connection failed",
      details: error.message,
    });
  }
});

// GET /api/backups/download/:filename - Download specific backup
router.get("/download/:filename", ...requireBackupAdmin, (req, res) => {
  try {
    const filePath = resolveSafeBackupPath(req.params.filename);
    if (!filePath) {
      return res.status(400).json({ error: "Invalid filename" });
    }
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Backup file not found" });
    }
    res.download(filePath);
  } catch (error) {
    console.error("[Backup API] Error downloading backup:", error);
    res.status(500).json({ error: "Failed to download backup" });
  }
});

// DELETE /api/backups/:filename - Delete specific backup
router.delete("/:filename", ...requireBackupAdmin, async (req, res) => {
  try {
    const filePath = resolveSafeBackupPath(req.params.filename);
    if (!filePath) {
      return res.status(400).json({ error: "Invalid filename" });
    }
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Backup file not found" });
    }
    await fs.promises.unlink(filePath);
    res.json({ message: "Backup deleted successfully" });
  } catch (error) {
    console.error("[Backup API] Error deleting backup:", error);
    res.status(500).json({ error: "Failed to delete backup" });
  }
});

export default router;
