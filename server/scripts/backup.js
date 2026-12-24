/**
 * @file backup.js
 * Automated and manual database backup engine.
 * - Deletes local and cloud backups older than configured retention days (default 7 days).
 * - Uploads to AWS S3, Backblaze B2, and Google Drive independently if configured.
 * - Supports Shared Drives & shared folders on Google Drive with automatic folder-ID & key normalization.
 * - Sends email notifications if ADMIN_EMAIL is configured.
 */

import crypto from "crypto";
import fs from "fs";
import fsPromises from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { fileURLToPath } from "url";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const AdmZip = require("adm-zip");
import mysqldump from "mysqldump";

import {
  S3Client,
  HeadBucketCommand,
  PutObjectCommand,
  ListObjectsV2Command,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { google } from "googleapis";
import { sendMail } from "../utils/mailer.js";
import { query } from "../db/pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, "..");

import "../utils/loadServerEnv.js";

const BACKUP_DIR = path.join(serverRoot, "backups");
const DEFAULT_RETENTION_DAYS = 7;

function ts() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/**
 * Extract bare Google Drive folder ID if the user pasted a full Drive URL.
 */
export function normalizeGoogleDriveFolderId(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const urlMatch = s.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (urlMatch) return urlMatch[1];
  const idParamMatch = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch) return idParamMatch[1];
  return s;
}

/**
 * Normalize Google Drive credentials (supports both OAuth 2.0 for personal Gmail / My Drive
 * and Service Account for Google Workspace Shared Drives).
 * Handles raw PEM key, escaped \n, Windows \r\n, surrounding quotes,
 * or even a full pasted Service Account JSON string.
 */
