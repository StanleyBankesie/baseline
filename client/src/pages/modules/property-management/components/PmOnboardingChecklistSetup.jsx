import React, { useCallback, useEffect, useState } from "react";
import { ClipboardList, Plus, Save, Trash2 } from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import {
  ONBOARDING_CHECKLIST_CATEGORIES,
  DEFAULT_ONBOARDING_CHECKLIST_CATEGORY,
  normalizeTemplateItem,
} from "../onboardingChecklistCategories.js";

const emptyItem = () => ({
  category: DEFAULT_ONBOARDING_CHECKLIST_CATEGORY,
  title: "",
  description: "",
  is_mandatory: true,
});

const emptyForm = () => ({ name: "", description: "", items: [emptyItem()] });

/**
 * Onboarding Checklist builder shown on the Property Setup page.
 * Checklists created here become selectable when creating a Property Onboarding record.
 */
export default function PmOnboardingChecklistSetup() {
  const [checklists, setChecklists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const loadChecklists = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/property-management/onboarding-checklists");
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      setChecklists(list);
      setSelectedId((prev) =>
        prev && list.some((c) => c.id === prev) ? prev : null
      );
      return list;
    } catch {
      toast.error("Failed to load onboarding checklists");
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChecklists();
  }, [loadChecklists]);

  const applyChecklistToForm = (cl) => {
    setSelectedId(cl.id);
    setForm({
      name: cl.name || "",
      description: cl.description || "",
      items: (cl.items || []).map((it, idx) => normalizeTemplateItem(it, idx)),
    });
  };

  const startNew = () => {
    setSelectedId(null);
    setForm(emptyForm());
  };

  const updateItem = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  };

  const addItem = () => {
    setForm((prev) => ({ ...prev, items: [...prev.items, emptyItem()] }));
  };

  const removeItem = (idx) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) {
      toast.warn("Enter a checklist name.");
      return;
    }
    const items = form.items
      .filter((it) => String(it.title || "").trim())
      .map((it, idx) => ({
        category: it.category || DEFAULT_ONBOARDING_CHECKLIST_CATEGORY,
        title: String(it.title).trim(),
        description: String(it.description || "").trim(),
        is_mandatory: it.is_mandatory ? 1 : 0,
        sort_order: idx,
      }));
    if (items.length === 0) {
      toast.warn("Add at least one checklist item.");
      return;
    }
    setSaving(true);
    try {
      const res = await api.post("/property-management/onboarding-checklists", {
        id: selectedId || undefined,
        name,
        description: form.description.trim(),
        items,
      });
      toast.success("Onboarding checklist saved");
      const saved = res.data?.data;
      await loadChecklists();
      if (saved?.id) {
        applyChecklistToForm(saved);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save checklist");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cl) => {
    if (!cl?.id) return;
    if (!window.confirm(`Delete checklist "${cl.name}"?`)) return;
    setDeletingId(cl.id);
    try {
      await api.delete(`/property-management/onboarding-checklists/${cl.id}`);
      toast.success("Checklist deleted");
      if (selectedId === cl.id) startNew();
      await loadChecklists();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete checklist");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 md:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardList size={18} className="text-emerald-600" />
            Onboarding Checklists
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create reusable onboarding checklists. They can be selected when creating a property onboarding record.
          </p>
        </div>
        <button type="button" onClick={startNew} className="btn btn-outline btn-sm gap-1.5">
          <Plus size={14} /> New Checklist
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Saved Checklists
          </div>
          {loading ? (
            <p className="text-xs text-slate-400 italic">Loading...</p>
          ) : checklists.length === 0 ? (
            <p className="text-xs text-slate-400 italic">
              No onboarding checklists yet. Create one on the right.
            </p>
          ) : (
            checklists.map((cl) => (
              <button
                key={cl.id}
                type="button"
                onClick={() => applyChecklistToForm(cl)}
                className={`w-full text-left p-3 rounded-xl border text-xs transition ${
                  selectedId === cl.id
                    ? "border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30"
                    : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                }`}
              >
                <div className="font-bold text-slate-800 dark:text-slate-100">{cl.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {(cl.items || []).length} item{(cl.items || []).length === 1 ? "" : "s"}
                  {cl.description ? ` · ${cl.description}` : ""}
                </div>
              </button>
            ))
          )}
        </div>

        <form
          onSubmit={handleSave}
          className="lg:col-span-2 space-y-3 border border-slate-200 dark:border-slate-800 rounded-xl p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {selectedId ? "Edit Checklist" : "New Checklist"}
            </div>
            {selectedId && (
              <button
                type="button"
                onClick={() => handleDelete(checklists.find((c) => c.id === selectedId))}
                disabled={deletingId === selectedId}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-500 hover:text-rose-600 disabled:opacity-60"
              >
                <Trash2 size={12} /> {deletingId === selectedId ? "Deleting..." : "Delete Checklist"}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Checklist Name *
              </label>
              <input
                type="text"
                className="input w-full text-xs"
                placeholder="e.g. Standard Property Onboarding Checklist"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Description
              </label>
              <input
                type="text"
                className="input w-full text-xs"
                placeholder="Optional short description"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Checklist Items *
              </span>
              <button type="button" onClick={addItem} className="btn btn-outline btn-xs gap-1">
                <Plus size={11} /> Add Item
              </button>
            </div>
            {form.items.map((item, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 items-start p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
              >
                <select
                  className="input col-span-12 sm:col-span-3 text-xs"
                  value={item.category}
                  onChange={(e) => updateItem(idx, { category: e.target.value })}
                >
                  {ONBOARDING_CHECKLIST_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  className="input col-span-12 sm:col-span-5 text-xs"
                  placeholder="Checklist item title *"
                  value={item.title}
                  onChange={(e) => updateItem(idx, { title: e.target.value })}
                />
                <input
                  type="text"
                  className="input col-span-12 sm:col-span-3 text-xs"
                  placeholder="Notes / description"
                  value={item.description}
                  onChange={(e) => updateItem(idx, { description: e.target.value })}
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
                    disabled={form.items.length === 1}
                    className="text-slate-400 hover:text-rose-500 disabled:opacity-30"
                    title="Remove item"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="btn btn-primary btn-sm gap-1.5">
              <Save size={14} />{" "}
              {saving ? "Saving..." : selectedId ? "Update Checklist" : "Save Checklist"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
