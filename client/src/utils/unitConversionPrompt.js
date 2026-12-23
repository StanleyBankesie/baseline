/**
 * @fileoverview Classic, compact SweetAlert2 unit-conversion prompt.
 * When a user selects an item that has active unit conversion(s) configured in
 * `inv_unit_conversions`, opens a clean SweetAlert2 dialog allowing the user
 * to enter quantity in the alternate/converted unit (e.g. CONTAINER, PACK, CARTON)
 * and instantly converts it into the item's base/original unit (e.g. PCS).
 */

import Swal from "sweetalert2";
import { api } from "api/client";

let cachedConversions = null;
let cachedAt = 0;
const CACHE_TTL_MS = 30000;

export function invalidateUnitConversionsCache() {
  cachedConversions = null;
  cachedAt = 0;
}

async function resolveConversions(provided) {
  if (Array.isArray(provided) && provided.length > 0) return provided;
  const now = Date.now();
  if (Array.isArray(cachedConversions) && now - cachedAt < CACHE_TTL_MS) {
    return cachedConversions;
  }
  try {
    const res = await api.get("/inventory/unit-conversions");
    const list = Array.isArray(res.data?.items) ? res.data.items : [];
    cachedConversions = list;
    cachedAt = now;
    return list;
  } catch {
    return Array.isArray(provided) ? provided : [];
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Checks if the selected item has active unit conversion(s). If so, displays a
 * small, classic SweetAlert2 prompt to enter qty in the alternate unit and
 * auto-converts it to the base/original unit.
 *
 * @param {Object} opts
 * @param {number|string} opts.itemId - Inventory item ID
 * @param {Object} [opts.item] - Optional item object (for label & default uom)
 * @param {string} [opts.itemLabel] - Optional display label
 * @param {string} [opts.defaultUom] - Optional default/base UOM (e.g. "PCS")
 * @param {Array} [opts.conversions] - Optional preloaded unit conversions list
 * @returns {Promise<null | { convertedQty: number, targetUom: string, inputQty: number, fromUom: string, factor: number }>}
 */
export async function promptUnitConversionIfApplicable({
  itemId,
  item = null,
  itemLabel = "",
  defaultUom = "",
  conversions = null,
} = {}) {
  const numericId = Number(itemId || item?.id || 0);
  if (!numericId) return null;

  const allConversions = await resolveConversions(conversions);
  const itemConvs = (allConversions || []).filter(
    (c) =>
      Number(c.item_id) === numericId &&
      Number(c.is_active ?? 1) === 1 &&
      Number(c.conversion_factor) > 0 &&
      String(c.from_uom || "").trim() &&
      String(c.to_uom || "").trim() &&
      String(c.from_uom).toUpperCase() !== String(c.to_uom).toUpperCase(),
  );

  if (itemConvs.length === 0) return null;

  const baseUom = String(defaultUom || item?.uom || itemConvs[0].to_uom || "PCS").trim();
  // Prefer conversions whose `to_uom` matches the item's base UOM
  const sortedConvs = [...itemConvs].sort((a, b) => {
    const aMatch = String(a.to_uom).toUpperCase() === baseUom.toUpperCase() ? 0 : 1;
    const bMatch = String(b.to_uom).toUpperCase() === baseUom.toUpperCase() ? 0 : 1;
    return aMatch - bMatch;
  });

  const displayTitle =
    itemLabel ||
    (item ? `${item.item_code ? `${item.item_code} - ` : ""}${item.item_name || ""}` : "Unit Conversion");

  const optionsHtml = sortedConvs
    .map(
      (c, i) =>
        `<option value="${i}">${escapeHtml(c.from_uom)} → ${escapeHtml(c.to_uom)} (1 ${escapeHtml(c.from_uom)} = ${Number(c.conversion_factor).toLocaleString()} ${escapeHtml(c.to_uom)})</option>`,
    )
    .join("");

  const first = sortedConvs[0];

  const html = `
    <div style="text-align:left; font-size:13px; color:#334155;">
      ${
        sortedConvs.length > 1
          ? `<div style="margin-bottom:10px;">
               <select id="swal-uc-select" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; background:#fff; color:#0f172a;">
                 ${optionsHtml}
               </select>
             </div>`
          : ""
      }
      <div>
        <input
          id="swal-uc-qty"
          type="number"
          step="any"
          min="0"
          placeholder="Enter quantity in ${escapeHtml(first.from_uom)}"
          style="width:100%; box-sizing:border-box; padding:10px 12px; border:1px solid #cbd5e1; border-radius:8px; font-size:14px; font-weight:500; color:#0f172a; outline:none;"
        />
      </div>
    </div>
  `;

  const result = await Swal.fire({
    title: `<span id="swal-uc-title" style="font-size:16px; font-weight:600; color:#0f172a;">Enter quantity in ${escapeHtml(first.from_uom)}</span>`,
    html,
    width: 380,
    padding: "1.25rem",
    showCancelButton: true,
    confirmButtonText: "Apply Quantity",
    cancelButtonText: `Keep ${baseUom}`,
    buttonsStyling: false,
    focusConfirm: false,
    didOpen: () => {
      const popup = Swal.getPopup();
      const selectEl = popup.querySelector("#swal-uc-select");
      const qtyEl = popup.querySelector("#swal-uc-qty");
      const titleEl = popup.querySelector("#swal-uc-title");
      const confirmBtn = Swal.getConfirmButton();
      const cancelBtn = Swal.getCancelButton();

      const btnStyle = [
        "background:#0E3646",
        "color:#ffffff",
        "border:1px solid #0E3646",
        "border-radius:9999px",
        "padding:8px 20px",
        "font-size:13px",
        "font-weight:600",
        "cursor:pointer",
        "margin:0 6px",
        "box-shadow:0 1px 2px rgba(0,0,0,0.12)",
        "transition:background-color 0.15s ease",
      ].join(";");

      if (confirmBtn) confirmBtn.setAttribute("style", btnStyle);
      if (cancelBtn) cancelBtn.setAttribute("style", btnStyle);

      const getActiveConv = () => {
        const idx = selectEl ? Number(selectEl.value || 0) : 0;
        return sortedConvs[idx] || sortedConvs[0];
      };

      const updateLabels = () => {
        const conv = getActiveConv();
        if (titleEl) {
          titleEl.textContent = `Enter quantity in ${conv.from_uom}`;
        }
        if (qtyEl) {
          qtyEl.placeholder = `Enter quantity in ${conv.from_uom}`;
        }
      };

      if (selectEl) selectEl.addEventListener("change", updateLabels);
      if (qtyEl) {
        qtyEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            Swal.clickConfirm();
          }
        });
        setTimeout(() => qtyEl.focus(), 40);
      }
      updateLabels();
    },
    preConfirm: () => {
      const popup = Swal.getPopup();
      const selectEl = popup.querySelector("#swal-uc-select");
      const qtyEl = popup.querySelector("#swal-uc-qty");
      const idx = selectEl ? Number(selectEl.value || 0) : 0;
      const conv = sortedConvs[idx] || sortedConvs[0];
      const inputQty = Number(qtyEl?.value);
      if (!Number.isFinite(inputQty) || inputQty <= 0) {
        Swal.showValidationMessage(`Please enter a valid quantity in ${conv.from_uom}`);
        return false;
      }
      const factor = Number(conv.conversion_factor);
      const convertedQty = Math.round(inputQty * factor * 10000) / 10000;
      return {
        convertedQty,
        targetUom: String(conv.to_uom),
        inputQty,
        fromUom: String(conv.from_uom),
        factor,
      };
    },
  });

  if (result.isConfirmed && result.value) {
    return result.value;
  }
  return null;
}
