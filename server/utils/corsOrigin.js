/**
 * @file corsOrigin.js
 * @description Centralized, strict CORS origin validation for Express, Error Handler, and Socket.IO.
 */

const DEFAULT_ALLOWED_ORIGINS = [
  "https://demo.omnisuite-erp.com",
  "https://demoserver.omnisuite-erp.com",
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:4002",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:5174",
  "http://127.0.0.1:4002",
];

export function getAllowedOrigins() {
  const raw = String(process.env.CORS_ALLOWED_ORIGINS || "").trim();
  const origins = raw
    ? raw
        .split(",")
        .map((s) => s.trim().replace(/\/+$/, ""))
        .filter(Boolean)
    : [];

  for (const d of DEFAULT_ALLOWED_ORIGINS) {
    if (!origins.includes(d)) origins.push(d);
  }
  return origins;
}

function isPrivateLanHostname(hostname) {
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") {
    return true;
  }
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  const m172 = hostname.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

/**
 * Strictly validates an HTTP Origin header value.
 * Never permits arbitrary http:// or https:// origins or substring domain spoofing.
 *
 * @param {string|undefined} origin - Request Origin header.
 * @param {import('express').Request} [req] - Optional Express request to permit same-host origin.
 * @returns {boolean}
 */
export function isAllowedOrigin(origin, req = null) {
  if (!origin) return true;
  const normalized = String(origin).trim().replace(/\/+$/, "");
  if (!normalized || normalized === "null") return false;

  const isProd = String(process.env.NODE_ENV || "").toLowerCase() === "production";
  if (!isProd && normalized.startsWith("exp://")) {
    return true;
  }

  const allowList = getAllowedOrigins();
  if (allowList.includes(normalized)) {
    return true;
  }

  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return false;
  }

  const hostname = parsed.hostname.toLowerCase();

  // Official OmniSuite domain and subdomains (exact hostname boundary check)
  if (
    parsed.protocol === "https:" &&
    (hostname === "omnisuite-erp.com" || hostname.endsWith(".omnisuite-erp.com"))
  ) {
    return true;
  }

  // Permit same-host origin when deployed on custom client domains behind Plesk/reverse proxy
  if (req) {
    const reqHost = String(
      req.headers?.["x-forwarded-host"] || req.headers?.host || "",
    )
      .split(",")[0]
      .trim()
      .toLowerCase();
    if (reqHost && parsed.host.toLowerCase() === reqHost) {
      return true;
    }
  }

  // Allow local/LAN dev hosts only in non-production
  if (!isProd && isPrivateLanHostname(hostname)) {
    return true;
  }

  return false;
}
