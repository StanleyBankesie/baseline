import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";

import { isAllowedOrigin } from "../utils/corsOrigin.js";
import {
  signAccessToken,
  recordPasswordChangeTimestamp,
} from "../services/token.service.js";
import { requireAuth } from "../middleware/auth.js";
import {
  requirePermission,
  requireAnyPermission,
} from "../middleware/requirePermission.js";
import { errorHandler } from "../middleware/errorHandler.js";
import backupRoutes from "../routes/backup.routes.js";
import aiRoutes from "../routes/ai.routes.js";
import adminRoutes from "../routes/admin.route.js";
import dbRoutes from "../routes/db.route.js";
import { executeTool } from "../services/ai/banks.tools.js";
import {
  sanitizePayload,
  computeEntryHash,
} from "../services/auditLog.service.js";
import {
  INACTIVITY_TIMEOUT_MS,
  getInactivityTimeoutMs,
  saveRememberedCredentials,
  readRememberedCredentials,
  REMEMBERED_CREDS_KEY,
} from "../../client/src/auth/authStorage.js";

// Ensure JWT_SECRET exists for isolated unit/integration testing
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = "test-only-jwt-secret-not-for-production-use";
}

function startTestApp(setupFn) {
  const app = express();
  app.use(express.json());
  setupFn(app);
  app.use(errorHandler);
  return new Promise((resolve) => {
    const srv = http.createServer(app);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => srv.close(r)),
      });
    });
  });
}

test("CORS origin validation blocks untrusted and spoofed origins while allowing legitimate ones", () => {
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    // Must reject arbitrary external websites
    assert.equal(isAllowedOrigin("https://evil.example.com"), false);
    assert.equal(isAllowedOrigin("http://attacker.org"), false);
    // Must reject substring domain spoofing
    assert.equal(
      isAllowedOrigin("https://omnisuite-erp.com.attacker.tld"),
      false,
    );
    assert.equal(isAllowedOrigin("https://fakeomnisuite-erp.com"), false);
    // Must reject null origin
    assert.equal(isAllowedOrigin("null"), false);

    // Must allow official domains and explicit allowlist
    assert.equal(isAllowedOrigin("https://demo.omnisuite-erp.com"), true);
    assert.equal(isAllowedOrigin("https://tenant1.omnisuite-erp.com"), true);

    // Must allow same-host origin behind reverse proxy
    const mockReq = { headers: { host: "erp.clientcompany.com" } };
    assert.equal(
      isAllowedOrigin("https://erp.clientcompany.com", mockReq),
      true,
    );
    assert.equal(isAllowedOrigin("https://otherdomain.com", mockReq), false);
  } finally {
    process.env.NODE_ENV = prevEnv;
  }
});

