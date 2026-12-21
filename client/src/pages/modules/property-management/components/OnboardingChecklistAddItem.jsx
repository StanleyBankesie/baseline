import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import {
  ONBOARDING_CHECKLIST_CATEGORIES,
  DEFAULT_ONBOARDING_CHECKLIST_CATEGORY,
} from "../onboardingChecklistCategories.js";

/**
 * Lets users add an extra checklist item to an existing onboarding record
 * (used inside the Onboarding Progress detail modal).
 */
export default function OnboardingChecklistAddItem({ onboardingId, onAdded }) {
  const [category, setCategory] = useState(DEFAULT_ONBOARDING_CHECKLIST_CATEGORY);
  const [title, setTitle] = useState("");
  const [isMandatory, setIsMandatory] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCategory(DEFAULT_ONBOARDING_CHECKLIST_CATEGORY);
    setTitle("");
    setIsMandatory(true);
  }, [onboardingId]);

  const handleAdd = async (e) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast.warn("Enter a checklist item title.");
      return;
    }
    setSaving(true);
    try {
      await api.post(`/property-management/onboarding/${onboardingId}/checklist`, {
        category,
        title: cleanTitle,
        is_mandatory: isMandatory ? 1 : 0,
        assigned_to: "",
      });
      toast.success("Checklist item added");
      setTitle("");
      if (typeof onAdded === "function") onAdded();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to add checklist item");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleAdd}
      className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2"
    >
      <span className="text-xs font-bold text-slate-400 uppercase block">
        Add Checklist Item
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="bg-slate-50 dark:bg-slate-800 border rounded-lg p-2 text-xs"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {ONBOARDING_CHECKLIST_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <input
          type="text"
          className="flex-1 min-w-[180px] bg-slate-50 dark:bg-slate-800 border rounded-lg p-2 text-xs"
          placeholder="Checklist item title (e.g. Verify fire extinguisher certificates)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <input
            type="checkbox"
            className="checkbox checkbox-xs"
            checked={isMandatory}
            onChange={(e) => setIsMandatory(e.target.checked)}
          />
          Mandatory
        </label>
        <button
          type="submit"
          disabled={saving}
          className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold disabled:opacity-60 inline-flex items-center gap-1"
        >
          <Plus size={12} /> {saving ? "Adding..." : "Add Item"}
        </button>
      </div>
    </form>
  );
}
