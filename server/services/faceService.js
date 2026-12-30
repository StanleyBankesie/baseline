import crypto from "crypto";

/**
 * Authenticated internal HTTP client for the OmniSuite Biometric Attendance 2.0 Python AI Service.
 * React NEVER calls the Python service directly — Node.js is the sole authorized gateway.
 */

function getServiceUrl() {
  return (
    process.env.BIOMETRIC_SERVICE_URL ||
    process.env.FACE_SERVICE_URL ||
    "http://127.0.0.1:5050"
  ).replace(/\/+$/, "");
}

function buildAuthHeaders(requestId, rawBody) {
  const headers = {
    "Content-Type": "application/json",
    "X-Request-Id": requestId,
  };

  const apiKey = String(process.env.BIOMETRIC_SERVICE_API_KEY || "").trim();
  if (apiKey) {
    headers["X-Service-Key"] = apiKey;
  }

  const hmacSecret = String(process.env.BIOMETRIC_HMAC_SECRET || "").trim();
  if (hmacSecret) {
    const ts = String(Math.floor(Date.now() / 1000));
    const signingPayload = `${ts}.${requestId}.${rawBody}`;
    const signature = crypto
      .createHmac("sha256", hmacSecret)
      .update(signingPayload, "utf8")
      .digest("hex");
    headers["X-Request-Timestamp"] = ts;
    headers["X-Request-Signature"] = signature;
  }

  return headers;
}

async function postBiometricJson(endpoint, payload, { timeoutMs = 15000, requestId = null } = {}) {
  const reqId = requestId || crypto.randomUUID();
  const rawBody = JSON.stringify(payload);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${getServiceUrl()}${endpoint}`, {
      method: "POST",
      headers: buildAuthHeaders(reqId, rawBody),
      body: rawBody,
      signal: controller.signal,
    });
    clearTimeout(timer);

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.detail || data.message || `Biometric service returned HTTP ${res.status}`);
      err.status = res.status;
      err.code = data.code || "BIOMETRIC_SERVICE_ERROR";
      err.details = data;
      throw err;
    }
    return data;
  } catch (err) {
    clearTimeout(timer);
    if (err.name === "AbortError") {
      const timeoutErr = new Error("Biometric processing timed out. Please try again.");
      timeoutErr.status = 504;
      timeoutErr.code = "PROCESSING_TIMEOUT";
      throw timeoutErr;
    }
    if (err.cause?.code === "ECONNREFUSED" || String(err.message || "").includes("fetch failed")) {
      const connErr = new Error("Biometric recognition service is currently unavailable.");
      connErr.status = 503;
      connErr.code = "SERVICE_UNAVAILABLE";
      throw connErr;
    }
    throw err;
  }
}

export async function checkBiometricServiceHealth() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${getServiceUrl()}/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { online: false, status: res.status };
    const data = await res.json();
    return { online: Boolean(data.ready), ...data };
  } catch (err) {
    clearTimeout(timer);
    return { online: false, error: "Biometric service unreachable" };
  }
}

export async function detectFaceQuick(frame, { minFaceSize = 90, requestId = null } = {}) {
  return postBiometricJson(
    "/api/v2/detect",
    { frame, min_face_size: minFaceSize },
    { timeoutMs: 5000, requestId }
  );
}

export async function enrollFrames(
  frames,
  {
    requireLiveness = true,
    livenessThreshold = 0.7,
    minFaceSize = 90,
    minBlurVariance = 35.0,
    minQualityScore = 50.0,
    timeoutMs = 15000,
    requestId = null,
  } = {}
) {
  return postBiometricJson(
    "/api/v2/enroll",
    {
      frames,
      require_liveness: requireLiveness,
      liveness_threshold: livenessThreshold,
      min_face_size: minFaceSize,
      min_blur_variance: minBlurVariance,
      min_quality_score: minQualityScore,
    },
    { timeoutMs, requestId }
  );
}

export async function verifyFrames(
  frames,
  {
    requireLiveness = true,
    livenessThreshold = 0.7,
    recognitionThreshold = 0.4,
    minFaceSize = 90,
    minBlurVariance = 35.0,
    minQualityScore = 50.0,
    timeoutMs = 15000,
    requestId = null,
  } = {}
) {
  return postBiometricJson(
    "/api/v2/verify",
    {
      frames,
      candidates: null,
      return_embedding: true,
      recognition_threshold: recognitionThreshold,
      require_liveness: requireLiveness,
      liveness_threshold: livenessThreshold,
      min_face_size: minFaceSize,
      min_blur_variance: minBlurVariance,
      min_quality_score: minQualityScore,
    },
    { timeoutMs, requestId }
  );
}
