import express from "express";
import rateLimit from "express-rate-limit";
import { requireAuth, requireCompanyScope } from "../middleware/auth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import * as biometricController from "../controllers/biometric.controller.js";

const router = express.Router();

// Rate limiting to prevent brute-force biometric scanning and replay floods
const verifyLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: "RATE_LIMITED",
    message: "Too many biometric verification attempts. Please wait a moment and try again.",
  },
});

const detectLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Allows either a server-issued X-Device-Token (verified cryptographically inside controller)
 * OR a standard authenticated OmniSuite user session.
 */
function requireUserOrDeviceToken(req, res, next) {
  if (req.headers["x-device-token"] || req.body?.device_token) {
    return next();
  }
  return requireAuth(req, res, (err) => {
    if (err) return next(err);
    return requireCompanyScope(req, res, next);
  });
}

// 1. Service Health & Monitoring
router.get("/health", biometricController.getServiceStatus);

// 2. On-Demand Scanning Sessions & Quick Face Detection
router.post("/sessions/start", verifyLimiter, requireUserOrDeviceToken, biometricController.startScanSession);
router.post("/sessions/detect", detectLimiter, requireUserOrDeviceToken, biometricController.detectFrame);

// 3. Employee Biometric Enrollment Management (HR Admin / Authorized Officers only)
router.get(
  "/enrollments",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.VIEW"),
  biometricController.listEnrollments
);
router.get(
  "/enrollments/:employeeId/history",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.VIEW"),
  biometricController.getEnrollmentHistory
);
router.post(
  "/enrollments",
  verifyLimiter,
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.MANAGE"),
  biometricController.enrollEmployee
);
// Backward-compatible alias for enrollment
router.post(
  "/enroll",
  verifyLimiter,
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.MANAGE"),
  biometricController.enrollEmployee
);
router.post(
  "/enrollments/:employeeId/deactivate",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.MANAGE"),
  biometricController.deactivateEnrollment
);
router.delete(
  "/enrollments/:employeeId",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.DELETE"),
  biometricController.revokeEnrollment
);
router.delete(
  "/employees/:id",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.DELETE"),
  biometricController.revokeEnrollment
);

// 4. Automatic Biometric Verification & Attendance Recording
router.post(
  "/verify",
  verifyLimiter,
  requireUserOrDeviceToken,
  biometricController.verifyAndRecordAttendance
);
// Backward-compatible alias for clock-in/clock-out
router.post(
  "/clock",
  verifyLimiter,
  requireUserOrDeviceToken,
  biometricController.verifyAndRecordAttendance
);

// 5. Authorized Biometric Devices & Branch Assignment
router.get(
  "/devices",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.VIEW"),
  biometricController.listDevices
);
router.post(
  "/devices",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.MANAGE"),
  biometricController.registerDevice
);
router.patch(
  "/devices/:id",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.MANAGE"),
  biometricController.updateDevice
);
router.delete(
  "/devices/:id",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.DELETE"),
  biometricController.deleteDevice
);

// 6. Biometric Configuration & Threshold Settings
router.get(
  "/settings",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.VIEW"),
  biometricController.getSettings
);
router.put(
  "/settings",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.MANAGE"),
  biometricController.updateSettings
);
router.post(
  "/settings",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.MANAGE"),
  biometricController.updateSettings
);

// 7. Analytics, Verification Reports & Audit Trail
router.get(
  "/analytics",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.VIEW"),
  biometricController.getAnalytics
);

// 8. Company GPS Location (adm_companies) & Authorized Work Locations
router.get(
  "/company-location",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.VIEW"),
  biometricController.getCompanyLocation
);
router.put(
  "/company-location",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.MANAGE"),
  biometricController.updateCompanyLocation
);
router.get(
  "/locations",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.VIEW"),
  biometricController.listLocations
);
router.post(
  "/locations",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.MANAGE"),
  biometricController.saveLocation
);
router.delete(
  "/locations/:id",
  requireAuth,
  requireCompanyScope,
  requirePermission("HR.DELETE"),
  biometricController.deleteLocation
);

export default router;
