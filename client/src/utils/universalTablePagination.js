/**
 * @fileoverview Universal Table Pagination Utility
 * Automatically adds clean, React-safe client-side pagination to all data list
 * tables across OmniSuite ERP (both List View and Grid View), while skipping
 * form line-item tables, dropdown tables, and tables with custom pagination.
 */

const PAGE_SIZE_STORAGE_KEY = "omnisuite_table_page_size_v1";
const DEFAULT_PAGE_SIZE = 10;
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

/** WeakMap<HTMLTableElement, { page: number, pageSize: number, lastRowCount: number }> */
const tableStateMap = new WeakMap();
/** WeakMap<HTMLTableElement, HTMLElement> */
const tableBarMap = new WeakMap();

let initialized = false;

function getSavedPageSize() {
  try {
    const v = parseInt(localStorage.getItem(PAGE_SIZE_STORAGE_KEY) || "", 10);
    if (PAGE_SIZE_OPTIONS.includes(v)) return v;
  } catch {}
  return DEFAULT_PAGE_SIZE;
}

function savePageSize(size) {
  try {
    localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(size));
  } catch {}
}

function isFormOrEditableTable(table) {
  if (table.closest("form")) return true;
  if (table.closest(".modal, [role='dialog']")) return true;
  // Skip tables whose body cells contain editable form inputs/selects/textareas
  const tbody = table.tBodies?.[0];
  if (tbody) {
    const input = tbody.querySelector("input:not([type='checkbox']):not([type='radio']), select, textarea");
    if (input) return true;
  }
  return false;
}

function shouldSkipTable(table) {
  if (!table || !(table instanceof HTMLTableElement)) return true;
  if (
    table.classList.contains("no-pagination") ||
    table.getAttribute("data-no-pagination") === "true"
  ) {
    return true;
  }
  if (table.getAttribute("aria-hidden") === "true") return true;
  if (
    table.closest(".ant-picker-dropdown") ||
    table.closest(".ant-select-dropdown") ||
    table.classList.contains("ant-picker-content") ||
    table.closest(".recharts-wrapper")
  ) {
    return true;
  }
  if (table.querySelector(".ant-table-measure-row")) return true;
  if (isFormOrEditableTable(table)) return true;

  // Must have a tbody
  const tbody = table.tBodies?.[0];
  if (!tbody) return true;

  return false;
}

function getDataRows(table) {
  const tbody = table.tBodies?.[0];
  if (!tbody) return [];
  const rows = Array.from(tbody.children).filter((el) => el.tagName === "TR");
  // Ignore placeholder empty/loading single-cell rows (colspan > 1)
  if (
    rows.length === 1 &&
    rows[0].children.length === 1 &&
    rows[0].children[0].hasAttribute("colspan")
  ) {
    return [];
  }
  return rows;
}

function getOrCreateState(table) {
  if (!tableStateMap.has(table)) {
    tableStateMap.set(table, {
      page: 1,
      pageSize: getSavedPageSize(),
      lastRowCount: -1,
    });
  }
  return tableStateMap.get(table);
}

function buildPageNumbers(current, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  if (current > 3) pages.push("...");
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  for (let p = start; p <= end; p++) pages.push(p);
  if (current < totalPages - 2) pages.push("...");
  pages.push(totalPages);
  return pages;
}

function ensureBar(table) {
  const container =
    table.closest(".overflow-x-auto, .table-container, .table-responsive") ||
    table.parentElement;
  if (!container || !container.parentElement) return null;

  let bar = tableBarMap.get(table);
  if (bar && bar.isConnected) return bar;

  const next = container.nextElementSibling;
  if (next && next.classList.contains("utp-pagination-bar")) {
    tableBarMap.set(table, next);
    return next;
  }

  bar = document.createElement("div");
  bar.className = "utp-pagination-bar";
  container.parentElement.insertBefore(bar, container.nextSibling);
  tableBarMap.set(table, bar);
  return bar;
}

