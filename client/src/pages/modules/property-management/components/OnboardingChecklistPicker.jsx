import React from "react";
import { Link } from "react-router-dom";
import { ClipboardList, Plus, Trash2 } from "lucide-react";
import {
  ONBOARDING_CHECKLIST_CATEGORIES,
  DEFAULT_ONBOARDING_CHECKLIST_CATEGORY,
  normalizeTemplateItem,
} from "../onboardingChecklistCategories.js";

/**
 * Onboarding Checklist section for the "New Property Onboarding" modal.
 * Lets the user pick a reusable checklist created in Property Setup and
 * fine-tune (add / edit / remove) the items that will be attached to the onboarding.
 */
export default function OnboardingChecklistPicker({
  templates = [],
  templateId = "",
  items = [],
  onChange,
}) {
  const handleTemplateChange = (value) => {
    const template = templates.find((t) => String(t.id) === String(value));
    const nextItems = template
      ? (template.items || []).map((it, idx) => normalizeTemplateItem(it, idx))
      : [];
    onChange?.({ templateId: value, items: nextItems });
  };

  const updateItem = (idx, patch) => {
    onChange?.({
      templateId,
      items: (items || []).map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    });
  };

  const addItem = () => {
    onChange?.({
      templateId,
      items: [
        ...(items || []),
        {
          category: DEFAULT_ONBOARDING_CHECKLIST_CATEGORY,
          title: "",
          description: "",
          is_mandatory: true,
        },
      ],
    });
  };

  const removeItem = (idx) => {
    onChange?.({
      templateId,
      items: (items || []).filter((_, i) => i !== idx),
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
          <ClipboardList size={14} className="text-emerald-600" />
          Onboarding Checklist
        </span>
        <Link
          to="/property-management/setup"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
        >
          Manage checklists in Property Setup
        </Link>
      </div>

      <select
        value={templateId || ""}
        onChange={(e) => handleTemplateChange(e.target.value)}
        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs"
      >
        <option value="">
          {templates.length === 0
            ? "-- No checklists in Property Setup yet --"
            : "-- Select a checklist (optional) --"}
        </option>
        {templates.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name} ({(t.items || []).length} item{(t.items || []).length === 1 ? "" : "s"})
          </option>
        ))}
      </select>

      {templates.length === 0 && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Create reusable checklists on the Property Setup page and they will show up here.
          You can still add checklist items manually below.
        </p>
      )}

      {(items || []).length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Checklist Items ({(items || []).length})
            </span>
          </div>
          {(items || []).map((item, idx) => (
            <div
              key={idx}
              className="grid grid-cols-12 gap-2 items-start p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <select
                value={item.category || DEFAULT_ONBOARDING_CHECKLIST_CATEGORY}
                onChange={(e) => updateItem(idx, { category: e.target.value })}
                className="col-span-12 sm:col-span-3 bg-slate-50 dark:bg-slate-800 border rounded-lg p-1.5 text-xs"
              >
                {ONBOARDING_CHECKLIST_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={item.title || ""}
                onChange={(e) => updateItem(idx, { title: e.target.value })}
                placeholder="Checklist item title *"
                className="col-span-12 sm:col-span-5 bg-slate-50 dark:bg-slate-800 border rounded-lg p-1.5 text-xs"
              />
              <input
                type="text"
                value={item.description || ""}
                onChange={(e) => updateItem(idx, { description: e.target.value })}
                placeholder="Notes / description"
                className="col-span-12 sm:col-span-3 bg-slate-50 dark:bg-slate-800 border rounded-lg p-1.5 text-xs"
              />
              <div className="col-span-12 sm:col-span-1 flex items-center justify-end gap-2">
                <label
                  className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400"
                  title="Mandatory item"
                >
                  <input
                    type="checkbox"
                    className="checkbox checkbox-xs"
                    checked={Boolean(item.is_mandatory)}
                    onChange={(e) => updateItem(idx, { is_mandatory: e.target.checked })}
                  />
                  Req
                </label>
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  className="text-slate-400 hover:text-rose-500"
                  title="Remove item"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] italic text-slate-400 dark:text-slate-500">
          {(items || []).length === 0
            ? "No checklist selected — the default onboarding checklist will be used."
            : "Items above will be attached to this onboarding record."}
        </p>
        <button
          type="button"
          onClick={addItem}
          className="inline-flex items-center gap-1 shrink-0 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
        >
          <Plus size={12} /> Add Item
        </button>
      </div>
    </div>
  );
}