test("requireAuth rejects unauthenticated requests and tokens issued prior to password change", async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevBypass = process.env.AUTH_ALLOW_DEV_BYPASS;
  process.env.NODE_ENV = "production";
  process.env.AUTH_ALLOW_DEV_BYPASS = "1"; // Even if misconfigured to 1, production must block!

  const ctx = await startTestApp((app) => {
    app.get("/protected", requireAuth, (req, res) => {
      res.json({ ok: true, userId: req.user?.id || req.user?.sub });
    });
  });

  try {
    // 1. Unauthenticated request is blocked with 401
    const unauthRes = await fetch(`${ctx.baseUrl}/protected`);
    assert.equal(unauthRes.status, 401);

    // 2. Valid freshly signed JWT succeeds
    const testUserId = 999991;
    const token = signAccessToken({
      id: testUserId,
      sub: testUserId,
      username: "sec_test_user",
      companyIds: [1],
      branchIds: [1],
    });
    const validRes = await fetch(`${ctx.baseUrl}/protected`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(validRes.status, 200);

    // 3. Simulate password change/reset future timestamp -> existing JWT is immediately revoked
    await new Promise((r) => setTimeout(r, 1100));
    await recordPasswordChangeTimestamp(testUserId);

    const revokedRes = await fetch(`${ctx.baseUrl}/protected`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(revokedRes.status, 401);
  } finally {
    process.env.NODE_ENV = prevEnv;
    process.env.AUTH_ALLOW_DEV_BYPASS = prevBypass;
    await ctx.close();
  }
});

test("requirePermission fails closed on unknown permission keys instead of bypassing authorization", async () => {
  const ctx = await startTestApp((app) => {
    app.use((req, _res, next) => {
      req.user = { id: 42, sub: 42, role: "staff", permissions: [] };
      next();
    });
    app.get(
      "/unknown-perm",
      requirePermission("NONEXISTENT_MODULE.MANAGE"),
      (_req, res) => res.json({ ok: true }),
    );
    app.get("/empty-any", requireAnyPermission([]), (_req, res) =>
      res.json({ ok: true }),
    );
  });

  try {
    const r1 = await fetch(`${ctx.baseUrl}/unknown-perm`);
    assert.equal(r1.status, 403);

    const r2 = await fetch(`${ctx.baseUrl}/empty-any`);
    assert.equal(r2.status, 403);
  } finally {
    await ctx.close();
  }
});

test("Backup API endpoints block unauthenticated list, trigger, download, and delete", async () => {
  const ctx = await startTestApp((app) => {
    app.use("/api/backups", backupRoutes);
  });

  try {
    for (const [method, path] of [
      ["GET", "/api/backups"],
      ["POST", "/api/backups/trigger"],
      ["GET", "/api/backups/download/db_2026.zip"],
      ["DELETE", "/api/backups/db_2026.zip"],
      ["POST", "/api/backups/test-s3"],
    ]) {
      const res = await fetch(`${ctx.baseUrl}${path}`, { method });
      assert.equal(
        res.status,
        401,
        `Expected 401 on unauthenticated ${method} ${path}, got ${res.status}`,
      );
    }
  } finally {
    await ctx.close();
  }
});

test("AI endpoints and database config endpoint reject unauthenticated access", async () => {
  const ctx = await startTestApp((app) => {
    app.use("/api/ai", aiRoutes);
    app.use("/api", dbRoutes);
  });

  try {
    for (const [method, path] of [
      ["POST", "/api/ai/chat"],
      ["GET", "/api/ai/status"],
      ["POST", "/api/ai/save-key"],
      ["POST", "/api/ai/toggle-visibility"],
      ["POST", "/api/ai/retention-settings"],
      ["GET", "/api/db/config"],
    ]) {
      const res = await fetch(`${ctx.baseUrl}${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "POST" ? JSON.stringify({}) : undefined,
      });
      assert.equal(
        res.status,
        401,
        `Expected 401 on unauthenticated ${method} ${path}, got ${res.status}`,
      );
    }
  } finally {
    await ctx.close();
  }
});

test("Admin RBAC role mutation and env/neon configuration endpoints reject non-admin users", async () => {
  const lowPrivToken = signAccessToken({
    id: 77777,
    sub: 77777,
    username: "regular_employee",
    role: "Clerk",
    role_id: 99,
    companyIds: [1],
    branchIds: [1],
  });

  const ctx = await startTestApp((app) => {
    app.use("/api/admin", adminRoutes);
  });

  try {
    for (const [method, path] of [
      ["POST", "/api/admin/roles"],
      ["PUT", "/api/admin/roles/2"],
      ["POST", "/api/admin/role-modules"],
      ["POST", "/api/admin/role-permissions"],
      ["POST", "/api/admin/role-features"],
      ["GET", "/api/admin/settings/env"],
      ["POST", "/api/admin/settings/env"],
      ["GET", "/api/admin/settings/neon"],
      ["POST", "/api/admin/settings/neon"],
      ["POST", "/api/admin/settings/neon/test"],
    ]) {
      const res = await fetch(`${ctx.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${lowPrivToken}`,
          "Content-Type": "application/json",
        },
        body: method !== "GET" ? JSON.stringify({}) : undefined,
      });
      assert.equal(
        res.status,
        403,
        `Expected 403 for non-admin on ${method} ${path}, got ${res.status}`,
      );
    }
  } finally {
    await ctx.close();
  }
});

test("Banks AI run_sql_query and get_database_schema block credential, secret, and multi-statement queries", async () => {
  const adminScope = {
    companyId: 1,
    isSuperAdmin: true,
    allowedModules: ["*"],
  };

  const blockedQueries = [
    "SELECT username, password_hash FROM adm_users",
    "SELECT * FROM refresh_tokens",
    "SELECT * FROM adm_password_resets",
    "SELECT * FROM adm_backup_settings",
    "SELECT * FROM adm_system_settings",
    "SELECT * FROM app_settings",
    "SELECT 1; SELECT * FROM sal_invoices",
    "DELETE FROM sal_invoices WHERE id = 1",
    "SELECT * FROM sal_invoices INTO OUTFILE '/tmp/out.txt'",
    "SELECT SLEEP(5)",
  ];

  for (const sql of blockedQueries) {
    const res = await executeTool("run_sql_query", { sql }, adminScope);
    assert.ok(
      res.error || res.accessDenied,
      `Expected AI SQL guardrail to block query: ${sql}`,
    );
  }

  const schemaRes = await executeTool(
    "get_database_schema",
    { tableName: "adm_users" },
    adminScope,
  );
  assert.equal(schemaRes.accessDenied, true);
});

test("Audit log sanitizer redacts credentials and hash chain detects tampering", () => {
  const sanitized = sanitizePayload({
    username: "jdoe",
    password: "MyPlaintextPassword!",
    password_hash: "$2a$12$secret",
    nested: {
      otp_code: "123456",
      refreshToken: "raw-refresh-token",
      apiKey: "secret-key",
      amount: 2500,
    },
  });

  assert.equal(sanitized.username, "jdoe");
  assert.equal(sanitized.password, "[REDACTED]");
  assert.equal(sanitized.password_hash, "[REDACTED]");
  assert.equal(sanitized.nested.otp_code, "[REDACTED]");
  assert.equal(sanitized.nested.refreshToken, "[REDACTED]");
  assert.equal(sanitized.nested.apiKey, "[REDACTED]");
  assert.equal(sanitized.nested.amount, 2500);

  const baseRecord = {
    company_id: 1,
    user_id: 5,
    module_name: "Finance",
    entity_type: "Voucher",
    entity_id: "101",
    action: "UPDATE",
    url_path: "/api/finance/vouchers/101",
    status_code: 200,
    old_values_str: '{"amount":100}',
    new_values_str: '{"amount":100}',
    changed_fields_str: null,
  };
  const h1 = computeEntryHash("GENESIS", baseRecord);
  const h2 = computeEntryHash("GENESIS", {
    ...baseRecord,
    new_values_str: '{"amount":999999}',
  });
  assert.notEqual(h1, h2);
});

test("Frontend authStorage enforces 1-hour default inactivity timeout and never stores passwords", () => {
  assert.equal(INACTIVITY_TIMEOUT_MS, 60 * 60 * 1000);

  // Mock browser window + localStorage
  const store = new Map();
  globalThis.window = globalThis.window || {
    dispatchEvent: () => {},
  };
  globalThis.CustomEvent =
    globalThis.CustomEvent ||
    class CustomEvent {
      constructor(type, opts) {
        this.type = type;
        this.detail = opts?.detail;
      }
    };
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  assert.equal(getInactivityTimeoutMs(), 60 * 60 * 1000);

  const sensitivePass = "UltraSecretPassword#2026";
  saveRememberedCredentials("alice.mensah", sensitivePass, {
    profilePictureUrl: "",
  });

  const rawStored = store.get(REMEMBERED_CREDS_KEY) || "";
  const decodedRaw = Buffer.from(rawStored, "base64").toString("utf8");
  assert.equal(decodedRaw.includes(sensitivePass), false);
  assert.equal(
    decodedRaw.includes(Buffer.from(sensitivePass).toString("base64")),
    false,
  );

  const remembered = readRememberedCredentials();
  assert.equal(remembered?.username, "alice.mensah");
  assert.equal(remembered?.password, "");
});
