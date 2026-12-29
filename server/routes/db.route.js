/**
 * @fileoverview Database configuration routes.
 * Exposes an endpoint to retrieve the current database configuration.
 */
import express from "express";
import { dbConfig } from "../controllers/db.controller.js";
import { requireAuth } from "../middleware/auth.js";
const router = express.Router();

// GET /db/config - Retrieve the current database configuration (Super Admin only)
router.get("/db/config", requireAuth, (req, res, next) => {
  if (Number(req.user?.id || req.user?.sub) !== 1) {
    return res.status(403).json({ ok: false, error: "FORBIDDEN" });
  }
  return dbConfig(req, res, next);
});
export default router;
