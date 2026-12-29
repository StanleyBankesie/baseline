/**
 * @fileoverview AI API Routes for "Banks" AI Assistant.
 * Fully enforces RBAC and user permission propagation.
 */

import express from "express";
import multer from "multer";
import { query } from "../db/pool.js";
import { requireAuth, requireCompanyScope } from "../middleware/auth.js";
import { checkPromptModulePermission } from "../services/ai/banks.guardrails.js";
import {
  getChatRetentionDays,
  setChatRetentionDays,
  cleanupExpiredAiChatHistory,
  getChatHistoryStats,
  deleteAiChatHistory,
} from "../services/ai/banks.history.service.js";
import {
  chatWithBanks,
  autonomousDirectResponse,
  testGroqConnection,
  testOpenRouterConnection,
  setRuntimeApiKey,
  getApiKey,
  setRuntimeOpenRouterApiKey,
  getOpenRouterApiKey,
  transcribeAudio,
} from "../services/ai/banks.service.js";
import {
  listFallbackProviders,
  saveFallbackProvider,
  deleteFallbackProvider,
  toggleFallbackProvider,
  testUniversalProvider,
} from "../services/ai/banks.providers.js";

const router = express.Router();

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max audio
});

// Require valid authenticated session & tenant scope for all AI endpoints
router.use(requireAuth, requireCompanyScope);

// Short-lived in-memory caches to keep Banks AI chat replies snappy
const _userCtxCache = new Map();
const USER_CTX_CACHE_TTL_MS = 30 * 1000;
let _defaultModelCache = { value: null, at: 0 };
const DEFAULT_MODEL_CACHE_TTL_MS = 60 * 1000;

function invalidateDefaultModelCache() {
  _defaultModelCache = { value: null, at: 0 };
}

async function getCachedDefaultModel() {
  if (_defaultModelCache.value !== null && Date.now() - _defaultModelCache.at < DEFAULT_MODEL_CACHE_TTL_MS) {
    return _defaultModelCache.value;
  }
  const [dmRow] = await query(
    "SELECT setting_value FROM adm_system_settings WHERE setting_key = 'banks_ai_default_model' ORDER BY id DESC LIMIT 1",
  ).catch(() => []);
  const val = String(dmRow?.setting_value || "").trim();
  _defaultModelCache = { value: val, at: Date.now() };
  return val;
}

async function resolveServerUserContext(req) {
  const userId = Number(req.user?.sub || req.user?.id || 0);
  if (userId) {
    const cached = _userCtxCache.get(userId);
    if (cached && Date.now() - cached.at < USER_CTX_CACHE_TTL_MS) {
      return cached.ctx;
    }
  }
  const rawSuperId = process.env.LICENSE_SUPER_ADMIN_ID;
  const superAdminId = rawSuperId ? parseInt(String(rawSuperId).trim(), 10) : 1;

  let roleId = Number(req.user?.role_id || req.user?.roleId || 0) || null;
  let roleCode = "";
  let roleName = String(req.user?.role_name || req.user?.role || "User");

  if (userId) {
    const rows = await query(
      `SELECT u.role_id, r.code, r.name
         FROM adm_users u
         LEFT JOIN adm_roles r ON r.id = u.role_id
        WHERE u.id = :userId
        LIMIT 1`,
      { userId },
    ).catch(() => []);
    if (rows?.[0]) {
      roleId = Number(rows[0].role_id || 0) || roleId;
      roleCode = String(rows[0].code || "").toUpperCase();
      roleName = rows[0].name || roleName;
    }
  }

  const normRoleName = String(roleName || "").trim().toLowerCase();
  const isSuperAdmin = Boolean(
    userId === 1 ||
      userId === superAdminId ||
      roleId === 1 ||
      roleCode === "SUPER_ADMIN" ||
      roleCode === "ADMIN" ||
      ["admin", "superadmin", "super_admin", "super admin", "system administrator"].includes(normRoleName) ||
      (Array.isArray(req.user?.permissions) && req.user.permissions.includes("*")),
  );

  let allowedModules = [];
  if (isSuperAdmin) {
    allowedModules = ["*"];
  } else if (roleId) {
    const modRows = await query(
      `SELECT module_key FROM adm_role_modules WHERE role_id = :roleId`,
      { roleId },
    ).catch(() => []);
    allowedModules = (modRows || []).map((r) => String(r.module_key || "").toLowerCase()).filter(Boolean);
  }

  const ctx = {
    userId,
    roleName,
    isSuperAdmin,
    allowedModules: allowedModules.length ? allowedModules : ["general"],
  };
  if (userId) {
    _userCtxCache.set(userId, { ctx, at: Date.now() });
  }
  return ctx;
}

