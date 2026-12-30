import crypto from "crypto";
import { pool, query } from "../db/pool.js";
import { httpError } from "../utils/httpError.js";
import { ensureBiometricTables } from "../services/biometricDb.js";
import { encryptEmbedding, hashDeviceToken } from "../services/biometricEncryption.js";
import {
  getActiveTemplatesForCompany,
  matchProbeAgainstTemplates,
  invalidateCompanyTemplateCache,
} from "../services/biometricTemplateCache.js";
import * as faceService from "../services/faceService.js";
import { syncAttendanceToTimesheet } from "./hr.controller.js";
import { sendMail, isMailerConfigured } from "../utils/mailer.js";
import { sendSMS, isSMSConfigured } from "../utils/sms.js";
import { sendWhatsApp, isWhatsAppConfigured } from "../utils/whatsapp.js";

const DEFAULT_SETTINGS = Object.freeze({
  recognition_threshold: 0.4,
  liveness_threshold: 0.7,
  min_quality_score: 50.0,
  min_face_size_px: 90,
  min_blur_variance: 35.0,
  require_liveness: 1,
  capture_frame_count: 4,
  capture_interval_ms: 220,
  session_timeout_seconds: 20,
  max_retry_attempts: 3,
  processing_timeout_ms: 15000,
  require_consent: 1,
  prevent_duplicate_enrollment: 1,
  allow_re_enrollment: 1,
  auto_detect_event_type: 1,
  duplicate_window_minutes: 5,
  clock_in_grace_minutes: 15,
  require_active_shift: 0,
  enforce_geofence: 0,
  geofence_policy: "FLAG_AND_NOTIFY",
  default_geofence_radius_m: 150,
  template_retention_days: 365,
  log_retention_days: 365,
  auto_revoke_on_termination: 1,
  alert_email_enabled: 1,
  alert_sms_enabled: 0,
  alert_whatsapp_enabled: 0,
  alert_email_recipients: "",
  alert_sms_recipients: "",
  alert_whatsapp_recipients: "",
  alert_recipients: "",
});

async function dispatchOutOfLocationAlerts({ employee, locationName, distanceMeters, allowedRadius, latitude, longitude, settings }) {
  try {
    const parseList = (str) =>
      String(str || "")
        .split(/[,;\n]/)
        .map((s) => s.trim())
        .filter(Boolean);

    const legacy = parseList(settings.alert_recipients);
    const emails = parseList(settings.alert_email_recipients).length
      ? parseList(settings.alert_email_recipients)
      : legacy.filter((x) => x.includes("@"));
    const smsPhones = parseList(settings.alert_sms_recipients).length
      ? parseList(settings.alert_sms_recipients)
      : legacy.filter((x) => !x.includes("@") && /\d/.test(x));
    const waPhones = parseList(settings.alert_whatsapp_recipients);

    const msg = `[OmniSuite Attendance Alert] ${employee.name} (${employee.emp_code || "ID:" + employee.employee_id}) verified OUTSIDE company location (${distanceMeters}m from ${locationName || "Company HQ"}; allowed: ${allowedRadius}m). GPS: ${latitude}, ${longitude}. Time: ${new Date().toLocaleString()}.`;

    if (settings.alert_email_enabled && emails.length > 0 && isMailerConfigured()) {
      for (const to of emails) {
        await sendMail({ to, subject: `[Attendance Alert] Out-of-Location Scan: ${employee.name}`, text: msg }).catch(() => {});
      }
    }
    if (settings.alert_sms_enabled && smsPhones.length > 0 && isSMSConfigured()) {
      for (const to of smsPhones) {
        await sendSMS({ to, message: msg }).catch(() => {});
      }
    }
    if (settings.alert_whatsapp_enabled && waPhones.length > 0 && isWhatsAppConfigured()) {
      for (const to of waPhones) {
        await sendWhatsApp({ to, message: msg }).catch(() => {});
      }
    }
  } catch (err) {
    console.warn("[dispatchOutOfLocationAlerts] Error:", err.message);
  }
}

function getClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length > 0) return fwd.split(",")[0].trim().slice(0, 45);
  return String(req.ip || req.socket?.remoteAddress || "").slice(0, 45);
}

async function getCompanySettings(companyId) {
  const rows = await query(
    `SELECT * FROM hr_bio_settings WHERE company_id = :companyId LIMIT 1`,
    { companyId }
  );
  if (rows.length > 0) {
    return { ...DEFAULT_SETTINGS, ...rows[0] };
  }
  return { ...DEFAULT_SETTINGS, company_id: companyId };
}

