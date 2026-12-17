import express from "express";
import { requireTenantPortalAuth } from "../middleware/tenantPortalAuth.js";
import * as tenantCtrl from "../controllers/tenantPortal.controller.js";
import * as paystackCtrl from "../controllers/tenantPortalPaystack.controller.js";

const router = express.Router();

// Public Auth Endpoints
// First-time verification + password setup (public)
router.post("/auth/status", tenantCtrl.getTenantPortalAuthStatus);
router.get("/auth/google-config", tenantCtrl.getTenantPortalGoogleConfig);
router.post("/auth/verify-setup", tenantCtrl.tenantPortalVerifyAndSetup);
// Normal login with customer_name (username) + password (public)
router.post("/auth/login", tenantCtrl.tenantPortalLogin);
router.post("/auth/google", tenantCtrl.tenantPortalGoogleLogin);
router.post("/auth/google/verify-setup", tenantCtrl.tenantPortalGoogleVerifyAndSetup);
router.post("/auth/logout", tenantCtrl.tenantPortalLogout);
router.post("/auth/change-password", requireTenantPortalAuth, tenantCtrl.tenantPortalChangePassword);
router.get("/me", requireTenantPortalAuth, tenantCtrl.getTenantPortalMe);

// Password Reset OTP (Public)
router.post("/auth/forgot-password/request-otp", tenantCtrl.requestTenantPortalResetOtp);
router.post("/auth/forgot-password/reset", tenantCtrl.resetTenantPortalPasswordWithOtp);

// Dashboard & Bills (Protected)
router.get("/dashboard", requireTenantPortalAuth, tenantCtrl.getTenantPortalDashboard);
router.get("/bills", requireTenantPortalAuth, tenantCtrl.listTenantPortalBills);
router.get("/bills/:billId", requireTenantPortalAuth, tenantCtrl.getTenantPortalBillById);

// Paystack Payment Endpoints (Protected - customer must be logged in)
router.post("/paystack/initialize", requireTenantPortalAuth, paystackCtrl.initializeTenantPortalPaystackPayment);
router.get("/paystack/verify", requireTenantPortalAuth, paystackCtrl.verifyTenantPortalPaystackPayment);

export default router;
