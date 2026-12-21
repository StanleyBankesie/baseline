import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool, query } from "../db/pool.js";
import { httpError } from "../utils/httpError.js";
import { ensurePropertyManagementTables } from "../utils/propertyManagementTables.js";

const JWT_SECRET = process.env.JWT_SECRET || "omnisuite_default_jwt_secret_key_change_in_prod";

function issueOwnerSession(res, owner, rememberMe = false) {
  const remember = Boolean(rememberMe);
  const expiresIn = remember ? "30d" : "7d";
  const token = jwt.sign(
    {
      scope: "owner_portal",
      ownerId: owner.id,
      companyId: owner.company_id || 1,
      ownerName: owner.owner_name,
      email: owner.email,
    },
    JWT_SECRET,
    { expiresIn }
  );

  res.cookie("owner_portal_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    maxAge: remember ? 30 * 24 * 3600 * 1000 : 7 * 24 * 3600 * 1000,
  });

  return res.json({
    success: true,
    token,
    owner: {
      id: owner.id,
      owner_code: owner.owner_code,
      owner_type: owner.owner_type,
      owner_name: owner.owner_name,
      email: owner.email,
      phone: owner.phone,
      address: owner.address,
      bank_name: owner.bank_name,
      bank_account_no: owner.bank_account_no,
      company_id: owner.company_id || 1,
    },
  });
}

function validateStrongPassword(password, confirmPassword) {
  if (!confirmPassword || password !== confirmPassword) {
    throw httpError(400, "VALIDATION_ERROR", "Password and confirmation do not match.");
  }
  if (String(password).length < 8) {
    throw httpError(400, "VALIDATION_ERROR", "Password must be at least 8 characters.");
  }
  if (!/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    throw httpError(
      400,
      "WEAK_PASSWORD",
      "Password must contain at least 1 uppercase letter, 1 number, and 1 special character."
    );
  }
}

