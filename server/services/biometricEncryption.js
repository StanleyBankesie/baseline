import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 96-bit NIST-recommended IV for AES-GCM
const KEY_VERSION = process.env.BIOMETRIC_KEY_VERSION || "v1";

/**
 * Derives a 32-byte AES-256 key from BIOMETRIC_ENCRYPTION_KEY via HKDF-SHA256.
 * Strictly forbids hardcoded production secrets.
 */
function getEncryptionKey() {
  const rawKey = String(process.env.BIOMETRIC_ENCRYPTION_KEY || "").trim();
  const isProd = String(process.env.NODE_ENV || "").toLowerCase() === "production";

  if (!rawKey) {
    if (isProd) {
      throw new Error(
        "CRITICAL SECURITY ERROR: BIOMETRIC_ENCRYPTION_KEY must be set in production environment."
      );
    }
    // In local development only, derive from JWT_SECRET or SESSION_SECRET if provided, never a static literal
    const devFallback = String(process.env.JWT_SECRET || process.env.SESSION_SECRET || "").trim();
    if (!devFallback) {
      throw new Error(
        "BIOMETRIC_ENCRYPTION_KEY is not configured. Set a 32+ character secret in .env."
      );
    }
    return crypto.hkdfSync(
      "sha256",
      Buffer.from(devFallback, "utf8"),
      Buffer.from("omnisuite-bio-v2-dev-salt", "utf8"),
      Buffer.from(`biometric-template-key-${KEY_VERSION}`, "utf8"),
      32
    );
  }

  if (rawKey.length < 32) {
    throw new Error("BIOMETRIC_ENCRYPTION_KEY must be at least 32 characters long.");
  }

  return crypto.hkdfSync(
    "sha256",
    Buffer.from(rawKey, "utf8"),
    Buffer.from("omnisuite-biometric-v2-salt", "utf8"),
    Buffer.from(`biometric-template-key-${KEY_VERSION}`, "utf8"),
    32
  );
}

/**
 * Computes SHA-256 integrity checksum of a float embedding vector.
 * @param {number[]} embedding
 * @returns {string}
 */
export function computeEmbeddingChecksum(embedding) {
  const normalized = embedding.map((v) => Number(v).toFixed(6)).join(",");
  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
}

/**
 * Encrypts a facial embedding vector using AES-256-GCM with AAD binding
 * to companyId and employeeId (prevents cross-employee template swapping).
 *
 * @param {number[]} embedding
 * @param {{ companyId?: number|string, employeeId?: number|string }} context
 * @returns {{ encryptedEmbedding: string, iv: string, authTag: string, keyVersion: string, checksum: string }}
 */
export function encryptEmbedding(embedding, context = {}) {
  if (!Array.isArray(embedding) || embedding.length < 64) {
    throw new Error("Invalid biometric embedding vector");
  }
  for (let i = 0; i < embedding.length; i++) {
    if (!Number.isFinite(embedding[i])) {
      throw new Error("Biometric embedding contains non-finite values");
    }
  }

  const key = Buffer.from(getEncryptionKey());
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  if (context.companyId != null && context.employeeId != null) {
    const aad = Buffer.from(`c:${context.companyId}:e:${context.employeeId}`, "utf8");
    cipher.setAAD(aad);
  }

  const payload = JSON.stringify(embedding);
  let encrypted = cipher.update(payload, "utf8", "base64");
  encrypted += cipher.final("base64");
  const authTag = cipher.getAuthTag();

  return {
    encryptedEmbedding: encrypted,
    iv: iv.toString("hex"),
    authTag: authTag.toString("hex"),
    keyVersion: KEY_VERSION,
    checksum: computeEmbeddingChecksum(embedding),
  };
}

/**
 * Decrypts an AES-256-GCM encrypted facial embedding vector.
 *
 * @param {string} encryptedBase64
 * @param {string} ivHex
 * @param {string} authTagHex
 * @param {{ companyId?: number|string, employeeId?: number|string }} context
 * @returns {number[]}
 */
export function decryptEmbedding(encryptedBase64, ivHex, authTagHex, context = {}) {
  if (!encryptedBase64 || !ivHex || !authTagHex) {
    throw new Error("Missing biometric decryption parameters");
  }

  const key = Buffer.from(getEncryptionKey());
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);

  if (context.companyId != null && context.employeeId != null) {
    const aad = Buffer.from(`c:${context.companyId}:e:${context.employeeId}`, "utf8");
    decipher.setAAD(aad);
  }

  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encryptedBase64, "base64", "utf8");
  decrypted += decipher.final("utf8");

  const vec = JSON.parse(decrypted);
  if (!Array.isArray(vec) || vec.length < 64) {
    throw new Error("Decrypted biometric template is corrupted");
  }
  return vec;
}

/**
 * Hashes a server-issued device credential token using SHA-256.
 * @param {string} token
 * @returns {string}
 */
export function hashDeviceToken(token) {
  return crypto.createHash("sha256").update(String(token), "utf8").digest("hex");
}

/**
 * Constant-time string comparison for secrets/tokens.
 */
export function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