async function requireAiAdmin(req, res, next) {
  try {
    const ctx = await resolveServerUserContext(req);
    if (!ctx.isSuperAdmin) {
      return res.status(403).json({
        success: false,
        message: "Administrator permissions required for AI configuration.",
      });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/ai/chat
 * Multi-turn chat with Banks AI with live database tool execution and RBAC security.
 */
router.post("/chat", async (req, res) => {
  let serverCtx = null;
  try {
    const { messages = [], model, customApiKey, openRouterApiKey, pageContext = null } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ success: false, message: "Messages array is required." });
    }

    // SECURITY: Always derive RBAC context from server-verified user/role (never trust req.body.userContext)
    serverCtx = await resolveServerUserContext(req);
    const resolvedUserContext = {
      roleName: serverCtx.roleName,
      isSuperAdmin: serverCtx.isSuperAdmin,
      allowedModules: serverCtx.allowedModules,
    };

    const userId = serverCtx.userId;
    const companyId = Number(req.scope?.companyId || req.user?.company_id || 0) || null;
    if (!userId || !companyId) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    // Persist user prompt asynchronously (non-blocking)
    const lastUserMsg = messages[messages.length - 1];
    if (lastUserMsg && lastUserMsg.role === "user" && lastUserMsg.content) {
      void query(
        `INSERT INTO adm_ai_chat_history (user_id, company_id, role, content)
         VALUES (:userId, :companyId, 'user', :content)`,
        { userId, companyId, content: lastUserMsg.content }
      ).catch(() => {});
    }

    let effectiveModel = model ? String(model).trim() : "";
    if (!effectiveModel) {
      effectiveModel = (await getCachedDefaultModel()) || undefined;
    }

    const result = await chatWithBanks(messages, {
      model: effectiveModel,
      customApiKey,
      openRouterApiKey,
      pageContext,
      userContext: resolvedUserContext,
      scope: {
        ...req.scope,
        ...resolvedUserContext,
      },
    });

    // Persist assistant response asynchronously (non-blocking)
    if (result && result.reply) {
      void query(
        `INSERT INTO adm_ai_chat_history (user_id, company_id, role, content, tools, form, is_error)
         VALUES (:userId, :companyId, 'assistant', :content, :tools, :form, 0)`,
        {
          userId,
          companyId,
          content: result.reply,
          tools: result.toolCallsExecuted?.length ? JSON.stringify(result.toolCallsExecuted) : null,
          form: result.form ? JSON.stringify(result.form) : null,
        }
      ).catch(() => {});
    }

    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    console.error("[Banks AI Error]:", err?.message);
    const ctx = serverCtx || (await resolveServerUserContext(req).catch(() => null));
    const userId = ctx?.userId || Number(req.user?.sub || req.user?.id || 0);
    const companyId = Number(req.scope?.companyId || req.user?.company_id || 0) || null;
    if (!userId || !companyId) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    const resolvedUserContext = {
      roleName: ctx?.roleName || "User",
      isSuperAdmin: Boolean(ctx?.isSuperAdmin),
      allowedModules: ctx?.allowedModules || ["general"],
    };

    try {
      const fallbackResult = await autonomousDirectResponse(req.body.messages, {
        pageContext: req.body?.pageContext || null,
        userContext: resolvedUserContext,
        scope: {
          ...req.scope,
          ...resolvedUserContext,
        },
      });

      if (fallbackResult && fallbackResult.reply) {
        await query(
          `INSERT INTO adm_ai_chat_history (user_id, company_id, role, content, tools, form, is_error)
           VALUES (:userId, :companyId, 'assistant', :content, :tools, :form, 0)`,
          {
            userId,
            companyId,
            content: fallbackResult.reply,
            tools: fallbackResult.toolCallsExecuted?.length ? JSON.stringify(fallbackResult.toolCallsExecuted) : null,
            form: fallbackResult.form ? JSON.stringify(fallbackResult.form) : null,
          }
        ).catch(() => {});
      }

      return res.json({
        success: true,
        data: fallbackResult,
      });
    } catch (fallbackErr) {
      res.status(500).json({
        success: false,
        message: err?.message || "Failed to process AI conversation.",
      });
    }
  }
});

