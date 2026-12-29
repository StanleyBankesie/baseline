/**
 * @fileoverview Universal Fallback AI Provider Registry & Adapter for Banks AI.
 * Supports ANY OpenAI-compatible API (Cerebras, Mistral, Together, HuggingFace, DeepSeek,
 * SambaNova, GitHub Models, Groq, OpenRouter, NVIDIA NIM, Fireworks, Cloudflare, etc.),
 * Google Gemini REST API, Anthropic Messages API, and local Ollama instances.
 */

import { query } from "../../db/pool.js";

let _tableEnsured = false;
let _providersCache = null;
let _providersCacheAt = 0;
const PROVIDERS_CACHE_TTL_MS = 60 * 1000;
const DEFAULT_PROVIDER_TIMEOUT_MS = 9000;

function invalidateProvidersCache() {
  _providersCache = null;
  _providersCacheAt = 0;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_PROVIDER_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function ensureFallbackProvidersTable() {
  if (_tableEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS adm_ai_fallback_providers (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      name VARCHAR(120) NOT NULL,
      provider_type VARCHAR(40) NOT NULL DEFAULT 'openai_compatible',
      base_url VARCHAR(500) NOT NULL,
      api_key TEXT NULL,
      model VARCHAR(200) NOT NULL,
      extra_headers_json TEXT NULL,
      priority INT NOT NULL DEFAULT 10,
      is_enabled TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_priority_enabled (is_enabled, priority, id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  _tableEnsured = true;
}

export function maskApiKey(key) {
  const s = String(key || "").trim();
  if (!s) return "";
  if (s.length <= 6) return "********";
  return "********" + s.slice(-4);
}

export const SUPPORTED_PROVIDER_TYPES = [
  "openai_compatible",
  "token_router",
  "huggingface",
  "azure_openai",
  "cohere",
  "cloudflare_workers_ai",
  "gemini",
  "anthropic",
  "ollama",
  "lm_studio",
];

const LOCAL_PROVIDER_TYPES = new Set(["ollama", "lm_studio"]);

/**
 * SSRF-safe validation of a provider's Base URL.
 * Allows any public HTTPS endpoint; permits http://localhost or http://127.0.0.1 only for local Ollama / LM Studio.
 */
export function validateProviderBaseUrl(rawUrl, providerType = "openai_compatible") {
  const clean = String(rawUrl || "").trim();
  if (!clean) throw new Error("Provider Endpoint URL is required.");
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    throw new Error("Invalid Provider Endpoint URL format.");
  }

  const host = String(parsed.hostname || "").toLowerCase();
  const isLocal = host === "localhost" || host === "127.0.0.1" || host === "::1";
  const allowsLocal = LOCAL_PROVIDER_TYPES.has(providerType);

  // Always block cloud metadata and link-local addresses
  if (
    host === "0.0.0.0" ||
    host.startsWith("169.254.") ||
    host === "metadata.google.internal" ||
    host.endsWith(".internal")
  ) {
    throw new Error("Internal metadata endpoints are not allowed.");
  }

  if (parsed.protocol === "https:") {
    if (isLocal && !allowsLocal) {
      throw new Error("Localhost endpoints are only permitted for Local Ollama / LM Studio providers.");
    }
    return clean.replace(/\/+$/, "");
  }

  if (parsed.protocol === "http:" && allowsLocal && isLocal) {
    return clean.replace(/\/+$/, "");
  }

  throw new Error("Provider Endpoint URL must use HTTPS (or http://localhost for local Ollama / LM Studio).");
}

export async function listFallbackProviders({ includeSecrets = false } = {}) {
  const now = Date.now();
  let rows = null;
  if (_providersCache && now - _providersCacheAt < PROVIDERS_CACHE_TTL_MS) {
    rows = _providersCache;
  } else {
    await ensureFallbackProvidersTable();
    rows = await query(
      `SELECT id, name, provider_type, base_url, api_key, model, extra_headers_json, priority, is_enabled, created_at, updated_at
         FROM adm_ai_fallback_providers
        ORDER BY priority ASC, id ASC`,
    ).catch(() => []);
    _providersCache = rows || [];
    _providersCacheAt = now;
  }

  return (rows || []).map((r) => {
    let extraHeaders = {};
    if (r.extra_headers_json) {
      try {
        extraHeaders = JSON.parse(r.extra_headers_json) || {};
      } catch {}
    }
    return {
      id: Number(r.id),
      name: r.name,
      providerType: r.provider_type || "openai_compatible",
      baseUrl: r.base_url,
      hasApiKey: Boolean(r.api_key && String(r.api_key).trim()),
      maskedKey: maskApiKey(r.api_key),
      ...(includeSecrets ? { apiKey: String(r.api_key || "").trim() } : {}),
      model: r.model,
      extraHeaders,
      priority: Number(r.priority ?? 10),
      isEnabled: Number(r.is_enabled) === 1,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });
}

export async function saveFallbackProvider(input = {}) {
  await ensureFallbackProvidersTable();
  const id = input.id ? Number(input.id) : null;
  const name = String(input.name || "").trim();
  const requestedType = String(input.providerType || input.provider_type || "openai_compatible");
  const providerType = SUPPORTED_PROVIDER_TYPES.includes(requestedType)
    ? requestedType
    : "openai_compatible";
  const baseUrl = validateProviderBaseUrl(input.baseUrl || input.base_url, providerType);
  const model = String(input.model || "").trim();
  const priority = Number.isFinite(Number(input.priority)) ? Math.max(1, Math.min(999, Number(input.priority))) : 10;
  const isEnabled = input.isEnabled === undefined ? 1 : input.isEnabled ? 1 : 0;
  const rawApiKey = String(input.apiKey ?? input.api_key ?? "").trim();

  if (!name) throw new Error("Provider name is required.");
  if (!model) throw new Error("Model ID is required.");
  if (!id && !LOCAL_PROVIDER_TYPES.has(providerType) && !rawApiKey) {
    throw new Error("API key is required for remote providers.");
  }

  let extraHeadersJson = null;
  if (input.extraHeaders && typeof input.extraHeaders === "object") {
    extraHeadersJson = JSON.stringify(input.extraHeaders);
  }

  if (id) {
    if (rawApiKey && !rawApiKey.includes("********")) {
      await query(
        `UPDATE adm_ai_fallback_providers
            SET name = :name, provider_type = :providerType, base_url = :baseUrl,
                api_key = :apiKey, model = :model, extra_headers_json = :extraHeadersJson,
                priority = :priority, is_enabled = :isEnabled
          WHERE id = :id`,
        { id, name, providerType, baseUrl, apiKey: rawApiKey, model, extraHeadersJson, priority, isEnabled },
      );
    } else {
      await query(
        `UPDATE adm_ai_fallback_providers
            SET name = :name, provider_type = :providerType, base_url = :baseUrl,
                model = :model, extra_headers_json = :extraHeadersJson,
                priority = :priority, is_enabled = :isEnabled
          WHERE id = :id`,
        { id, name, providerType, baseUrl, model, extraHeadersJson, priority, isEnabled },
      );
    }
    invalidateProvidersCache();
    return id;
  }

  const res = await query(
    `INSERT INTO adm_ai_fallback_providers (name, provider_type, base_url, api_key, model, extra_headers_json, priority, is_enabled)
     VALUES (:name, :providerType, :baseUrl, :apiKey, :model, :extraHeadersJson, :priority, :isEnabled)`,
    { name, providerType, baseUrl, apiKey: rawApiKey || null, model, extraHeadersJson, priority, isEnabled },
  );
  invalidateProvidersCache();
  return Number(res.insertId);
}

export async function deleteFallbackProvider(id) {
  await ensureFallbackProvidersTable();
  await query("DELETE FROM adm_ai_fallback_providers WHERE id = :id", { id: Number(id) });
  invalidateProvidersCache();
}

export async function toggleFallbackProvider(id, isEnabled) {
  await ensureFallbackProvidersTable();
  await query("UPDATE adm_ai_fallback_providers SET is_enabled = :isEnabled WHERE id = :id", {
    id: Number(id),
    isEnabled: isEnabled ? 1 : 0,
  });
  invalidateProvidersCache();
}

/**
 * Universal chat-completion caller supporting OpenAI-compatible, Google Gemini, Anthropic, and Ollama APIs.
 * Normalizes responses into OpenAI-style `{ ok, status, data: { choices: [{ message }] }, rawText, provider }`.
 */
export async function callUniversalProvider(provider, messages = [], options = {}) {
  const type = provider.providerType || "openai_compatible";
  const baseUrl = validateProviderBaseUrl(provider.baseUrl, type);
  const apiKey = String(provider.apiKey || "").trim();
  const model = String(provider.model || "").trim();
  const tools = options.tools || null;
  const maxTokens = options.maxTokens || 2048;
  const temperature = options.temperature ?? 0.2;
  const extraHeaders = provider.extraHeaders && typeof provider.extraHeaders === "object" ? provider.extraHeaders : {};

  const timeoutMs = Number(options.timeoutMs) || DEFAULT_PROVIDER_TIMEOUT_MS;
  // 1. Google Gemini Native REST API
  if (type === "gemini") {
    const cleanBase = baseUrl.replace(/\/models\/.*$/, "");
    const url = `${cleanBase}/models/${encodeURIComponent(model)}:generateContent`;
    const systemMsg = messages.find((m) => m.role === "system")?.content || "";
    const contents = messages
      .filter((m) => m.role !== "system" && m.content)
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: String(m.content) }],
      }));

    const body = {
      contents,
      ...(systemMsg ? { systemInstruction: { parts: [{ text: systemMsg }] } } : {}),
      generationConfig: { temperature, maxOutputTokens: maxTokens },
    };

    const resp = await fetchWithTimeout(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
        ...extraHeaders,
      },
      body: JSON.stringify(body),
    }, timeoutMs);
    const rawText = await resp.text();
    let parsed = null;
    try { parsed = JSON.parse(rawText); } catch {}
    const replyText =
      parsed?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    return {
      ok: resp.ok && Boolean(replyText),
      status: resp.status,
      rawText,
      provider: provider.name,
      data: { choices: [{ message: { role: "assistant", content: replyText } }] },
    };
  }

  // 2. Anthropic Messages API
  if (type === "anthropic") {
    const url = baseUrl.endsWith("/messages") ? baseUrl : `${baseUrl}/messages`;
    const systemMsg = messages.find((m) => m.role === "system")?.content || "";
    const anthropicMsgs = messages
      .filter((m) => (m.role === "user" || m.role === "assistant") && m.content)
      .map((m) => ({ role: m.role, content: String(m.content) }));

    const resp = await fetchWithTimeout(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        ...extraHeaders,
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature,
        ...(systemMsg ? { system: systemMsg } : {}),
        messages: anthropicMsgs,
      }),
    }, timeoutMs);
    const rawText = await resp.text();
    let parsed = null;
    try { parsed = JSON.parse(rawText); } catch {}
    const replyText = Array.isArray(parsed?.content)
      ? parsed.content.map((c) => c.text || "").join("")
      : "";
    return {
      ok: resp.ok && Boolean(replyText),
      status: resp.status,
      rawText,
      provider: provider.name,
      data: { choices: [{ message: { role: "assistant", content: replyText } }] },
    };
  }

  // 3. Cohere Chat API v2 (/v2/chat)
  if (type === "cohere") {
    const url = baseUrl.endsWith("/chat") ? baseUrl : `${baseUrl}/chat`;
    const resp = await fetchWithTimeout(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...extraHeaders,
      },
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxTokens,
        messages: messages.map((m) => ({ role: m.role, content: String(m.content || "") })),
      }),
    }, timeoutMs);
    const rawText = await resp.text();
    let parsed = null;
    try { parsed = JSON.parse(rawText); } catch {}
    const replyText =
      parsed?.message?.content?.map((c) => c.text || "").join("") ||
      parsed?.text ||
      "";
    return {
      ok: resp.ok && Boolean(replyText),
      status: resp.status,
      rawText,
      provider: provider.name,
      data: { choices: [{ message: { role: "assistant", content: replyText } }] },
    };
  }

  // 4. Cloudflare Workers AI (/accounts/{id}/ai/run/{model})
  if (type === "cloudflare_workers_ai") {
    const url = baseUrl.includes("/ai/run/")
      ? baseUrl
      : `${baseUrl}/ai/run/${model}`;
    const resp = await fetchWithTimeout(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...extraHeaders,
      },
      body: JSON.stringify({
        messages: messages.map((m) => ({ role: m.role, content: String(m.content || "") })),
      }),
    }, timeoutMs);
    const rawText = await resp.text();
    let parsed = null;
    try { parsed = JSON.parse(rawText); } catch {}
    const replyText = parsed?.result?.response || parsed?.result?.choices?.[0]?.message?.content || "";
    return {
      ok: resp.ok && Boolean(replyText),
      status: resp.status,
      rawText,
      provider: provider.name,
      data: { choices: [{ message: { role: "assistant", content: replyText } }] },
    };
  }

  // 5. Azure OpenAI (api-key header + api-version query param)
  if (type === "azure_openai") {
    const sep = baseUrl.includes("?") ? "&" : "?";
    const url = baseUrl.includes("/chat/completions")
      ? (baseUrl.includes("api-version=") ? baseUrl : `${baseUrl}${sep}api-version=2024-10-21`)
      : `${baseUrl}/openai/deployments/${encodeURIComponent(model)}/chat/completions?api-version=2024-10-21`;
    const resp = await fetchWithTimeout(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": apiKey,
        ...extraHeaders,
      },
      body: JSON.stringify({
        messages,
        temperature,
        max_tokens: maxTokens,
      }),
    }, timeoutMs);
    const rawText = await resp.text();
    let parsed = null;
    try { parsed = JSON.parse(rawText); } catch {}
    return {
      ok: resp.ok,
      status: resp.status,
      rawText,
      data: parsed,
      provider: provider.name,
    };
  }

  // 6. Ollama Local API
  if (type === "ollama") {
    const url = baseUrl.endsWith("/api/chat") ? baseUrl : `${baseUrl}/api/chat`;
    const resp = await fetchWithTimeout(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...extraHeaders },
      body: JSON.stringify({
        model,
        stream: false,
        messages: messages.map((m) => ({ role: m.role, content: String(m.content || "") })),
      }),
    }, timeoutMs);
    const rawText = await resp.text();
    let parsed = null;
    try { parsed = JSON.parse(rawText); } catch {}
    const replyText = parsed?.message?.content || "";
    return {
      ok: resp.ok && Boolean(replyText),
      status: resp.status,
      rawText,
      provider: provider.name,
      data: { choices: [{ message: { role: "assistant", content: replyText } }] },
    };
  }

  // 7. Universal OpenAI-Compatible API (covers openai_compatible, token_router, huggingface, lm_studio,
  //    Groq, OpenRouter, Cerebras, Mistral, Together, DeepSeek, Fireworks, SambaNova, GitHub Models,
  //    NVIDIA NIM, SiliconFlow, Novita, Chutes, vLLM, llama.cpp, and any custom router)
  const url = baseUrl.endsWith("/chat/completions")
    ? baseUrl
    : type === "token_router" && !/\/v\d+$/i.test(baseUrl)
      ? `${baseUrl}/v1/chat/completions`
      : `${baseUrl}/chat/completions`;
  const headers = {
    "Content-Type": "application/json",
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    ...(type === "token_router"
      ? { "HTTP-Referer": "https://omnisuite-erp.com", "X-Title": "OmniSuite ERP Banks AI" }
      : {}),
    ...extraHeaders,
  };
  const payload = {
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
    ...(tools && Array.isArray(tools) && tools.length > 0 ? { tools, tool_choice: "auto" } : {}),
  };

  let resp = await fetchWithTimeout(url, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  }, timeoutMs);
  let rawText = await resp.text();

  // If provider rejects OpenAI `tools` parameter (some free-tier endpoints don't support tool calling), retry cleanly without tools
  if (!resp.ok && payload.tools && (resp.status === 400 || resp.status === 422)) {
    delete payload.tools;
    delete payload.tool_choice;
    resp = await fetchWithTimeout(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    }, timeoutMs);
    rawText = await resp.text();
  }

  let parsed = null;
  try { parsed = JSON.parse(rawText); } catch {}
  return {
    ok: resp.ok,
    status: resp.status,
    rawText,
    data: parsed,
    provider: provider.name,
  };
}

/**
 * Tests connectivity for a saved or unsaved universal fallback provider.
 */
export async function testUniversalProvider(provider) {
  const res = await callUniversalProvider(
    provider,
    [{ role: "user", content: "Reply with OK" }],
    { maxTokens: 16, temperature: 0 },
  );
  if (res.ok) {
    return { success: true, message: `${provider.name || "Provider"} connected successfully!` };
  }
  const detail =
    res.data?.error?.message ||
    res.data?.message ||
    res.rawText?.slice(0, 180) ||
    `HTTP ${res.status}`;
  return { success: false, message: `Connection failed (${res.status}): ${detail}` };
}
