import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { google } from "googleapis";
import { query } from "../db/pool.js";
import { httpError } from "../utils/httpError.js";

const JWT_SECRET = process.env.JWT_SECRET || "omnisuite_default_jwt_secret_key_change_in_prod";

/* =========================================================================
   TABLE SETUP
   ========================================================================= */

export async function ensureTenantPortalTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS fm_tenant_portal_auth (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      company_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
      customer_id BIGINT UNSIGNED NOT NULL UNIQUE,
      customer_name VARCHAR(255) NULL,
      customer_code VARCHAR(100) NULL,
      email VARCHAR(255) NULL,
      phone VARCHAR(100) NULL,
      password_hash VARCHAR(255) NULL,
      password_setup TINYINT(1) NOT NULL DEFAULT 0,
      is_locked TINYINT(1) NOT NULL DEFAULT 0,
      last_login_at DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_customer_portal (customer_id),
      KEY idx_customer_comp (company_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

/* =========================================================================
   TENANT PORTAL AUTHENTICATION
   ========================================================================= */

function getCustomerLoginQuery() {
  return `SELECT c.id, c.customer_name, c.customer_code, c.email, c.phone, c.mobile, c.company_id, c.is_active
            FROM sal_customers c
           WHERE LOWER(TRIM(c.customer_name)) = LOWER(TRIM(?))
              OR LOWER(TRIM(COALESCE(c.customer_code, ''))) = LOWER(TRIM(?))
              OR LOWER(TRIM(COALESCE(c.email, ''))) = LOWER(TRIM(?))
           LIMIT 1`;
}

async function verifyGoogleCredential(credential) {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || "").trim();
  if (!clientId) {
    throw httpError(503, "GOOGLE_SIGN_IN_UNAVAILABLE", "Google sign-in is not configured.");
  }
  if (typeof credential !== "string" || !credential.trim()) {
    throw httpError(400, "VALIDATION_ERROR", "A Google credential is required.");
  }

  let payload;
  try {
    const client = new google.auth.OAuth2(clientId);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    payload = ticket.getPayload();
  } catch (err) {
    if (["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND"].includes(err?.code)) {
      throw err;
    }
    throw httpError(401, "INVALID_GOOGLE_CREDENTIAL", "Google sign-in could not verify this account. Try again.");
  }

  if (!payload?.email || payload.email_verified !== true) {
    throw httpError(401, "INVALID_GOOGLE_CREDENTIAL", "Google must confirm this email address before sign-in.");
  }
  return payload;
}

async function issueTenantPortalSession(res, customer, rememberMe) {
  const remember = Boolean(rememberMe);
  const expiresIn = remember ? "30d" : "1d";
  const token = jwt.sign(
    {
      customerId: customer.id,
      companyId: customer.company_id || 1,
      customerName: customer.customer_name,
      customerCode: customer.customer_code,
      customerEmail: customer.email,
      customerPhone: customer.phone || customer.mobile,
      scope: "tenant_portal",
    },
    JWT_SECRET,
    { expiresIn }
  );

  await query(
    `UPDATE fm_tenant_portal_auth SET last_login_at = NOW() WHERE customer_id = ?`,
    [customer.id]
  );

  res.cookie("tenant_portal_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    maxAge: remember ? 30 * 24 * 3600 * 1000 : 24 * 3600 * 1000,
  });

  return res.json({
    token,
    requiresPasswordChange: false,
    customer: {
      id: customer.id,
      customer_code: customer.customer_code,
      customer_name: customer.customer_name,
      email: customer.email,
      phone: customer.phone || customer.mobile,
      company_id: customer.company_id || 1,
    },
  });
}

export async function getTenantPortalAuthStatus(req, res, next) {
  try {
    await ensureTenantPortalTables();
    const identifier = String(req.body?.identifier || "").trim();
    if (!identifier) {
      throw httpError(400, "VALIDATION_ERROR", "Enter your tenant username or email.");
    }

    const [customer] = await query(getCustomerLoginQuery(), [
      identifier,
      identifier,
      identifier,
    ]);

    if (!customer || customer.is_active === 0) {
      return res.json({ nextStep: "verification" });
    }

    const [authRec] = await query(
      `SELECT password_setup FROM fm_tenant_portal_auth WHERE customer_id = ? LIMIT 1`,
      [customer.id]
    );

    res.json({
      nextStep: authRec?.password_setup === 1 ? "login" : "verification",
    });
  } catch (err) {
    next(err);
  }
}

