-- ============================================================================
-- OmniSuite Biometric Attendance 2.0 — Rollback Migration
-- Date: 2026-12-30
--
-- Drops ONLY the Biometric 2.0 tables.
-- NEVER modifies or drops hr_attendance, hr_employees, hr_timesheets,
-- hr_shifts, hr_payroll*, or any historical HR records.
-- ============================================================================

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS hr_bio_audit_logs;
DROP TABLE IF EXISTS hr_bio_attendance_events;
DROP TABLE IF EXISTS hr_bio_liveness_logs;
DROP TABLE IF EXISTS hr_bio_verification_logs;
DROP TABLE IF EXISTS hr_bio_sessions;
DROP TABLE IF EXISTS hr_bio_templates;
DROP TABLE IF EXISTS hr_bio_enrollments;
DROP TABLE IF EXISTS hr_bio_devices;
DROP TABLE IF EXISTS hr_bio_settings;

SET FOREIGN_KEY_CHECKS = 1;
