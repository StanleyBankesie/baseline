/**
 * @fileoverview Universal Table Freeze Utility
 * Allows users to freeze and unfreeze table header rows, body rows, and columns
 * across all data tables in the application, with per-table persistence.
 */

const STORAGE_PREFIX = "omnisuite_table_freeze_v1:";
const DEFAULT_STATE = {
  freezeHeader: true,
  frozenRows: 0,
  frozenCols: 0,
};

/** WeakMap<HTMLTableElement, { freezeHeader: boolean, frozenRows: number, frozenCols: number }> */
const tableStates = new WeakMap();
/** WeakMap<HTMLTableElement, HTMLElement> */
const tableToolbars = new WeakMap();
/** WeakMap<HTMLTableElement, ResizeObserver> */
const tableResizeObservers = new WeakMap();

let activePopover = null;
let activeContextMenu = null;
let isInitialized = false;

/**
 * Determines whether a table should be excluded from freeze controls.
 * @param {HTMLTableElement} table
 * @returns {boolean}
 */
function shouldSkipTable(table) {
  if (!table || !(table instanceof HTMLTableElement)) return true;
  if (table.classList.contains("no-freeze") || table.getAttribute("data-no-freeze") === "true") {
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

  // Must have at least 2 columns or a thead with cells
  const headerCells = getPrimaryHeaderCells(table);
  const bodyRows = getBodyRows(table);
  if (headerCells.length < 2 && bodyRows.length < 2) return true;

  return false;
}

/**
 * Computes a stable localStorage key for a table based on route and header text.
 * @param {HTMLTableElement} table
 * @returns {string}
 */
function getStorageKey(table) {
  const existing = table.getAttribute("data-utf-key");
  if (existing) return existing;

  const path = typeof window !== "undefined" ? window.location.pathname : "";
  const headers = getPrimaryHeaderCells(table)
    .slice(0, 6)
    .map((th) => (th.textContent || "").replace(/[⇅▲▼]/g, "").trim())
    .filter(Boolean)
    .join("|");

  const key = `${STORAGE_PREFIX}${path}::${headers || "table"}`;
  table.setAttribute("data-utf-key", key);
  return key;
}

/**
 * Loads saved freeze state for a table from localStorage.
 * @param {HTMLTableElement} table
 * @returns {{ freezeHeader: boolean, frozenRows: number, frozenCols: number }}
 */
function loadState(table) {
  if (tableStates.has(table)) {
    return tableStates.get(table);
  }
  let state = { ...DEFAULT_STATE };
  try {
    const raw = localStorage.getItem(getStorageKey(table));
    if (raw) {
      const parsed = JSON.parse(raw);
      state = {
        freezeHeader: typeof parsed.freezeHeader === "boolean" ? parsed.freezeHeader : true,
        frozenRows: Math.max(0, parseInt(parsed.frozenRows, 10) || 0),
        frozenCols: Math.max(0, parseInt(parsed.frozenCols, 10) || 0),
      };
    }
  } catch {
    // Ignore storage errors
  }
  tableStates.set(table, state);
  return state;
}

/**
 * Saves freeze state for a table to localStorage.
 * @param {HTMLTableElement} table
 * @param {{ freezeHeader: boolean, frozenRows: number, frozenCols: number }} state
 */
function saveState(table, state) {
  const normalized = {
    freezeHeader: Boolean(state.freezeHeader),
    frozenRows: Math.max(0, Math.floor(Number(state.frozenRows) || 0)),
    frozenCols: Math.max(0, Math.floor(Number(state.frozenCols) || 0)),
  };
  tableStates.set(table, normalized);
  try {
    localStorage.setItem(getStorageKey(table), JSON.stringify(normalized));
  } catch {
    // Ignore storage errors
  }
  return normalized;
}

/**
 * Returns the primary header cells (last row of thead, or first row with th).
 * @param {HTMLTableElement} table
 * @returns {HTMLTableCellElement[]}
 */
function getPrimaryHeaderCells(table) {
  const thead = table.querySelector("thead");
  if (thead) {
    const rows = Array.from(thead.querySelectorAll(":scope > tr"));
    if (rows.length > 0) {
      return Array.from(rows[rows.length - 1].children);
    }
  }
  const firstTr = table.querySelector("tr");
  return firstTr ? Array.from(firstTr.children) : [];
}

/**
 * Returns data rows in tbody (excluding thead/tfoot).
 * @param {HTMLTableElement} table
 * @returns {HTMLTableRowElement[]}
 */
function getBodyRows(table) {
  const tbody = table.querySelector("tbody");
  if (tbody) {
    return Array.from(tbody.querySelectorAll(":scope > tr"));
  }
  return Array.from(table.querySelectorAll(":scope > tr")).filter(
    (tr) => !tr.closest("thead") && !tr.closest("tfoot")
  );
}

/**
 * Clears previously applied inline freeze styles and classes on a table.
 * @param {HTMLTableElement} table
 */
function clearFreezeStyles(table) {
  const cells = table.querySelectorAll("th, td");
  cells.forEach((cell) => {
    cell.classList.remove(
      "utf-frozen-header-cell",
      "utf-frozen-row-cell",
      "utf-frozen-row-last",
      "utf-frozen-col-cell",
      "utf-frozen-col-last",
      "utf-frozen-corner-cell"
    );
    if (cell.dataset.utfTopApplied === "1") {
      cell.style.top = "";
      delete cell.dataset.utfTopApplied;
    }
    if (cell.dataset.utfLeftApplied === "1") {
      cell.style.left = "";
      delete cell.dataset.utfLeftApplied;
    }
    if (cell.dataset.utfZApplied === "1") {
      cell.style.zIndex = "";
      delete cell.dataset.utfZApplied;
    }
  });
}

/**
 * Applies freeze/unfreeze CSS classes and sticky offsets to a table.
 * @param {HTMLTableElement} table
 */
export function applyTableFreeze(table) {
  if (!table || !document.contains(table)) return;
  const state = loadState(table);

  clearFreezeStyles(table);

  table.setAttribute("data-freeze-header", state.freezeHeader ? "true" : "false");
  table.setAttribute("data-frozen-rows", String(state.frozenRows));
  table.setAttribute("data-frozen-cols", String(state.frozenCols));

  const thead = table.querySelector("thead");
  const theadRows = thead ? Array.from(thead.querySelectorAll(":scope > tr")) : [];
  const bodyRows = getBodyRows(table);
  const headerCells = getPrimaryHeaderCells(table);

  const maxCols = headerCells.length;
  const effectiveFrozenCols = Math.min(state.frozenCols, maxCols);

  // Measure column widths before applying sticky left offsets
  const colLeftOffsets = [];
  if (effectiveFrozenCols > 0) {
    let leftAccum = 0;
    for (let c = 0; c < effectiveFrozenCols; c++) {
      colLeftOffsets.push(leftAccum);
      const refCell = headerCells[c];
      leftAccum += refCell ? refCell.getBoundingClientRect().width : 0;
    }
  }

  // 1. Handle Header Rows
  let currentTop = 0;
  if (state.freezeHeader && theadRows.length > 0) {
    theadRows.forEach((tr) => {
      const rowHeight = tr.getBoundingClientRect().height;
      Array.from(tr.children).forEach((cell) => {
        cell.classList.add("utf-frozen-header-cell");
        cell.style.top = `${currentTop}px`;
        cell.dataset.utfTopApplied = "1";
      });
      currentTop += rowHeight;
    });
  }

  // 2. Handle Body Rows
  const freezeableBodyRows = bodyRows.filter((tr) => {
    // Skip single full-width loading/empty placeholder rows
    if (tr.children.length === 1 && (tr.children[0].colSpan || 1) > 1) {
      return false;
    }
    return true;
  });

  const effectiveFrozenRows = Math.min(state.frozenRows, freezeableBodyRows.length);
  for (let r = 0; r < effectiveFrozenRows; r++) {
    const tr = freezeableBodyRows[r];
    const rowHeight = tr.getBoundingClientRect().height;
    const isLastFrozenRow = r === effectiveFrozenRows - 1;

    Array.from(tr.children).forEach((cell) => {
      cell.classList.add("utf-frozen-row-cell");
      if (isLastFrozenRow) {
        cell.classList.add("utf-frozen-row-last");
      }
      cell.style.top = `${currentTop}px`;
      cell.dataset.utfTopApplied = "1";
    });

    currentTop += rowHeight;
  }

  // 3. Handle Frozen Columns across all rows (thead, tbody, tfoot)
  if (effectiveFrozenCols > 0) {
    const allRows = [
      ...theadRows,
      ...bodyRows,
      ...Array.from(table.querySelectorAll("tfoot > tr")),
    ];

    allRows.forEach((tr) => {
      const cells = Array.from(tr.children);
      // Skip rows with colSpan spanning across columns
      if (cells.length === 1 && (cells[0].colSpan || 1) > 1) return;

      let colCursor = 0;
      for (let i = 0; i < cells.length && colCursor < effectiveFrozenCols; i++) {
        const cell = cells[i];
        const span = cell.colSpan || 1;
        if (span > 1 && colCursor + span > effectiveFrozenCols) {
          colCursor += span;
          continue;
        }

        const isLastFrozenCol = colCursor + span === effectiveFrozenCols;
        cell.classList.add("utf-frozen-col-cell");
        if (isLastFrozenCol) {
          cell.classList.add("utf-frozen-col-last");
        }
        cell.style.left = `${colLeftOffsets[colCursor] ?? 0}px`;
        cell.dataset.utfLeftApplied = "1";

        if (
          cell.classList.contains("utf-frozen-header-cell") ||
          cell.classList.contains("utf-frozen-row-cell")
        ) {
          cell.classList.add("utf-frozen-corner-cell");
        }

        colCursor += span;
      }
    });
  }

  updateToolbarBadge(table, state);
}

/**
 * Formats the toolbar button label for the current freeze state.
 * @param {{ freezeHeader: boolean, frozenRows: number, frozenCols: number }} state
 * @returns {{ text: string, active: boolean }}
 */
function formatStateLabel(state) {
  const parts = [];
  if (state.freezeHeader) parts.push("Header");
  if (state.frozenRows > 0) parts.push(`${state.frozenRows} Row${state.frozenRows > 1 ? "s" : ""}`);
  if (state.frozenCols > 0) parts.push(`${state.frozenCols} Col${state.frozenCols > 1 ? "s" : ""}`);

  if (parts.length === 0) {
    return { text: "Freeze: Off", active: false };
  }
  const hasCustom = !state.freezeHeader || state.frozenRows > 0 || state.frozenCols > 0;
  return {
    text: `Freeze: ${parts.join(" · ")}`,
    active: hasCustom && (state.frozenRows > 0 || state.frozenCols > 0),
  };
}

/**
 * Updates the toolbar button text/state if one exists for the table.
 * @param {HTMLTableElement} table
 * @param {{ freezeHeader: boolean, frozenRows: number, frozenCols: number }} state
 */
function updateToolbarBadge(table, state) {
  const toolbar = tableToolbars.get(table);
  if (!toolbar) return;
  const btn = toolbar.querySelector(".utf-trigger-btn");
  if (!btn) return;

  const { text, active } = formatStateLabel(state);
  const labelSpan = btn.querySelector(".utf-trigger-label");
  if (labelSpan) labelSpan.textContent = text;

  btn.classList.toggle("utf-trigger-active", active);
  btn.classList.toggle("utf-trigger-off", !state.freezeHeader && state.frozenRows === 0 && state.frozenCols === 0);
}

/**
 * Closes any open freeze popover or context menu.
 */
function closeOverlays() {
  if (activePopover) {
    activePopover.remove();
    activePopover = null;
  }
  if (activeContextMenu) {
    activeContextMenu.remove();
    activeContextMenu = null;
  }
}

/**
 * Updates a table's freeze state, re-applies styles, and refreshes any open popover.
 * @param {HTMLTableElement} table
 * @param {Partial<{ freezeHeader: boolean, frozenRows: number, frozenCols: number }>} patch
 */
function updateTableFreezeState(table, patch) {
  const current = loadState(table);
  const next = saveState(table, { ...current, ...patch });
  applyTableFreeze(table);
  return next;
}

/**
 * Opens the freeze configuration popover anchored to a trigger button.
 * @param {HTMLTableElement} table
 * @param {HTMLElement} anchorEl
 */
function openFreezePopover(table, anchorEl) {
  const wasSameAnchor = activePopover && activePopover.dataset.anchorId === anchorEl.dataset.utfAnchorId;
  closeOverlays();
  if (wasSameAnchor) return;

  if (!anchorEl.dataset.utfAnchorId) {
    anchorEl.dataset.utfAnchorId = `utf-${Math.random().toString(36).slice(2, 9)}`;
  }

  const popover = document.createElement("div");
  popover.className = "utf-popover";
  popover.dataset.anchorId = anchorEl.dataset.utfAnchorId;

  const renderContent = () => {
    const state = loadState(table);
    const maxCols = getPrimaryHeaderCells(table).length;
    const maxRows = getBodyRows(table).length;

    popover.innerHTML = `
      <div class="utf-popover-header">
        <span class="utf-popover-title">Freeze Rows & Columns</span>
        <button type="button" class="utf-popover-close" aria-label="Close">✕</button>
      </div>
      <div class="utf-popover-body">
        <label class="utf-control-row">
          <span>Freeze Header Row</span>
          <input type="checkbox" class="utf-toggle-header" ${state.freezeHeader ? "checked" : ""} />
        </label>

        <div class="utf-control-row">
          <span>Freeze Top Rows</span>
          <div class="utf-stepper">
            <button type="button" class="utf-step-btn" data-action="row-dec" ${state.frozenRows <= 0 ? "disabled" : ""}>−</button>
            <span class="utf-step-val">${state.frozenRows}</span>
            <button type="button" class="utf-step-btn" data-action="row-inc" ${state.frozenRows >= maxRows ? "disabled" : ""}>+</button>
          </div>
        </div>

        <div class="utf-control-row">
          <span>Freeze Left Columns</span>
          <div class="utf-stepper">
            <button type="button" class="utf-step-btn" data-action="col-dec" ${state.frozenCols <= 0 ? "disabled" : ""}>−</button>
            <span class="utf-step-val">${state.frozenCols}</span>
            <button type="button" class="utf-step-btn" data-action="col-inc" ${state.frozenCols >= maxCols ? "disabled" : ""}>+</button>
          </div>
        </div>

        <p class="utf-popover-hint">Tip: Right-click any cell to freeze up to that row or column.</p>
      </div>
      <div class="utf-popover-footer">
        <button type="button" class="utf-action-btn" data-action="reset">Default</button>
        <button type="button" class="utf-action-btn utf-action-danger" data-action="unfreeze-all">Unfreeze All</button>
      </div>
    `;

    popover.querySelector(".utf-popover-close")?.addEventListener("click", closeOverlays);
    popover.querySelector(".utf-toggle-header")?.addEventListener("change", (e) => {
      updateTableFreezeState(table, { freezeHeader: e.target.checked });
      renderContent();
    });

    popover.querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const action = btn.getAttribute("data-action");
        const cur = loadState(table);
        if (action === "row-dec") updateTableFreezeState(table, { frozenRows: Math.max(0, cur.frozenRows - 1) });
        if (action === "row-inc") updateTableFreezeState(table, { frozenRows: Math.min(maxRows, cur.frozenRows + 1) });
        if (action === "col-dec") updateTableFreezeState(table, { frozenCols: Math.max(0, cur.frozenCols - 1) });
        if (action === "col-inc") updateTableFreezeState(table, { frozenCols: Math.min(maxCols, cur.frozenCols + 1) });
        if (action === "reset") updateTableFreezeState(table, { ...DEFAULT_STATE });
        if (action === "unfreeze-all") updateTableFreezeState(table, { freezeHeader: false, frozenRows: 0, frozenCols: 0 });
        renderContent();
      });
    });
  };

  renderContent();
  document.body.appendChild(popover);
  activePopover = popover;

  // Position below/above anchor without overflowing viewport
  const rect = anchorEl.getBoundingClientRect();
  const popRect = popover.getBoundingClientRect();
  let top = rect.bottom + 6;
  let left = rect.right - popRect.width;

  if (top + popRect.height > window.innerHeight - 12) {
    top = Math.max(12, rect.top - popRect.height - 6);
  }
  if (left < 12) left = 12;
  if (left + popRect.width > window.innerWidth - 12) {
    left = window.innerWidth - popRect.width - 12;
  }

  popover.style.top = `${top}px`;
  popover.style.left = `${left}px`;
}

