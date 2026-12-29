/**
 * @fileoverview Client-side DOM Form Scanner & Safe React Form Filler for Banks AI.
 * Scans visible form inputs on the currently opened ERP page (ignoring the Banks AI modal)
 * and safely populates React-controlled fields via native value setters without auto-submitting.
 */

function isVisibleElement(el) {
  if (!el || el.disabled || el.readOnly) return false;
  if (el.type === "hidden" || el.type === "file" || el.type === "password" || el.type === "submit" || el.type === "button") {
    return false;
  }
  const style = window.getComputedStyle(el);
  if (!style || style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function resolveFieldLabel(el) {
  if (el.getAttribute("aria-label")) {
    return el.getAttribute("aria-label").trim();
  }
  if (el.id) {
    const explicit = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (explicit?.textContent) {
      return explicit.textContent.replace(/\*/g, "").trim();
    }
  }
  const wrappingLabel = el.closest("label");
  if (wrappingLabel?.textContent) {
    const clone = wrappingLabel.cloneNode(true);
    clone.querySelectorAll("input,select,textarea").forEach((n) => n.remove());
    const text = clone.textContent.replace(/\*/g, "").trim();
    if (text) return text;
  }
  // Check nearest container's label element (standard OmniSuite FormField / div > label + input)
  let container = el.parentElement;
  for (let depth = 0; depth < 3 && container; depth++) {
    const lbl = container.querySelector(":scope > label, :scope > div > label, :scope > span.label");
    if (lbl?.textContent) {
      const text = lbl.textContent.replace(/\*/g, "").trim();
      if (text) return text;
    }
    container = container.parentElement;
  }
  if (el.placeholder) return el.placeholder.trim();
  if (el.name) return el.name.replace(/[_-]+/g, " ").trim();
  return "";
}

/**
 * Scans the active ERP page (excluding floating AI modal/widgets) for visible fillable fields.
 * @returns {{ pathname: string, pageTitle: string, fields: Array<object> }}
 */
export function scanCurrentPageContext() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { pathname: "/", pageTitle: "", fields: [] };
  }

  const pathname = window.location.pathname || "/";
  const h1 = document.querySelector("main h1, h1");
  const pageTitle = h1?.textContent?.trim() || document.title || "";

  const elements = Array.from(document.querySelectorAll("input, select, textarea"));
  const fields = [];
  let counter = 1;

  for (const el of elements) {
    // Never scan fields inside the Banks AI modal or floating widgets
    if (el.closest('[data-floating-ignore="true"]')) continue;
    if (!isVisibleElement(el)) continue;

    const label = resolveFieldLabel(el);
    const name = el.getAttribute("name") || "";
    const placeholder = el.getAttribute("placeholder") || "";
    if (!label && !name && !placeholder) continue;

    const key = `banks_f_${counter++}`;
    el.setAttribute("data-banks-field-id", key);

    const tag = el.tagName.toLowerCase();
    const type = tag === "select" ? "select" : tag === "textarea" ? "textarea" : (el.type || "text");

    const fieldInfo = {
      key,
      label: label.slice(0, 80),
      name: name.slice(0, 60),
      placeholder: placeholder.slice(0, 80),
      type,
    };

    if (tag === "select") {
      fieldInfo.options = Array.from(el.options)
        .filter((o) => o.value !== "")
        .slice(0, 60)
        .map((o) => ({
          value: String(o.value),
          label: String(o.textContent || o.label || o.value).trim().slice(0, 80),
        }));
    }

    fields.push(fieldInfo);
    if (fields.length >= 60) break;
  }

  return { pathname, pageTitle, fields };
}

function setReactControlValue(el, value) {
  const tag = el.tagName.toLowerCase();
  if (el.type === "checkbox") {
    const nextChecked = Boolean(value === true || value === "true" || value === "1" || value === 1);
    if (el.checked !== nextChecked) {
      el.click();
    }
    return true;
  }

  const proto =
    tag === "select"
      ? window.HTMLSelectElement.prototype
      : tag === "textarea"
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;

  const nativeSetter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (nativeSetter) {
    nativeSetter.call(el, String(value ?? ""));
  } else {
    el.value = String(value ?? "");
  }

  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

/**
 * Applies an array of `{ key, label, value }` fills to the currently open ERP page.
 * Never auto-submits the form — leaves final review and Save to the user.
 *
 * @param {Array<{ key?: string, label?: string, value: any }>} fills
 * @returns {{ applied: Array<string>, failed: Array<string> }}
 */
export function applyFormFillsToPage(fills = []) {
  const applied = [];
  const failed = [];
  if (!Array.isArray(fills) || fills.length === 0) return { applied, failed };

  // Re-scan if keys aren't tagged yet (e.g. right after navigating to a new form page)
  let currentFields = null;

  for (const item of fills) {
    let el = item.key
      ? document.querySelector(`[data-banks-field-id="${CSS.escape(item.key)}"]`)
      : null;

    // Fallback: match by label/name if page was freshly navigated
    if (!el && item.label) {
      if (!currentFields) {
        currentFields = scanCurrentPageContext().fields;
      }
      const norm = String(item.label).toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim();
      const match = currentFields.find(
        (f) =>
          f.label.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim() === norm ||
          f.label.toLowerCase().includes(norm),
      );
      if (match) {
        el = document.querySelector(`[data-banks-field-id="${CSS.escape(match.key)}"]`);
      }
    }

    if (!el || !isVisibleElement(el)) {
      failed.push(item.label || item.key || "Unknown field");
      continue;
    }

    try {
      setReactControlValue(el, item.value);
      // Visual highlight feedback on filled field
      const prevOutline = el.style.outline;
      const prevTransition = el.style.transition;
      el.style.transition = "outline 0.25s ease";
      el.style.outline = "2px solid #10b981";
      setTimeout(() => {
        el.style.outline = prevOutline || "";
        el.style.transition = prevTransition || "";
      }, 2200);
      applied.push(item.label || item.key);
    } catch {
      failed.push(item.label || item.key || "Unknown field");
    }
  }

  return { applied, failed };
}
