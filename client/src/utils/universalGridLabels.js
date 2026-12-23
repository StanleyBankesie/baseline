/**
 * @fileoverview Automatically stamps `data-label` attributes from `<thead> <th>`
 * onto every `<tbody> <td>` inside `.table-grid-mode` tables so Grid View cards
 * across all list pages display crisp, aligned field labels alongside values.
 */

function cleanHeaderText(th) {
  if (!th) return "";
  const raw = String(th.textContent || "")
    .replace(/[⇅↑↓▲▼▴▾]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return raw;
}

function syncTableGridLabels(root = document) {
  // Keep Freeze Header toolbar hidden in Grid Mode and visible in List Mode
  const allTables = root.querySelectorAll("table");
  for (const t of allTables) {
    const scope = t.closest(".card") || t.parentElement?.parentElement;
    if (!scope) continue;
    const utf = scope.querySelector(".utf-toolbar");
    if (utf) {
      utf.style.display = t.classList.contains("table-grid-mode") ? "none" : "";
    }
  }

  const tables = root.querySelectorAll("table.table-grid-mode");
  for (const table of tables) {
    const headerCells = Array.from(table.querySelectorAll("thead tr:last-child th"));
    if (!headerCells.length) continue;
    const labels = headerCells.map(cleanHeaderText);

    const rows = table.querySelectorAll("tbody tr");
    for (const tr of rows) {
      const cells = Array.from(tr.children).filter((el) => el.tagName === "TD");
      if (cells.length === 1 && cells[0].hasAttribute("colspan")) continue;
      cells.forEach((td, idx) => {
        const label = labels[idx] || "";
        const lower = label.toLowerCase();
        if (!label || lower === "actions" || lower === "action") {
          td.removeAttribute("data-label");
          if (lower === "actions" || lower === "action") {
            td.classList.add("actions-cell");
          }
        } else if (td.getAttribute("data-label") !== label) {
          td.setAttribute("data-label", label);
        }
      });
    }
  }
}

export function initUniversalGridLabels() {
  if (typeof window === "undefined" || typeof MutationObserver === "undefined") return;
  let rafId = null;
  const schedule = () => {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      syncTableGridLabels(document);
    });
  };

  const observer = new MutationObserver(schedule);
  const start = () => {
    syncTableGridLabels(document);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
}