/**
 * Opens a right-click context menu for freezing/unfreezing up to the clicked cell.
 * @param {MouseEvent} e
 * @param {HTMLTableCellElement} cell
 * @param {HTMLTableElement} table
 */
function openCellContextMenu(e, cell, table) {
  e.preventDefault();
  closeOverlays();

  const tr = cell.closest("tr");
  if (!tr) return;

  const state = loadState(table);
  const bodyRows = getBodyRows(table);
  const isBodyRow = bodyRows.includes(tr);
  const rowIndex = isBodyRow ? bodyRows.indexOf(tr) : -1;
  const rowNum = rowIndex + 1;

  // Calculate 1-based column index
  const rowCells = Array.from(tr.children);
  let colIndex = 0;
  for (const c of rowCells) {
    if (c === cell) break;
    colIndex += c.colSpan || 1;
  }
  const colNum = colIndex + 1;

  const headerCells = getPrimaryHeaderCells(table);
  const headerText = (headerCells[colIndex]?.textContent || "")
    .replace(/[⇅▲▼]/g, "")
    .trim();
  const colLabel = headerText ? `"${headerText.slice(0, 22)}"` : `Column ${colNum}`;

  const menu = document.createElement("div");
  menu.className = "utf-context-menu";

  const items = [];
  items.push({
    label: state.freezeHeader ? "Unfreeze Header Row" : "Freeze Header Row",
    action: () => updateTableFreezeState(table, { freezeHeader: !state.freezeHeader }),
  });

  if (isBodyRow && rowNum > 0) {
    if (state.frozenRows !== rowNum) {
      items.push({
        label: `Freeze up to Row #${rowNum}`,
        action: () => updateTableFreezeState(table, { frozenRows: rowNum }),
      });
    }
  }
  if (state.frozenRows > 0) {
    items.push({
      label: `Unfreeze Body Rows (${state.frozenRows})`,
      action: () => updateTableFreezeState(table, { frozenRows: 0 }),
    });
  }

  items.push({ divider: true });

  if (state.frozenCols !== colNum) {
    items.push({
      label: `Freeze up to ${colLabel}`,
      action: () => updateTableFreezeState(table, { frozenCols: colNum }),
    });
  }
  if (state.frozenCols > 0) {
    items.push({
      label: `Unfreeze Columns (${state.frozenCols})`,
      action: () => updateTableFreezeState(table, { frozenCols: 0 }),
    });
  }

  items.push({ divider: true });
  items.push({
    label: "Unfreeze All",
    danger: true,
    disabled: !state.freezeHeader && state.frozenRows === 0 && state.frozenCols === 0,
    action: () => updateTableFreezeState(table, { freezeHeader: false, frozenRows: 0, frozenCols: 0 }),
  });

  items.forEach((item) => {
    if (item.divider) {
      const div = document.createElement("div");
      div.className = "utf-context-divider";
      menu.appendChild(div);
      return;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `utf-context-item${item.danger ? " utf-context-danger" : ""}`;
    btn.textContent = item.label;
    if (item.disabled) btn.disabled = true;
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      item.action();
      closeOverlays();
    });
    menu.appendChild(btn);
  });

  document.body.appendChild(menu);
  activeContextMenu = menu;

  const menuRect = menu.getBoundingClientRect();
  let top = e.clientY;
  let left = e.clientX;
  if (top + menuRect.height > window.innerHeight - 8) {
    top = Math.max(8, window.innerHeight - menuRect.height - 8);
  }
  if (left + menuRect.width > window.innerWidth - 8) {
    left = Math.max(8, window.innerWidth - menuRect.width - 8);
  }
  menu.style.top = `${top}px`;
  menu.style.left = `${left}px`;
}

