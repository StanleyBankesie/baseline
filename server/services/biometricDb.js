import { query } from "../db/pool.js";

let initialized = false;

/**
 * Ensures all OmniSuite Biometric Attendance 2.0 tables exist and runs safe,
 * idempotent migrations without ever touching historical attendance or employee rows.
 */
export async function ensureBiometricTables() {
  if (initialized) return;

  await query(`
    CREATE TABLE IF NOT EXISTS hr_bio_settings (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      company_id BIGINT UNSIGNED NOT NULL,
      recognition_threshold DECIMAL(4,3) NOT NULL DEFAULT 0.400,
      liveness_threshold DECIMAL(4,3) NOT NULL DEFAULT 0.700,
      min_quality_score DECIMAL(5,2) NOT NULL DEFAULT 50.00,
      min_face_size_px INT NOT NULL DEFAULT 90,
      min_blur_variance DECIMAL(6,2) NOT NULL DEFAULT 35.00,
      require_liveness TINYINT(1) NOT NULL DEFAULT 1,
      capture_frame_count INT NOT NULL DEFAULT 4,
      capture_interval_ms INT NOT NULL DEFAULT 220,
      session_timeout_seconds INT NOT NULL DEFAULT 20,
      max_retry_attempts INT NOT NULL DEFAULT 3,
      processing_timeout_ms INT NOT NULL DEFAULT 15000,
      require_consent TINYINT(1) NOT NULL DEFAULT 1,
      prevent_duplicate_enrollment TINYINT(1) NOT NULL DEFAULT 1,
      allow_re_enrollment TINYINT(1) NOT NULL DEFAULT 1,
      auto_detect_event_type TINYINT(1) NOT NULL DEFAULT 1,
      duplicate_window_minutes INT NOT NULL DEFAULT 5,
      clock_in_grace_minutes INT NOT NULL DEFAULT 15,
      require_active_shift TINYINT(1) NOT NULL DEFAULT 0,
      enforce_geofence TINYINT(1) NOT NULL DEFAULT 0,
      geofence_policy ENUM('STRICT_REJECT', 'FLAG_AND_NOTIFY') NOT NULL DEFAULT 'FLAG_AND_NOTIFY',
      default_geofence_radius_m INT NOT NULL DEFAULT 150,
      template_retention_days INT NOT NULL DEFAULT 365,
      log_retention_days INT NOT NULL DEFAULT 365,
      auto_revoke_on_termination TINYINT(1) NOT NULL DEFAULT 1,
      alert_email_enabled TINYINT(1) NOT NULL DEFAULT 1,
      alert_sms_enabled TINYINT(1) NOT NULL DEFAULT 0,
      alert_whatsapp_enabled TINYINT(1) NOT NULL DEFAULT 0,
      alert_email_recipients TEXT NULL,
      alert_sms_recipients TEXT NULL,
      alert_whatsapp_recipients TEXT NULL,
      alert_recipients TEXT NULL,
      updated_by BIGINT UNSIGNED NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_bio_settings_company (company_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_bio_devices (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      company_id BIGINT UNSIGNED NOT NULL,
      branch_id BIGINT UNSIGNED NULL,
      location_id BIGINT UNSIGNED NULL,
      device_name VARCHAR(120) NOT NULL,
      device_code VARCHAR(50) NOT NULL,
      device_type ENUM('ANDROID_PHONE', 'USB_WEBCAM', 'LAPTOP_WEBCAM', 'TABLET_KIOSK', 'DESKTOP_TERMINAL') NOT NULL DEFAULT 'LAPTOP_WEBCAM',
      token_hash CHAR(64) NOT NULL,
      token_prefix VARCHAR(16) NOT NULL,
      permitted_functions SET('VERIFY', 'CLOCK_IN', 'CLOCK_OUT', 'ENROLL') NOT NULL DEFAULT 'VERIFY,CLOCK_IN,CLOCK_OUT',
      status ENUM('ACTIVE', 'SUSPENDED', 'REVOKED') NOT NULL DEFAULT 'ACTIVE',
      ip_address VARCHAR(45) NULL,
      user_agent VARCHAR(255) NULL,
      registered_by BIGINT UNSIGNED NULL,
      last_activity_at DATETIME NULL,
      revoked_at DATETIME NULL,
      revoked_reason VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_bio_device_code (company_id, device_code),
      UNIQUE KEY uk_bio_device_token_hash (token_hash),
      INDEX idx_bio_dev_comp_status (company_id, status),
      INDEX idx_bio_dev_branch (branch_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_bio_enrollments (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      company_id BIGINT UNSIGNED NOT NULL,
      branch_id BIGINT UNSIGNED NULL,
      employee_id BIGINT UNSIGNED NOT NULL,
      status ENUM('ACTIVE', 'REPLACED', 'DEACTIVATED', 'REVOKED') NOT NULL DEFAULT 'ACTIVE',
      model_name VARCHAR(80) NOT NULL DEFAULT 'opencv_zoo_sface',
      model_version VARCHAR(40) NOT NULL DEFAULT 'sface_2021dec_v2',
      template_version INT NOT NULL DEFAULT 1,
      quality_score DECIMAL(5,2) NULL,
      liveness_score DECIMAL(5,4) NULL,
      consent_given TINYINT(1) NOT NULL DEFAULT 1,
      consent_timestamp DATETIME NOT NULL,
      enrolled_by BIGINT UNSIGNED NULL,
      enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      enrollment_latitude DECIMAL(10,8) NULL,
      enrollment_longitude DECIMAL(11,8) NULL,
      enrollment_gps_accuracy DECIMAL(8,2) NULL,
      replaced_by_enrollment_id BIGINT UNSIGNED NULL,
      revoked_by BIGINT UNSIGNED NULL,
      revoked_at DATETIME NULL,
      revocation_reason VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_bio_enr_comp_emp (company_id, employee_id, status),
      INDEX idx_bio_enr_status (company_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_bio_templates (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      company_id BIGINT UNSIGNED NOT NULL,
      enrollment_id BIGINT UNSIGNED NOT NULL,
      employee_id BIGINT UNSIGNED NOT NULL,
      vector_dim INT NOT NULL DEFAULT 128,
      model_version VARCHAR(40) NOT NULL DEFAULT 'sface_2021dec_v2',
      key_version VARCHAR(20) NOT NULL DEFAULT 'v1',
      encrypted_embedding LONGTEXT NOT NULL,
      iv VARCHAR(64) NOT NULL,
      auth_tag VARCHAR(64) NOT NULL,
      embedding_checksum CHAR(64) NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_bio_tpl_enrollment (enrollment_id),
      INDEX idx_bio_tpl_comp_active (company_id, is_active),
      INDEX idx_bio_tpl_emp (employee_id, is_active)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_bio_sessions (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      session_uuid CHAR(36) NOT NULL,
      company_id BIGINT UNSIGNED NOT NULL,
      branch_id BIGINT UNSIGNED NULL,
      device_id BIGINT UNSIGNED NULL,
      user_id BIGINT UNSIGNED NULL,
      target_employee_id BIGINT UNSIGNED NULL,
      session_type ENUM('ENROLLMENT', 'VERIFICATION') NOT NULL,
      nonce CHAR(64) NOT NULL,
      status ENUM('OPEN', 'COMPLETED', 'FAILED', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'OPEN',
      frames_received INT NOT NULL DEFAULT 0,
      expires_at DATETIME NOT NULL,
      completed_at DATETIME NULL,
      ip_address VARCHAR(45) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_bio_sess_uuid (session_uuid),
      UNIQUE KEY uk_bio_sess_nonce (nonce),
      INDEX idx_bio_sess_comp_status (company_id, status, expires_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_bio_verification_logs (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      request_id CHAR(36) NOT NULL,
      session_uuid CHAR(36) NULL,
      company_id BIGINT UNSIGNED NOT NULL,
      branch_id BIGINT UNSIGNED NULL,
      device_id BIGINT UNSIGNED NULL,
      employee_id BIGINT UNSIGNED NULL,
      operation_type ENUM('ENROLLMENT', 'RE_ENROLLMENT', 'VERIFICATION', 'CLOCK_IN', 'CLOCK_OUT') NOT NULL,
      result ENUM(
        'SUCCESS',
        'NO_FACE',
        'MULTIPLE_FACES',
        'FAILED_QUALITY',
        'FAILED_LIVENESS',
        'FAILED_MATCH',
        'UNKNOWN_EMPLOYEE',
        'EMPLOYEE_INACTIVE',
        'DUPLICATE_PREVENTED',
        'OUT_OF_LOCATION',
        'UNAUTHORIZED_DEVICE',
        'SESSION_EXPIRED',
        'SERVICE_ERROR'
      ) NOT NULL,
      recognition_confidence DECIMAL(6,4) NULL,
      recognition_threshold DECIMAL(6,4) NULL,
      liveness_confidence DECIMAL(6,4) NULL,
      liveness_passed TINYINT(1) NULL,
      quality_score DECIMAL(5,2) NULL,
      quality_passed TINYINT(1) NULL,
      frames_analyzed INT NOT NULL DEFAULT 1,
      latency_ms INT NULL,
      failure_reason VARCHAR(255) NULL,
      ip_address VARCHAR(45) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_bio_vlog_req (request_id),
      INDEX idx_bio_vlog_comp_date (company_id, created_at),
      INDEX idx_bio_vlog_emp (employee_id, created_at),
      INDEX idx_bio_vlog_result (company_id, result)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_bio_liveness_logs (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      request_id CHAR(36) NOT NULL,
      company_id BIGINT UNSIGNED NOT NULL,
      device_id BIGINT UNSIGNED NULL,
      employee_id BIGINT UNSIGNED NULL,
      liveness_passed TINYINT(1) NOT NULL,
      avg_real_score DECIMAL(6,4) NOT NULL,
      min_real_score DECIMAL(6,4) NOT NULL,
      threshold_used DECIMAL(6,4) NOT NULL,
      frames_evaluated INT NOT NULL DEFAULT 1,
      micro_motion_passed TINYINT(1) NOT NULL DEFAULT 1,
      consistency_passed TINYINT(1) NOT NULL DEFAULT 1,
      spoof_indicator VARCHAR(100) NULL,
      model_name VARCHAR(80) NOT NULL DEFAULT 'MiniFASNetV2',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_bio_llog_req (request_id),
      INDEX idx_bio_llog_comp_date (company_id, created_at),
      INDEX idx_bio_llog_passed (company_id, liveness_passed)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_bio_attendance_events (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      request_id CHAR(36) NOT NULL,
      company_id BIGINT UNSIGNED NOT NULL,
      branch_id BIGINT UNSIGNED NULL,
      employee_id BIGINT UNSIGNED NOT NULL,
      attendance_id BIGINT UNSIGNED NULL,
      device_id BIGINT UNSIGNED NULL,
      event_type ENUM('CLOCK_IN', 'CLOCK_OUT') NOT NULL,
      attendance_date DATE NOT NULL,
      event_timestamp DATETIME NOT NULL,
      verification_passed TINYINT(1) NOT NULL DEFAULT 1,
      liveness_passed TINYINT(1) NOT NULL DEFAULT 1,
      recognition_confidence DECIMAL(6,4) NOT NULL,
      processing_status ENUM('RECORDED', 'FLAGGED_LOCATION', 'REJECTED_DUPLICATE', 'REJECTED_POLICY', 'ERROR') NOT NULL DEFAULT 'RECORDED',
      location_source ENUM('DEVICE_BRANCH', 'GPS_GEOFENCE', 'UNSPECIFIED') NOT NULL DEFAULT 'DEVICE_BRANCH',
      latitude DECIMAL(10,8) NULL,
      longitude DECIMAL(11,8) NULL,
      distance_meters INT NULL,
      failure_reason VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_bio_att_req (request_id),
      INDEX idx_bio_att_comp_date (company_id, attendance_date),
      INDEX idx_bio_att_emp_date (employee_id, attendance_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_bio_audit_logs (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      company_id BIGINT UNSIGNED NOT NULL,
      actor_user_id BIGINT UNSIGNED NULL,
      target_employee_id BIGINT UNSIGNED NULL,
      target_device_id BIGINT UNSIGNED NULL,
      action VARCHAR(80) NOT NULL,
      reason VARCHAR(255) NULL,
      metadata_json JSON NULL,
      ip_address VARCHAR(45) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_bio_audit_comp_date (company_id, created_at),
      INDEX idx_bio_audit_emp (target_employee_id),
      INDEX idx_bio_audit_action (company_id, action)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Ensure WhatsApp and per-mode alert recipient columns exist on existing hr_bio_settings
  const setCols = await query("DESCRIBE hr_bio_settings").catch(() => []);
  const setColNames = new Set(setCols.map((c) => c.Field));
  if (setColNames.size > 0) {
    if (!setColNames.has("alert_whatsapp_enabled")) {
      await query("ALTER TABLE hr_bio_settings ADD COLUMN alert_whatsapp_enabled TINYINT(1) NOT NULL DEFAULT 0").catch(() => {});
    }
    if (!setColNames.has("alert_email_recipients")) {
      await query("ALTER TABLE hr_bio_settings ADD COLUMN alert_email_recipients TEXT NULL").catch(() => {});
    }
    if (!setColNames.has("alert_sms_recipients")) {
      await query("ALTER TABLE hr_bio_settings ADD COLUMN alert_sms_recipients TEXT NULL").catch(() => {});
    }
    if (!setColNames.has("alert_whatsapp_recipients")) {
      await query("ALTER TABLE hr_bio_settings ADD COLUMN alert_whatsapp_recipients TEXT NULL").catch(() => {});
    }
  }

  // Ensure enrollment GPS columns exist on existing hr_bio_enrollments tables
  const enrCols = await query("DESCRIBE hr_bio_enrollments").catch(() => []);
  const enrColNames = new Set(enrCols.map((c) => c.Field));
  if (enrColNames.size > 0) {
    if (!enrColNames.has("enrollment_latitude")) {
      await query("ALTER TABLE hr_bio_enrollments ADD COLUMN enrollment_latitude DECIMAL(10,8) NULL").catch(() => {});
    }
    if (!enrColNames.has("enrollment_longitude")) {
      await query("ALTER TABLE hr_bio_enrollments ADD COLUMN enrollment_longitude DECIMAL(11,8) NULL").catch(() => {});
    }
    if (!enrColNames.has("enrollment_gps_accuracy")) {
      await query("ALTER TABLE hr_bio_enrollments ADD COLUMN enrollment_gps_accuracy DECIMAL(8,2) NULL").catch(() => {});
    }
  }

  // Safe non-destructive check: ensure hr_attendance has minimal biometric link columns
  const attCols = await query("DESCRIBE hr_attendance").catch(() => []);
  const attColNames = new Set(attCols.map((c) => c.Field));
  if (attColNames.size > 0) {
    if (!attColNames.has("face_verified")) {
      await query("ALTER TABLE hr_attendance ADD COLUMN face_verified TINYINT(1) DEFAULT 0").catch(() => {});
    }
    if (!attColNames.has("face_confidence")) {
      await query("ALTER TABLE hr_attendance ADD COLUMN face_confidence DECIMAL(5,2) NULL").catch(() => {});
    }
    if (!attColNames.has("biometric_type")) {
      await query("ALTER TABLE hr_attendance ADD COLUMN biometric_type VARCHAR(30) DEFAULT 'NONE'").catch(() => {});
    }
    if (!attColNames.has("location_status")) {
      await query("ALTER TABLE hr_attendance ADD COLUMN location_status ENUM('IN_LOCATION','OUT_OF_LOCATION','NO_GPS','NOT_APPLICABLE') DEFAULT 'NOT_APPLICABLE'").catch(() => {});
    }
    if (!attColNames.has("latitude")) {
      await query("ALTER TABLE hr_attendance ADD COLUMN latitude DECIMAL(10,8) NULL").catch(() => {});
    }
    if (!attColNames.has("longitude")) {
      await query("ALTER TABLE hr_attendance ADD COLUMN longitude DECIMAL(11,8) NULL").catch(() => {});
    }
    if (!attColNames.has("gps_accuracy")) {
      await query("ALTER TABLE hr_attendance ADD COLUMN gps_accuracy DECIMAL(8,2) NULL").catch(() => {});
    }
    if (!attColNames.has("location_id")) {
      await query("ALTER TABLE hr_attendance ADD COLUMN location_id BIGINT UNSIGNED NULL").catch(() => {});
    }
    if (!attColNames.has("location_verified")) {
      await query("ALTER TABLE hr_attendance ADD COLUMN location_verified TINYINT(1) DEFAULT 0").catch(() => {});
    }
    if (!attColNames.has("location_distance_meters")) {
      await query("ALTER TABLE hr_attendance ADD COLUMN location_distance_meters INT NULL").catch(() => {});
    }
    if (!attColNames.has("approval_status")) {
      await query("ALTER TABLE hr_attendance ADD COLUMN approval_status ENUM('APPROVED','PENDING_REVIEW','REJECTED') DEFAULT 'APPROVED'").catch(() => {});
    }
  }

  // Ensure hr_employee_locations exists for multi-site optional geofencing
  await query(`
    CREATE TABLE IF NOT EXISTS hr_employee_locations (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      company_id BIGINT UNSIGNED NOT NULL,
      employee_id BIGINT UNSIGNED NOT NULL,
      location_id BIGINT UNSIGNED NOT NULL,
      is_primary TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_emp_loc (employee_id, location_id),
      INDEX idx_loc_emp (company_id, location_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `).catch(() => {});

  initialized = true;
}

export function resetBiometricDbInitFlag() {
  initialized = false;
}
