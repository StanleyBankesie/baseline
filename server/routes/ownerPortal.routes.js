import express from "express";
import { requireOwnerPortalAuth } from "../middleware/ownerPortalAuth.js";
import * as ctrl from "../controllers/ownerPortal.controller.js";

const router = express.Router();

router.post("/auth/status", ctrl.ownerPortalStatus);
router.post("/auth/verify-setup", ctrl.ownerPortalVerifyAndSetup);
router.post("/auth/login", ctrl.ownerPortalLogin);
router.post("/auth/logout", ctrl.ownerPortalLogout);
router.post("/auth/forgot-password/request-otp", ctrl.requestOwnerPortalResetOtp);
router.post("/auth/forgot-password/reset", ctrl.resetOwnerPortalPasswordWithOtp);
router.get("/me", requireOwnerPortalAuth, ctrl.ownerPortalMe);
router.post("/auth/change-password", requireOwnerPortalAuth, ctrl.ownerPortalChangePassword);
router.get("/dashboard", requireOwnerPortalAuth, ctrl.ownerPortalDashboard);

export default router;