export function normalizeGoogleDriveCredentials(config = {}) {
  const rawMode = String(config.authMode || config.auth_mode || "")
    .trim()
    .toLowerCase();

  let oauthClientId = String(
    config.oauthClientId || config.oauth_client_id || "",
  ).trim();
  let oauthClientSecret = String(
    config.oauthClientSecret || config.oauth_client_secret || "",
  ).trim();
  const oauthRefreshToken = String(
    config.oauthRefreshToken || config.oauth_refresh_token || "",
  ).trim();
  const oauthEmail = String(
    config.oauthEmail || config.oauth_email || "",
  ).trim();

  // If user pasted the full downloaded OAuth client JSON into oauthClientId or oauthClientSecret
  for (const candidate of [oauthClientId, oauthClientSecret]) {
    if (candidate.startsWith("{") && candidate.endsWith("}")) {
      try {
        const parsed = JSON.parse(candidate);
        const block = parsed.web || parsed.installed || parsed;
        if (block.client_id) oauthClientId = String(block.client_id).trim();
        if (block.client_secret) {
          oauthClientSecret = String(block.client_secret).trim();
        }
      } catch {
        // Ignore non-JSON values
      }
    }
  }

  let clientEmail = String(
    config.clientEmail || config.client_email || "",
  ).trim();
  let privateKey = String(
    config.privateKey || config.private_key || "",
  ).trim();
  const folderId = normalizeGoogleDriveFolderId(
    config.folderId || config.folder_id,
  );

  // If user pasted the entire service-account JSON into privateKey
  if (privateKey.startsWith("{") && privateKey.endsWith("}")) {
    try {
      const parsed = JSON.parse(privateKey);
      if (parsed.private_key) privateKey = String(parsed.private_key);
      if (!clientEmail && parsed.client_email) {
        clientEmail = String(parsed.client_email);
      }
    } catch {
      // Fall through to normal PEM normalization
    }
  }

  // Normalize literal \n and CRLF to Unix newlines first
  privateKey = privateKey
    .replace(/\\\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();

  // Strip stray leading/trailing quotes or commas (e.g. copied from JSON value with or without closing quote/comma)
  privateKey = privateKey.replace(/^["'\s,]+|["'\s,]+$/g, "");

  // Extract the exact PEM block if present, stripping any stray prefix/suffix characters
  // (e.g. `"private_key": "`, leading `"`, trailing `",`) and re-wrapping base64 cleanly at 64 chars
  const pemMatch = privateKey.match(
    /-----BEGIN (RSA |EC )?PRIVATE KEY-----([\s\S]*?)-----END (RSA |EC )?PRIVATE KEY-----/,
  );
  if (pemMatch) {
    const keyLabel = `${pemMatch[1] || ""}PRIVATE KEY`;
    const base64Body = pemMatch[2].replace(/[^A-Za-z0-9+/=]/g, "");
    if (base64Body) {
      const wrapped = (base64Body.match(/.{1,64}/g) || []).join("\n");
      privateKey = `-----BEGIN ${keyLabel}-----\n${wrapped}\n-----END ${keyLabel}-----\n`;
    }
  }

  let authMode = "service_account";
  if (rawMode === "oauth" || rawMode === "oauth2") {
    authMode = "oauth";
  } else if (rawMode === "service_account" || rawMode === "service-account") {
    authMode = "service_account";
  } else if (oauthClientId || oauthRefreshToken) {
    authMode = "oauth";
  }

  return {
    authMode,
    oauthClientId,
    oauthClientSecret,
    oauthRefreshToken,
    oauthEmail,
    clientEmail,
    privateKey,
    folderId,
  };
}

export function isGoogleDriveConfigured(rawConfig = {}) {
  const norm = normalizeGoogleDriveCredentials(rawConfig);
  if (!norm.folderId) return false;
  if (norm.authMode === "oauth") {
    return Boolean(
      norm.oauthClientId && norm.oauthClientSecret && norm.oauthRefreshToken,
    );
  }
  return Boolean(norm.clientEmail && norm.privateKey);
}

export function createGoogleDriveOAuthClient(
  clientId,
  clientSecret,
  redirectUri,
) {
  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

/**
 * Upsert a BACKUP_* setting row in adm_system_settings (updates latest matching key if present).
 */
export async function upsertBackupSetting(
  key,
  value,
  companyId = null,
  branchId = null,
) {
  const existing = await query(
    `SELECT id FROM adm_system_settings WHERE setting_key = :key ORDER BY id DESC`,
    { key },
  );
  if (existing && existing.length > 0) {
    await query(
      `UPDATE adm_system_settings SET setting_value = :value, updated_at = NOW() WHERE id = :id`,
      { id: existing[0].id, value: String(value ?? "") },
    );
  } else {
    await query(
      `INSERT INTO adm_system_settings (company_id, branch_id, setting_key, setting_value)
       VALUES (:companyId, :branchId, :key, :value)`,
      {
        companyId: companyId ?? null,
        branchId: branchId ?? null,
        key,
        value: String(value ?? ""),
      },
    );
  }
}

function buildGoogleDriveClient(rawConfig) {
  const {
    authMode,
    oauthClientId,
    oauthClientSecret,
    oauthRefreshToken,
    oauthEmail,
    clientEmail,
    privateKey,
    folderId,
  } = normalizeGoogleDriveCredentials(rawConfig);

  if (authMode === "oauth") {
    if (!oauthClientId || !oauthClientSecret) {
      throw new Error(
        "Google Drive OAuth 2.0 configuration is incomplete. OAuth Client ID and Client Secret are required.",
      );
    }
    if (!oauthRefreshToken) {
      throw new Error(
        "Google Drive OAuth 2.0 is not authorized yet. Click 'Connect Google Drive' (or paste a Refresh Token) in Backup Settings.",
      );
    }
    if (!folderId) {
      throw new Error(
        "Google Drive Folder ID is required. Paste the target folder ID or full Google Drive folder URL.",
      );
    }

    const oauth2Client = new google.auth.OAuth2(
      oauthClientId,
      oauthClientSecret,
    );
    oauth2Client.setCredentials({ refresh_token: oauthRefreshToken });

    const drive = google.drive({ version: "v3", auth: oauth2Client });
    return {
      drive,
      authMode: "oauth",
      clientEmail: oauthEmail || "",
      folderId,
    };
  }

  if (!clientEmail || !privateKey || !folderId) {
    throw new Error(
      "Google Drive configuration is incomplete. Client Email, Folder ID, and Private Key are all required.",
    );
  }
  if (
    !privateKey.includes("BEGIN PRIVATE KEY") &&
    !privateKey.includes("BEGIN RSA PRIVATE KEY") &&
    !privateKey.includes("BEGIN EC PRIVATE KEY")
  ) {
    throw new Error(
      "Google Drive Private Key format is invalid (missing BEGIN PRIVATE KEY header). Please paste the full private_key from your Google Service Account JSON.",
    );
  }

  // Validate PEM structure up front so OpenSSL decoder errors produce a clear message
  try {
    crypto.createPrivateKey(privateKey);
  } catch (pemErr) {
    throw new Error(
      `Google Drive Private Key could not be decoded (${pemErr.message}). Please paste the complete private_key value (or the full Service Account JSON) from Google Cloud Console.`,
    );
  }

  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: clientEmail,
      private_key: privateKey,
    },
    scopes: ["https://www.googleapis.com/auth/drive"],
  });

  const drive = google.drive({ version: "v3", auth });
  return {
    drive,
    authMode: "service_account",
    clientEmail,
    folderId,
  };
}

/**
 * Load all BACKUP_* settings from adm_system_settings (latest row wins per key).
 */
export async function loadBackupDbConfig() {
  const dbConfig = {};
  try {
    const rows = await query(`
      SELECT id, company_id, branch_id, setting_key, setting_value
        FROM adm_system_settings
       WHERE setting_key LIKE 'BACKUP_%'
       ORDER BY id ASC
    `);
    for (const r of rows || []) {
      if (r.setting_value !== null && r.setting_value !== undefined) {
        dbConfig[r.setting_key] = String(r.setting_value);
      }
    }
  } catch (err) {
    console.log(
      "[Backup] Could not fetch DB config, falling back to process.env. Error:",
      err.message,
    );
  }
  return dbConfig;
}

/**
 * Test Google Drive authentication, folder access, and actual write/quota capability
 * (used by Backup Settings UI).
 */
export async function testGoogleDriveConnection(overrideConfig = {}) {
  const dbConfig = await loadBackupDbConfig();
  const merged = {
    authMode:
      overrideConfig.auth_mode ||
      overrideConfig.authMode ||
      dbConfig.BACKUP_GDRIVE_AUTH_MODE ||
      process.env.GDRIVE_AUTH_MODE ||
      "",
    oauthClientId:
      overrideConfig.oauth_client_id ||
      overrideConfig.oauthClientId ||
      dbConfig.BACKUP_GDRIVE_OAUTH_CLIENT_ID ||
      process.env.GDRIVE_OAUTH_CLIENT_ID,
    oauthClientSecret:
      overrideConfig.oauth_client_secret ||
      overrideConfig.oauthClientSecret ||
      dbConfig.BACKUP_GDRIVE_OAUTH_CLIENT_SECRET ||
      process.env.GDRIVE_OAUTH_CLIENT_SECRET,
    oauthRefreshToken:
      overrideConfig.oauth_refresh_token ||
      overrideConfig.oauthRefreshToken ||
      dbConfig.BACKUP_GDRIVE_OAUTH_REFRESH_TOKEN ||
      process.env.GDRIVE_OAUTH_REFRESH_TOKEN,
    oauthEmail:
      overrideConfig.oauth_email ||
      overrideConfig.oauthEmail ||
      dbConfig.BACKUP_GDRIVE_OAUTH_EMAIL ||
      "",
    clientEmail:
      overrideConfig.client_email ||
      overrideConfig.clientEmail ||
      dbConfig.BACKUP_GDRIVE_CLIENT_EMAIL ||
      process.env.GDRIVE_CLIENT_EMAIL,
    folderId:
      overrideConfig.folder_id ||
      overrideConfig.folderId ||
      dbConfig.BACKUP_GDRIVE_FOLDER_ID ||
      process.env.GDRIVE_FOLDER_ID,
    privateKey:
      overrideConfig.private_key ||
      overrideConfig.privateKey ||
      dbConfig.BACKUP_GDRIVE_PRIVATE_KEY ||
      process.env.GDRIVE_PRIVATE_KEY,
  };

  const { drive, authMode, folderId, clientEmail } =
    buildGoogleDriveClient(merged);

  // Verify the folder is accessible
  let folderRes;
  try {
    folderRes = await drive.files.get({
      fileId: folderId,
      fields: "id, name, mimeType, driveId, capabilities(canAddChildren)",
      supportsAllDrives: true,
    });
  } catch (err) {
    const apiMsg =
      err?.response?.data?.error?.message ||
      err?.response?.data?.error_description ||
      err?.message ||
      String(err);
    if (String(apiMsg).toLowerCase().includes("invalid_grant")) {
      throw new Error(
        "Google Drive OAuth refresh token has expired or been revoked. Click 'Connect Google Drive' to re-authorize.",
      );
    }
    throw new Error(apiMsg);
  }

  const folder = folderRes?.data;
  if (!folder || folder.mimeType !== "application/vnd.google-apps.folder") {
    throw new Error(
      `The provided Folder ID (${folderId}) does not point to a valid Google Drive folder.`,
    );
  }
  if (folder.capabilities && folder.capabilities.canAddChildren === false) {
    throw new Error(
      authMode === "oauth"
        ? `Your Google account does not have write permission to folder "${folder.name}".`
        : `Service account (${clientEmail}) only has Viewer access to folder "${folder.name}". Please share the folder with Editor permission.`,
    );
  }

  // Service Accounts have 0 storage quota and cannot upload to personal "My Drive" folders
  if (authMode === "service_account" && !folder.driveId) {
    throw new Error(
      `Folder "${folder.name}" is in a personal 'My Drive' (not a Shared Drive). Google Service Accounts have 0 storage quota and cannot upload to My Drive folders. Switch Google Drive Auth Mode to 'OAuth 2.0 (Personal Gmail / My Drive)' instead, or use a Google Workspace Shared Drive.`,
    );
  }

  // Perform a lightweight write + delete probe to verify real upload & quota access
  let probeFileId = null;
  try {
    const probeRes = await drive.files.create({
      requestBody: {
        name: `.backup_connection_test_${Date.now()}.txt`,
        parents: [folderId],
      },
      media: {
        mimeType: "text/plain",
        body: Readable.from(["backup connection test"]),
      },
      fields: "id",
      supportsAllDrives: true,
    });
    probeFileId = probeRes?.data?.id || null;
  } catch (uploadErr) {
    const apiMsg =
      uploadErr?.response?.data?.error?.message ||
      uploadErr?.message ||
      String(uploadErr);
    if (String(apiMsg).toLowerCase().includes("storage quota")) {
      throw new Error(
        `Upload probe failed: ${apiMsg}. Switch to 'OAuth 2.0 (Personal Gmail / My Drive)' in Google Drive Configuration, or use a Google Workspace Shared Drive.`,
      );
    }
    throw new Error(`Upload probe failed: ${apiMsg}`);
  } finally {
    if (probeFileId) {
      await drive.files
        .delete({ fileId: probeFileId, supportsAllDrives: true })
        .catch(() => {});
    }
  }

  let accountEmail = clientEmail;
  if (authMode === "oauth") {
    try {
      const about = await drive.about.get({ fields: "user(emailAddress)" });
      if (about?.data?.user?.emailAddress) {
        accountEmail = about.data.user.emailAddress;
      }
    } catch {
      // Non-fatal
    }
  }

  return {
    ok: true,
    authMode,
    folderId: folder.id,
    folderName: folder.name,
    clientEmail: accountEmail,
    accountEmail,
  };
}

/**
 * Normalize AWS S3 or Backblaze B2 configuration values.
 * Handles accidental `s3://` prefixes, trailing slashes, AWS bucket URLs pasted
 * into the optional endpoint field, and region extraction for Backblaze B2 endpoints.
 */
export function normalizeS3CompatibleConfig(rawConfig = {}, providerType = "s3") {
  let bucket = String(rawConfig.bucket || "").trim();
  bucket = bucket.replace(/^s3:\/\//i, "").replace(/^\/+|\/+$/g, "");
  if (bucket.includes("/")) {
    bucket = bucket.split("/")[0].trim();
  }

  let region = String(rawConfig.region || "").trim();
  if (region) {
    const awsRegionMatch = region.match(/\b([a-z]{2}(?:-gov)?-[a-z]+-\d+)\b/i);
    if (awsRegionMatch) {
      region = awsRegionMatch[1].toLowerCase();
    }
  }

  let endpoint = String(rawConfig.endpoint || "").trim();
  if (endpoint) {
    if (!/^https?:\/\//i.test(endpoint)) {
      endpoint = `https://${endpoint}`;
    }
    endpoint = endpoint.replace(/\/+$/, "");

    // For AWS S3, if the user pasted an AWS S3 URL into Endpoint (e.g.
    // https://<bucket>.s3.<region>.amazonaws.com or https://s3.<region>.amazonaws.com),
    // extract the region and clear endpoint so the AWS SDK uses standard virtual-hosted routing.
    if (providerType === "s3") {
      try {
        const parsed = new URL(endpoint);
        const host = parsed.hostname.toLowerCase();
        if (host.endsWith(".amazonaws.com")) {
          const regionFromHost = host.match(/\.s3[.-]([a-z0-9-]+)\.amazonaws\.com$/i)
            || host.match(/^s3[.-]([a-z0-9-]+)\.amazonaws\.com$/i);
          if (!region && regionFromHost && regionFromHost[1] !== "amazonaws") {
            region = regionFromHost[1].toLowerCase();
          }
          endpoint = "";
        }
      } catch {
        // Keep endpoint as-is; validation/client will report invalid URL cleanly
      }
    } else if (providerType === "b2") {
      // Extract Backblaze B2 region from endpoint like https://s3.us-east-005.backblazeb2.com
      if (!region) {
        const b2RegionMatch = endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i);
        if (b2RegionMatch) {
          region = b2RegionMatch[1].toLowerCase();
        }
      }
    }
  }

  const accessKeyId = String(
    rawConfig.accessKeyId || rawConfig.access_key || "",
  ).trim();
  const secretAccessKey = String(
    rawConfig.secretAccessKey || rawConfig.secret_key || "",
  ).trim();

  return {
    bucket,
    region: region || "us-east-1",
    endpoint,
    accessKeyId,
    secretAccessKey,
  };
}

function buildS3CompatibleClient(rawConfig, providerType = "s3", providerName = "AWS S3") {
  const normalized = normalizeS3CompatibleConfig(rawConfig, providerType);

  if (!normalized.bucket || !normalized.accessKeyId || !normalized.secretAccessKey) {
    throw new Error(
      `${providerName} configuration is incomplete. Bucket Name, Access Key ID, and Secret Key are all required.`,
    );
  }
  if (providerType === "b2" && !normalized.endpoint) {
    throw new Error(
      "Backblaze B2 Endpoint is required (e.g. https://s3.us-east-005.backblazeb2.com).",
    );
  }

  const isCustomEndpoint = Boolean(normalized.endpoint);
  const clientConfig = {
    region: normalized.region,
    credentials: {
      accessKeyId: normalized.accessKeyId,
      secretAccessKey: normalized.secretAccessKey,
    },
    // Standard AWS S3 uses virtual-hosted-style requests (forcePathStyle: false) and
    // follows 301 region redirects automatically if the configured region differs from the bucket's region.
    // Custom S3-compatible endpoints (Backblaze B2, MinIO, etc.) use path-style requests.
    forcePathStyle: isCustomEndpoint,
    followRegionRedirects: !isCustomEndpoint,
    // Prevent AWS SDK v3.729+ automatic CRC32 flexible checksum failures with streams & S3-compatible providers
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  };

  if (isCustomEndpoint) {
    clientConfig.endpoint = normalized.endpoint;
  }

  const s3Client = new S3Client(clientConfig);
  return { s3Client, config: normalized };
}

function formatS3Error(err, config, providerName) {
  const status = err?.$metadata?.httpStatusCode;
  const code = err?.Code || err?.name || "";
  const bucketRegion =
    err?.BucketRegion ||
    err?.$response?.headers?.["x-amz-bucket-region"] ||
    "";
  const rawMsg = err?.message || String(err);

  if (
    status === 301 ||
    code === "PermanentRedirect" ||
    code === "AuthorizationHeaderMalformed"
  ) {
    const hint = bucketRegion
      ? ` The bucket is in region "${bucketRegion}" (configured: "${config.region}").`
      : ` Check that the configured region ("${config.region}") matches your bucket's actual region.`;
    return `${providerName} region mismatch (${code || status}).${hint}`;
  }
  if (code === "NoSuchBucket" || status === 404) {
    return `${providerName} bucket "${config.bucket}" was not found in region "${config.region}".`;
  }
  if (
    code === "InvalidAccessKeyId" ||
    code === "SignatureDoesNotMatch" ||
    code === "AccessDenied" ||
    status === 403
  ) {
    return `${providerName} authentication/permission error (${code || 403}): ${rawMsg}. Verify your Access Key, Secret Key, and bucket write permissions (s3:PutObject, s3:ListBucket, s3:DeleteObject).`;
  }
  if (err?.code === "ENOTFOUND" || err?.code === "ECONNREFUSED" || err?.code === "ETIMEDOUT") {
    return `${providerName} network error (${err.code}): Could not reach ${config.endpoint || `s3.${config.region}.amazonaws.com`}.`;
  }
  return `${providerName} error${code ? ` (${code})` : ""}: ${rawMsg}`;
}

async function runS3CompatibleConnectionTest(rawConfig, providerType, providerName) {
  const { s3Client, config } = buildS3CompatibleClient(
    rawConfig,
    providerType,
    providerName,
  );

  let detectedRegion = config.region;
  const testKey = `backups/.connection-test-${Date.now()}.txt`;
  const probeBody = Buffer.from("omnisuite-backup-connection-test", "utf8");

  try {
    // 1. Check bucket accessibility & detect actual region when available
    try {
      const headRes = await s3Client.send(
        new HeadBucketCommand({ Bucket: config.bucket }),
      );
      if (headRes?.BucketRegion) {
        detectedRegion = headRes.BucketRegion;
      }
    } catch (headErr) {
      // If HeadBucket fails with 403 due to a narrow IAM policy that only allows backups/*,
      // still attempt PutObject below; otherwise fail immediately with a clear error.
      const headStatus = headErr?.$metadata?.httpStatusCode;
      const headCode = headErr?.Code || headErr?.name || "";
      if (headStatus !== 403 && headCode !== "AccessDenied" && headCode !== "Forbidden") {
        throw headErr;
      }
    }

    // 2. Verify write permission with a tiny probe object
    await s3Client.send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: testKey,
        Body: probeBody,
        ContentLength: probeBody.length,
        ContentType: "text/plain",
      }),
    );

    // 3. Clean up probe object (best effort; warn if delete permission is missing)
    let deleteWarning = "";
    try {
      await s3Client.send(
        new DeleteObjectCommand({
          Bucket: config.bucket,
          Key: testKey,
        }),
      );
    } catch (delErr) {
      deleteWarning = ` Note: test file cleanup failed (${delErr?.Code || delErr?.message}); ensure s3:DeleteObject permission for retention cleanup.`;
    }

    return {
      ok: true,
      provider: providerName,
      bucket: config.bucket,
      region: detectedRegion,
      endpoint: config.endpoint || null,
      warning: deleteWarning.trim() || undefined,
    };
  } catch (err) {
    throw new Error(formatS3Error(err, config, providerName));
  }
}