/**
 * GET /api/ai/status
 * Check if Groq and OpenRouter APIs are configured and connected.
 */
router.get("/status", async (req, res) => {
  const ctx = await resolveServerUserContext(req).catch(() => ({ isSuperAdmin: false }));
  const groqKey = getApiKey();
  const openRouterKey = getOpenRouterApiKey();

  const isGroqConfigured = Boolean(groqKey && groqKey.length > 5);
  const isOpenRouterConfigured = Boolean(openRouterKey && openRouterKey.length > 5);

  let maskedGroqKey = "";
  if (isGroqConfigured && ctx.isSuperAdmin) {
    maskedGroqKey = "********" + groqKey.substring(groqKey.length - 4);
  }
  let maskedOpenRouterKey = "";
  if (isOpenRouterConfigured && ctx.isSuperAdmin) {
    maskedOpenRouterKey = "********" + openRouterKey.substring(openRouterKey.length - 4);
  }

  let groqConn = { success: false, message: "Groq API key not configured" };
  if (isGroqConfigured) {
    groqConn = await testGroqConnection(groqKey);
  }

  let openRouterConn = { success: false, message: "OpenRouter API key not configured" };
  if (isOpenRouterConfigured) {
    openRouterConn = await testOpenRouterConnection(openRouterKey);
  }

  const [visRow] = await query(
    "SELECT setting_value FROM adm_system_settings WHERE setting_key = 'banks_ai_enabled' ORDER BY id DESC LIMIT 1",
  ).catch(() => []);
  const isEnabled = visRow?.setting_value !== undefined ? visRow.setting_value === "true" : true;

  const fallbackProviders = await listFallbackProviders({ includeSecrets: false }).catch(() => []);
  const enabledFallbackCount = fallbackProviders.filter((p) => p.isEnabled).length;

  const [defaultModelRow] = await query(
    "SELECT setting_value FROM adm_system_settings WHERE setting_key = 'banks_ai_default_model' ORDER BY id DESC LIMIT 1",
  ).catch(() => []);
  let defaultModel = String(defaultModelRow?.setting_value || "").trim() || "openai/gpt-oss-120b";
  if (defaultModel.startsWith("custom:")) {
    const targetId = Number(defaultModel.slice(7));
    if (!fallbackProviders.some((p) => p.id === targetId)) {
      defaultModel = "openai/gpt-oss-120b";
    }
  }

  const fallbackModelEntries = fallbackProviders.map((p) => ({
    id: `custom:${p.id}`,
    name: `${p.name} — ${p.model} [${p.providerType}]${p.isEnabled ? "" : " (Disabled)"}`,
    model: p.model,
    providerId: p.id,
    providerType: p.providerType,
    isEnabled: p.isEnabled,
    isCustomFallback: true,
  }));

  res.json({
    success: true,
    enabled: isEnabled,
    // Always ready because OmniSuite's built-in API-free engine handles navigation, form fill & ERP queries natively
    isConfigured: true,
    hasExternalApi: isGroqConfigured || isOpenRouterConfigured || enabledFallbackCount > 0,
    builtInEngine: {
      enabled: true,
      mode: "api-free-ready",
      capabilities: ["page_navigation", "live_form_filling", "erp_queries", "form_builder", "browser_speech_tts_stt"],
    },
    groq: {
      isConfigured: isGroqConfigured,
      maskedKey: maskedGroqKey,
      connected: groqConn.success,
      statusMessage: groqConn.message,
    },
    openRouter: {
      isConfigured: isOpenRouterConfigured,
      maskedKey: maskedOpenRouterKey,
      connected: openRouterConn.success,
      statusMessage: openRouterConn.message,
    },
    fallbackProviders: ctx.isSuperAdmin
      ? fallbackProviders
      : fallbackProviders.map(({ id, name, providerType, model, priority, isEnabled }) => ({
          id,
          name,
          providerType,
          model,
          priority,
          isEnabled,
        })),
    defaultModel,
    availableModels: [
      { id: "openai/gpt-oss-120b", name: "GPT-OSS 120B [Groq: Deep ERP Reasoning & Tools]" },
      { id: "qwen/qwen3.8-27b", name: "Qwen 3.8 27B [Groq: Fast Reasoning & Code]" },
      { id: "openai/gpt-oss-20b", name: "GPT-OSS 20B [Groq: Ultra-Fast Lightweight]" },
      { id: "stealth/ox-alpha", name: "0x Alpha [OpenRouter: 1M Token Context, Free Reasoning & Tools]" },
      { id: "openrouter/free", name: "OpenRouter Free Auto-Router [OpenRouter: Dynamic Free Tool Engine]" },
      { id: "meta-llama/llama-3.3-70b-instruct:free", name: "Llama 3.3 70B Instruct [OpenRouter Free Tier]" },
      { id: "qwen/qwen-2.5-72b-instruct:free", name: "Qwen 2.5 72B Instruct [OpenRouter Free Tier]" },
      ...fallbackModelEntries,
    ],
  });
});