function calculateHaversineMeters(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const R = 6371e3;
  const p1 = (Number(lat1) * Math.PI) / 180;
  const p2 = (Number(lat2) * Math.PI) / 180;
  const dp = ((Number(lat2) - Number(lat1)) * Math.PI) / 180;
  const dl = ((Number(lon2) - Number(lon1)) * Math.PI) / 180;
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function recordAuditLog({
  companyId,
  actorUserId = null,
  targetEmployeeId = null,
  targetDeviceId = null,
  action,
  reason = null,
  metadata = null,
  ipAddress = null,
}) {
  try {
    await query(
      `INSERT INTO hr_bio_audit_logs
        (company_id, actor_user_id, target_employee_id, target_device_id, action, reason, metadata_json, ip_address)
       VALUES
        (:companyId, :actorUserId, :targetEmployeeId, :targetDeviceId, :action, :reason, :metadataJson, :ipAddress)`,
      {
        companyId,
        actorUserId,
        targetEmployeeId,
        targetDeviceId,
        action,
        reason: reason ? String(reason).slice(0, 255) : null,
        metadataJson: metadata ? JSON.stringify(metadata) : null,
        ipAddress,
      }
    );
  } catch (err) {
    console.error("[recordAuditLog] Error:", err.message);
  }
}

async function recordVerificationLog({
  requestId,
  sessionUuid = null,
  companyId,
  branchId = null,
  deviceId = null,
  employeeId = null,
  operationType,
  result,
  recognitionConfidence = null,
  recognitionThreshold = null,
  livenessConfidence = null,
  livenessPassed = null,
  qualityScore = null,
  qualityPassed = null,
  framesAnalyzed = 1,
  latencyMs = null,
  failureReason = null,
  ipAddress = null,
}) {
  try {
    await query(
      `INSERT INTO hr_bio_verification_logs
        (request_id, session_uuid, company_id, branch_id, device_id, employee_id, operation_type, result,
         recognition_confidence, recognition_threshold, liveness_confidence, liveness_passed,
         quality_score, quality_passed, frames_analyzed, latency_ms, failure_reason, ip_address)
       VALUES
        (:requestId, :sessionUuid, :companyId, :branchId, :deviceId, :employeeId, :operationType, :result,
         :recognitionConfidence, :recognitionThreshold, :livenessConfidence, :livenessPassed,
         :qualityScore, :qualityPassed, :framesAnalyzed, :latencyMs, :failureReason, :ipAddress)`,
      {
        requestId,
        sessionUuid,
        companyId,
        branchId,
        deviceId,
        employeeId,
        operationType,
        result,
        recognitionConfidence,
        recognitionThreshold,
        livenessConfidence,
        livenessPassed: livenessPassed == null ? null : livenessPassed ? 1 : 0,
        qualityScore,
        qualityPassed: qualityPassed == null ? null : qualityPassed ? 1 : 0,
        framesAnalyzed,
        latencyMs,
        failureReason: failureReason ? String(failureReason).slice(0, 255) : null,
        ipAddress,
      }
    );
  } catch (err) {
    console.error("[recordVerificationLog] Error:", err.message);
  }
}

async function recordLivenessLog({
  requestId,
  companyId,
  deviceId = null,
  employeeId = null,
  liveness,
}) {
  if (!liveness) return;
  try {
    await query(
      `INSERT INTO hr_bio_liveness_logs
        (request_id, company_id, device_id, employee_id, liveness_passed, avg_real_score, min_real_score,
         threshold_used, frames_evaluated, micro_motion_passed, consistency_passed, spoof_indicator, model_name)
       VALUES
        (:requestId, :companyId, :deviceId, :employeeId, :livenessPassed, :avgRealScore, :minRealScore,
         :thresholdUsed, :framesEvaluated, :microMotionPassed, :consistencyPassed, :spoofIndicator, 'MiniFASNetV2')`,
      {
        requestId,
        companyId,
        deviceId,
        employeeId,
        livenessPassed: liveness.liveness_passed ? 1 : 0,
        avgRealScore: Number(liveness.avg_real_score || 0),
        minRealScore: Number(liveness.min_real_score || 0),
        thresholdUsed: Number(liveness.threshold || 0.7),
        framesEvaluated: Number(liveness.frames_evaluated || 1),
        microMotionPassed: liveness.micro_motion_passed === false ? 0 : 1,
        consistencyPassed: liveness.consistency_passed === false ? 0 : 1,
        spoofIndicator: liveness.spoof_indicator || null,
      }
    );
  } catch (err) {
    console.error("[recordLivenessLog] Error:", err.message);
  }
}

/**
 * Resolves device authentication strictly via server-issued hashed device token (X-Device-Token).
 * Never accepts non-secret device_code alone.
 */
async function authenticateDeviceToken(req) {
  const rawToken = String(req.headers["x-device-token"] || req.body?.device_token || "").trim();
  if (!rawToken) return null;

  const tokenHash = hashDeviceToken(rawToken);
  const rows = await query(
    `SELECT id, company_id, branch_id, location_id, device_name, device_code, device_type, permitted_functions, status
     FROM hr_bio_devices
     WHERE token_hash = :tokenHash
     LIMIT 1`,
    { tokenHash }
  );

  if (!rows.length) {
    throw httpError(401, "UNAUTHORIZED_DEVICE", "Invalid biometric device credential.");
  }

  const device = rows[0];
  if (device.status !== "ACTIVE") {
    throw httpError(403, "DEVICE_INACTIVE", `Biometric device is ${device.status.toLowerCase()} and cannot process attendance.`);
  }

  await query(
    `UPDATE hr_bio_devices SET last_activity_at = NOW(), ip_address = :ip WHERE id = :id`,
    { id: device.id, ip: getClientIp(req) }
  ).catch(() => {});

  return device;
}

/**
 * Validates and consumes a one-time on-demand scan session nonce (replay protection).
 */
async function consumeScanSession(sessionUuid, nonce, companyId, expectedType) {
  if (!sessionUuid || !nonce) return null;
  const rows = await query(
    `SELECT * FROM hr_bio_sessions
     WHERE session_uuid = :sessionUuid AND company_id = :companyId AND session_type = :expectedType
     LIMIT 1`,
    { sessionUuid, companyId, expectedType }
  );
  if (!rows.length) {
    throw httpError(400, "INVALID_SESSION", "Biometric scan session not found. Please start a new scan.");
  }
  const sess = rows[0];
  if (sess.status !== "OPEN") {
    throw httpError(409, "SESSION_REPLAY", "This biometric scan session has already been used or closed.");
  }
  if (new Date(sess.expires_at).getTime() < Date.now()) {
    await query(`UPDATE hr_bio_sessions SET status = 'EXPIRED' WHERE id = :id`, { id: sess.id }).catch(() => {});
    throw httpError(408, "SESSION_EXPIRED", "Scanning session timed out. Please try again.");
  }
  if (sess.nonce !== String(nonce)) {
    throw httpError(403, "INVALID_NONCE", "Invalid scan session token.");
  }

  // Mark consumed atomically
  const upd = await query(
    `UPDATE hr_bio_sessions SET status = 'COMPLETED', completed_at = NOW() WHERE id = :id AND status = 'OPEN'`,
    { id: sess.id }
  );
  if (!upd.affectedRows) {
    throw httpError(409, "SESSION_REPLAY", "Duplicate submission detected for this scan session.");
  }
  return sess;
}

// ============================================================================
// 1. HEALTH & MONITORING
// ============================================================================

export async function getServiceStatus(req, res, next) {
  try {
    await ensureBiometricTables();
    const health = await faceService.checkBiometricServiceHealth();
    res.json({
      success: true,
      service: health,
    });
  } catch (err) {
    next(err);
  }
}

// ============================================================================
// 2. ON-DEMAND SCANNING SESSIONS & QUICK FACE DETECTION
// ============================================================================

export async function startScanSession(req, res, next) {
  try {
    await ensureBiometricTables();
    let device = null;
    if (req.headers["x-device-token"] || req.body?.device_token) {
      device = await authenticateDeviceToken(req);
    }

    const companyId = device?.company_id || req.scope?.companyId || 1;
    const branchId = device?.branch_id || req.scope?.branchId || null;
    const userId = req.scope?.userId || null;
    const { session_type = "VERIFICATION", target_employee_id = null } = req.body || {};

    if (!["ENROLLMENT", "VERIFICATION"].includes(session_type)) {
      throw httpError(400, "BAD_REQUEST", "session_type must be ENROLLMENT or VERIFICATION");
    }

    if (session_type === "ENROLLMENT" && !userId) {
      throw httpError(401, "UNAUTHORIZED", "Administrator authentication required to start enrollment session.");
    }

    const settings = await getCompanySettings(companyId);
    const sessionUuid = crypto.randomUUID();
    const nonce = crypto.randomBytes(32).toString("hex");
    const timeoutSec = Math.max(10, Math.min(60, Number(settings.session_timeout_seconds || 20)));

    await query(
      `INSERT INTO hr_bio_sessions
        (session_uuid, company_id, branch_id, device_id, user_id, target_employee_id, session_type, nonce, status, expires_at, ip_address)
       VALUES
        (:sessionUuid, :companyId, :branchId, :deviceId, :userId, :targetEmployeeId, :sessionType, :nonce, 'OPEN', DATE_ADD(NOW(), INTERVAL :timeoutSec SECOND), :ip)`,
      {
        sessionUuid,
        companyId,
        branchId,
        deviceId: device?.id || null,
        userId,
        targetEmployeeId: target_employee_id || null,
        sessionType: session_type,
        nonce,
        timeoutSec,
        ip: getClientIp(req),
      }
    );

    res.status(201).json({
      success: true,
      session: {
        session_uuid: sessionUuid,
        nonce,
        session_type,
        expires_in_seconds: timeoutSec,
        capture_frame_count: Number(settings.capture_frame_count || 4),
        capture_interval_ms: Number(settings.capture_interval_ms || 220),
        max_retry_attempts: Number(settings.max_retry_attempts || 3),
        enforce_geofence: Boolean(settings.enforce_geofence),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function detectFrame(req, res, next) {
  try {
    await ensureBiometricTables();
    let device = null;
    if (req.headers["x-device-token"] || req.body?.device_token) {
      device = await authenticateDeviceToken(req);
    }
    const companyId = device?.company_id || req.scope?.companyId || 1;
    const { frame } = req.body || {};
    if (!frame) throw httpError(400, "BAD_REQUEST", "frame is required");

    const settings = await getCompanySettings(companyId);
    const result = await faceService.detectFaceQuick(frame, {
      minFaceSize: Number(settings.min_face_size_px || 90),
    });

    res.json({
      success: true,
      face_detected: Boolean(result.face_detected),
      face_count: Number(result.face_count || 0),
      multiple_faces: Boolean(result.multiple_faces),
      ready_for_capture: Boolean(result.ready_for_capture),
      guidance: result.guidance || null,
    });
  } catch (err) {
    next(err);
  }
}

// ============================================================================
// 3. FACIAL ENROLLMENT, RE-ENROLLMENT & REVOCATION
// ============================================================================

export async function listEnrollments(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const { q = "", status = "ALL", branch_id = "" } = req.query || {};

    const clauses = ["e.company_id = :companyId", "e.deleted_at IS NULL"];
    const params = { companyId };

    if (q) {
      clauses.push("(e.first_name LIKE :q OR e.last_name LIKE :q OR e.emp_code LIKE :q)");
      params.q = `%${q}%`;
    }
    if (branch_id) {
      clauses.push("e.branch_id = :branchId");
      params.branchId = Number(branch_id);
    }
    if (status === "ENROLLED") {
      clauses.push("enr.id IS NOT NULL");
    } else if (status === "NOT_ENROLLED") {
      clauses.push("enr.id IS NULL");
    }

    const rows = await query(
      `SELECT e.id AS employee_id,
              e.emp_code,
              CONCAT(e.first_name, ' ', e.last_name) AS employee_name,
              e.email,
              e.status AS employment_status,
              e.branch_id,
              e.picture_url,
              COALESCE(d.dept_name, '') AS department_name,
              COALESCE(p.pos_name, '') AS designation,
              COALESCE(b.name, '') AS branch_name,
              enr.id AS enrollment_id,
              enr.status AS enrollment_status,
              enr.model_name,
              enr.model_version,
              enr.template_version,
              enr.quality_score,
              enr.enrolled_at,
              enr.consent_timestamp,
              CASE WHEN enr.id IS NOT NULL THEN 1 ELSE 0 END AS is_enrolled
       FROM hr_employees e
       LEFT JOIN hr_bio_enrollments enr
         ON enr.employee_id = e.id AND enr.company_id = e.company_id AND enr.status = 'ACTIVE'
       LEFT JOIN hr_departments d ON d.id = e.dept_id
       LEFT JOIN hr_positions p ON p.id = e.pos_id
       LEFT JOIN adm_branches b ON b.id = e.branch_id
       WHERE ${clauses.join(" AND ")}
       ORDER BY e.emp_code ASC`,
      params
    );

    res.json({ success: true, items: rows });
  } catch (err) {
    next(err);
  }
}

export async function getEnrollmentHistory(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const employeeId = Number(req.params.employeeId);
    if (!employeeId) throw httpError(400, "BAD_REQUEST", "Valid employeeId is required");

    const enrollments = await query(
      `SELECT id, status, model_name, model_version, template_version, quality_score, liveness_score,
              consent_given, consent_timestamp, enrolled_by, enrolled_at, revoked_by, revoked_at, revocation_reason
       FROM hr_bio_enrollments
       WHERE company_id = :companyId AND employee_id = :employeeId
       ORDER BY id DESC`,
      { companyId, employeeId }
    );

    const audits = await query(
      `SELECT id, actor_user_id, action, reason, metadata_json, ip_address, created_at
       FROM hr_bio_audit_logs
       WHERE company_id = :companyId AND target_employee_id = :employeeId
       ORDER BY id DESC LIMIT 50`,
      { companyId, employeeId }
    );

    res.json({ success: true, enrollments, audit_history: audits });
  } catch (err) {
    next(err);
  }
}

export async function enrollEmployee(req, res, next) {
  const startTime = Date.now();
  const requestId = crypto.randomUUID();
  const ipAddress = getClientIp(req);

  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const actorUserId = req.scope?.userId || req.user?.id || req.user?.sub || null;

    const {
      employee_id,
      frames,
      image, // legacy fallback: single frame wrapped into array if provided
      consent_given,
      replace_existing = false,
      reason = null,
      session_uuid = null,
      nonce = null,
      latitude = null,
      longitude = null,
      gps_accuracy = null,
    } = req.body || {};

    const enrollLat = latitude !== null && latitude !== "" && Number.isFinite(Number(latitude)) ? Number(latitude) : null;
    const enrollLng = longitude !== null && longitude !== "" && Number.isFinite(Number(longitude)) ? Number(longitude) : null;
    const enrollAcc = gps_accuracy !== null && gps_accuracy !== "" && Number.isFinite(Number(gps_accuracy)) ? Number(gps_accuracy) : null;

    const employeeId = Number(employee_id);
    if (!employeeId) throw httpError(400, "BAD_REQUEST", "employee_id is required");

    const frameList = Array.isArray(frames) && frames.length > 0 ? frames : image ? [image] : [];
    if (frameList.length === 0) {
      throw httpError(400, "BAD_REQUEST", "Camera frames are required for automatic enrollment.");
    }

    const settings = await getCompanySettings(companyId);

    if (settings.require_consent && !consent_given) {
      throw httpError(
        400,
        "CONSENT_REQUIRED",
        "Employee biometric consent under Ghana Data Protection Act, 2012 (Act 843) is required."
      );
    }

    // Consume anti-replay session if supplied
    if (session_uuid && nonce) {
      await consumeScanSession(session_uuid, nonce, companyId, "ENROLLMENT");
    }

    // Verify employee exists in OmniSuite HR database
    const empRows = await query(
      `SELECT id, emp_code, first_name, last_name, branch_id, status
       FROM hr_employees
       WHERE id = :employeeId AND company_id = :companyId AND deleted_at IS NULL
       LIMIT 1`,
      { employeeId, companyId }
    );
    if (!empRows.length) {
      throw httpError(404, "NOT_FOUND", "Employee record not found.");
    }
    const employee = empRows[0];
    if (!["ACTIVE", "PROBATION"].includes(String(employee.status || "").toUpperCase())) {
      throw httpError(400, "EMPLOYEE_INACTIVE", "Cannot enroll an inactive or terminated employee.");
    }

    // Check existing active enrollment before running inference
    const existingActive = await query(
      `SELECT id, template_version, enrolled_at
       FROM hr_bio_enrollments
       WHERE company_id = :companyId AND employee_id = :employeeId AND status = 'ACTIVE'
       LIMIT 1`,
      { companyId, employeeId }
    );

    if (existingActive.length > 0 && !replace_existing) {
      return res.status(409).json({
        success: false,
        code: "ALREADY_ENROLLED",
        already_enrolled: true,
        message: `${employee.first_name} ${employee.last_name} already has an active biometric enrollment. Use Re-enrollment with an audit reason to replace it.`,
      });
    }

    if (existingActive.length > 0 && !settings.allow_re_enrollment) {
      throw httpError(403, "RE_ENROLLMENT_DISABLED", "Re-enrollment is disabled in company biometric settings.");
    }

    // Call Python Biometric AI Service
    const aiResult = await faceService.enrollFrames(frameList, {
      requireLiveness: Boolean(settings.require_liveness),
      livenessThreshold: Number(settings.liveness_threshold),
      minFaceSize: Number(settings.min_face_size_px),
      minBlurVariance: Number(settings.min_blur_variance),
      minQualityScore: Number(settings.min_quality_score),
      timeoutMs: Number(settings.processing_timeout_ms),
      requestId,
    });

    const elapsedMs = Date.now() - startTime;
    const opType = existingActive.length > 0 ? "RE_ENROLLMENT" : "ENROLLMENT";

    // Log independent passive liveness evaluation if present
    if (aiResult.liveness) {
      await recordLivenessLog({
        requestId,
        companyId,
        employeeId,
        liveness: aiResult.liveness,
      });
    }

    if (!aiResult.success || !Array.isArray(aiResult.embedding)) {
      const resultMap = {
        NO_FACE: "NO_FACE",
        MULTIPLE_FACES: "MULTIPLE_FACES",
        POOR_QUALITY: "FAILED_QUALITY",
        LIVENESS_FAILED: "FAILED_LIVENESS",
      };
      await recordVerificationLog({
        requestId,
        sessionUuid: session_uuid,
        companyId,
        branchId: employee.branch_id,
        employeeId,
        operationType: opType,
        result: resultMap[aiResult.code] || "SERVICE_ERROR",
        livenessConfidence: aiResult.liveness?.avg_real_score ?? null,
        livenessPassed: aiResult.liveness_passed ?? null,
        qualityScore: aiResult.quality?.quality_score ?? null,
        qualityPassed: aiResult.quality_passed ?? null,
        framesAnalyzed: frameList.length,
        latencyMs: elapsedMs,
        failureReason: aiResult.message,
        ipAddress,
      });

      return res.status(400).json({
        success: false,
        code: aiResult.code || "ENROLLMENT_FAILED",
        message: aiResult.message || "Enrollment failed. Please try again.",
        quality_passed: aiResult.quality_passed,
        liveness_passed: aiResult.liveness_passed,
      });
    }

    // Cross-employee duplicate biometric prevention
    if (settings.prevent_duplicate_enrollment) {
      const allActiveTemplates = await getActiveTemplatesForCompany(companyId);
      const otherTemplates = allActiveTemplates.filter((t) => Number(t.employee_id) !== employeeId);
      const dupMatch = matchProbeAgainstTemplates(
        aiResult.embedding,
        otherTemplates,
        Number(settings.recognition_threshold)
      );

      if (dupMatch.matched && dupMatch.bestMatch) {
        await recordVerificationLog({
          requestId,
          sessionUuid: session_uuid,
          companyId,
          branchId: employee.branch_id,
          employeeId,
          operationType: opType,
          result: "DUPLICATE_PREVENTED",
          recognitionConfidence: dupMatch.topScore,
          recognitionThreshold: Number(settings.recognition_threshold),
          livenessConfidence: aiResult.liveness?.avg_real_score ?? null,
          livenessPassed: aiResult.liveness_passed ?? true,
          qualityScore: aiResult.quality_score ?? null,
          qualityPassed: true,
          framesAnalyzed: aiResult.frames_analyzed || frameList.length,
          latencyMs: elapsedMs,
          failureReason: `Face already enrolled under employee ${dupMatch.bestMatch.emp_code}`,
          ipAddress,
        });

        return res.status(409).json({
          success: false,
          code: "DUPLICATE_BIOMETRIC",
          message: `This face matches an already enrolled employee (${dupMatch.bestMatch.name} — ${dupMatch.bestMatch.emp_code}). Duplicate biometric enrollments are not permitted.`,
        });
      }
    }

    // Encrypt 128-D embedding with AES-256-GCM + AAD(companyId, employeeId)
    const encrypted = encryptEmbedding(aiResult.embedding, { companyId, employeeId });
    const nextVersion = existingActive.length > 0 ? Number(existingActive[0].template_version || 1) + 1 : 1;

    // Atomic database transaction
    const conn = await pool.getConnection();
    let newEnrollmentId = null;
    try {
      await conn.beginTransaction();

      const [enrIns] = await conn.query(
        `INSERT INTO hr_bio_enrollments
          (company_id, branch_id, employee_id, status, model_name, model_version, template_version,
           quality_score, liveness_score, consent_given, consent_timestamp, enrolled_by, enrolled_at,
           enrollment_latitude, enrollment_longitude, enrollment_gps_accuracy)
         VALUES (?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?, 1, NOW(), ?, NOW(), ?, ?, ?)`,
        [
          companyId,
          employee.branch_id || null,
          employeeId,
          aiResult.model_name || "opencv_zoo_sface",
          aiResult.model_version || "sface_2021dec_v2",
          nextVersion,
          aiResult.quality_score ?? null,
          aiResult.liveness?.avg_real_score ?? null,
          actorUserId,
          enrollLat,
          enrollLng,
          enrollAcc,
        ]
      );
      newEnrollmentId = enrIns.insertId;

      // Mark previous active enrollments as REPLACED (never silently overwrite!)
      if (existingActive.length > 0) {
        await conn.query(
          `UPDATE hr_bio_enrollments
           SET status = 'REPLACED', replaced_by_enrollment_id = ?, revocation_reason = ?
           WHERE company_id = ? AND employee_id = ? AND status = 'ACTIVE' AND id != ?`,
          [newEnrollmentId, reason || "Authorized re-enrollment", companyId, employeeId, newEnrollmentId]
        );
        await conn.query(
          `UPDATE hr_bio_templates
           SET is_active = 0
           WHERE company_id = ? AND employee_id = ? AND is_active = 1`,
          [companyId, employeeId]
        );
      }

      // Insert encrypted template (NO raw photos stored!)
      await conn.query(
        `INSERT INTO hr_bio_templates
          (company_id, enrollment_id, employee_id, vector_dim, model_version, key_version,
           encrypted_embedding, iv, auth_tag, embedding_checksum, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          companyId,
          newEnrollmentId,
          employeeId,
          aiResult.vector_dim || aiResult.embedding.length,
          aiResult.model_version || "sface_2021dec_v2",
          encrypted.keyVersion,
          encrypted.encryptedEmbedding,
          encrypted.iv,
          encrypted.authTag,
          encrypted.checksum,
        ]
      );

      // Update timestamp only in hr_employees (NEVER store plaintext descriptor or raw photo!)
      await conn.query(
        `UPDATE hr_employees
         SET face_registered_at = NOW(), face_descriptor = NULL, face_photo = NULL
         WHERE id = ? AND company_id = ?`,
        [employeeId, companyId]
      );

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    invalidateCompanyTemplateCache(companyId);

    await recordVerificationLog({
      requestId,
      sessionUuid: session_uuid,
      companyId,
      branchId: employee.branch_id,
      employeeId,
      operationType: opType,
      result: "SUCCESS",
      livenessConfidence: aiResult.liveness?.avg_real_score ?? null,
      livenessPassed: aiResult.liveness_passed ?? true,
      qualityScore: aiResult.quality_score ?? null,
      qualityPassed: true,
      framesAnalyzed: aiResult.frames_analyzed || frameList.length,
      latencyMs: elapsedMs,
      ipAddress,
    });

    await recordAuditLog({
      companyId,
      actorUserId,
      targetEmployeeId: employeeId,
      action: existingActive.length > 0 ? "RE_ENROLL" : "ENROLL",
      reason: reason || (existingActive.length > 0 ? "Authorized re-enrollment" : "Initial biometric enrollment"),
      metadata: {
        enrollment_id: newEnrollmentId,
        template_version: nextVersion,
        model_version: aiResult.model_version || "sface_2021dec_v2",
        quality_score: aiResult.quality_score,
        frames_analyzed: aiResult.frames_analyzed,
      },
      ipAddress,
    });

    res.status(201).json({
      success: true,
      enrollment_id: newEnrollmentId,
      template_version: nextVersion,
      employee: {
        id: employee.id,
        emp_code: employee.emp_code,
        name: `${employee.first_name} ${employee.last_name}`,
      },
      quality_score: aiResult.quality_score,
      liveness_passed: aiResult.liveness_passed,
      enrolled_at: new Date().toISOString(),
      message: `Biometric registration successful for ${employee.first_name} ${employee.last_name}.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function deactivateEnrollment(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const actorUserId = req.scope?.userId || req.user?.id || req.user?.sub || null;
    const employeeId = Number(req.params.employeeId);
    const { reason = "Deactivated by HR administrator" } = req.body || {};

    if (!employeeId) throw httpError(400, "BAD_REQUEST", "Valid employeeId is required");

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(
        `UPDATE hr_bio_enrollments
         SET status = 'DEACTIVATED', revoked_by = ?, revoked_at = NOW(), revocation_reason = ?
         WHERE company_id = ? AND employee_id = ? AND status = 'ACTIVE'`,
        [actorUserId, String(reason).slice(0, 255), companyId, employeeId]
      );
      await conn.query(
        `UPDATE hr_bio_templates SET is_active = 0 WHERE company_id = ? AND employee_id = ?`,
        [companyId, employeeId]
      );
      await conn.query(
        `UPDATE hr_employees SET face_registered_at = NULL WHERE id = ? AND company_id = ?`,
        [employeeId, companyId]
      );
      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    invalidateCompanyTemplateCache(companyId);

    await recordAuditLog({
      companyId,
      actorUserId,
      targetEmployeeId: employeeId,
      action: "DEACTIVATE",
      reason,
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, message: "Employee biometric enrollment deactivated." });
  } catch (err) {
    next(err);
  }
}

export async function revokeEnrollment(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const actorUserId = req.scope?.userId || req.user?.id || req.user?.sub || null;
    const employeeId = Number(req.params.employeeId || req.params.id);
    const reason = req.body?.reason || req.query?.reason || "Revoked & erased under data protection policy";

    if (!employeeId) throw httpError(400, "BAD_REQUEST", "Valid employeeId is required");

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(
        `UPDATE hr_bio_enrollments
         SET status = 'REVOKED', revoked_by = ?, revoked_at = NOW(), revocation_reason = ?
         WHERE company_id = ? AND employee_id = ? AND status IN ('ACTIVE', 'DEACTIVATED')`,
        [actorUserId, String(reason).slice(0, 255), companyId, employeeId]
      );
      // Secure erasure of encrypted template vectors (Act 843 right to erasure)
      await conn.query(
        `DELETE FROM hr_bio_templates WHERE company_id = ? AND employee_id = ?`,
        [companyId, employeeId]
      );
      await conn.query(
        `UPDATE hr_employees SET face_registered_at = NULL, face_descriptor = NULL, face_photo = NULL WHERE id = ? AND company_id = ?`,
        [employeeId, companyId]
      );
      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    invalidateCompanyTemplateCache(companyId);

    await recordAuditLog({
      companyId,
      actorUserId,
      targetEmployeeId: employeeId,
      action: "REVOKE",
      reason,
      ipAddress: getClientIp(req),
    });

    res.json({
      success: true,
      message: "Biometric access revoked and encrypted biometric templates permanently erased.",
    });
  } catch (err) {
    next(err);
  }
}

// ============================================================================
// 4. AUTOMATIC VERIFICATION & AUTHORITATIVE ATTENDANCE RECORDING
// ============================================================================

export async function verifyAndRecordAttendance(req, res, next) {
  const startTime = Date.now();
  const requestId = crypto.randomUUID();
  const ipAddress = getClientIp(req);

  try {
    await ensureBiometricTables();

    let device = null;
    if (req.headers["x-device-token"] || req.body?.device_token) {
      device = await authenticateDeviceToken(req);
    }

    const companyId = device?.company_id || req.scope?.companyId || 1;
    const deviceBranchId = device?.branch_id || req.scope?.branchId || null;

    const {
      frames,
      probe_image,
      additional_frames = [],
      mode = "AUTO", // AUTO | CLOCK_IN | CLOCK_OUT | VERIFY_ONLY
      target_employee_id = null,
      session_uuid = null,
      nonce = null,
      latitude = null,
      longitude = null,
      gps_accuracy = null,
    } = req.body || {};

    // Normalize multi-frame burst
    let frameList = [];
    if (Array.isArray(frames) && frames.length > 0) {
      frameList = frames;
    } else if (probe_image) {
      frameList = [probe_image, ...(Array.isArray(additional_frames) ? additional_frames : [])];
    }

    if (frameList.length === 0) {
      throw httpError(400, "BAD_REQUEST", "Camera frames are required for biometric verification.");
    }

    // Consume anti-replay session if supplied
    if (session_uuid && nonce) {
      await consumeScanSession(session_uuid, nonce, companyId, "VERIFICATION");
    }

    const settings = await getCompanySettings(companyId);

    // Load active encrypted templates into Node.js memory (cached per company)
    let activeTemplates = await getActiveTemplatesForCompany(companyId);
    if (target_employee_id) {
      activeTemplates = activeTemplates.filter((t) => Number(t.employee_id) === Number(target_employee_id));
    }

    if (activeTemplates.length === 0) {
      return res.status(404).json({
        success: false,
        code: "NO_ENROLLED_EMPLOYEES",
        message: target_employee_id
          ? "This employee does not have an active biometric enrollment."
          : "No enrolled employees are available for biometric verification.",
      });
    }

    // Step 1: Call Python AI Service for independent Quality + Passive Liveness + 128-D Fused Embedding
    const aiResult = await faceService.verifyFrames(frameList, {
      requireLiveness: Boolean(settings.require_liveness),
      livenessThreshold: Number(settings.liveness_threshold),
      recognitionThreshold: Number(settings.recognition_threshold),
      minFaceSize: Number(settings.min_face_size_px),
      minBlurVariance: Number(settings.min_blur_variance),
      minQualityScore: Number(settings.min_quality_score),
      timeoutMs: Number(settings.processing_timeout_ms),
      requestId,
    });

    const elapsedMs = Date.now() - startTime;
    const opType = mode === "CLOCK_OUT" ? "CLOCK_OUT" : mode === "VERIFY_ONLY" ? "VERIFICATION" : "CLOCK_IN";

    // Always log independent passive liveness result
    if (aiResult.liveness) {
      await recordLivenessLog({
        requestId,
        companyId,
        deviceId: device?.id || null,
        liveness: aiResult.liveness,
      });
    }

    // Gate 1: Face detection, quality, and independent passive liveness MUST pass
    if (!aiResult.success || !aiResult.verified || !Array.isArray(aiResult.embedding)) {
      const codeMap = {
        NO_FACE: "NO_FACE",
        MULTIPLE_FACES: "MULTIPLE_FACES",
        POOR_QUALITY: "FAILED_QUALITY",
        LIVENESS_FAILED: "FAILED_LIVENESS",
      };
      await recordVerificationLog({
        requestId,
        sessionUuid: session_uuid,
        companyId,
        branchId: deviceBranchId,
        deviceId: device?.id || null,
        operationType: opType,
        result: codeMap[aiResult.code] || "SERVICE_ERROR",
        livenessConfidence: aiResult.liveness?.avg_real_score ?? null,
        livenessPassed: aiResult.liveness_passed ?? false,
        qualityScore: aiResult.quality?.quality_score ?? aiResult.quality_score ?? null,
        qualityPassed: aiResult.quality_passed ?? false,
        framesAnalyzed: frameList.length,
        latencyMs: elapsedMs,
        failureReason: aiResult.message,
        ipAddress,
      });

      return res.status(400).json({
        success: false,
        verified: false,
        code: aiResult.code || "VERIFICATION_FAILED",
        quality_passed: Boolean(aiResult.quality_passed),
        liveness_passed: Boolean(aiResult.liveness_passed),
        message: aiResult.message || "Biometric verification failed. Please try again.",
      });
    }

    // Gate 2: Independent 1:N Facial Recognition Matching in Node.js
    const recognitionThreshold = Number(settings.recognition_threshold || 0.4);
    const match = matchProbeAgainstTemplates(aiResult.embedding, activeTemplates, recognitionThreshold);

    if (!match.matched || !match.bestMatch) {
      await recordVerificationLog({
        requestId,
        sessionUuid: session_uuid,
        companyId,
        branchId: deviceBranchId,
        deviceId: device?.id || null,
        operationType: opType,
        result: "UNKNOWN_EMPLOYEE",
        recognitionConfidence: match.topScore,
        recognitionThreshold,
        livenessConfidence: aiResult.liveness?.avg_real_score ?? null,
        livenessPassed: true,
        qualityScore: aiResult.quality_score ?? null,
        qualityPassed: true,
        framesAnalyzed: aiResult.frames_analyzed || frameList.length,
        latencyMs: elapsedMs,
        failureReason: "Recognition confidence below configured threshold",
        ipAddress,
      });

      return res.status(404).json({
        success: false,
        verified: false,
        code: "EMPLOYEE_NOT_RECOGNIZED",
        liveness_passed: true,
        recognition_passed: false,
        message: "Employee not recognized. Please ensure you are enrolled and try again.",
      });
    }

    const matchedEmp = match.bestMatch;
    const employeeId = matchedEmp.employee_id;

    // Gate 3: Employee employment status validation
    if (!["ACTIVE", "PROBATION"].includes(String(matchedEmp.employee_status || "").toUpperCase())) {
      await recordVerificationLog({
        requestId,
        sessionUuid: session_uuid,
        companyId,
        branchId: matchedEmp.branch_id,
        deviceId: device?.id || null,
        employeeId,
        operationType: opType,
        result: "EMPLOYEE_INACTIVE",
        recognitionConfidence: match.topScore,
        recognitionThreshold,
        livenessConfidence: aiResult.liveness?.avg_real_score ?? null,
        livenessPassed: true,
        qualityScore: aiResult.quality_score ?? null,
        qualityPassed: true,
        framesAnalyzed: aiResult.frames_analyzed || frameList.length,
        latencyMs: elapsedMs,
        failureReason: `Employee status is ${matchedEmp.employee_status}`,
        ipAddress,
      });

      return res.status(403).json({
        success: false,
        verified: true,
        code: "EMPLOYEE_INACTIVE",
        message: "Employee account is inactive and not eligible for attendance.",
      });
    }

    // If VERIFY_ONLY mode (e.g., Timesheet identity confirmation), return verified without writing attendance
    if (mode === "VERIFY_ONLY") {
      await recordVerificationLog({
        requestId,
        sessionUuid: session_uuid,
        companyId,
        branchId: matchedEmp.branch_id,
        deviceId: device?.id || null,
        employeeId,
        operationType: "VERIFICATION",
        result: "SUCCESS",
        recognitionConfidence: match.topScore,
        recognitionThreshold,
        livenessConfidence: aiResult.liveness?.avg_real_score ?? null,
        livenessPassed: true,
        qualityScore: aiResult.quality_score ?? null,
        qualityPassed: true,
        framesAnalyzed: aiResult.frames_analyzed || frameList.length,
        latencyMs: elapsedMs,
        ipAddress,
      });

      return res.json({
        success: true,
        verified: true,
        code: "VERIFICATION_SUCCESS",
        employee: {
          id: employeeId,
          emp_code: matchedEmp.emp_code,
          name: matchedEmp.name,
          department: matchedEmp.department_name,
          branch: matchedEmp.branch_name,
          picture_url: matchedEmp.picture_url || null,
        },
        confidence_percent: Math.round(match.topScore * 100),
        liveness_passed: true,
        message: `Identity verified for ${matchedEmp.name}.`,
      });
    }

    // Gate 4: Duplicate attendance prevention cooldown
    const dupWindow = Number(settings.duplicate_window_minutes || 5);
    const recentEvents = await query(
      `SELECT id, event_type, event_timestamp
       FROM hr_bio_attendance_events
       WHERE company_id = :companyId AND employee_id = :employeeId
         AND processing_status IN ('RECORDED', 'FLAGGED_LOCATION')
         AND event_timestamp >= DATE_SUB(NOW(), INTERVAL :dupWindow MINUTE)
       ORDER BY id DESC LIMIT 1`,
      { companyId, employeeId, dupWindow }
    );

    if (recentEvents.length > 0) {
      await recordVerificationLog({
        requestId,
        sessionUuid: session_uuid,
        companyId,
        branchId: matchedEmp.branch_id,
        deviceId: device?.id || null,
        employeeId,
        operationType: opType,
        result: "DUPLICATE_PREVENTED",
        recognitionConfidence: match.topScore,
        recognitionThreshold,
        livenessConfidence: aiResult.liveness?.avg_real_score ?? null,
        livenessPassed: true,
        qualityScore: aiResult.quality_score ?? null,
        qualityPassed: true,
        framesAnalyzed: aiResult.frames_analyzed || frameList.length,
        latencyMs: elapsedMs,
        failureReason: `Duplicate scan within ${dupWindow} minute cooldown`,
        ipAddress,
      });

      return res.status(429).json({
        success: false,
        verified: true,
        duplicate_prevented: true,
        code: "ATTENDANCE_ALREADY_RECORDED",
        employee: {
          id: employeeId,
          emp_code: matchedEmp.emp_code,
          name: matchedEmp.name,
          department: matchedEmp.department_name,
          branch: matchedEmp.branch_name,
          picture_url: matchedEmp.picture_url || null,
        },
        message: `Attendance already recorded recently for ${matchedEmp.name}. Please wait ${dupWindow} minutes before scanning again.`,
      });
    }

    // Gate 5: Location capture & validation (Always capture GPS + resolve work location into DB)
    const parsedLat = latitude !== null && latitude !== "" && Number.isFinite(Number(latitude)) ? Number(latitude) : null;
    const parsedLng = longitude !== null && longitude !== "" && Number.isFinite(Number(longitude)) ? Number(longitude) : null;
    const parsedAcc = gps_accuracy !== null && gps_accuracy !== "" && Number.isFinite(Number(gps_accuracy)) ? Number(gps_accuracy) : null;

    let locationSource = parsedLat != null && parsedLng != null ? "GPS_GEOFENCE" : device?.branch_id ? "DEVICE_BRANCH" : "UNSPECIFIED";
    let locationStatus = parsedLat != null && parsedLng != null ? "IN_LOCATION" : device?.branch_id ? "NOT_APPLICABLE" : "NO_GPS";
    let locationVerified = parsedLat != null && parsedLng != null || device?.branch_id ? 1 : 0;
    let approvalStatus = "APPROVED";
    let distanceMeters = null;
    let matchedLocationId = device?.location_id || matchedEmp.location_id || null;
    let matchedLocationName = matchedEmp.branch_name || null;
    let processingStatus = "RECORDED";

    // Always compare employee GPS against Company GPS (adm_companies) and configured hr_locations
    if (parsedLat != null && parsedLng != null) {
      const allowedRadiusDefault = Number(settings.default_geofence_radius_m || 150);

      // 1. Load Company GPS coordinates from Company Setup (adm_companies)
      const compRows = await query(
        `SELECT name, latitude, longitude FROM adm_companies WHERE id = :companyId LIMIT 1`,
        { companyId }
      ).catch(() => []);

      const candidateSites = [];
      if (compRows.length > 0 && compRows[0].latitude != null && compRows[0].longitude != null) {
        candidateSites.push({
          id: null,
          location_name: `${compRows[0].name || "Company"} (HQ)`,
          latitude: Number(compRows[0].latitude),
          longitude: Number(compRows[0].longitude),
          geofence_radius: allowedRadiusDefault,
        });
      }

      // 2. Also include active hr_locations with configured coordinates
      const locs = await query(
        `SELECT id, location_name, latitude, longitude, geofence_radius
         FROM hr_locations
         WHERE company_id = :companyId AND is_active = 1 AND latitude IS NOT NULL AND longitude IS NOT NULL`,
        { companyId }
      ).catch(() => []);
      for (const l of locs) {
        candidateSites.push(l);
      }

      if (candidateSites.length > 0) {
        let bestDist = Infinity;
        let bestLoc = null;
        for (const loc of candidateSites) {
          const d = calculateHaversineMeters(parsedLat, parsedLng, loc.latitude, loc.longitude);
          if (d !== null && d < bestDist) {
            bestDist = d;
            bestLoc = loc;
          }
        }
        if (bestLoc) {
          distanceMeters = bestDist;
          if (bestLoc.id) matchedLocationId = bestLoc.id;
          matchedLocationName = bestLoc.location_name;
          const allowedRadius = Number(bestLoc.geofence_radius || allowedRadiusDefault);
          if (bestDist <= allowedRadius) {
            locationStatus = "IN_LOCATION";
            locationVerified = 1;
          } else {
            locationStatus = "OUT_OF_LOCATION";
            locationVerified = 0;
            dispatchOutOfLocationAlerts({
              employee: matchedEmp,
              locationName: bestLoc.location_name,
              distanceMeters: bestDist,
              allowedRadius,
              latitude: parsedLat,
              longitude: parsedLng,
              settings,
            }).catch(() => {});
            if (settings.enforce_geofence && !device?.branch_id) {
              if (settings.geofence_policy === "STRICT_REJECT") {
                await recordVerificationLog({
                  requestId,
                  sessionUuid: session_uuid,
                  companyId,
                  branchId: matchedEmp.branch_id,
                  deviceId: device?.id || null,
                  employeeId,
                  operationType: opType,
                  result: "OUT_OF_LOCATION",
                  recognitionConfidence: match.topScore,
                  recognitionThreshold,
                  livenessConfidence: aiResult.liveness?.avg_real_score ?? null,
                  livenessPassed: true,
                  qualityScore: aiResult.quality_score ?? null,
                  qualityPassed: true,
                  framesAnalyzed: aiResult.frames_analyzed || frameList.length,
                  latencyMs: elapsedMs,
                  failureReason: `Outside geofence (${bestDist}m > ${allowedRadius}m)`,
                  ipAddress,
                });
                return res.status(403).json({
                  success: false,
                  verified: true,
                  code: "OUT_OF_LOCATION",
                  message: `Attendance rejected: You are ${bestDist}m away from ${bestLoc.location_name} (allowed: ${allowedRadius}m).`,
                });
              }
              approvalStatus = "PENDING_REVIEW";
              processingStatus = "FLAGGED_LOCATION";
            }
          }
        }
      }
    } else if (matchedLocationId) {
      const locRows = await query(
        `SELECT location_name FROM hr_locations WHERE id = :locId LIMIT 1`,
        { locId: matchedLocationId }
      ).catch(() => []);
      if (locRows.length) matchedLocationName = locRows[0].location_name;
    }

    // Gate 6: Shift & Schedule Validation + Event Type Determination
    const nowTime = new Date();
    const todayStr = nowTime.toISOString().slice(0, 10);

    const scheduleRows = await query(
      `SELECT ws.*, s.start_time, s.end_time, s.break_minutes, s.name AS shift_name
       FROM hr_work_schedules ws
       JOIN hr_shifts s ON s.id = ws.shift_id
       WHERE ws.employee_id = :employeeId AND ws.company_id = :companyId AND ws.is_active = 1
       LIMIT 1`,
      { employeeId, companyId }
    );
    const shift = scheduleRows.length > 0 ? scheduleRows[0] : null;

    if (settings.require_active_shift && !shift) {
      return res.status(403).json({
        success: false,
        verified: true,
        code: "EMPLOYEE_NOT_SCHEDULED",
        message: `${matchedEmp.name} does not have an active work shift scheduled.`,
      });
    }

    const existingAttRows = await query(
      `SELECT * FROM hr_attendance WHERE employee_id = :employeeId AND attendance_date = :todayStr LIMIT 1`,
      { employeeId, todayStr }
    );
    const existingAtt = existingAttRows.length > 0 ? existingAttRows[0] : null;

    let determinedAction = mode;
    if (mode === "AUTO" || !["CLOCK_IN", "CLOCK_OUT"].includes(mode)) {
      determinedAction = !existingAtt || !existingAtt.clock_in ? "CLOCK_IN" : "CLOCK_OUT";
    }

    // Prevent clocking out twice or clocking in when already clocked in & out
    if (determinedAction === "CLOCK_IN" && existingAtt?.clock_in) {
      return res.status(409).json({
        success: false,
        verified: true,
        code: "ATTENDANCE_ALREADY_RECORDED",
        employee: {
          id: employeeId,
          emp_code: matchedEmp.emp_code,
          name: matchedEmp.name,
          department: matchedEmp.department_name,
          branch: matchedEmp.branch_name,
          picture_url: matchedEmp.picture_url || null,
        },
        message: `Clock-in was already recorded today for ${matchedEmp.name}.`,
      });
    }

    let attStatus = "PRESENT";
    let lateMinutes = 0;
    if (determinedAction === "CLOCK_IN" && shift?.start_time) {
      const [shH, shM] = String(shift.start_time).split(":").map(Number);
      const shiftStart = new Date(nowTime);
      shiftStart.setHours(shH, shM, 0, 0);
      const graceMs = Number(settings.clock_in_grace_minutes || 15) * 60 * 1000;
      if (nowTime.getTime() > shiftStart.getTime() + graceMs) {
        attStatus = "LATE";
        lateMinutes = Math.round((nowTime.getTime() - shiftStart.getTime()) / 60000);
      }
    }

    const confidencePct = Number((match.topScore * 100).toFixed(2));
    const remarkText =
      `Biometric Attendance 2.0 (${determinedAction})` +
      (lateMinutes > 0 ? ` | Late by ${lateMinutes} min` : "") +
      (locationStatus === "OUT_OF_LOCATION" ? ` | Out of geofence (${distanceMeters}m)` : "");

    // Atomic MySQL Transaction: Commit hr_attendance + hr_bio_attendance_events
    const conn = await pool.getConnection();
    let attendanceId = null;
    try {
      await conn.beginTransaction();

      if (determinedAction === "CLOCK_IN") {
        if (existingAtt) {
          attendanceId = existingAtt.id;
          await conn.query(
            `UPDATE hr_attendance
             SET clock_in = NOW(), status = ?, face_verified = 1, face_confidence = ?,
                 biometric_type = 'FACIAL_RECOGNITION',
                 latitude = COALESCE(?, latitude), longitude = COALESCE(?, longitude),
                 gps_accuracy = COALESCE(?, gps_accuracy), location_id = COALESCE(?, location_id),
                 location_verified = ?, location_distance_meters = COALESCE(?, location_distance_meters),
                 location_status = ?, approval_status = ?,
                 remarks = COALESCE(remarks, ?)
             WHERE id = ?`,
            [
              attStatus,
              confidencePct,
              parsedLat,
              parsedLng,
              parsedAcc,
              matchedLocationId,
              locationVerified,
              distanceMeters,
              locationStatus,
              approvalStatus,
              remarkText,
              attendanceId,
            ]
          );
        } else {
          const [ins] = await conn.query(
            `INSERT INTO hr_attendance
              (company_id, employee_id, attendance_date, clock_in, status, face_verified, face_confidence,
               biometric_type, latitude, longitude, gps_accuracy, location_id, location_verified,
               location_distance_meters, location_status, approval_status, remarks)
             VALUES (?, ?, ?, NOW(), ?, 1, ?, 'FACIAL_RECOGNITION', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              companyId,
              employeeId,
              todayStr,
              attStatus,
              confidencePct,
              parsedLat,
              parsedLng,
              parsedAcc,
              matchedLocationId,
              locationVerified,
              distanceMeters,
              locationStatus,
              approvalStatus,
              remarkText,
            ]
          );
          attendanceId = ins.insertId;
        }
      } else {
        if (existingAtt) {
          attendanceId = existingAtt.id;
          await conn.query(
            `UPDATE hr_attendance
             SET clock_out = NOW(), face_verified = 1, face_confidence = ?,
                 biometric_type = 'FACIAL_RECOGNITION',
                 latitude = COALESCE(?, latitude), longitude = COALESCE(?, longitude),
                 gps_accuracy = COALESCE(?, gps_accuracy), location_id = COALESCE(?, location_id),
                 location_verified = ?, location_distance_meters = COALESCE(?, location_distance_meters),
                 location_status = ?,
                 remarks = CONCAT(COALESCE(remarks, ''), '; Clock-out verified (Biometric 2.0)')
             WHERE id = ?`,
            [
              confidencePct,
              parsedLat,
              parsedLng,
              parsedAcc,
              matchedLocationId,
              locationVerified,
              distanceMeters,
              locationStatus,
              attendanceId,
            ]
          );
        } else {
          const [ins] = await conn.query(
            `INSERT INTO hr_attendance
              (company_id, employee_id, attendance_date, clock_out, status, face_verified, face_confidence,
               biometric_type, latitude, longitude, gps_accuracy, location_id, location_verified,
               location_distance_meters, location_status, approval_status, remarks)
             VALUES (?, ?, ?, NOW(), 'PRESENT', 1, ?, 'FACIAL_RECOGNITION', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              companyId,
              employeeId,
              todayStr,
              confidencePct,
              parsedLat,
              parsedLng,
              parsedAcc,
              matchedLocationId,
              locationVerified,
              distanceMeters,
              locationStatus,
              approvalStatus,
              remarkText,
            ]
          );
          attendanceId = ins.insertId;
        }
      }

      await conn.query(
        `INSERT INTO hr_bio_attendance_events
          (request_id, company_id, branch_id, employee_id, attendance_id, device_id, event_type,
           attendance_date, event_timestamp, verification_passed, liveness_passed, recognition_confidence,
           processing_status, location_source, latitude, longitude, distance_meters)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), 1, 1, ?, ?, ?, ?, ?, ?)`,
        [
          requestId,
          companyId,
          deviceBranchId || matchedEmp.branch_id || null,
          employeeId,
          attendanceId,
          device?.id || null,
          determinedAction,
          todayStr,
          match.topScore,
          processingStatus,
          locationSource,
          parsedLat,
          parsedLng,
          distanceMeters,
        ]
      );

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    // Sync with existing OmniSuite timesheet engine
    const updatedRows = await query(`SELECT * FROM hr_attendance WHERE id = :id LIMIT 1`, { id: attendanceId });
    if (updatedRows.length > 0) {
      await syncAttendanceToTimesheet({
        companyId,
        employeeId,
        attendanceDate: updatedRows[0].attendance_date,
        clockIn: updatedRows[0].clock_in,
        clockOut: updatedRows[0].clock_out,
        status: updatedRows[0].status,
        remarks: updatedRows[0].remarks,
      }).catch(() => {});
    }

    await recordVerificationLog({
      requestId,
      sessionUuid: session_uuid,
      companyId,
      branchId: deviceBranchId || matchedEmp.branch_id,
      deviceId: device?.id || null,
      employeeId,
      operationType: determinedAction,
      result: locationStatus === "OUT_OF_LOCATION" ? "OUT_OF_LOCATION" : "SUCCESS",
      recognitionConfidence: match.topScore,
      recognitionThreshold,
      livenessConfidence: aiResult.liveness?.avg_real_score ?? null,
      livenessPassed: true,
      qualityScore: aiResult.quality_score ?? null,
      qualityPassed: true,
      framesAnalyzed: aiResult.frames_analyzed || frameList.length,
      latencyMs: elapsedMs,
      ipAddress,
    });

    res.json({
      success: true,
      verified: true,
      code: determinedAction === "CLOCK_IN" ? "CLOCK_IN_RECORDED" : "CLOCK_OUT_RECORDED",
      event_type: determinedAction,
      attendance_id: attendanceId,
      attendance_status: attStatus,
      approval_status: approvalStatus,
      late_minutes: lateMinutes,
      recorded_at: nowTime.toISOString(),
      recorded_date: todayStr,
      recorded_time: nowTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      employee: {
        id: employeeId,
        emp_code: matchedEmp.emp_code,
        name: matchedEmp.name,
        department: matchedEmp.department_name,
        branch: matchedEmp.branch_name,
        picture_url: matchedEmp.picture_url || null,
      },
      location: {
        source: locationSource,
        name: matchedLocationName,
        status: locationStatus,
        latitude: parsedLat,
        longitude: parsedLng,
        distance_meters: distanceMeters,
      },
      message:
        determinedAction === "CLOCK_IN"
          ? `Clock-in recorded successfully for ${matchedEmp.name}.`
          : `Clock-out recorded successfully for ${matchedEmp.name}.`,
    });
  } catch (err) {
    next(err);
  }
}

// ============================================================================
// 5. DEVICE REGISTRATION & BRANCH ASSIGNMENT
// ============================================================================

export async function listDevices(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const rows = await query(
      `SELECT d.id, d.company_id, d.branch_id, d.location_id, d.device_name, d.device_code,
              d.device_type, d.token_prefix, d.permitted_functions, d.status,
              d.ip_address, d.registered_by, d.last_activity_at, d.revoked_at, d.revoked_reason, d.created_at,
              COALESCE(b.name, '') AS branch_name,
              COALESCE(l.location_name, '') AS location_name
       FROM hr_bio_devices d
       LEFT JOIN adm_branches b ON b.id = d.branch_id
       LEFT JOIN hr_locations l ON l.id = d.location_id
       WHERE d.company_id = :companyId
       ORDER BY d.id DESC`,
      { companyId }
    );
    res.json({ success: true, items: rows });
  } catch (err) {
    next(err);
  }
}

export async function registerDevice(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const actorUserId = req.scope?.userId || req.user?.id || req.user?.sub || null;
    const {
      device_name,
      device_type = "LAPTOP_WEBCAM",
      branch_id = null,
      location_id = null,
      permitted_functions = "VERIFY,CLOCK_IN,CLOCK_OUT",
    } = req.body || {};

    if (!device_name || String(device_name).trim().length < 2) {
      throw httpError(400, "BAD_REQUEST", "device_name is required");
    }

    const allowedTypes = ["ANDROID_PHONE", "USB_WEBCAM", "LAPTOP_WEBCAM", "TABLET_KIOSK", "DESKTOP_TERMINAL"];
    if (!allowedTypes.includes(device_type)) {
      throw httpError(400, "BAD_REQUEST", "Invalid device_type");
    }

    const deviceCode = "BIO-" + crypto.randomBytes(3).toString("hex").toUpperCase();
    const rawToken = "biodev_" + crypto.randomBytes(28).toString("hex");
    const tokenHash = hashDeviceToken(rawToken);
    const tokenPrefix = rawToken.slice(0, 14) + "...";

    const result = await query(
      `INSERT INTO hr_bio_devices
        (company_id, branch_id, location_id, device_name, device_code, device_type, token_hash, token_prefix, permitted_functions, status, registered_by)
       VALUES
        (:companyId, :branchId, :locationId, :deviceName, :deviceCode, :deviceType, :tokenHash, :tokenPrefix, :permittedFunctions, 'ACTIVE', :actorUserId)`,
      {
        companyId,
        branchId: branch_id || null,
        locationId: location_id || null,
        deviceName: String(device_name).trim(),
        deviceCode,
        deviceType: device_type,
        tokenHash,
        tokenPrefix,
        permittedFunctions: permitted_functions,
        actorUserId,
      }
    );

    await recordAuditLog({
      companyId,
      actorUserId,
      targetDeviceId: result.insertId,
      action: "DEVICE_REGISTER",
      reason: `Registered ${device_type} device: ${device_name}`,
      metadata: { device_code: deviceCode, branch_id: branch_id || null },
      ipAddress: getClientIp(req),
    });

    // Return rawToken ONCE so the administrator can provision the terminal
    res.status(201).json({
      success: true,
      id: result.insertId,
      device_code: deviceCode,
      device_token: rawToken,
      token_prefix: tokenPrefix,
      message: "Biometric device registered. Save the device token now — it will not be shown again.",
    });
  } catch (err) {
    next(err);
  }
}

export async function updateDevice(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const actorUserId = req.scope?.userId || req.user?.id || req.user?.sub || null;
    const deviceId = Number(req.params.id);
    const { status, branch_id, device_name, permitted_functions, reason = null } = req.body || {};

    if (!deviceId) throw httpError(400, "BAD_REQUEST", "Valid device id is required");

    const updates = [];
    const params = { deviceId, companyId };

    if (status && ["ACTIVE", "SUSPENDED", "REVOKED"].includes(status)) {
      updates.push("status = :status");
      params.status = status;
      if (status === "REVOKED") {
        updates.push("revoked_at = NOW()");
        updates.push("revoked_reason = :revokedReason");
        params.revokedReason = reason || "Revoked by administrator";
      }
    }
    if (branch_id !== undefined) {
      updates.push("branch_id = :branchId");
      params.branchId = branch_id || null;
    }
    if (device_name) {
      updates.push("device_name = :deviceName");
      params.deviceName = String(device_name).trim();
    }
    if (permitted_functions) {
      updates.push("permitted_functions = :permittedFunctions");
      params.permittedFunctions = permitted_functions;
    }

    if (updates.length === 0) {
      throw httpError(400, "BAD_REQUEST", "No valid device fields provided for update.");
    }

    await query(
      `UPDATE hr_bio_devices SET ${updates.join(", ")} WHERE id = :deviceId AND company_id = :companyId`,
      params
    );

    await recordAuditLog({
      companyId,
      actorUserId,
      targetDeviceId: deviceId,
      action: status === "REVOKED" ? "DEVICE_REVOKE" : "DEVICE_UPDATE",
      reason: reason || `Updated device status=${status || "unchanged"}`,
      metadata: { status, branch_id },
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, message: "Biometric device updated successfully." });
  } catch (err) {
    next(err);
  }
}

export async function deleteDevice(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const actorUserId = req.scope?.userId || req.user?.id || req.user?.sub || null;
    const deviceId = Number(req.params.id);

    await query(`DELETE FROM hr_bio_devices WHERE id = :deviceId AND company_id = :companyId`, {
      deviceId,
      companyId,
    });

    await recordAuditLog({
      companyId,
      actorUserId,
      targetDeviceId: deviceId,
      action: "DEVICE_DELETE",
      reason: "Device removed by administrator",
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, message: "Biometric device removed." });
  } catch (err) {
    next(err);
  }
}

// ============================================================================
// 6. CONFIGURATION & SETTINGS
// ============================================================================

export async function getSettings(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const settings = await getCompanySettings(companyId);
    res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
}

export async function updateSettings(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const actorUserId = req.scope?.userId || req.user?.id || req.user?.sub || null;
    const b = req.body || {};

    const clamp = (val, min, max, fallback) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(min, Math.min(max, n));
    };

    const payload = {
      companyId,
      recognition_threshold: clamp(b.recognition_threshold ?? b.match_threshold, 0.25, 0.85, 0.4),
      liveness_threshold: clamp(b.liveness_threshold, 0.5, 0.98, 0.7),
      min_quality_score: clamp(b.min_quality_score, 20, 95, 50),
      min_face_size_px: Math.round(clamp(b.min_face_size_px ?? b.min_face_size, 60, 260, 90)),
      min_blur_variance: clamp(b.min_blur_variance, 10, 200, 35),
      require_liveness: b.require_liveness === false || b.require_liveness === 0 ? 0 : 1,
      capture_frame_count: Math.round(clamp(b.capture_frame_count, 2, 6, 4)),
      capture_interval_ms: Math.round(clamp(b.capture_interval_ms, 120, 600, 220)),
      session_timeout_seconds: Math.round(clamp(b.session_timeout_seconds, 10, 60, 20)),
      max_retry_attempts: Math.round(clamp(b.max_retry_attempts, 1, 10, 3)),
      processing_timeout_ms: Math.round(clamp(b.processing_timeout_ms, 5000, 30000, 15000)),
      require_consent: b.require_consent === false || b.require_consent === 0 ? 0 : 1,
      prevent_duplicate_enrollment: b.prevent_duplicate_enrollment === false || b.prevent_duplicate_enrollment === 0 ? 0 : 1,
      allow_re_enrollment: b.allow_re_enrollment === false || b.allow_re_enrollment === 0 ? 0 : 1,
      auto_detect_event_type: b.auto_detect_event_type === false || b.auto_detect_event_type === 0 ? 0 : 1,
      duplicate_window_minutes: Math.round(clamp(b.duplicate_window_minutes ?? b.prevent_duplicate_window_mins, 1, 60, 5)),
      clock_in_grace_minutes: Math.round(clamp(b.clock_in_grace_minutes, 0, 120, 15)),
      require_active_shift: b.require_active_shift ? 1 : 0,
      enforce_geofence: b.enforce_geofence ? 1 : 0,
      geofence_policy: b.geofence_policy === "STRICT_REJECT" ? "STRICT_REJECT" : "FLAG_AND_NOTIFY",
      default_geofence_radius_m: Math.round(clamp(b.default_geofence_radius_m ?? b.default_geofence_radius, 5, 1000, 150)),
      template_retention_days: Math.round(clamp(b.template_retention_days, 30, 3650, 365)),
      log_retention_days: Math.round(clamp(b.log_retention_days, 30, 3650, 365)),
      auto_revoke_on_termination: b.auto_revoke_on_termination === false || b.auto_revoke_on_termination === 0 ? 0 : 1,
      alert_email_enabled: b.alert_email_enabled ? 1 : 0,
      alert_sms_enabled: b.alert_sms_enabled ? 1 : 0,
      alert_whatsapp_enabled: b.alert_whatsapp_enabled ? 1 : 0,
      alert_email_recipients: b.alert_email_recipients ? String(b.alert_email_recipients).slice(0, 1000) : "",
      alert_sms_recipients: b.alert_sms_recipients ? String(b.alert_sms_recipients).slice(0, 1000) : "",
      alert_whatsapp_recipients: b.alert_whatsapp_recipients ? String(b.alert_whatsapp_recipients).slice(0, 1000) : "",
      alert_recipients: b.alert_recipients ? String(b.alert_recipients).slice(0, 1000) : "",
      updated_by: actorUserId,
    };

    await query(
      `INSERT INTO hr_bio_settings (
        company_id, recognition_threshold, liveness_threshold, min_quality_score, min_face_size_px, min_blur_variance,
        require_liveness, capture_frame_count, capture_interval_ms, session_timeout_seconds, max_retry_attempts, processing_timeout_ms,
        require_consent, prevent_duplicate_enrollment, allow_re_enrollment, auto_detect_event_type, duplicate_window_minutes,
        clock_in_grace_minutes, require_active_shift, enforce_geofence, geofence_policy, default_geofence_radius_m,
        template_retention_days, log_retention_days, auto_revoke_on_termination,
        alert_email_enabled, alert_sms_enabled, alert_whatsapp_enabled,
        alert_email_recipients, alert_sms_recipients, alert_whatsapp_recipients, alert_recipients, updated_by
      ) VALUES (
        :companyId, :recognition_threshold, :liveness_threshold, :min_quality_score, :min_face_size_px, :min_blur_variance,
        :require_liveness, :capture_frame_count, :capture_interval_ms, :session_timeout_seconds, :max_retry_attempts, :processing_timeout_ms,
        :require_consent, :prevent_duplicate_enrollment, :allow_re_enrollment, :auto_detect_event_type, :duplicate_window_minutes,
        :clock_in_grace_minutes, :require_active_shift, :enforce_geofence, :geofence_policy, :default_geofence_radius_m,
        :template_retention_days, :log_retention_days, :auto_revoke_on_termination,
        :alert_email_enabled, :alert_sms_enabled, :alert_whatsapp_enabled,
        :alert_email_recipients, :alert_sms_recipients, :alert_whatsapp_recipients, :alert_recipients, :updated_by
      )
      ON DUPLICATE KEY UPDATE
        recognition_threshold = VALUES(recognition_threshold),
        liveness_threshold = VALUES(liveness_threshold),
        min_quality_score = VALUES(min_quality_score),
        min_face_size_px = VALUES(min_face_size_px),
        min_blur_variance = VALUES(min_blur_variance),
        require_liveness = VALUES(require_liveness),
        capture_frame_count = VALUES(capture_frame_count),
        capture_interval_ms = VALUES(capture_interval_ms),
        session_timeout_seconds = VALUES(session_timeout_seconds),
        max_retry_attempts = VALUES(max_retry_attempts),
        processing_timeout_ms = VALUES(processing_timeout_ms),
        require_consent = VALUES(require_consent),
        prevent_duplicate_enrollment = VALUES(prevent_duplicate_enrollment),
        allow_re_enrollment = VALUES(allow_re_enrollment),
        auto_detect_event_type = VALUES(auto_detect_event_type),
        duplicate_window_minutes = VALUES(duplicate_window_minutes),
        clock_in_grace_minutes = VALUES(clock_in_grace_minutes),
        require_active_shift = VALUES(require_active_shift),
        enforce_geofence = VALUES(enforce_geofence),
        geofence_policy = VALUES(geofence_policy),
        default_geofence_radius_m = VALUES(default_geofence_radius_m),
        template_retention_days = VALUES(template_retention_days),
        log_retention_days = VALUES(log_retention_days),
        auto_revoke_on_termination = VALUES(auto_revoke_on_termination),
        alert_email_enabled = VALUES(alert_email_enabled),
        alert_sms_enabled = VALUES(alert_sms_enabled),
        alert_whatsapp_enabled = VALUES(alert_whatsapp_enabled),
        alert_email_recipients = VALUES(alert_email_recipients),
        alert_sms_recipients = VALUES(alert_sms_recipients),
        alert_whatsapp_recipients = VALUES(alert_whatsapp_recipients),
        alert_recipients = VALUES(alert_recipients),
        updated_by = VALUES(updated_by)`,
      payload
    );

    await recordAuditLog({
      companyId,
      actorUserId,
      action: "SETTINGS_UPDATE",
      reason: "Biometric 2.0 configuration updated",
      metadata: {
        recognition_threshold: payload.recognition_threshold,
        liveness_threshold: payload.liveness_threshold,
        require_liveness: payload.require_liveness,
      },
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, settings: payload, message: "Biometric configuration saved successfully." });
  } catch (err) {
    next(err);
  }
}