/**
 * Injects the compact Freeze toolbar above the table's scroll container if appropriate.
 * @param {HTMLTableElement} table
 */
function ensureToolbar(table) {
  const container =
    table.closest(".overflow-x-auto, .table-container, .table-responsive") || table.parentElement;
  if (!container || !container.parentElement) return;

  // Check if a ViewToggle exists in the same card / above this table container
  const cardScope = container.closest(".card") || container.parentElement;
  const rawViewToggle = cardScope
    ? cardScope.querySelector('[data-view-toggle="true"]')
    : null;
  const viewToggle =
    rawViewToggle && !rawViewToggle.closest(".utf-toolbar")
      ? rawViewToggle
      : null;
  const viewToggleParent = viewToggle ? viewToggle.parentElement : null;

  // Align standalone Search bar + ViewToggle wrapper onto the same row via CSS Grid
  if (viewToggleParent && viewToggleParent.parentElement) {
    const prevSibling = viewToggleParent.previousElementSibling;
    const isStandaloneToggleRow =
      !viewToggleParent.querySelector("input, select, table") &&
      prevSibling &&
      prevSibling.querySelector("input, select") &&
      !prevSibling.querySelector("table");

    if (isStandaloneToggleRow) {
      viewToggleParent.parentElement.classList.add("omni-has-unified-toolbar");
      prevSibling.classList.add("omni-toolbar-search");
      viewToggleParent.classList.add("omni-toolbar-controls");
    } else if (viewToggleParent.classList.contains("flex")) {
      viewToggleParent.classList.add("omni-toolbar-inline-host");
    }
  }

  const syncToolbarVisibility = (tb) => {
    if (!tb) return;
    const isGrid = table.classList.contains("table-grid-mode");
    const hasDockedToggle = Boolean(
      tb.querySelector('[data-view-toggle="true"]'),
    );
    const triggerBtn = tb.querySelector(".utf-trigger-btn");
    if (hasDockedToggle) {
      tb.style.display = "";
      if (triggerBtn) triggerBtn.style.display = isGrid ? "none" : "";
    } else {
      tb.style.display = isGrid ? "none" : "";
      if (triggerBtn) triggerBtn.style.display = "";
    }
  };

  // If toolbar already exists for this table, ensure it is placed inline next to ViewToggle
  if (tableToolbars.has(table)) {
    const existingTb = tableToolbars.get(table);
    if (existingTb) {
      if (viewToggleParent && existingTb.parentElement !== viewToggleParent && !existingTb.contains(viewToggle)) {
        existingTb.classList.add("utf-toolbar-inline");
        viewToggleParent.appendChild(existingTb);
      }
      syncToolbarVisibility(existingTb);
    }
    return;
  }

  // Avoid breaking horizontal flex-row layouts
  const parentStyle = window.getComputedStyle(container.parentElement);
  if (
    !viewToggleParent &&
    (parentStyle.display === "flex" || parentStyle.display === "inline-flex") &&
    parentStyle.flexDirection.startsWith("row")
  ) {
    return;
  }

  // Avoid duplicate toolbars if already attached inline or right before container
  const existingInline = viewToggleParent
    ? viewToggleParent.querySelector(":scope > .utf-toolbar")
    : null;
  if (existingInline) {
    existingInline.style.display = table.classList.contains("table-grid-mode")
      ? "none"
      : "";
    tableToolbars.set(table, existingInline);
    updateToolbarBadge(table, loadState(table));
    return;
  }

  const prev = container.previousElementSibling;
  if (prev && prev.classList.contains("utf-toolbar")) {
    if (viewToggleParent) {
      prev.classList.add("utf-toolbar-inline");
      viewToggleParent.appendChild(prev);
    }
    prev.style.display = table.classList.contains("table-grid-mode")
      ? "none"
      : "";
    tableToolbars.set(table, prev);
    updateToolbarBadge(table, loadState(table));
    return;
  }

  const toolbar = document.createElement("div");
  toolbar.className = viewToggleParent
    ? "utf-toolbar utf-toolbar-inline"
    : "utf-toolbar";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "utf-trigger-btn";
  btn.setAttribute("aria-haspopup", "true");
  btn.setAttribute("title", "Freeze or unfreeze rows and columns (or right-click any cell)");
  btn.innerHTML = `
    <svg class="utf-pin-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <line x1="12" y1="17" x2="12" y2="22"></line>
      <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"></path>
    </svg>
    <span class="utf-trigger-label">Freeze: Header</span>
    <span class="utf-caret" aria-hidden="true">▾</span>
  `;

  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openFreezePopover(table, btn);
  });

  if (!viewToggleParent) {
    const slot = document.createElement("span");
    slot.className = "utf-view-toggle-slot";
    slot.setAttribute("data-utf-view-toggle-slot", "true");
    toolbar.appendChild(slot);
  }

  toolbar.appendChild(btn);
  syncToolbarVisibility(toolbar);

  if (viewToggleParent) {
    viewToggleParent.appendChild(toolbar);
  } else {
    container.parentElement.insertBefore(toolbar, container);
  }
  tableToolbars.set(table, toolbar);
  updateToolbarBadge(table, loadState(table));
  if (!viewToggleParent) {
    document.dispatchEvent(new CustomEvent("omnisuite:utf-toolbar-ready"));
  }
}