/**
 * Test AWS S3 credentials, bucket access, and write permissions (used by Backup Settings UI).
 */
export async function testS3Connection(overrideConfig = {}) {
  const dbConfig = await loadBackupDbConfig();
  const merged = {
    bucket:
      overrideConfig.bucket ||
      dbConfig.BACKUP_S3_BUCKET ||
      process.env.S3_BUCKET,
    region:
      overrideConfig.region !== undefined
        ? overrideConfig.region
        : dbConfig.BACKUP_S3_REGION || process.env.S3_REGION,
    endpoint:
      overrideConfig.endpoint !== undefined
        ? overrideConfig.endpoint
        : dbConfig.BACKUP_S3_ENDPOINT || process.env.S3_ENDPOINT,
    accessKeyId:
      overrideConfig.access_key ||
      overrideConfig.accessKeyId ||
      dbConfig.BACKUP_S3_ACCESS_KEY ||
      process.env.S3_ACCESS_KEY,
    secretAccessKey:
      overrideConfig.secret_key ||
      overrideConfig.secretAccessKey ||
      dbConfig.BACKUP_S3_SECRET_KEY ||
      process.env.S3_SECRET_KEY,
  };

  return runS3CompatibleConnectionTest(merged, "s3", "AWS S3");
}

/**
 * Test Backblaze B2 credentials, bucket access, and write permissions (used by Backup Settings UI).
 */