function renderPaginationForTable(table) {
  if (shouldSkipTable(table)) {
    const existing = tableBarMap.get(table);
    if (existing) existing.style.display = "none";
    return;
  }

  const rows = getDataRows(table);
  const bar = ensureBar(table);
  if (!bar) return;

  const total = rows.length;
  if (total === 0) {
    bar.style.display = "none";
    return;
  }

  const state = getOrCreateState(table);
  const totalPages = Math.max(1, Math.ceil(total / state.pageSize));
  if (state.page > totalPages) state.page = totalPages;
  if (state.page < 1) state.page = 1;

  const startIdx = (state.page - 1) * state.pageSize;
  const endIdx = Math.min(total, startIdx + state.pageSize);

  // Toggle visibility class on rows without mutating React's DOM structure
  for (let i = 0; i < rows.length; i++) {
    const shouldHide = i < startIdx || i >= endIdx;
    const isHidden = rows[i].classList.contains("utp-hidden-row");
    if (shouldHide && !isHidden) {
      rows[i].classList.add("utp-hidden-row");
    } else if (!shouldHide && isHidden) {
      rows[i].classList.remove("utp-hidden-row");
    }
  }

  bar.style.display = "flex";

  // Build signature to avoid unnecessary innerHTML churn on identical state
  const sig = `${total}:${state.page}:${state.pageSize}`;
  if (bar.getAttribute("data-utp-sig") === sig) return;
  bar.setAttribute("data-utp-sig", sig);

  const pageNums = buildPageNumbers(state.page, totalPages);

  bar.innerHTML = "";

  // Left: Summary + Rows per page selector
  const left = document.createElement("div");
  left.className = "utp-left";

  const info = document.createElement("span");
  info.className = "utp-info";
  info.innerHTML = `Showing <strong>${startIdx + 1}–${endIdx}</strong> of <strong>${total.toLocaleString()}</strong>`;
  left.appendChild(info);

  const sizeWrap = document.createElement("label");
  sizeWrap.className = "utp-size-wrap";
  sizeWrap.innerHTML = `<span>Rows:</span>`;

  const sizeSelect = document.createElement("select");
  sizeSelect.className = "utp-size-select";
  for (const opt of PAGE_SIZE_OPTIONS) {
    const o = document.createElement("option");
    o.value = String(opt);
    o.textContent = String(opt);
    if (opt === state.pageSize) o.selected = true;
    sizeSelect.appendChild(o);
  }
  sizeSelect.addEventListener("change", (e) => {
    const nextSize = parseInt(e.target.value, 10) || DEFAULT_PAGE_SIZE;
    state.pageSize = nextSize;
    state.page = 1;
    savePageSize(nextSize);
    bar.removeAttribute("data-utp-sig");
    renderPaginationForTable(table);
  });
  sizeWrap.appendChild(sizeSelect);
  left.appendChild(sizeWrap);

  // Right: Prev / Page Numbers / Next
  const right = document.createElement("div");
  right.className = "utp-controls";

  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "utp-btn";
  prevBtn.textContent = "Prev";
  prevBtn.disabled = state.page <= 1;
  prevBtn.addEventListener("click", () => {
    if (state.page > 1) {
      state.page -= 1;
      bar.removeAttribute("data-utp-sig");
      renderPaginationForTable(table);
    }
  });
  right.appendChild(prevBtn);

  for (const item of pageNums) {
    if (item === "...") {
      const dots = document.createElement("span");
      dots.className = "utp-ellipsis";
      dots.textContent = "…";
      right.appendChild(dots);
    } else {
      const pBtn = document.createElement("button");
      pBtn.type = "button";
      pBtn.className =
        item === state.page ? "utp-btn utp-btn-active" : "utp-btn";
      pBtn.textContent = String(item);
      pBtn.addEventListener("click", () => {
        if (state.page !== item) {
          state.page = item;
          bar.removeAttribute("data-utp-sig");
          renderPaginationForTable(table);
        }
      });
      right.appendChild(pBtn);
    }
  }

  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "utp-btn";
  nextBtn.textContent = "Next";
  nextBtn.disabled = state.page >= totalPages;
  nextBtn.addEventListener("click", () => {
    if (state.page < totalPages) {
      state.page += 1;
      bar.removeAttribute("data-utp-sig");
      renderPaginationForTable(table);
    }
  });
  right.appendChild(nextBtn);

  bar.appendChild(left);
  bar.appendChild(right);
}

export function scanAndPaginateTables(root = document) {
  try {
    const tables = root.querySelectorAll("table");
    for (const table of tables) {
      renderPaginationForTable(table);
    }
  } catch {
    // Non-fatal
  }
}

export function initUniversalTablePagination() {
  if (
    typeof window === "undefined" ||
    typeof MutationObserver === "undefined" ||
    initialized
  ) {
    return;
  }
  initialized = true;

  let rafId = null;
  const schedule = () => {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      scanAndPaginateTables(document);
    });
  };

  const observer = new MutationObserver(schedule);
  const start = () => {
    scanAndPaginateTables(document);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
}
