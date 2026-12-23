/**
 * @file backup.js
 * Automated and manual database backup engine.
 * - Deletes local and cloud backups older than configured retention days (default 7 days).
 * - Uploads to AWS S3, Backblaze B2, and Google Drive independently if configured.
 * - Supports Shared Drives & shared folders on Google Drive with automatic folder-ID & key normalization.
 * - Sends email notifications if ADMIN_EMAIL is configured.
 */

import fs from "fs";
import fsPromises from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const AdmZip = require("adm-zip");
import mysqldump from "mysqldump";

import {
  S3Client,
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
 * Normalize Google Service Account credentials.
 * Handles raw PEM key, escaped \n, Windows \r\n, surrounding quotes,
 * or even a full pasted Service Account JSON string.
 */
export function normalizeGoogleDriveCredentials(config = {}) {
  let clientEmail = String(config.clientEmail || config.client_email || "").trim();
  let privateKey = String(config.privateKey || config.private_key || "").trim();
  const folderId = normalizeGoogleDriveFolderId(config.folderId || config.folder_id);

  // If user pasted the entire service-account JSON into privateKey
  if (privateKey.startsWith("{") && privateKey.endsWith("}")) {
    try {
      const parsed = JSON.parse(privateKey);
      if (parsed.private_key) privateKey = String(parsed.private_key);
      if (!clientEmail && parsed.client_email) clientEmail = String(parsed.client_email);
    } catch {
      // Fall through to normal PEM normalization
    }
  }

  // Strip surrounding quotes if pasted from JSON value
  if (
    (privateKey.startsWith('"') && privateKey.endsWith('"')) ||
    (privateKey.startsWith("'") && privateKey.endsWith("'"))
  ) {
    privateKey = privateKey.slice(1, -1);
  }

  // Normalize literal \n and CRLF to Unix newlines
  privateKey = privateKey
    .replace(/\\\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();

  return { clientEmail, privateKey, folderId };
}

function buildGoogleDriveClient(rawConfig) {
  const { clientEmail, privateKey, folderId } =
    normalizeGoogleDriveCredentials(rawConfig);

  if (!clientEmail || !privateKey || !folderId) {
    throw new Error(
      "Google Drive configuration is incomplete. Client Email, Folder ID, and Private Key are all required.",
    );
  }
  if (!privateKey.includes("BEGIN PRIVATE KEY") && !privateKey.includes("BEGIN RSA PRIVATE KEY")) {
    throw new Error(
      "Google Drive Private Key format is invalid (missing BEGIN PRIVATE KEY header). Please paste the full private_key from your Google Service Account JSON.",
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
  return { drive, clientEmail, folderId };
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
 * Test Google Drive authentication and folder access (used by Backup Settings UI).
 */
export async function testGoogleDriveConnection(overrideConfig = {}) {
  const dbConfig = await loadBackupDbConfig();
  const merged = {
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

  const { drive, folderId, clientEmail } = buildGoogleDriveClient(merged);

  // Verify the folder is accessible to this service account
  const folderRes = await drive.files.get({
    fileId: folderId,
    fields: "id, name, mimeType, capabilities(canAddChildren)",
    supportsAllDrives: true,
  });

  const folder = folderRes?.data;
  if (!folder || folder.mimeType !== "application/vnd.google-apps.folder") {
    throw new Error(
      `The provided Folder ID (${folderId}) does not point to a valid Google Drive folder.`,
    );
  }
  if (folder.capabilities && folder.capabilities.canAddChildren === false) {
    throw new Error(
      `Service account (${clientEmail}) only has Viewer access to folder "${folder.name}". Please share the folder with Editor permission.`,
    );
  }

  return {
    ok: true,
    folderId: folder.id,
    folderName: folder.name,
    clientEmail,
  };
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
async function uploadToS3Compatible(filePath, fileName, config, providerName) {
  try {
    if (!config.bucket || !config.accessKeyId || !config.secretAccessKey) {
      throw new Error(
        `[Backup] ${providerName} configuration missing or incomplete. Please check your cloud storage settings.`,
      );
    }

    const s3Config = {
      region: config.region || "us-east-1",
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: true,
    };

    if (config.endpoint) {
      let endpointUrl = config.endpoint;
      if (!/^https?:\/\//i.test(endpointUrl)) {
        endpointUrl = "https://" + endpointUrl;
      }
      s3Config.endpoint = endpointUrl;
    }

    const s3Client = new S3Client(s3Config);
    const fileStream = fs.createReadStream(filePath);
    const command = new PutObjectCommand({
      Bucket: config.bucket,
      Key: `backups/${fileName}`,
      Body: fileStream,
    });

    console.log(
      `[Backup] Uploading ${fileName} to ${providerName} bucket ${config.bucket}...`,
    );
    await s3Client.send(command);
    console.log(
      `[Backup] Successfully uploaded ${fileName} to ${providerName}.`,
    );
    return true;
  } catch (err) {
    console.error(`[Backup] Failed to upload to ${providerName}:`, err.message);
    throw new Error(`Failed to upload to ${providerName}: ${err.message}`);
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
      err?.response?.data?.error?.message || err?.message || String(err);
    console.error(`[Backup] Failed to upload to Google Drive:`, apiMsg);
    if (String(apiMsg).toLowerCase().includes("file not found")) {
      throw new Error(
        `Failed to upload to Google Drive: Folder not found or not shared with service account. Share the folder with Editor access.`,
      );
    }
    throw new Error(`Failed to upload to Google Drive: ${apiMsg}`);
  }
}

// Cleanup S3 / Backblaze B2 backups older than retentionDays (default 7 days)
async function cleanupS3CompatibleOldFiles(
  config,
  providerName,
  retentionDays = DEFAULT_RETENTION_DAYS,
) {
  try {
    if (!config.bucket || !config.accessKeyId || !config.secretAccessKey) return;

    const s3Config = {
      region: config.region || "us-east-1",
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: true,
    };
    if (config.endpoint) {
      let endpointUrl = config.endpoint;
      if (!/^https?:\/\//i.test(endpointUrl)) endpointUrl = "https://" + endpointUrl;
      s3Config.endpoint = endpointUrl;
    }

    const s3Client = new S3Client(s3Config);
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

  // Google Drive config
  const gdriveConfig = {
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

    // 1b. Upload DB to each configured Cloud Provider independently
    if (!localOnly) {
      let configuredCount = 0;

      if (s3Config.bucket && s3Config.accessKeyId) {
        configuredCount++;
        try {
          await uploadToS3Compatible(sqlZipFile, dbZipName, s3Config, "AWS S3");
          uploadedProviders.push("AWS S3");
        } catch (err) {
          providerErrors.push(err.message);
        }
      }

      if (b2Config.bucket && b2Config.accessKeyId) {
        configuredCount++;
        try {
          await uploadToS3Compatible(
            sqlZipFile,
            dbZipName,
            b2Config,
            "Backblaze B2",
          );
          uploadedProviders.push("Backblaze B2");
        } catch (err) {
          providerErrors.push(err.message);
        }
      }

      if (gdriveConfig.clientEmail && gdriveConfig.folderId) {
        configuredCount++;
        try {
          await uploadToGoogleDrive(sqlZipFile, dbZipName, gdriveConfig);
          uploadedProviders.push("Google Drive");
        } catch (err) {
          providerErrors.push(err.message);
        }
      }

      if (configuredCount === 0) {
        throw new Error(
          "No cloud storage configurations found. Please configure at least one cloud provider in Backup Settings.",
        );
      }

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

    // 3. Cleanup cloud backups older than retentionDays (default 7 days)
    if (!localOnly) {
      console.log(
        `[Backup] Checking for cloud backups older than ${retentionDays} days to delete...`,
      );
      if (s3Config.bucket && s3Config.accessKeyId) {
        await cleanupS3CompatibleOldFiles(s3Config, "AWS S3", retentionDays);
      }
      if (b2Config.bucket && b2Config.accessKeyId) {
        await cleanupS3CompatibleOldFiles(
          b2Config,
          "Backblaze B2",
          retentionDays,
        );
      }
      if (gdriveConfig.clientEmail && gdriveConfig.folderId) {
        await cleanupGoogleDriveOldFiles(gdriveConfig, retentionDays);
      }
    }

    console.log(
      `[Backup] ${triggerType} completed. Providers: ${uploadedProviders.join(", ") || "Local Only"}`,
    );

    // 4. Send Success Email
    if (process.env.ADMIN_EMAIL) {
      try {
        await sendMail({
          to: process.env.ADMIN_EMAIL,
          subject: `[Success] ${triggerType} System Backup`,
          text: `The ${triggerType.toLowerCase()} system backup completed at ${new Date().toLocaleString()}.\n\nFiles backed up:\n- ${successFiles.join("\n- ")}\n\nCloud Providers: ${uploadedProviders.join(", ") || "Local Only"}${providerErrors.length ? `\n\nWarnings:\n- ${providerErrors.join("\n- ")}` : ""}`,
        });
      } catch (mailErr) {
        console.error(
          `[Backup] Failed to send success email:`,
          mailErr.message,
        );
      }
    }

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
