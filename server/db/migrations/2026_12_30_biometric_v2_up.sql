-- ============================================================================
-- OmniSuite Biometric Attendance 2.0 — Newly Created Biometric Tables (Schema Only)
-- Date: 2026-12-30
--
-- Contains ONLY the 9 new Biometric Attendance 2.0 tables (no data inserts/updates).
-- Safe to run on production MySQL; preserves all existing HR & attendance tables.
-- ============================================================================

-- 1. Biometric 2.0 Configuration Table
CREATE TABLE IF NOT EXISTS hr_bio_settings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  -- Recognition & Quality Thresholds
  recognition_threshold DECIMAL(4,3) NOT NULL DEFAULT 0.400 COMMENT 'SFace cosine similarity threshold (0.300-0.800)',
  liveness_threshold DECIMAL(4,3) NOT NULL DEFAULT 0.700 COMMENT 'MiniFASNetV2 passive liveness threshold (0.500-0.980)',
  min_quality_score DECIMAL(5,2) NOT NULL DEFAULT 50.00 COMMENT 'Composite quality score minimum (0-100)',
  min_face_size_px INT NOT NULL DEFAULT 90 COMMENT 'Minimum face bounding box width/height in pixels',
  min_blur_variance DECIMAL(6,2) NOT NULL DEFAULT 35.00 COMMENT 'Minimum Laplacian sharpness variance',
  -- Scanning Session & Multi-frame Controls
  require_liveness TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Mandatory passive anti-spoofing check',
  capture_frame_count INT NOT NULL DEFAULT 4 COMMENT 'Frames captured per on-demand scan session (3-6)',
  capture_interval_ms INT NOT NULL DEFAULT 220 COMMENT 'Interval between frames in ms',
  session_timeout_seconds INT NOT NULL DEFAULT 20 COMMENT 'Max on-demand scan session timeout in seconds',
  max_retry_attempts INT NOT NULL DEFAULT 3 COMMENT 'Max consecutive retries per session',
  processing_timeout_ms INT NOT NULL DEFAULT 15000 COMMENT 'Node-to-Python inference timeout in ms',
  -- Enrollment & Verification Policies
  require_consent TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Require Ghana Act 843 consent before enrollment',
  prevent_duplicate_enrollment TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Block same face enrolled under multiple employees',
  allow_re_enrollment TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Allow authorized HR admins to replace templates',
  -- Attendance & Duplicate Prevention
  auto_detect_event_type TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Auto-detect CLOCK_IN vs CLOCK_OUT',
  duplicate_window_minutes INT NOT NULL DEFAULT 5 COMMENT 'Cooldown window to prevent duplicate scans',
  clock_in_grace_minutes INT NOT NULL DEFAULT 15 COMMENT 'Minutes after shift start before LATE status',
  require_active_shift TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Reject clock-in if employee has no active shift',
  -- Location & Geofence Controls
  enforce_geofence TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Optional GPS geofence check for mobile/personal devices',
  geofence_policy ENUM('STRICT_REJECT', 'FLAG_AND_NOTIFY') NOT NULL DEFAULT 'FLAG_AND_NOTIFY',
  default_geofence_radius_m INT NOT NULL DEFAULT 150,
  -- Retention & Privacy (Ghana Data Protection Act 2012, Act 843)
  template_retention_days INT NOT NULL DEFAULT 365 COMMENT 'Retention period after termination before purge',
  log_retention_days INT NOT NULL DEFAULT 365 COMMENT 'Verification/liveness log retention in days',
  auto_revoke_on_termination TINYINT(1) NOT NULL DEFAULT 1,
  -- Alerts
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

-- 4. Authorized Biometric Devices (Server-Issued Hashed Credentials + Branch Binding)
CREATE TABLE IF NOT EXISTS hr_bio_devices (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NULL,
  location_id BIGINT UNSIGNED NULL,
  device_name VARCHAR(120) NOT NULL,
  device_code VARCHAR(50) NOT NULL,
  device_type ENUM('ANDROID_PHONE', 'USB_WEBCAM', 'LAPTOP_WEBCAM', 'TABLET_KIOSK', 'DESKTOP_TERMINAL') NOT NULL DEFAULT 'LAPTOP_WEBCAM',
  token_hash CHAR(64) NOT NULL COMMENT 'SHA-256 hash of server-issued device credential token',
  token_prefix VARCHAR(16) NOT NULL COMMENT 'Non-secret display prefix for identification',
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

-- 5. Employee Biometric Enrollments (Lifecycle Metadata, Status & Revocation History)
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
  INDEX idx_bio_enr_status (company_id, status),
  CONSTRAINT fk_bio_enr_employee FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Encrypted Biometric Templates (AES-256-GCM Encrypted Vectors Only — No Raw Photos)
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
  embedding_checksum CHAR(64) NOT NULL COMMENT 'SHA-256 integrity digest of plaintext vector',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_bio_tpl_enrollment (enrollment_id),
  INDEX idx_bio_tpl_comp_active (company_id, is_active),
  INDEX idx_bio_tpl_emp (employee_id, is_active),
  CONSTRAINT fk_bio_tpl_enrollment FOREIGN KEY (enrollment_id) REFERENCES hr_bio_enrollments(id) ON DELETE CASCADE,
  CONSTRAINT fk_bio_tpl_employee FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. On-Demand Scanning Sessions (Replay Protection & Session Lifecycle)
CREATE TABLE IF NOT EXISTS hr_bio_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_uuid CHAR(36) NOT NULL,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NULL,
  device_id BIGINT UNSIGNED NULL,
  user_id BIGINT UNSIGNED NULL,
  target_employee_id BIGINT UNSIGNED NULL,
  session_type ENUM('ENROLLMENT', 'VERIFICATION') NOT NULL,
  nonce CHAR(64) NOT NULL COMMENT 'One-time anti-replay nonce',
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

-- 8. Biometric Verification Logs (Every Verification Attempt & Outcome)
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

-- 9. Passive Liveness Evaluation Logs (Independent Anti-Spoofing Decision Record)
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

-- 10. Biometric Attendance Events (Links Verified Biometric Events to hr_attendance)
CREATE TABLE IF NOT EXISTS hr_bio_attendance_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_id CHAR(36) NOT NULL,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NULL,
  employee_id BIGINT UNSIGNED NOT NULL,
  attendance_id BIGINT UNSIGNED NULL COMMENT 'FK reference to hr_attendance.id',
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
  INDEX idx_bio_att_emp_date (employee_id, attendance_date),
  CONSTRAINT fk_bio_att_employee FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Immutable Biometric Audit Log (Enrollments, Re-enrollments, Revocations, Device & Setting Changes)
CREATE TABLE IF NOT EXISTS hr_bio_audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  target_employee_id BIGINT UNSIGNED NULL,
  target_device_id BIGINT UNSIGNED NULL,
  action VARCHAR(80) NOT NULL COMMENT 'ENROLL, RE_ENROLL, DEACTIVATE, REVOKE, DEVICE_REGISTER, DEVICE_REVOKE, SETTINGS_UPDATE, RETENTION_PURGE',
  reason VARCHAR(255) NULL,
  metadata_json JSON NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_bio_audit_comp_date (company_id, created_at),
  INDEX idx_bio_audit_emp (target_employee_id),
  INDEX idx_bio_audit_action (company_id, action)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
