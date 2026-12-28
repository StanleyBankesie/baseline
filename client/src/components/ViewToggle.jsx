import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { List, LayoutGrid } from "lucide-react";

/**
 * ViewToggle component
 * Renders modern, responsive List / Grid view switcher buttons across all ERP list pages.
 * Automatically docks next to the table's "Freeze: Header" control when placed in a top header bar.
 *
 * @param {Object} props
 * @param {string} props.viewMode - Current view mode: 'table' (List) or 'grid' (Grid)
 * @param {Function} props.setViewMode - State setter function
 */
export default function ViewToggle({ viewMode, setViewMode }) {
  const anchorRef = useRef(null);
  const [portalTarget, setPortalTarget] = useState(null);

  useEffect(() => {
    const findSlot = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;

      const parent = anchor.parentElement;
      const inCard = Boolean(anchor.closest(".card"));
      const inCardHeader = Boolean(anchor.closest(".card-header"));
      const nextToHeaderActions = Boolean(
        parent &&
          parent.querySelector(
            'a[href], .btn-primary, .btn-secondary, .btn-success, button[data-action="create"]',
          ),
      );

      // Only relocate when rendered in a top header bar next to action buttons
      if (!inCard || inCardHeader || nextToHeaderActions) {
        const slot = document.querySelector('[data-utf-view-toggle-slot="true"]');
        if (slot && document.body.contains(slot)) {
          setPortalTarget((prev) => (prev === slot ? prev : slot));
          return;
        }
      }
      setPortalTarget((prev) => (prev && document.body.contains(prev) ? prev : null));
    };

    findSlot();
    const timer = setTimeout(findSlot, 120);
    document.addEventListener("omnisuite:utf-toolbar-ready", findSlot);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("omnisuite:utf-toolbar-ready", findSlot);
    };
  }, [viewMode]);

  const toggleUi = (
    <div
      data-view-toggle="true"
      className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800/90 rounded-xl border border-slate-200 dark:border-slate-700/70 shadow-sm shrink-0 transition-all"
    >
      <button
        type="button"
        onClick={() => setViewMode("table")}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
          viewMode === "table"
            ? "bg-white dark:bg-slate-900 text-brand dark:text-brand-400 shadow-sm ring-1 ring-slate-200/60 dark:ring-slate-700/60"
            : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        }`}
        title="List / Table View"
      >
        <List className="w-3.5 h-3.5" />
        <span>List</span>
      </button>

      <button
        type="button"
        onClick={() => setViewMode("grid")}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
          viewMode === "grid"
            ? "bg-white dark:bg-slate-900 text-brand dark:text-brand-400 shadow-sm ring-1 ring-slate-200/60 dark:ring-slate-700/60"
            : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        }`}
        title="Grid Card View"
      >
        <LayoutGrid className="w-3.5 h-3.5" />
        <span>Grid</span>
      </button>
    </div>
  );

  if (portalTarget && document.body.contains(portalTarget)) {
    return (
      <>
        <span ref={anchorRef} style={{ display: "none" }} aria-hidden="true" />
        {createPortal(toggleUi, portalTarget)}
      </>
    );
  }

  return (
    <>
      <span ref={anchorRef} style={{ display: "none" }} aria-hidden="true" />
      {toggleUi}
    </>
  );
}