/**
 * POST /api/ai/default-model
 * Persist the selected Default AI Model Preference (including custom:<id> universal providers).
 */
router.post("/default-model", requireAiAdmin, async (req, res) => {
  try {
    const modelId = String(req.body?.model || "").trim();
    if (!modelId || modelId.length > 220) {
      return res.status(400).json({ success: false, message: "Valid AI model identifier is required." });
    }
    if (modelId.startsWith("custom:")) {
      const targetId = Number(modelId.slice(7));
      const all = await listFallbackProviders({ includeSecrets: false }).catch(() => []);
      if (!all.some((p) => p.id === targetId)) {
        return res.status(404).json({ success: false, message: "Selected universal fallback provider was not found." });
      }
    }

    await query("DELETE FROM adm_system_settings WHERE setting_key = 'banks_ai_default_model'").catch(() => {});
    await query(
      `INSERT INTO adm_system_settings (company_id, setting_key, setting_value)
       VALUES (1, 'banks_ai_default_model', :val)`,
      { val: modelId },
    );
    invalidateDefaultModelCache();

    res.json({ success: true, defaultModel: modelId, message: "Default AI model preference saved." });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/ai/toggle-visibility
 * Toggle the Ask Banks AI visibility on/off persistently.
 */
router.post("/toggle-visibility", requireAiAdmin, async (req, res) => {
  try {
    const { enabled } = req.body;
    const val = enabled ? "true" : "false";

    // Clean up all rows first to prevent duplicate rows overriding value
    await query("DELETE FROM adm_system_settings WHERE setting_key = 'banks_ai_enabled'").catch(() => {});
    await query(
      `INSERT INTO adm_system_settings (company_id, setting_key, setting_value)
       VALUES (1, 'banks_ai_enabled', :val)`,
      { val },
    );

    res.json({ success: true, enabled: Boolean(enabled) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/ai/history
 * Fetch persisted multi-turn chat history for the authenticated user.
 */
router.get("/history", async (req, res) => {
  try {
    // Opportunistically run expired history cleanup in the background
    cleanupExpiredAiChatHistory().catch(() => {});

    const userId = Number(req.user?.id || req.user?.sub || 0);
    if (!userId) {
      return res.status(401).json({ success: false, data: [] });
    }
    const rows = await query(
      `SELECT id, role, content, tools, form, is_error as isError, created_at as createdAt
       FROM adm_ai_chat_history
       WHERE user_id = :userId
       ORDER BY id ASC
       LIMIT 100`,
      { userId },
    ).catch(() => []);

    const data = (rows || []).map((r) => {
      let parsedTools = null;
      let parsedForm = null;
      try {
        if (r.tools) parsedTools = typeof r.tools === "string" ? JSON.parse(r.tools) : r.tools;
      } catch {}
      try {
        if (r.form) parsedForm = typeof r.form === "string" ? JSON.parse(r.form) : r.form;
      } catch {}
      return {
        id: r.id,
        role: r.role,
        content: r.content,
        tools: parsedTools,
        form: parsedForm,
        isError: Boolean(r.isError),
        createdAt: r.createdAt,
      };
    });

    res.json({ success: true, data });
  } catch (err) {
    res.json({ success: true, data: [] });
  }
});

/**
 * DELETE /api/ai/history
 * Clear chat history for the authenticated user or all users (if admin with all=true).
 */
router.delete("/history", async (req, res) => {
  try {
    const isWipeAllRequested =
      req.query?.all === "true" ||
      req.body?.all === true ||
      req.query?.wipeAll === "true";

    const ctx = await resolveServerUserContext(req);
    const isAuthorizedAdmin = Boolean(ctx.isSuperAdmin);

    if (isWipeAllRequested) {
      if (!isAuthorizedAdmin) {
        return res.status(403).json({
          success: false,
          message: "Only system administrators can delete chat history for all users.",
        });
      }

      const wipeResult = await deleteAiChatHistory({ userId: null });
      return res.json({
        success: true,
        deletedCount: wipeResult.deletedCount,
        message: `All AI chat history records (${wipeResult.deletedCount}) deleted successfully.`,
      });
    }

    const userId = ctx.userId;
    const deleteResult = await deleteAiChatHistory({ userId });

    res.json({
      success: true,
      deletedCount: deleteResult.deletedCount,
      message: "Chat history deleted successfully.",
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/ai/retention-settings
 * Retrieve current AI chat retention policy and statistics.
 */
router.get("/retention-settings", async (req, res) => {
  try {
    const stats = await getChatHistoryStats();
    res.json({
      success: true,
      retentionDays: stats.retentionDays,
      stats: {
        totalMessages: stats.totalMessages,
        oldestMessage: stats.oldestMessage,
        newestMessage: stats.newestMessage,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/ai/retention-settings
 * Save chat retention policy (in days) to adm_system_settings and prune expired records.
 */
router.post("/retention-settings", requireAiAdmin, async (req, res) => {
  try {
    const { retentionDays } = req.body;
    const parsed = parseInt(retentionDays, 10);
    if (isNaN(parsed) || parsed < 0) {
      return res.status(400).json({
        success: false,
        message: "Retention days must be a non-negative integer (0 or greater).",
      });
    }

    const savedDays = await setChatRetentionDays(parsed);
    let purgedCount = 0;
    if (savedDays > 0) {
      const cleanupResult = await cleanupExpiredAiChatHistory(savedDays);
      purgedCount = cleanupResult.purgedCount || 0;
    }

    const stats = await getChatHistoryStats();

    res.json({
      success: true,
      retentionDays: savedDays,
      purgedCount,
      stats,
      message:
        savedDays === 0
          ? "Chat retention set to Indefinite (auto-deletion disabled)."
          : `Chat history retention set to ${savedDays} day(s). ${purgedCount > 0 ? `Cleaned up ${purgedCount} expired message(s).` : ""}`.trim(),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/ai/cleanup-expired-history
 * Manually trigger expired history cleanup based on configured retention policy.
 */
router.post("/cleanup-expired-history", requireAiAdmin, async (req, res) => {
  try {
    const result = await cleanupExpiredAiChatHistory();
    const stats = await getChatHistoryStats();

    res.json({
      success: true,
      purgedCount: result.purgedCount || 0,
      retentionDays: result.retentionDays || 0,
      stats,
      message:
        result.purgedCount > 0
          ? `Successfully deleted ${result.purgedCount} expired chat message(s) older than ${result.retentionDays} day(s).`
          : `No expired messages found. (Retention policy: ${result.retentionDays > 0 ? `${result.retentionDays} day(s)` : "Indefinite"}).`,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

function normalizePastedApiKey(raw, envVarName = "") {
  let clean = String(raw || "")
    .replace(/[\u200B-\u200D\uFEFF\r\n\t]/g, "")
    .trim();
  if (envVarName) {
    const eqRe = new RegExp(`^${envVarName}\\s*=\\s*`, "i");
    clean = clean.replace(eqRe, "").trim();
  }
  clean = clean.replace(/^Bearer\s+/i, "").trim();
  clean = clean.replace(/^["']+|["']+$/g, "").trim();
  return clean;
}

/**
 * POST /api/ai/save-key
 * Validate and save runtime Groq API Key.
 */
router.post("/save-key", requireAiAdmin, async (req, res) => {
  try {
    const { apiKey } = req.body;
    if (!apiKey || typeof apiKey !== "string") {
      return res.status(400).json({ success: false, message: "Valid API key is required." });
    }

    const cleanKey = normalizePastedApiKey(apiKey, "GROQ_API_KEY");
    if (!cleanKey) {
      return res.status(400).json({ success: false, message: "API key cannot be empty." });
    }
    if (!cleanKey.startsWith("gsk_")) {
      return res.status(400).json({
        success: false,
        message:
          "That does not look like a Groq API key (Groq keys start with 'gsk_'). If you have a key from another provider, add it under '3. Universal Fallback AI Providers'.",
      });
    }

    const testRes = await testGroqConnection(cleanKey);

    if (!testRes.success) {
      return res.status(400).json({
        success: false,
        message: `Invalid Groq API key: ${testRes.message}`,
      });
    }

    setRuntimeApiKey(cleanKey);
    process.env.GROQ_API_KEY = cleanKey;

    res.json({
      success: true,
      message: "Groq API key verified and connected successfully!",
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/ai/save-openrouter-key
 * Validate and save runtime OpenRouter API Key.
 */
router.post("/save-openrouter-key", requireAiAdmin, async (req, res) => {
  try {
    const { apiKey } = req.body;
    if (!apiKey || typeof apiKey !== "string") {
      return res.status(400).json({ success: false, message: "Valid OpenRouter API key is required." });
    }

    const cleanKey = normalizePastedApiKey(apiKey, "OPENROUTER_API_KEY");
    if (!cleanKey) {
      return res.status(400).json({ success: false, message: "API key cannot be empty." });
    }
    const testRes = await testOpenRouterConnection(cleanKey);

    if (!testRes.success) {
      return res.status(400).json({
        success: false,
        message: `Invalid OpenRouter API key: ${testRes.message}`,
      });
    }

    setRuntimeOpenRouterApiKey(cleanKey);
    process.env.OPENROUTER_API_KEY = cleanKey;

    res.json({
      success: true,
      message: "OpenRouter API key verified and connected successfully!",
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/ai/quick-prompts
 * Suggested prompts tailored to OmniSuite ERP.
 */
router.get("/quick-prompts", (req, res) => {
  const prompts = [
    {
      category: "Executive & Revenue",
      title: "Executive Business Summary",
      prompt: "Give me a high-level executive summary of our overall revenue, sales, expenses, and gross profit.",
    },
    {
      category: "Inventory",
      title: "Low Stock & Reorder Analysis",
      prompt: "Check inventory health: which items are below safety reorder level and need urgent replenishment?",
    },
    {
      category: "Production",
      title: "Production Status & Work Orders",
      prompt: "What is our current production status, active work orders, completed units, and machine status?",
    },
    {
      category: "Projects",
      title: "Active Projects & Budgets",
      prompt: "Show me all active projects, their budgets, and expenses incurred so far.",
    },
    {
      category: "POS",
      title: "Retail POS Daily Performance",
      prompt: "How much retail sales have been processed at the POS today, and what are the top selling items?",
    },
    {
      category: "Transport",
      title: "Fleet & Delivery Status",
      prompt: "What is the status of our fleet deliveries and active dispatches?",
    },
    {
      category: "Maintenance",
      title: "Maintenance Job Orders",
      prompt: "Show me open maintenance job orders and equipment requiring attention.",
    },
    {
      category: "Human Resources",
      title: "Workforce Overview",
      prompt: "Give me a breakdown of active workforce headcount across departments.",
    },
  ];

  res.json({ success: true, data: prompts });
});


/**
 * Universal Fallback AI Providers CRUD & Test (Admin only)
 * Supports ANY OpenAI-compatible provider, Google Gemini, Anthropic, or local Ollama.
 */
router.get("/fallback-providers", requireAiAdmin, async (_req, res) => {
  try {
    const items = await listFallbackProviders({ includeSecrets: false });
    res.json({ success: true, items });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/fallback-providers", requireAiAdmin, async (req, res) => {
  try {
    const id = await saveFallbackProvider(req.body || {});
    const items = await listFallbackProviders({ includeSecrets: false });
    res.status(201).json({ success: true, id, items, message: "Fallback AI provider saved." });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

router.put("/fallback-providers/:id", requireAiAdmin, async (req, res) => {
  try {
    const id = await saveFallbackProvider({ ...(req.body || {}), id: Number(req.params.id) });
    const items = await listFallbackProviders({ includeSecrets: false });
    res.json({ success: true, id, items, message: "Fallback AI provider updated." });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

router.patch("/fallback-providers/:id/toggle", requireAiAdmin, async (req, res) => {
  try {
    await toggleFallbackProvider(Number(req.params.id), Boolean(req.body?.isEnabled));
    const items = await listFallbackProviders({ includeSecrets: false });
    res.json({ success: true, items });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

router.delete("/fallback-providers/:id", requireAiAdmin, async (req, res) => {
  try {
    const deletedId = Number(req.params.id);
    await deleteFallbackProvider(deletedId);
    const [dmRow] = await query(
      "SELECT setting_value FROM adm_system_settings WHERE setting_key = 'banks_ai_default_model' ORDER BY id DESC LIMIT 1",
    ).catch(() => []);
    let defaultModel = String(dmRow?.setting_value || "").trim() || "openai/gpt-oss-120b";
    if (defaultModel === `custom:${deletedId}`) {
      defaultModel = "openai/gpt-oss-120b";
      await query("DELETE FROM adm_system_settings WHERE setting_key = 'banks_ai_default_model'").catch(() => {});
      invalidateDefaultModelCache();
    }
    const items = await listFallbackProviders({ includeSecrets: false });
    res.json({ success: true, items, defaultModel, message: "Fallback AI provider deleted." });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

router.post("/fallback-providers/test", requireAiAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    let providerToTest = body;
    if (body.id && (!body.apiKey || String(body.apiKey).includes("********"))) {
      const all = await listFallbackProviders({ includeSecrets: true });
      const existing = all.find((p) => p.id === Number(body.id));
      if (!existing) {
        return res.status(404).json({ success: false, message: "Provider not found." });
      }
      providerToTest = { ...existing, ...body, apiKey: existing.apiKey };
    }
    const testRes = await testUniversalProvider(providerToTest);
    res.status(testRes.success ? 200 : 400).json(testRes);
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/ai/transcribe
 * Voice audio transcription using Groq Whisper.
 */
router.post("/transcribe", audioUpload.single("audio"), async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ success: false, message: "Audio file is required." });
    }
    const text = await transcribeAudio(
      req.file.buffer,
      req.file.originalname || "audio.webm",
      req.body.customApiKey
    );
    return res.json({ success: true, text });
  } catch (err) {
    console.error("Audio transcription error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to transcribe audio recording.",
    });
  }
});

export default router;