export async function testBackblazeConnection(overrideConfig = {}) {
  const dbConfig = await loadBackupDbConfig();
  const merged = {
    bucket:
      overrideConfig.bucket ||
      dbConfig.BACKUP_B2_BUCKET ||
      process.env.B2_BUCKET,
    endpoint:
      overrideConfig.endpoint ||
      dbConfig.BACKUP_B2_ENDPOINT ||
      process.env.B2_ENDPOINT,
    accessKeyId:
      overrideConfig.access_key ||
      overrideConfig.accessKeyId ||
      dbConfig.BACKUP_B2_ACCESS_KEY ||
      process.env.B2_ACCESS_KEY,
    secretAccessKey:
      overrideConfig.secret_key ||
      overrideConfig.secretAccessKey ||
      dbConfig.BACKUP_B2_SECRET_KEY ||
      process.env.B2_SECRET_KEY,
  };

  return runS3CompatibleConnectionTest(merged, "b2", "Backblaze B2");
}

async function cleanupOldBackups(retentionDays = DEFAULT_RETENTION_DAYS) {
  if (!fs.existsSync(BACKUP_DIR)) return;
  const files = await fsPromises.readdir(BACKUP_DIR);
  const now = Date.now();
  const maxAgeMs = Math.max(1, Number(retentionDays) || DEFAULT_RETENTION_DAYS) * 24 * 60 * 60 * 1000;

  for (const file of files) {
    if (!file.endsWith(".zip") && !file.endsWith(".sql")) continue;
    const filePath = path.join(BACKUP_DIR, file);
    const stat = await fsPromises.stat(filePath);
    if (now - stat.mtimeMs > maxAgeMs) {
      console.log(`[Backup] Deleting old local backup (>${retentionDays}d): ${file}`);
      await fsPromises
        .unlink(filePath)
        .catch((err) => console.error(`Failed to delete ${file}:`, err));
    }
  }
}