/**
 * Scans the DOM and attaches freeze controls & sticky offsets to all eligible tables.
 * @param {Document|HTMLElement} root
 */
export function scanAndEnhanceFreezeTables(root = document) {
  try {
    const tables = root.querySelectorAll("table");
    tables.forEach((table) => {
      if (shouldSkipTable(table)) return;

      table.setAttribute("data-utf-enabled", "true");
      ensureToolbar(table);
      applyTableFreeze(table);

      if (!tableResizeObservers.has(table) && typeof ResizeObserver !== "undefined") {
        let rafId = null;
        const ro = new ResizeObserver(() => {
          if (rafId) cancelAnimationFrame(rafId);
          rafId = requestAnimationFrame(() => applyTableFreeze(table));
        });
        ro.observe(table);
        tableResizeObservers.set(table, ro);
      }
    });
  } catch (err) {
    console.debug("[UniversalTableFreeze] Scan skipped:", err);
  }
}

/**
 * Initializes the universal table freeze/unfreeze system across the application.
 */
export function initUniversalTableFreeze() {
  if (typeof window === "undefined" || isInitialized) return;
  isInitialized = true;

  // Right-click context menu on table cells
  document.addEventListener("contextmenu", (e) => {
    const cell = e.target.closest("th, td");
    if (!cell) return;
    const table = cell.closest('table[data-utf-enabled="true"]');
    if (!table) return;
    openCellContextMenu(e, cell, table);
  });

  // Close popover/context menu on outside click or Escape
  document.addEventListener("click", (e) => {
    if (
      activePopover &&
      !activePopover.contains(e.target) &&
      !e.target.closest(".utf-trigger-btn")
    ) {
      closeOverlays();
    }
    if (activeContextMenu && !activeContextMenu.contains(e.target)) {
      closeOverlays();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeOverlays();
  });

  // Re-apply when universalTableSorter finishes sorting a table
  document.addEventListener("omnisuite:table-sorted", (e) => {
    const table = e.detail?.table;
    if (table && table.getAttribute("data-utf-enabled") === "true") {
      applyTableFreeze(table);
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => scanAndEnhanceFreezeTables());
  } else {
    scanAndEnhanceFreezeTables();
  }

  let debounceTimeout = null;
  const observer = new MutationObserver(() => {
    if (debounceTimeout) clearTimeout(debounceTimeout);
    debounceTimeout = setTimeout(() => {
      scanAndEnhanceFreezeTables();
    }, 250);
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
}