// ============================================================================
// 7. ANALYTICS, REPORTS & AUDIT TRAIL
// ============================================================================

export async function getAnalytics(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;

    const [empTotal] = await query(
      `SELECT COUNT(*) AS total FROM hr_employees WHERE company_id = :companyId AND status IN ('ACTIVE', 'PROBATION') AND deleted_at IS NULL`,
      { companyId }
    );
    const [enrolledTotal] = await query(
      `SELECT COUNT(DISTINCT employee_id) AS enrolled FROM hr_bio_enrollments WHERE company_id = :companyId AND status = 'ACTIVE'`,
      { companyId }
    );
    const [todayEvents] = await query(
      `SELECT COUNT(*) AS count FROM hr_bio_attendance_events WHERE company_id = :companyId AND attendance_date = CURDATE() AND processing_status IN ('RECORDED', 'FLAGGED_LOCATION')`,
      { companyId }
    );
    const [spoofs30d] = await query(
      `SELECT COUNT(*) AS spoofs FROM hr_bio_liveness_logs WHERE company_id = :companyId AND liveness_passed = 0 AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)`,
      { companyId }
    );
    const [failedVerifications30d] = await query(
      `SELECT COUNT(*) AS failed FROM hr_bio_verification_logs WHERE company_id = :companyId AND result != 'SUCCESS' AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)`,
      { companyId }
    );
    const [activeDevices] = await query(
      `SELECT COUNT(*) AS count FROM hr_bio_devices WHERE company_id = :companyId AND status = 'ACTIVE'`,
      { companyId }
    );

    const recentLogs = await query(
      `SELECT v.*, CONCAT(e.first_name, ' ', e.last_name) AS employee_name, e.emp_code,
              d.device_name
       FROM hr_bio_verification_logs v
       LEFT JOIN hr_employees e ON e.id = v.employee_id
       LEFT JOIN hr_bio_devices d ON d.id = v.device_id
       WHERE v.company_id = :companyId
       ORDER BY v.id DESC LIMIT 50`,
      { companyId }
    );

    const auditLogs = await query(
      `SELECT a.*, CONCAT(e.first_name, ' ', e.last_name) AS employee_name, e.emp_code
       FROM hr_bio_audit_logs a
       LEFT JOIN hr_employees e ON e.id = a.target_employee_id
       WHERE a.company_id = :companyId
       ORDER BY a.id DESC LIMIT 30`,
      { companyId }
    );

    const totalEmp = Number(empTotal?.total || 0);
    const enrolledEmp = Number(enrolledTotal?.enrolled || 0);

    res.json({
      success: true,
      metrics: {
        total_employees: totalEmp,
        enrolled_employees: enrolledEmp,
        enrollment_rate: totalEmp > 0 ? Math.round((enrolledEmp / totalEmp) * 100) : 0,
        today_biometric_attendances: Number(todayEvents?.count || 0),
        spoof_attempts_blocked_30d: Number(spoofs30d?.spoofs || 0),
        failed_verifications_30d: Number(failedVerifications30d?.failed || 0),
        active_devices: Number(activeDevices?.count || 0),
      },
      recent_logs: recentLogs,
      audit_logs: auditLogs,
    });
  } catch (err) {
    next(err);
  }
}