export async function ownerPortalStatus(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const email = String(req.body?.email || req.body?.identifier || "").trim();
    if (!email) {
      return res.status(400).json({ success: false, message: "Email address is required" });
    }
    const [owner] = await query(
      `SELECT id, owner_name, owner_code, email, phone, portal_enabled, portal_password_setup, portal_locked, status
       FROM pm_property_owners
       WHERE LOWER(TRIM(COALESCE(email, ''))) = LOWER(TRIM(?))
       LIMIT 1`,
      [email]
    );
    if (!owner) {
      return res.status(404).json({ success: false, message: "Owner account not found for this email" });
    }
    if (!owner.portal_enabled || owner.status !== "ACTIVE") {
      return res.status(403).json({ success: false, message: "Portal access is not enabled for this owner" });
    }
    res.json({
      success: true,
      data: {
        owner_name: owner.owner_name,
        email: owner.email,
        password_setup: Boolean(owner.portal_password_setup),
        is_locked: Boolean(owner.portal_locked),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * First-time verification & password setup (mirrors Tenant Portal logic):
 * Step 1 (no password): verifies registered details (email, and optional owner_name / phone)
 * and returns password_setup: false so the UI shows the password setup step.
 * Step 2 (with password + confirm_password): validates strong password, saves hash,
 * sets portal_password_setup = 1, and issues a live session token + cookie.
 */
export async function ownerPortalVerifyAndSetup(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const {
      owner_name,
      email,
      phone,
      identifier,
      password,
      confirm_password,
      rememberMe,
    } = req.body || {};

    const lookupEmail = String(email || identifier || "").trim();
    if (!lookupEmail) {
      throw httpError(400, "VALIDATION_ERROR", "Registered email address is required.");
    }

    let owner;
    if (owner_name && phone) {
      const rows = await query(
        `SELECT * FROM pm_property_owners
         WHERE LOWER(TRIM(COALESCE(email, ''))) = LOWER(TRIM(?))
           AND LOWER(TRIM(owner_name)) = LOWER(TRIM(?))
           AND TRIM(COALESCE(phone, '')) = TRIM(?)
         LIMIT 1`,
        [lookupEmail, String(owner_name).trim(), String(phone).trim()]
      );
      owner = rows[0];
    } else {
      const rows = await query(
        `SELECT * FROM pm_property_owners
         WHERE LOWER(TRIM(COALESCE(email, ''))) = LOWER(TRIM(?))
         LIMIT 1`,
        [lookupEmail]
      );
      owner = rows[0];
    }

    if (!owner) {
      throw httpError(401, "INVALID_CREDENTIALS", "No matching owner record found. Please check your details.");
    }
    if (!owner.portal_enabled || owner.status !== "ACTIVE") {
      throw httpError(403, "PORTAL_DISABLED", "Owner portal access is not enabled for this account.");
    }
    if (owner.portal_locked) {
      throw httpError(403, "ACCOUNT_LOCKED", "Your owner portal access has been locked.");
    }

    // Already configured — redirect user to normal sign-in
    if (owner.portal_password_setup === 1 && owner.portal_password_hash) {
      return res.json({
        success: true,
        password_setup: true,
        message: "Password already set up. Please sign in.",
        owner: {
          id: owner.id,
          owner_name: owner.owner_name,
          email: owner.email,
          phone: owner.phone,
        },
      });
    }

    // Step 2: Set up password & issue session immediately
    if (password) {
      validateStrongPassword(password, confirm_password ?? password);
      const hash = await bcrypt.hash(String(password), 10);
      await pool.query(
        `UPDATE pm_property_owners
         SET portal_password_hash = ?, portal_password_setup = 1, last_login_at = NOW()
         WHERE id = ?`,
        [hash, owner.id]
      );
      return issueOwnerSession(res, owner, rememberMe);
    }

    // Step 1: Verified, needs password setup
    return res.json({
      success: true,
      password_setup: false,
      message: "Owner verified. Please set up your password.",
      owner: {
        id: owner.id,
        owner_name: owner.owner_name,
        email: owner.email,
        phone: owner.phone,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function ownerPortalLogin(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const email = String(req.body?.email || req.body?.identifier || "").trim();
    const { password, rememberMe } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, message: "Email address and password are required" });
    }
    const [owner] = await query(
      `SELECT * FROM pm_property_owners
       WHERE LOWER(TRIM(COALESCE(email, ''))) = LOWER(TRIM(?))
       LIMIT 1`,
      [email]
    );
    if (!owner) {
      throw httpError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }
    if (!owner.portal_enabled || owner.status !== "ACTIVE") {
      throw httpError(403, "PORTAL_DISABLED", "Owner portal access is disabled.");
    }
    if (owner.portal_locked) {
      throw httpError(403, "ACCOUNT_LOCKED", "Your owner portal account is locked.");
    }
    if (!owner.portal_password_hash || !owner.portal_password_setup) {
      throw httpError(400, "SETUP_REQUIRED", "Please complete first-time password setup.");
    }
    const ok = await bcrypt.compare(String(password), owner.portal_password_hash);
    if (!ok) {
      throw httpError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }
    await pool.query(`UPDATE pm_property_owners SET last_login_at = NOW() WHERE id = ?`, [owner.id]);
    return issueOwnerSession(res, owner, rememberMe);
  } catch (err) {
    next(err);
  }
}

export async function ownerPortalLogout(req, res) {
  res.clearCookie("owner_portal_token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  });
  res.json({ success: true });
}

export async function ownerPortalMe(req, res) {
  const { owner } = req.ownerUser;
  res.json({
    success: true,
    data: {
      id: owner.id,
      owner_code: owner.owner_code,
      owner_type: owner.owner_type,
      owner_name: owner.owner_name,
      email: owner.email,
      phone: owner.phone,
      address: owner.address,
      bank_name: owner.bank_name,
      bank_account_no: owner.bank_account_no,
    },
  });
}

export async function ownerPortalChangePassword(req, res, next) {
  try {
    const { ownerId } = req.ownerUser;
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    validateStrongPassword(newPassword, confirmPassword ?? newPassword);
    const [owner] = await query(`SELECT portal_password_hash FROM pm_property_owners WHERE id = ? LIMIT 1`, [ownerId]);
    if (owner?.portal_password_hash) {
      const ok = await bcrypt.compare(String(currentPassword || ""), owner.portal_password_hash);
      if (!ok) {
        return res.status(400).json({ success: false, message: "Current password is incorrect" });
      }
    }
    const hash = await bcrypt.hash(String(newPassword), 10);
    await pool.query(`UPDATE pm_property_owners SET portal_password_hash = ?, portal_password_setup = 1 WHERE id = ?`, [hash, ownerId]);
    res.json({ success: true, message: "Password updated successfully" });
  } catch (err) {
    next(err);
  }
}

export async function requestOwnerPortalResetOtp(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const email = String(req.body?.email || "").trim();
    if (!email) {
      throw httpError(400, "VALIDATION_ERROR", "Registered email address is required.");
    }
    const [owner] = await query(
      `SELECT id, owner_name, email, portal_enabled, status
       FROM pm_property_owners
       WHERE LOWER(TRIM(COALESCE(email, ''))) = LOWER(TRIM(?))
       LIMIT 1`,
      [email]
    );
    if (!owner) throw httpError(404, "NOT_FOUND", "No owner account found for this email.");
    if (!owner.portal_enabled || owner.status !== "ACTIVE") {
      throw httpError(403, "PORTAL_DISABLED", "Owner portal access is not enabled for this account.");
    }

    await query(
      `CREATE TABLE IF NOT EXISTS pm_owner_portal_password_resets (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        owner_id BIGINT UNSIGNED NOT NULL,
        email VARCHAR(255) NOT NULL,
        otp_code VARCHAR(10) NOT NULL,
        expires_at DATETIME NOT NULL,
        used TINYINT(1) NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        INDEX idx_owner (owner_id),
        INDEX idx_otp (otp_code),
        INDEX idx_expires_used (expires_at, used)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    ).catch(() => {});

    await query(
      `UPDATE pm_owner_portal_password_resets SET used = 1 WHERE owner_id = ? AND used = 0`,
      [owner.id]
    );

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    await query(
      `INSERT INTO pm_owner_portal_password_resets (owner_id, email, otp_code, expires_at)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))`,
      [owner.id, owner.email, otp]
    );

    const { isMailerConfigured, sendMail } = await import("../utils/mailer.js");
    const subject = "OmniSuite Owner Portal - Password Reset OTP";
    const text = `Your OTP is ${otp}. It expires in 30 minutes.`;
    const html = `<p>Your OTP is <strong>${otp}</strong>. It expires in 30 minutes.</p>`;

    const mailed = await sendMail({
      to: owner.email,
      subject,
      text,
      html,
      meta: {
        moduleName: "Owner Portal",
        action: "EMAIL_SENT",
        userId: owner.id,
        companyId: 1,
        branchId: null,
        branchIdsStr: null,
        message: `Password reset OTP sent to ${owner.email}`,
        urlPath: "/api/owner/auth/forgot-password/request-otp",
      },
    });

    if (!mailed || !isMailerConfigured()) {
      console.log(`[MOCK EMAIL] To: ${owner.email} | Subject: ${subject} | Body: ${text}`);
    }

    res.json({ success: true, message: "OTP sent to registered email" });
  } catch (err) {
    next(err);
  }
}

export async function resetOwnerPortalPasswordWithOtp(req, res, next) {
  try {
    await ensurePropertyManagementTables();
    const email = String(req.body?.email || "").trim();
    const otp = String(req.body?.otp || "").trim();
    const newPassword = req.body?.new_password || "";
    const confirmPassword = req.body?.confirm_password ?? newPassword;

    if (!email || !otp || !newPassword) {
      throw httpError(400, "VALIDATION_ERROR", "Email, OTP code, and new password are required.");
    }
    validateStrongPassword(newPassword, confirmPassword);

    const [owner] = await query(
      `SELECT id FROM pm_property_owners
       WHERE LOWER(TRIM(COALESCE(email, ''))) = LOWER(TRIM(?))
       LIMIT 1`,
      [email]
    );
    if (!owner) throw httpError(404, "NOT_FOUND", "Owner account not found.");

    const otpRows = await query(
      `SELECT id, otp_code, expires_at, used
       FROM pm_owner_portal_password_resets
       WHERE owner_id = ? AND otp_code = ? AND used = 0 AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1`,
      [owner.id, otp]
    );
    if (!otpRows.length) throw httpError(400, "VALIDATION_ERROR", "Invalid or expired OTP.");

    const hash = await bcrypt.hash(String(newPassword), 10);
    await pool.query(
      `UPDATE pm_property_owners SET portal_password_hash = ?, portal_password_setup = 1 WHERE id = ?`,
      [hash, owner.id]
    );
    await query(`UPDATE pm_owner_portal_password_resets SET used = 1 WHERE id = ?`, [otpRows[0].id]);

    res.json({ success: true, message: "Password reset successfully" });
  } catch (err) {
    next(err);
  }
}

export async function ownerPortalDashboard(req, res, next) {
  try {
    const { ownerId, companyId } = req.ownerUser;

    const properties = await query(
      `SELECT p.id, p.property_code, p.property_name, p.property_type, p.city, p.status,
              po.ownership_pct, po.management_fee_type, po.management_fee_value, po.wht_pct,
              po.is_primary, po.agreement_ref,
              (SELECT COUNT(*) FROM fm_spaces s WHERE s.property_id = p.id) AS total_units,
              (SELECT COUNT(*) FROM fm_spaces s WHERE s.property_id = p.id AND UPPER(COALESCE(s.occupancy_status, s.status, '')) = 'OCCUPIED') AS occupied_units,
              (SELECT COALESCE(SUM(t.monthly_rent), 0) FROM fm_tenant_records t WHERE t.property_id = p.id AND t.occupancy_status = 'ACTIVE_OCCUPIED') AS monthly_rent_roll
       FROM pm_property_ownerships po
       JOIN fm_properties p ON p.id = po.property_id
       WHERE po.company_id = ? AND po.owner_id = ? AND po.status = 'ACTIVE'`,
      [companyId, ownerId]
    );

    const propertyIds = properties.map((p) => p.id);
    let coOwnersByProperty = {};
    if (propertyIds.length > 0) {
      const coRows = await query(
        `SELECT po.property_id, po.owner_id, po.ownership_pct, po.is_primary,
                o.owner_name, o.owner_code, o.owner_type
         FROM pm_property_ownerships po
         JOIN pm_property_owners o ON o.id = po.owner_id
         WHERE po.company_id = ? AND po.status = 'ACTIVE' AND po.property_id IN (${propertyIds.map(() => "?").join(",")})
         ORDER BY po.is_primary DESC, po.ownership_pct DESC`,
        [companyId, ...propertyIds]
      );
      for (const row of coRows) {
        if (!coOwnersByProperty[row.property_id]) coOwnersByProperty[row.property_id] = [];
        coOwnersByProperty[row.property_id].push(row);
      }
    }
    const enrichedProperties = properties.map((p) => ({
      ...p,
      co_owners: coOwnersByProperty[p.id] || [],
    }));

    const distributions = await query(
      `SELECT d.*, p.property_name
       FROM pm_owner_distributions d
       JOIN fm_properties p ON p.id = d.property_id
       WHERE d.company_id = ? AND d.owner_id = ?
       ORDER BY d.period_month DESC, d.id DESC
       LIMIT 24`,
      [companyId, ownerId]
    );

    const expenses = await query(
      `SELECT e.id, e.expense_no, e.category, e.description, e.expense_date, e.amount, e.status, p.property_name
       FROM pm_property_expenses e
       JOIN pm_property_ownerships po ON po.property_id = e.property_id AND po.owner_id = ? AND po.status = 'ACTIVE'
       LEFT JOIN fm_properties p ON p.id = e.property_id
       WHERE e.company_id = ?
       ORDER BY e.expense_date DESC
       LIMIT 50`,
      [ownerId, companyId]
    );

    const totalNetDistributions = distributions.reduce((s, d) => s + Number(d.net_distribution || 0), 0);
    const paidDistributions = distributions
      .filter((d) => d.status === "PAID")
      .reduce((s, d) => s + Number(d.net_distribution || 0), 0);
    const pendingDistributions = totalNetDistributions - paidDistributions;

    res.json({
      success: true,
      data: {
        summary: {
          propertiesCount: enrichedProperties.length,
          totalUnits: enrichedProperties.reduce((s, p) => s + Number(p.total_units || 0), 0),
          occupiedUnits: enrichedProperties.reduce((s, p) => s + Number(p.occupied_units || 0), 0),
          totalNetDistributions,
          paidDistributions,
          pendingDistributions,
        },
        properties: enrichedProperties,
        distributions,
        expenses,
      },
    });
  } catch (err) {
    next(err);
  }
}