export function getTenantPortalGoogleConfig(_req, res) {
  res.json({ clientId: String(process.env.GOOGLE_CLIENT_ID || "").trim() });
}

/**
 * First-time verification: tenant enters name, email, phone.
 * System verifies against sal_customers. If match and no password set yet,
 * returns requiresPasswordSetup = true so frontend can prompt for password creation.
 */
export async function tenantPortalVerifyAndSetup(req, res, next) {
  try {
    await ensureTenantPortalTables();
    const { customer_name, email, phone, password, confirm_password } = req.body || {};

    if (!customer_name || !email || !phone) {
      throw httpError(400, "VALIDATION_ERROR", "Customer name, email, and phone are required.");
    }

    // Verify against sal_customers
    const [customer] = await query(
      `SELECT c.id, c.customer_name, c.customer_code, c.email, c.phone, c.mobile, c.company_id, c.is_active
         FROM sal_customers c
        WHERE LOWER(TRIM(c.customer_name)) = LOWER(TRIM(?))
          AND LOWER(TRIM(COALESCE(c.email, ''))) = LOWER(TRIM(?))
          AND (TRIM(c.phone) = TRIM(?) OR TRIM(c.mobile) = TRIM(?))
        LIMIT 1`,
      [customer_name, email, phone, phone]
    );

    if (!customer) {
      throw httpError(401, "INVALID_CREDENTIALS", "No matching customer record found. Please check your details.");
    }

    if (customer.is_active === 0) {
      throw httpError(403, "ACCOUNT_INACTIVE", "This customer account is inactive.");
    }

    // Check if password already setup
    const [authRec] = await query(
      `SELECT password_setup, password_hash, is_locked FROM fm_tenant_portal_auth WHERE customer_id = ? LIMIT 1`,
      [customer.id]
    );

    if (authRec && authRec.is_locked) {
      throw httpError(403, "ACCOUNT_LOCKED", "Your tenant portal access has been locked.");
    }

    // If password already set up, redirect to normal login
    if (authRec && authRec.password_setup === 1) {
      return res.json({
        success: true,
        password_setup: true,
        message: "Password already set up. Please log in.",
        customer: {
          id: customer.id,
          customer_name: customer.customer_name,
          customer_code: customer.customer_code,
          email: customer.email,
          phone: customer.phone || customer.mobile,
        },
      });
    }

    // If password provided, set it up (first-time setup)
    if (password) {
      if (!confirm_password || password !== confirm_password) {
        throw httpError(400, "VALIDATION_ERROR", "Password and confirmation do not match.");
      }
      if (password.length < 8) {
        throw httpError(400, "VALIDATION_ERROR", "Password must be at least 8 characters.");
      }
      if (!/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
        throw httpError(400, "WEAK_PASSWORD", "Password must contain at least 1 uppercase letter, 1 number, and 1 special character.");
      }

      const passwordHash = await bcrypt.hash(password, 10);

      await query(
        `INSERT INTO fm_tenant_portal_auth (company_id, customer_id, customer_name, customer_code, email, phone, password_hash, password_setup)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1)
           ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), password_setup = 1, customer_name = VALUES(customer_name), email = VALUES(email), phone = VALUES(phone)`,
        [customer.company_id || 1, customer.id, customer.customer_name, customer.customer_code, customer.email, customer.phone || customer.mobile, passwordHash]
      );

      return res.json({
        success: true,
        password_setup: true,
        message: "Password set up successfully. You can now log in.",
        customer: {
          id: customer.id,
          customer_name: customer.customer_name,
          customer_code: customer.customer_code,
          email: customer.email,
          phone: customer.phone || customer.mobile,
        },
      });
    }

    // No password yet — return requiresPasswordSetup
    return res.json({
      success: true,
      password_setup: false,
      message: "Customer verified. Please set up your password.",
      customer: {
        id: customer.id,
        customer_name: customer.customer_name,
        customer_code: customer.customer_code,
        email: customer.email,
        phone: customer.phone || customer.mobile,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Normal login: customer_name as username + password
 */
export async function tenantPortalLogin(req, res, next) {
  try {
    await ensureTenantPortalTables();
    const { identifier, username, password, rememberMe } = req.body || {};
    const loginIdentifier = String(identifier || username || "").trim();

    if (!loginIdentifier || typeof password !== "string" || !password) {
      throw httpError(400, "VALIDATION_ERROR", "Username/email and password are required.");
    }

    const [customer] = await query(getCustomerLoginQuery(), [
      loginIdentifier,
      loginIdentifier,
      loginIdentifier,
    ]);

    if (!customer) {
      throw httpError(401, "INVALID_CREDENTIALS", "Invalid username or password.");
    }

    if (customer.is_active === 0) {
      throw httpError(403, "ACCOUNT_INACTIVE", "This customer account is inactive.");
    }

    const [authRec] = await query(
      `SELECT password_hash, password_setup, is_locked FROM fm_tenant_portal_auth WHERE customer_id = ? LIMIT 1`,
      [customer.id]
    );

    if (!authRec || authRec.password_setup !== 1) {
      throw httpError(409, "VERIFICATION_REQUIRED", "Complete one-time tenant verification before signing in.");
    }

    if (authRec.is_locked) {
      throw httpError(403, "ACCOUNT_LOCKED", "Your tenant portal access has been locked.");
    }

    if (!authRec.password_hash) {
      throw httpError(401, "GOOGLE_LOGIN_REQUIRED", "This account uses Google sign-in. Continue with Google.");
    }

    const passwordMatch = await bcrypt.compare(password, authRec.password_hash);
    if (!passwordMatch) {
      throw httpError(401, "INVALID_CREDENTIALS", "Invalid username or password.");
    }

    await issueTenantPortalSession(res, customer, rememberMe);
  } catch (err) {
    next(err);
  }
}

export async function tenantPortalGoogleLogin(req, res, next) {
  try {
    await ensureTenantPortalTables();
    const { credential, rememberMe } = req.body || {};
    const googleIdentity = await verifyGoogleCredential(credential);
    const email = String(googleIdentity.email).trim().toLowerCase();

    const [customer] = await query(
      `SELECT c.id, c.customer_name, c.customer_code, c.email, c.phone, c.mobile, c.company_id, c.is_active
         FROM sal_customers c
        WHERE LOWER(TRIM(COALESCE(c.email, ''))) = ?
        LIMIT 1`,
      [email]
    );

    if (!customer) {
      throw httpError(404, "TENANT_NOT_FOUND", "This Google account does not match a tenant record.");
    }
    if (customer.is_active === 0) {
      throw httpError(403, "ACCOUNT_INACTIVE", "This tenant account is inactive.");
    }

    const [authRec] = await query(
      `SELECT password_setup, is_locked FROM fm_tenant_portal_auth WHERE customer_id = ? LIMIT 1`,
      [customer.id]
    );
    if (!authRec || authRec.password_setup !== 1) {
      throw httpError(409, "VERIFICATION_REQUIRED", "Complete one-time tenant verification before signing in.");
    }
    if (authRec.is_locked) {
      throw httpError(403, "ACCOUNT_LOCKED", "Your tenant portal access has been locked.");
    }

    await issueTenantPortalSession(res, customer, rememberMe);
  } catch (err) {
    next(err);
  }
}

export async function tenantPortalGoogleVerifyAndSetup(req, res, next) {
  try {
    await ensureTenantPortalTables();
    const { credential, customer_name, email: submittedEmail, phone, rememberMe } = req.body || {};
    const normalizedSubmittedEmail = String(submittedEmail || "").trim().toLowerCase();
    if (!customer_name || !normalizedSubmittedEmail || !phone) {
      throw httpError(400, "VALIDATION_ERROR", "Enter your registered tenant name, email, and phone number.");
    }

    const googleIdentity = await verifyGoogleCredential(credential);
    const email = String(googleIdentity.email).trim().toLowerCase();
    if (normalizedSubmittedEmail !== email) {
      throw httpError(400, "EMAIL_MISMATCH", "Use the email address linked to your Google account.");
    }

    const [customer] = await query(
      `SELECT c.id, c.customer_name, c.customer_code, c.email, c.phone, c.mobile, c.company_id, c.is_active
         FROM sal_customers c
        WHERE LOWER(TRIM(c.customer_name)) = LOWER(TRIM(?))
          AND LOWER(TRIM(COALESCE(c.email, ''))) = ?
          AND (TRIM(COALESCE(c.phone, '')) = TRIM(?) OR TRIM(COALESCE(c.mobile, '')) = TRIM(?))
        LIMIT 1`,
      [customer_name, email, phone, phone]
    );

    if (!customer) {
      throw httpError(401, "INVALID_CREDENTIALS", "These details do not match an active tenant record.");
    }
    if (customer.is_active === 0) {
      throw httpError(403, "ACCOUNT_INACTIVE", "This tenant account is inactive.");
    }

    const [authRec] = await query(
      `SELECT password_setup, is_locked FROM fm_tenant_portal_auth WHERE customer_id = ? LIMIT 1`,
      [customer.id]
    );
    if (authRec?.is_locked) {
      throw httpError(403, "ACCOUNT_LOCKED", "Your tenant portal access has been locked.");
    }

    await query(
      `INSERT INTO fm_tenant_portal_auth (company_id, customer_id, customer_name, customer_code, email, phone, password_setup)
         VALUES (?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE password_setup = 1, customer_name = VALUES(customer_name), customer_code = VALUES(customer_code), email = VALUES(email), phone = VALUES(phone)`,
      [
        customer.company_id || 1,
        customer.id,
        customer.customer_name,
        customer.customer_code,
        customer.email,
        customer.phone || customer.mobile,
      ]
    );

    await issueTenantPortalSession(res, customer, rememberMe);
  } catch (err) {
    next(err);
  }
}

export function tenantPortalLogout(_req, res) {
  res.clearCookie("tenant_portal_token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  });
  res.json({ success: true });
}

export async function tenantPortalChangePassword(req, res, next) {
  try {
    const { customerId } = req.tenantUser;
    const { newPassword, confirmNewPassword } = req.body || {};

    if (!newPassword) {
      throw httpError(400, "VALIDATION_ERROR", "New password is required.");
    }

    const hasMinLength = newPassword.length >= 8;
    const hasUppercase = /[A-Z]/.test(newPassword);
    const hasNumber = /[0-9]/.test(newPassword);
    const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(newPassword);

    if (!hasMinLength || !hasUppercase || !hasNumber || !hasSpecialChar) {
      throw httpError(
        400,
        "WEAK_PASSWORD",
        "Password must be at least 8 characters long and contain at least 1 uppercase letter, 1 number, and 1 special character."
      );
    }

    if (newPassword !== confirmNewPassword) {
      throw httpError(400, "VALIDATION_ERROR", "New password and confirmation do not match.");
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await query(
      `INSERT INTO fm_tenant_portal_auth (company_id, customer_id, password_hash, password_setup)
         VALUES (1, ?, ?, 1)
         ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), password_setup = 1`,
      [customerId, newHash]
    );

    res.json({ message: "Password updated successfully.", password_setup: true });
  } catch (err) {
    next(err);
  }
}

export async function getTenantPortalMe(req, res, next) {
  try {
    const { customer, password_setup } = req.tenantUser;
    res.json({ customer, password_setup });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   DASHBOARD & BILLS
   ========================================================================= */

export async function getTenantPortalDashboard(req, res, next) {
  try {
    const { customerId, companyId } = req.tenantUser;

    // Resolve fm_tenant_records.id from sal_customers.customer_id (fm_tenant_records.client_id)
    const [[tenant]] = await query(
      `SELECT id FROM fm_tenant_records WHERE company_id = ? AND client_id = ? LIMIT 1`,
      [companyId, customerId]
    );

    const bills = await query(
      `SELECT id, bill_no, bill_date, due_date, bill_category, billing_period, total_amount, paid_amount, balance_due, payment_status, status
         FROM fm_service_bills
        WHERE company_id = ? AND tenant_id = ?
        ORDER BY bill_date DESC, id DESC LIMIT 50`,
      [companyId, tenant ? tenant.id : null]
    );

    const totalBilled = bills.reduce((s, b) => s + Number(b.total_amount || 0), 0);
    const totalPaid = bills.reduce((s, b) => s + Number(b.paid_amount || 0), 0);
    const totalOutstanding = Math.max(0, totalBilled - totalPaid);
    const overdueCount = bills.filter(
      (b) => Number(b.balance_due || 0) > 0 && new Date(b.due_date) < new Date()
    ).length;

    res.json({
      stats: {
        total_bills: bills.length,
        total_billed: totalBilled,
        total_paid: totalPaid,
        total_outstanding: totalOutstanding,
        overdue_count: overdueCount,
      },
      recent_bills: bills.slice(0, 5),
    });
  } catch (err) {
    next(err);
  }
}

export async function listTenantPortalBills(req, res, next) {
  try {
    const { customerId, companyId } = req.tenantUser;

    // Resolve fm_tenant_records.id from sal_customers.customer_id
    const [[tenant]] = await query(
      `SELECT id FROM fm_tenant_records WHERE company_id = ? AND client_id = ? LIMIT 1`,
      [companyId, customerId]
    );

    const bills = await query(
      `SELECT id, bill_no, bill_date, due_date, bill_category, billing_period, total_amount, paid_amount, balance_due, payment_status, status, notes
         FROM fm_service_bills
        WHERE company_id = ? AND tenant_id = ?
        ORDER BY bill_date DESC, id DESC`,
      [companyId, tenant ? tenant.id : null]
    );
    res.json({ bills });
  } catch (err) {
    next(err);
  }
}

export async function getTenantPortalBillById(req, res, next) {
  try {
    const { customerId, companyId } = req.tenantUser;
    const { billId } = req.params;

    // Resolve fm_tenant_records.id from sal_customers.customer_id
    const [[tenant]] = await query(
      `SELECT id FROM fm_tenant_records WHERE company_id = ? AND client_id = ? LIMIT 1`,
      [companyId, customerId]
    );

    const [bill] = await query(
      `SELECT * FROM fm_service_bills
         WHERE id = ? AND company_id = ? AND tenant_id = ? LIMIT 1`,
      [billId, companyId, tenant ? tenant.id : null]
    );

    if (!bill) throw httpError(404, "NOT_FOUND", "Bill not found");

    const items = await query(
      `SELECT item_seq, description, quantity, uom, unit_price, tax_amount, total_amount
         FROM fm_service_bill_details
        WHERE bill_id = ?
        ORDER BY item_seq ASC`,
      [billId]
    );

    res.json({ bill, items });
  } catch (err) {
    next(err);
  }
}

/* =========================================================================
   PASSWORD RESET OTP (Email Verification)
   ========================================================================= */

export async function requestTenantPortalResetOtp(req, res, next) {
  try {
    await ensureTenantPortalTables();
    const { value, error } = (await import("../validators/tenantPortal.validator.js")).default
      ? (await import("../validators/tenantPortal.validator.js")).default.forgotRequestSchema.validate(req.body)
      : { error: null, value: req.body };
    if (error) throw httpError(400, "VALIDATION_ERROR", error.message);

    const { identifier, email } = value;

    const [customer] = await query(
      `SELECT c.id, c.customer_name, c.email
         FROM sal_customers c
        WHERE (
          LOWER(TRIM(c.customer_name)) = LOWER(?)
          OR LOWER(TRIM(COALESCE(c.email, ''))) = LOWER(?)
        ) LIMIT 1`,
      [identifier, identifier]
    );

    if (!customer) throw httpError(404, "NOT_FOUND", "Customer not found");
    if (!customer.email) throw httpError(400, "VALIDATION_ERROR", "Customer has no registered email");
    if (String(customer.email).toLowerCase() !== String(email).toLowerCase()) {
      throw httpError(400, "VALIDATION_ERROR", "Email does not match registered address");
    }

    await query(
      `CREATE TABLE IF NOT EXISTS fm_tenant_portal_password_resets (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        customer_id BIGINT UNSIGNED NOT NULL,
        email VARCHAR(255) NOT NULL,
        otp_code VARCHAR(10) NOT NULL,
        expires_at DATETIME NOT NULL,
        used TINYINT(1) NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        INDEX idx_customer (customer_id),
        INDEX idx_otp (otp_code),
        INDEX idx_expires_used (expires_at, used)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    ).catch(() => {});

    await query(
      `UPDATE fm_tenant_portal_password_resets SET used = 1 WHERE customer_id = ? AND used = 0`,
      [customer.id]
    );

    const otp = String(Math.floor(100000 + Math.random() * 900000));

    await query(
      `INSERT INTO fm_tenant_portal_password_resets (customer_id, email, otp_code, expires_at)
         VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))`,
      [customer.id, customer.email, otp]
    );

    const { isMailerConfigured, sendMail } = await import("../utils/mailer.js");
    const subject = "OmniSuite Tenant Portal - Password Reset OTP";
    const text = `Your OTP is ${otp}. It expires in 30 minutes.`;
    const html = `<p>Your OTP is <strong>${otp}</strong>. It expires in 30 minutes.</p>`;

    const mailed = await sendMail({
      to: customer.email,
      subject,
      text,
      html,
      meta: {
        moduleName: "Tenant Portal",
        action: "EMAIL_SENT",
        userId: customer.id,
        companyId: 1,
        branchId: null,
        branchIdsStr: null,
        message: `Password reset OTP sent to ${customer.email}`,
        urlPath: "/api/tenant-portal/auth/forgot-password/request-otp",
      },
    });

    if (!mailed || !isMailerConfigured()) {
      console.log(`[MOCK EMAIL] To: ${customer.email} | Subject: ${subject} | Body: ${text}`);
    }

    res.json({ message: "OTP sent to registered email" });
  } catch (err) {
    next(err);
  }
}

export async function resetTenantPortalPasswordWithOtp(req, res, next) {
  try {
    await ensureTenantPortalTables();
    const { value, error } = (await import("../validators/tenantPortal.validator.js")).default
      ? (await import("../validators/tenantPortal.validator.js")).default.resetPasswordSchema.validate(req.body)
      : { error: null, value: req.body };
    if (error) throw httpError(400, "VALIDATION_ERROR", error.message);

    const { identifier, otp, new_password } = value;

    const [customer] = await query(
      `SELECT c.id
         FROM sal_customers c
        WHERE (
          LOWER(TRIM(c.customer_name)) = LOWER(?)
          OR LOWER(TRIM(COALESCE(c.email, ''))) = LOWER(?)
        ) LIMIT 1`,
      [identifier, identifier]
    );

    if (!customer) throw httpError(404, "NOT_FOUND", "Customer not found");

    const otpRows = await query(
      `SELECT id, otp_code, expires_at, used
         FROM fm_tenant_portal_password_resets
        WHERE customer_id = ? AND otp_code = ? AND used = 0 AND expires_at > NOW()
        ORDER BY created_at DESC LIMIT 1`,
      [customer.id, otp]
    );

    if (!otpRows.length) throw httpError(400, "VALIDATION_ERROR", "Invalid or expired OTP");
    if (otpRows[0].used) throw httpError(400, "VALIDATION_ERROR", "OTP already used");

    const saltRounds = 10;
    const hash = await bcrypt.hash(new_password, saltRounds);

    await query(
      `INSERT INTO fm_tenant_portal_auth (company_id, customer_id, password_hash, password_setup)
         VALUES (1, ?, ?, 1)
         ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), password_setup = 1`,
      [customer.id, hash]
    );

    await query(`UPDATE fm_tenant_portal_password_resets SET used = 1 WHERE id = ?`, [
      otpRows[0].id,
    ]);

    res.json({ message: "Password reset successfully" });
  } catch (err) {
    next(err);
  }
}