async function backupDatabase(timestamp) {
  const host = process.env.DB_HOST;
  const port = Number(process.env.DB_PORT || 3306);
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD ?? "";
  const database = process.env.DB_NAME;

  if (!host || !user || password === undefined || !database) {
    throw new Error("Missing DB env vars for backup.");
  }

  const sqlFile = path.join(BACKUP_DIR, `db_${timestamp}.sql`);
  console.log(`[Backup] Dumping database to ${sqlFile}`);

  await mysqldump({
    connection: { host, port, user, password, database },
    dumpToFile: sqlFile,
  });
  console.log(`[Backup] Database dump complete!`);

  return sqlFile;
}

function compressFile(sourceFile, outPath) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(sourceFile)) return resolve();
    try {
      const zip = new AdmZip();
      zip.addLocalFile(sourceFile);
      zip.writeZip(outPath);
      resolve();
    } catch (err) {
      reject(err);
    }
  });
}

// Upload to S3 or Backblaze B2 (Generic S3 compatible upload)
async function uploadToS3Compatible(
  filePath,
  fileName,
  rawConfig,
  providerName,
  providerType = "s3",
) {
  let normalizedConfig = rawConfig;
  try {
    const { s3Client, config } = buildS3CompatibleClient(
      rawConfig,
      providerType,
      providerName,
    );
    normalizedConfig = config;

    const fileStat = await fsPromises.stat(filePath);
    const fileStream = fs.createReadStream(filePath);
    const command = new PutObjectCommand({
      Bucket: config.bucket,
      Key: `backups/${fileName}`,
      Body: fileStream,
      ContentLength: fileStat.size,
      ContentType: "application/zip",
    });

    console.log(
      `[Backup] Uploading ${fileName} (${fileStat.size} bytes) to ${providerName} bucket ${config.bucket} (region=${config.region}${config.endpoint ? `, endpoint=${config.endpoint}` : ""})...`,
    );
    await s3Client.send(command);
    console.log(
      `[Backup] Successfully uploaded ${fileName} to ${providerName}.`,
    );
    return true;
  } catch (err) {
    const friendly = formatS3Error(err, normalizedConfig, providerName);
    console.error(`[Backup] Failed to upload to ${providerName}:`, friendly);
    throw new Error(`Failed to upload to ${providerName}: ${friendly}`);
  }
}

