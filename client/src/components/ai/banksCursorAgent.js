/**
 * @fileoverview Banks AI Virtual Cursor & Autonomous UI Action Runner.
 * Smoothly glides a glowing Banks AI pointer across the active ERP page,
 * clicks matching buttons/links, fills form fields visibly with React-compatible
 * setters, and highlights the Save/Submit button for user review (never auto-commits).
 */

import { scanCurrentPageContext } from "./pageFormBridge.js";

const CURSOR_ROOT_ID = "banks-virtual-cursor-root";
const STYLE_ID = "banks-virtual-cursor-style";

let hideTimer = null;
let activeRunId = 0;

function ensureStyles() {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    #${CURSOR_ROOT_ID} {
      position: fixed;
      top: 0;
      left: 0;
      z-index: 999999;
      pointer-events: none;
      transform: translate3d(-120px, -120px, 0);
      transition: transform 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 250ms ease;
      opacity: 0;
      will-change: transform, opacity;
    }
    #${CURSOR_ROOT_ID}.visible {
      opacity: 1;
    }
    #${CURSOR_ROOT_ID} .bvc-ripple {
      position: absolute;
      top: -12px;
      left: -12px;
      width: 28px;
      height: 28px;
      border-radius: 9999px;
      border: 2px solid #f59e0b;
      background: rgba(245, 158, 11, 0.18);
      transform: scale(0.4);
      opacity: 0;
      pointer-events: none;
    }
    #${CURSOR_ROOT_ID}.clicking .bvc-ripple {
      animation: bvcPulse 460ms ease-out forwards;
    }
    #${CURSOR_ROOT_ID} .bvc-badge {
      margin-left: 16px;
      margin-top: -4px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      border-radius: 9999px;
      background: #0f172a;
      color: #f8fafc;
      font-size: 11px;
      font-weight: 700;
      font-family: system-ui, -apple-system, sans-serif;
      border: 1.5px solid #f59e0b;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.35);
      white-space: nowrap;
      max-width: 260px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #${CURSOR_ROOT_ID} .bvc-dot {
      width: 6px;
      height: 6px;
      border-radius: 9999px;
      background: #10b981;
      flex-shrink: 0;
    }
    @keyframes bvcPulse {
      0% { transform: scale(0.45); opacity: 0.95; }
      100% { transform: scale(2.1); opacity: 0; }
    }
    .banks-ai-highlight {
      outline: 2.5px solid #f59e0b !important;
      outline-offset: 2px !important;
      box-shadow: 0 0 0 5px rgba(245, 158, 11, 0.22) !important;
      transition: outline 0.2s ease, box-shadow 0.2s ease !important;
    }
    .banks-ai-filled {
      outline: 2px solid #10b981 !important;
      outline-offset: 1px !important;
      box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.16) !important;
      transition: outline 0.2s ease, box-shadow 0.2s ease !important;
    }
  `;
  document.head.appendChild(style);
}

function getCursorEl() {
  ensureStyles();
  let root = document.getElementById(CURSOR_ROOT_ID);
  if (!root) {
    root = document.createElement("div");
    root.id = CURSOR_ROOT_ID;
    root.setAttribute("data-floating-ignore", "true");
    root.innerHTML = `
      <div class="bvc-ripple"></div>
      <svg width="24" height="24" viewBox="0 0 24 24" style="filter: drop-shadow(0 3px 6px rgba(0,0,0,0.4));">
        <path d="M4 2 L20 11 L12.5 13 L9.5 21 Z" fill="#0f172a" stroke="#f59e0b" stroke-width="2" stroke-linejoin="round"/>
      </svg>
      <div class="bvc-badge"><span class="bvc-dot"></span><span class="bvc-label">Banks AI</span></div>
    `;
    document.body.appendChild(root);
  }
  return root;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function moveCursorTo(x, y, label = "Banks AI") {
  const el = getCursorEl();
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
  const labelEl = el.querySelector(".bvc-label");
  if (labelEl) labelEl.textContent = label;
  el.classList.add("visible");
  el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
}

function pulseClick() {
  const el = getCursorEl();
  el.classList.remove("clicking");
  void el.offsetWidth;
  el.classList.add("clicking");
}

function scheduleHideCursor(delayMs = 1500) {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    const el = document.getElementById(CURSOR_ROOT_ID);
    if (el) el.classList.remove("visible", "clicking");
  }, delayMs);
}

function isVisibleClickable(el) {
  if (!el || el.disabled) return false;
  if (el.closest('[data-floating-ignore="true"]')) return false;
  if (el.getAttribute("aria-hidden") === "true") return false;
  const style = window.getComputedStyle(el);
  if (!style || style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 4 && rect.height > 4;
}

function normalizeLabel(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function findVisibleButtonByLabel(rawQuery) {
  const norm = normalizeLabel(rawQuery);
  if (!norm) return null;
  const words = norm.split(" ").filter(Boolean);

  const candidates = Array.from(
    document.querySelectorAll('button, a[href], [role="button"], input[type="submit"], input[type="button"]'),
  ).filter(isVisibleClickable);

  let bestEl = null;
  let bestScore = 0;

  for (const el of candidates) {
    const text = normalizeLabel(
      `${el.textContent || ""} ${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""} ${el.value || ""}`,
    );
    if (!text) continue;

    let score = 0;
    if (text === norm) {
      score = 100;
    } else if (text.includes(norm)) {
      const ratio = norm.length / Math.max(text.length, 1);
      score = 70 + Math.round(ratio * 25);
    } else if (norm.includes(text) && text.length >= 3) {
      score = 60;
    } else {
      const tWords = text.split(" ").filter(Boolean);
      const matched = words.filter((w) => tWords.some((tw) => tw === w || (w.length >= 3 && tw.startsWith(w)))).length;
      if (matched > 0) {
        score = Math.round((matched / Math.max(words.length, 1)) * 65);
      }
    }

    // Prefer buttons inside <main> over global navbar chrome when tied
    if (score > 0 && el.closest("main")) score += 4;

    if (score > bestScore) {
      bestScore = score;
      bestEl = el;
    }
  }

  return bestScore >= 45 ? bestEl : null;
}

function findVisibleLinkByPath(targetPath) {
  if (!targetPath) return null;
  const clean = String(targetPath).replace(/\/+$/, "");
  const links = Array.from(document.querySelectorAll("a[href]")).filter(isVisibleClickable);
  return (
    links.find((a) => {
      const href = (a.getAttribute("href") || "").replace(/\/+$/, "");
      return href === clean;
    }) || null
  );
}

function highlightElement(el, className = "banks-ai-highlight", durationMs = 1500) {
  if (!el) return;
  el.classList.add(className);
  setTimeout(() => el.classList.remove(className), durationMs);
}

function setReactValue(el, value) {
  const tag = el.tagName.toLowerCase();
  if (el.type === "checkbox") {
    const nextChecked = Boolean(value === true || value === "true" || value === "1" || value === 1);
    if (el.checked !== nextChecked) el.click();
    return;
  }
  const proto =
    tag === "select"
      ? window.HTMLSelectElement.prototype
      : tag === "textarea"
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) setter.call(el, String(value ?? ""));
  else el.value = String(value ?? "");
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

async function glideAndClick(el, label, runId) {
  if (!el || runId !== activeRunId) return false;
  el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
  await sleep(160);
  if (runId !== activeRunId) return false;
  const rect = el.getBoundingClientRect();
  moveCursorTo(rect.left + rect.width / 2, rect.top + rect.height / 2, label);
  highlightElement(el, "banks-ai-highlight", 1100);
  await sleep(420);
  if (runId !== activeRunId) return false;
  pulseClick();
  await sleep(140);
  try {
    el.click();
    return true;
  } catch {
    return false;
  }
}

async function glideAndFillField(item, runId) {
  if (runId !== activeRunId) return false;
  let el = item.key
    ? document.querySelector(`[data-banks-field-id="${CSS.escape(item.key)}"]`)
    : null;

  if (!el && item.label) {
    const fields = scanCurrentPageContext().fields;
    const norm = normalizeLabel(item.label);
    const match = fields.find(
      (f) => normalizeLabel(f.label) === norm || normalizeLabel(f.label).includes(norm),
    );
    if (match) {
      el = document.querySelector(`[data-banks-field-id="${CSS.escape(match.key)}"]`);
    }
  }

  if (!el || el.disabled || el.readOnly) return false;

  el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
  await sleep(140);
  if (runId !== activeRunId) return false;

  const rect = el.getBoundingClientRect();
  moveCursorTo(rect.left + Math.min(rect.width / 2, 140), rect.top + rect.height / 2, `Filling ${item.label || "field"}...`);
  highlightElement(el, "banks-ai-highlight", 650);
  await sleep(360);
  if (runId !== activeRunId) return false;

  pulseClick();
  try {
    el.focus();
  } catch {}
  setReactValue(el, item.value);
  highlightElement(el, "banks-ai-filled", 2200);
  await sleep(220);
  return true;
}

/**
 * Executes a Banks AI task visually on the live page using the animated virtual cursor.
 * Returns summary counts so caller can display a concise toast if desired.
 */
export async function runBanksCursorTask(actions = {}, { navigate } = {}) {
  const runId = ++activeRunId;
  const result = { navigated: false, clicked: null, applied: [], failed: [] };

  try {
    // 1. Navigate to target page (glide cursor to visible nav link if present)
    if (actions?.navigate?.path && typeof navigate === "function") {
      const targetPath = actions.navigate.path;
      const title = actions.navigate.title || targetPath;

      const visibleLink = findVisibleLinkByPath(targetPath);
      if (visibleLink) {
        const rect = visibleLink.getBoundingClientRect();
        moveCursorTo(rect.left + rect.width / 2, rect.top + rect.height / 2, `Opening ${title}...`);
        highlightElement(visibleLink, "banks-ai-highlight", 700);
        await sleep(350);
        if (runId !== activeRunId) return result;
        pulseClick();
      } else {
        moveCursorTo(window.innerWidth / 2, 78, `Opening ${title}...`);
        await sleep(220);
      }

      navigate(targetPath);
      result.navigated = true;

      // Wait for destination route content to mount
      await sleep(550);
      if (runId !== activeRunId) return result;
    }

    // 2. Click a requested button/control on the page (e.g. "+ New", "Export", "Search")
    if (actions?.clickButton?.label) {
      let btn = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        btn = findVisibleButtonByLabel(actions.clickButton.label);
        if (btn) break;
        await sleep(250);
        if (runId !== activeRunId) return result;
      }
      if (btn) {
        const ok = await glideAndClick(btn, `Clicking ${actions.clickButton.label}...`, runId);
        if (ok) result.clicked = actions.clickButton.label;
        await sleep(350);
      } else {
        result.failed.push(actions.clickButton.label);
      }
    }

    // 3. Fill visible form fields smoothly with cursor guidance
    if (Array.isArray(actions?.fillForm?.fills) && actions.fillForm.fills.length > 0) {
      // If navigated to a list page without inputs, poll briefly for form fields to render
      if (result.navigated) {
        for (let attempt = 0; attempt < 5; attempt++) {
          const ctx = scanCurrentPageContext();
          if (ctx.fields.length > 0) break;
          await sleep(260);
          if (runId !== activeRunId) return result;
        }
      }

      for (const fill of actions.fillForm.fills) {
        if (runId !== activeRunId) return result;
        const ok = await glideAndFillField(fill, runId);
        if (ok) result.applied.push(fill.label || fill.key);
        else result.failed.push(fill.label || fill.key || "field");
      }

      // After filling fields, point gently to the Save button for user confirmation (never auto-save)
      if (result.applied.length > 0 && runId === activeRunId) {
        const saveBtn = findVisibleButtonByLabel("save") || findVisibleButtonByLabel("submit");
        if (saveBtn) {
          saveBtn.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
          await sleep(160);
          const rect = saveBtn.getBoundingClientRect();
          moveCursorTo(rect.left + rect.width / 2, rect.top + rect.height / 2, "Review & click Save");
          highlightElement(saveBtn, "banks-ai-highlight", 2600);
          scheduleHideCursor(2600);
          return result;
        }
      }
    }

    scheduleHideCursor(1200);
  } catch {
    scheduleHideCursor(600);
  }
  return result;
}