// ============================================================================
// 8. COMPANY GPS LOCATION (adm_companies) & WORK LOCATIONS
// ============================================================================

export async function getCompanyLocation(req, res, next) {
  try {
    await ensureBiometricTables();
    const rows = await query(
      `SELECT c.id, c.name, c.code, c.address, c.city, c.country, c.latitude, c.longitude, c.is_active,
              COALESCE(s.default_geofence_radius_m, 150) AS allowable_distance_m
       FROM adm_companies c
       LEFT JOIN hr_bio_settings s ON s.company_id = c.id
       ORDER BY c.id ASC`
    );
    const companies = rows.map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
      address: [c.address, c.city, c.country].filter(Boolean).join(", "),
      latitude: c.latitude,
      longitude: c.longitude,
      is_active: c.is_active,
      allowable_distance_m: Number(c.allowable_distance_m || 150),
    }));
    const activeCompanyId = Number(req.scope?.companyId || 1);
    const current = companies.find((c) => Number(c.id) === activeCompanyId) || companies[0] || null;
    res.json({
      success: true,
      companies,
      company: current,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateCompanyLocation(req, res, next) {
  try {
    await ensureBiometricTables();
    const targetCompanyId = Number(req.body?.company_id || req.scope?.companyId || 1);
    const actorUserId = req.scope?.userId || req.user?.id || req.user?.sub || null;
    const { latitude, longitude, allowable_distance_m, geofence_radius } = req.body || {};

    const latVal = latitude !== "" && latitude != null && Number.isFinite(Number(latitude)) ? Number(latitude) : null;
    const lngVal = longitude !== "" && longitude != null && Number.isFinite(Number(longitude)) ? Number(longitude) : null;

    await query(
      `UPDATE adm_companies SET latitude = :lat, longitude = :lng WHERE id = :companyId`,
      { lat: latVal, lng: lngVal, companyId: targetCompanyId }
    );

    const radiusRaw = allowable_distance_m ?? geofence_radius;
    if (radiusRaw !== undefined && radiusRaw !== null && Number.isFinite(Number(radiusRaw))) {
      const radius = Math.max(5, Math.min(1000, Math.round(Number(radiusRaw))));
      await query(
        `INSERT INTO hr_bio_settings (company_id, default_geofence_radius_m, updated_by)
         VALUES (:companyId, :radius, :actorUserId)
         ON DUPLICATE KEY UPDATE default_geofence_radius_m = VALUES(default_geofence_radius_m), updated_by = VALUES(updated_by)`,
        { companyId: targetCompanyId, radius, actorUserId }
      );
    }

    await recordAuditLog({
      companyId: targetCompanyId,
      actorUserId,
      action: "COMPANY_GPS_UPDATE",
      reason: "Updated company GPS coordinates and allowable attendance distance",
      metadata: { company_id: targetCompanyId, latitude: latVal, longitude: lngVal, allowable_distance_m: radiusRaw ?? null },
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, message: "Company GPS location and allowable distance saved successfully." });
  } catch (err) {
    next(err);
  }
}

export async function listLocations(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const items = await query(
      `SELECT l.*, b.name AS branch_name
       FROM hr_locations l
       LEFT JOIN adm_branches b ON b.id = l.branch_id
       WHERE l.company_id = :companyId
       ORDER BY l.location_name ASC`,
      { companyId }
    );
    res.json({ success: true, items });
  } catch (err) {
    next(err);
  }
}

export async function saveLocation(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    const userId = req.scope?.userId || null;
    const {
      id,
      location_name,
      code = null,
      address = null,
      latitude = null,
      longitude = null,
      geofence_radius = 150,
      facility_type = "OFFICE",
      branch_id = null,
      is_active = 1,
    } = req.body || {};

    if (!location_name) throw httpError(400, "BAD_REQUEST", "location_name is required");

    if (id) {
      await query(
        `UPDATE hr_locations
         SET location_name = :location_name, code = :code, address = :address,
             latitude = :latitude, longitude = :longitude, geofence_radius = :geofence_radius,
             facility_type = :facility_type, branch_id = :branch_id, is_active = :is_active, updated_by = :userId
         WHERE id = :id AND company_id = :companyId`,
        {
          id,
          companyId,
          location_name,
          code,
          address,
          latitude: latitude !== "" && latitude != null ? Number(latitude) : null,
          longitude: longitude !== "" && longitude != null ? Number(longitude) : null,
          geofence_radius: Number(geofence_radius) || 150,
          facility_type,
          branch_id: branch_id || null,
          is_active: is_active === false || is_active === 0 ? 0 : 1,
          userId,
        }
      );
    } else {
      await query(
        `INSERT INTO hr_locations
          (company_id, branch_id, location_name, code, address, latitude, longitude, geofence_radius, facility_type, is_active, created_by)
         VALUES
          (:companyId, :branch_id, :location_name, :code, :address, :latitude, :longitude, :geofence_radius, :facility_type, :is_active, :userId)`,
        {
          companyId,
          branch_id: branch_id || null,
          location_name,
          code,
          address,
          latitude: latitude !== "" && latitude != null ? Number(latitude) : null,
          longitude: longitude !== "" && longitude != null ? Number(longitude) : null,
          geofence_radius: Number(geofence_radius) || 150,
          facility_type,
          is_active: is_active === false || is_active === 0 ? 0 : 1,
          userId,
        }
      );
    }
    res.json({ success: true, message: "Authorized work location saved." });
  } catch (err) {
    next(err);
  }
}

export async function deleteLocation(req, res, next) {
  try {
    await ensureBiometricTables();
    const companyId = req.scope?.companyId || 1;
    await query(`DELETE FROM hr_locations WHERE id = :id AND company_id = :companyId`, {
      id: req.params.id,
      companyId,
    });
    res.json({ success: true, message: "Location deleted." });
  } catch (err) {
    next(err);
  }
}