// Upload to Google Drive
async function uploadToGoogleDrive(filePath, fileName, config) {
  try {
    const { drive, folderId, clientEmail } = buildGoogleDriveClient(config);

    console.log(`[Backup] Uploading ${fileName} to Google Drive folder ${folderId}...`);
    const res = await drive.files.create({
      requestBody: {
        name: fileName,
        parents: [folderId],
      },
      media: {
        mimeType: "application/zip",
        body: fs.createReadStream(filePath),
      },
      fields: "id, name",
      supportsAllDrives: true,
    });
    console.log(
      `[Backup] Successfully uploaded ${fileName} to Google Drive (id=${res?.data?.id}).`,
    );
    return true;
  } catch (err) {
    const apiMsg =
      err?.response?.data?.error?.message ||
      err?.response?.data?.error_description ||
      err?.message ||
      String(err);
    console.error(`[Backup] Failed to upload to Google Drive:`, apiMsg);
    if (String(apiMsg).toLowerCase().includes("file not found")) {
      throw new Error(
        `Failed to upload to Google Drive: Folder not found or not accessible. Check the Folder ID and permissions.`,
      );
    }
    if (String(apiMsg).toLowerCase().includes("storage quota")) {
      throw new Error(
        `Failed to upload to Google Drive: ${apiMsg} — Switch Google Drive Auth Mode to OAuth 2.0 (Personal Gmail / My Drive) in Backup Settings, or use a Google Workspace Shared Drive.`,
      );
    }
    if (String(apiMsg).toLowerCase().includes("invalid_grant")) {
      throw new Error(
        `Failed to upload to Google Drive: OAuth refresh token expired or revoked. Re-connect Google Drive in Backup Settings.`,
      );
    }
    throw new Error(`Failed to upload to Google Drive: ${apiMsg}`);
  }
}

// Cleanup S3 / Backblaze B2 backups older than retentionDays (default 7 days)
async function cleanupS3CompatibleOldFiles(
  rawConfig,
  providerName,
  retentionDays = DEFAULT_RETENTION_DAYS,
  providerType = "s3",
) {
  try {
    if (!rawConfig.bucket || !rawConfig.accessKeyId || !rawConfig.secretAccessKey) return;

    const { s3Client, config } = buildS3CompatibleClient(
      rawConfig,
      providerType,
      providerName,
    );
    const listCommand = new ListObjectsV2Command({
      Bucket: config.bucket,
      Prefix: "backups/",
    });
    const response = await s3Client.send(listCommand);
    if (!response.Contents) return;

    const now = Date.now();
    const maxAgeMs =
      Math.max(1, Number(retentionDays) || DEFAULT_RETENTION_DAYS) *
      24 *
      60 *
      60 *
      1000;

    for (const object of response.Contents) {
      const ageMs = now - object.LastModified.getTime();
      if (ageMs > maxAgeMs) {
        console.log(
          `[Backup] Deleting old cloud backup (>${retentionDays}d) from ${providerName}: ${object.Key}`,
        );
        const deleteCommand = new DeleteObjectCommand({
          Bucket: config.bucket,
          Key: object.Key,
        });
        await s3Client.send(deleteCommand);
      }
    }
  } catch (err) {
    console.error(
      `[Backup] Failed to cleanup old files in ${providerName}:`,
      err.message,
    );
  }
}

// Cleanup Google Drive backups older than retentionDays (default 7 days)
async function cleanupGoogleDriveOldFiles(
  config,
  retentionDays = DEFAULT_RETENTION_DAYS,
) {
  try {
    const { drive, folderId } = buildGoogleDriveClient(config);

    const days = Math.max(1, Number(retentionDays) || DEFAULT_RETENTION_DAYS);
    const cutoffIso = new Date(
      Date.now() - days * 24 * 60 * 60 * 1000,
    ).toISOString();
    const q = `'${folderId}' in parents and modifiedTime < '${cutoffIso}' and trashed = false and (name contains 'db_' or name contains '.zip')`;

    const response = await drive.files.list({
      q,
      fields: "files(id, name, modifiedTime)",
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      pageSize: 100,
    });
    const files = response.data.files || [];

    for (const file of files) {
      console.log(
        `[Backup] Deleting old Google Drive backup (>${days}d): ${file.name}`,
      );
      await drive.files.delete({
        fileId: file.id,
        supportsAllDrives: true,
      });
    }
  } catch (err) {
    const apiMsg =
      err?.response?.data?.error?.message || err?.message || String(err);
    console.error(
      `[Backup] Failed to cleanup old Google Drive files:`,
      apiMsg,
    );
  }
}

export async function runBackup(
  isManual = false,
  localOnly = false,
  cloudOnly = false,
) {
  const triggerType = isManual ? "Manual" : "Scheduled";
  console.log(
    `[Backup] Starting ${triggerType} backup process at ${new Date().toISOString()}`,
  );

  let successFiles = [];
  const uploadedProviders = [];
  const providerErrors = [];

  // 0. Fetch cloud storage & retention configs from DB
  const dbConfig = await loadBackupDbConfig();
  const retentionDays = Math.max(
    1,
    parseInt(dbConfig.BACKUP_RETENTION_DAYS || "", 10) || DEFAULT_RETENTION_DAYS,
  );

  // AWS S3 config
  const s3Config = {
    bucket: dbConfig.BACKUP_S3_BUCKET || process.env.S3_BUCKET,
    region: dbConfig.BACKUP_S3_REGION || process.env.S3_REGION,
    endpoint: dbConfig.BACKUP_S3_ENDPOINT || process.env.S3_ENDPOINT,
    accessKeyId: dbConfig.BACKUP_S3_ACCESS_KEY || process.env.S3_ACCESS_KEY,
    secretAccessKey: dbConfig.BACKUP_S3_SECRET_KEY || process.env.S3_SECRET_KEY,
  };

  // Backblaze B2 config
  const b2Config = {
    bucket: dbConfig.BACKUP_B2_BUCKET || process.env.B2_BUCKET,
    endpoint: dbConfig.BACKUP_B2_ENDPOINT || process.env.B2_ENDPOINT,
    accessKeyId: dbConfig.BACKUP_B2_ACCESS_KEY || process.env.B2_ACCESS_KEY,
    secretAccessKey: dbConfig.BACKUP_B2_SECRET_KEY || process.env.B2_SECRET_KEY,
  };

  // Google Drive config (supports both OAuth 2.0 and Service Account)
  const gdriveConfig = {
    authMode:
      dbConfig.BACKUP_GDRIVE_AUTH_MODE || process.env.GDRIVE_AUTH_MODE || "",
    oauthClientId:
      dbConfig.BACKUP_GDRIVE_OAUTH_CLIENT_ID ||
      process.env.GDRIVE_OAUTH_CLIENT_ID,
    oauthClientSecret:
      dbConfig.BACKUP_GDRIVE_OAUTH_CLIENT_SECRET ||
      process.env.GDRIVE_OAUTH_CLIENT_SECRET,
    oauthRefreshToken:
      dbConfig.BACKUP_GDRIVE_OAUTH_REFRESH_TOKEN ||
      process.env.GDRIVE_OAUTH_REFRESH_TOKEN,
    oauthEmail: dbConfig.BACKUP_GDRIVE_OAUTH_EMAIL || "",
    clientEmail:
      dbConfig.BACKUP_GDRIVE_CLIENT_EMAIL || process.env.GDRIVE_CLIENT_EMAIL,
    folderId: dbConfig.BACKUP_GDRIVE_FOLDER_ID || process.env.GDRIVE_FOLDER_ID,
    privateKey:
      dbConfig.BACKUP_GDRIVE_PRIVATE_KEY || process.env.GDRIVE_PRIVATE_KEY,
  };

  try {
    if (!fs.existsSync(BACKUP_DIR)) {
      await fsPromises.mkdir(BACKUP_DIR, { recursive: true });
    }

    const timestamp = ts();

    // 1. Database Backup
    const sqlFile = await backupDatabase(timestamp);
    const dbZipName = `db_${timestamp}.zip`;
    const sqlZipFile = path.join(BACKUP_DIR, dbZipName);
    console.log(`[Backup] Compressing database to ${sqlZipFile}`);
    await compressFile(sqlFile, sqlZipFile);
    await fsPromises.unlink(sqlFile);

    successFiles.push(dbZipName);

    // 1b. Upload DB to each configured Cloud Provider in parallel
    if (!localOnly) {
      const uploadTasks = [];

      if (s3Config.bucket && s3Config.accessKeyId) {
        uploadTasks.push(
          uploadToS3Compatible(sqlZipFile, dbZipName, s3Config, "AWS S3", "s3")
            .then(() => uploadedProviders.push("AWS S3"))
            .catch((err) => providerErrors.push(err.message)),
        );
      }

      if (b2Config.bucket && b2Config.accessKeyId) {
        uploadTasks.push(
          uploadToS3Compatible(
            sqlZipFile,
            dbZipName,
            b2Config,
            "Backblaze B2",
            "b2",
          )
            .then(() => uploadedProviders.push("Backblaze B2"))
            .catch((err) => providerErrors.push(err.message)),
        );
      }

      if (isGoogleDriveConfigured(gdriveConfig)) {
        uploadTasks.push(
          uploadToGoogleDrive(sqlZipFile, dbZipName, gdriveConfig)
            .then(() => uploadedProviders.push("Google Drive"))
            .catch((err) => providerErrors.push(err.message)),
        );
      }

      if (uploadTasks.length === 0) {
        throw new Error(
          "No cloud storage configurations found. Please configure at least one cloud provider in Backup Settings.",
        );
      }

      await Promise.all(uploadTasks);

      if (uploadedProviders.length === 0 && providerErrors.length > 0) {
        throw new Error(providerErrors.join(" | "));
      }
    }

    // 2. Local file handling & retention cleanup
    if (cloudOnly) {
      console.log(`[Backup] Cloud Only selected. Deleting local backups...`);
      if (fs.existsSync(sqlZipFile)) await fsPromises.unlink(sqlZipFile);
      successFiles = successFiles.map((f) => f + " (Cloud Only)");
    } else {
      await cleanupOldBackups(retentionDays);
    }

    // 3. Cleanup cloud backups older than retentionDays (default 7 days) & send notification email
    const postTasks = [];
    if (!localOnly) {
      console.log(
        `[Backup] Checking for cloud backups older than ${retentionDays} days to delete...`,
      );
      if (s3Config.bucket && s3Config.accessKeyId) {
        postTasks.push(
          cleanupS3CompatibleOldFiles(s3Config, "AWS S3", retentionDays, "s3"),
        );
      }
      if (b2Config.bucket && b2Config.accessKeyId) {
        postTasks.push(
          cleanupS3CompatibleOldFiles(
            b2Config,
            "Backblaze B2",
            retentionDays,
            "b2",
          ),
        );
      }
      if (isGoogleDriveConfigured(gdriveConfig)) {
        postTasks.push(
          cleanupGoogleDriveOldFiles(gdriveConfig, retentionDays),
        );
      }
    }

    if (process.env.ADMIN_EMAIL) {
      postTasks.push(
        sendMail({
          to: process.env.ADMIN_EMAIL,
          subject: `[Success] ${triggerType} System Backup`,
          text: `The ${triggerType.toLowerCase()} system backup completed at ${new Date().toLocaleString()}.\n\nFiles backed up:\n- ${successFiles.join("\n- ")}\n\nCloud Providers: ${uploadedProviders.join(", ") || "Local Only"}${providerErrors.length ? `\n\nWarnings:\n- ${providerErrors.join("\n- ")}` : ""}`,
        }).catch((mailErr) => {
          console.error(
            `[Backup] Failed to send success email:`,
            mailErr.message,
          );
        }),
      );
    }

    if (postTasks.length > 0) {
      const runPost = Promise.allSettled(postTasks);
      // For manual HTTP-triggered backups, don't block the response on retention cleanup & email
      if (!isManual) {
        await runPost;
      }
    }

    console.log(
      `[Backup] ${triggerType} completed. Providers: ${uploadedProviders.join(", ") || "Local Only"}`,
    );

    return {
      success: true,
      files: successFiles,
      providers: uploadedProviders,
      warnings: providerErrors,
      retentionDays,
    };
  } catch (error) {
    console.error(`[Backup] ${triggerType} Failed:`, error);

    if (process.env.ADMIN_EMAIL) {
      try {
        await sendMail({
          to: process.env.ADMIN_EMAIL,
          subject: `[FAILED] ${triggerType} System Backup`,
          text: `The ${triggerType.toLowerCase()} system backup FAILED at ${new Date().toLocaleString()}.\n\nError details:\n${error.message || error}\n\nPlease check the server logs immediately.`,
        });
      } catch (mailErr) {
        console.error(
          `[Backup] Failed to send failure email:`,
          mailErr.message,
        );
      }
    }

    throw error;
  }
}

// Allow running directly via `node backup.js`
if (process.argv[1] && process.argv[1].endsWith("backup.js")) {
  runBackup(true).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
