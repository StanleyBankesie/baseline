import React, { useEffect, useState } from "react";
import { Plus, Save, Sliders, X } from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import { DEFAULT_POLICY_TYPES, normalizePolicyTypes } from "../policyTypes.js";
import { DEFAULT_DOCUMENT_CATEGORIES, normalizeDocumentCategories } from "../documentCategories.js";

export default function PmSettingsPanel({ section = "rules" }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    lease_prefix: "LSE-",
    default_billing_frequency: "MONTHLY",
    default_escalation_pct: "5",
    late_fee_pct: "2",
    late_fee_grace_days: "5",
    default_deposit_months: "2",
    default_management_fee_pct: "10",
    auto_generate_rent_invoices: true,
    enable_owner_portal: true,
    enable_tenant_portal: true,
    notify_lease_expiry_days: "30",
    insurance_companies: [],
    insurance_policy_types: DEFAULT_POLICY_TYPES,
    document_categories: DEFAULT_DOCUMENT_CATEGORIES,
  });
  const [newInsurer, setNewInsurer] = useState("");
  const [newPolicyType, setNewPolicyType] = useState("");
  const [newDocumentCategory, setNewDocumentCategory] = useState("");
  const [newDocumentCategoryType, setNewDocumentCategoryType] = useState("DOCUMENT");

  useEffect(() => {
    api
      .get("/property-management/pm/settings")
      .then((res) => {
        const settings = res.data?.data;
        if (settings && Object.keys(settings).length > 0) {
          setForm((prev) => ({
            ...prev,
            ...settings,
            insurance_companies: Array.isArray(settings.insurance_companies)
              ? settings.insurance_companies.filter((name) => typeof name === "string" && name.trim())
              : prev.insurance_companies,
            insurance_policy_types: normalizePolicyTypes(settings.insurance_policy_types),
            document_categories: normalizeDocumentCategories(settings.document_categories),
          }));
        }
      })
      .catch(() => toast.error("Failed to load Property Setup configuration"))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post("/property-management/pm/settings", form);
      toast.success("Property Management rules & settings saved");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save PMS settings");
    } finally {
      setSaving(false);
    }
  };

  const addInsurer = () => {
    const insurer = newInsurer.trim();
    if (!insurer) return;
    if (form.insurance_companies.some((name) => name.toLowerCase() === insurer.toLowerCase())) {
      toast.warn("This insurance company is already configured");
      return;
    }
    setForm((current) => ({
      ...current,
      insurance_companies: [...current.insurance_companies, insurer],
    }));
    setNewInsurer("");
  };

  const addPolicyType = () => {
    const label = newPolicyType.trim();
    const value = label.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
    if (!value) {
      toast.warn("Enter a policy type using letters or numbers");
      return;
    }
    if (form.insurance_policy_types.some((type) => type.value.toLowerCase() === value.toLowerCase())) {
      toast.warn("This policy type is already configured");
      return;
    }
    setForm((current) => ({
      ...current,
      insurance_policy_types: [...current.insurance_policy_types, { value, label }],
    }));
    setNewPolicyType("");
  };

  const addDocumentCategory = () => {
    const label = newDocumentCategory.trim();
    const value = label.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
    if (!value) {
      toast.warn("Enter a category using letters or numbers");
      return;
    }
    if (form.document_categories.some((category) => category.value.toLowerCase() === value.toLowerCase())) {
      toast.warn("This document category is already configured");
      return;
    }
    setForm((current) => ({
      ...current,
      document_categories: [
        ...current.document_categories,
        { value, label, type: newDocumentCategoryType },
      ],
    }));
    setNewDocumentCategory("");
  };

  const sectionCopy = {
    rules: {
      title: "Property Management Rules, Billing & Portal Settings",
      description: "Configure lease numbering, billing frequencies, escalation, late payment charges, deposit rules, and portal access.",
    },
    "insurance-options": {
      title: "Insurance Options",
      description: "Maintain insurance companies and policy types used by property documents and policies.",
    },
  }[section] || {
    title: "Property Management Rules, Billing & Portal Settings",
    description: "Configure lease numbering, billing frequencies, escalation, late payment charges, deposit rules, and portal access.",
  };

  if (loading) {
    return <div className="p-6 text-sm text-slate-500">Loading PMS configuration...</div>;
  }

  return (
    <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-600">
            <Sliders size={18} />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {sectionCopy.title}
            </h3>
            <p className="text-xs text-slate-500">
              {sectionCopy.description}
            </p>
          </div>
        </div>
        <button type="submit" disabled={saving} className="btn btn-primary btn-sm gap-1.5">
          <Save size={14} /> {saving ? "Saving..." : "Save Configuration"}
        </button>
      </div>

      {section === "rules" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div>
              <label className="block text-xs font-semibold mb-1">Lease Numbering Prefix</label>
              <input
                className="input input-bordered input-sm w-full"
                value={form.lease_prefix}
                onChange={(e) => setForm((f) => ({ ...f, lease_prefix: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Default Billing Frequency</label>
              <select
                className="select select-bordered select-sm w-full"
                value={form.default_billing_frequency}
                onChange={(e) => setForm((f) => ({ ...f, default_billing_frequency: e.target.value }))}
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="QUARTERLY">Quarterly</option>
                <option value="HALF_ANNUALLY">Half-Yearly</option>
                <option value="ANNUALLY">Annually</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Default Annual Escalation %</label>
              <input
                type="number"
                step="0.1"
                className="input input-bordered input-sm w-full"
                value={form.default_escalation_pct}
                onChange={(e) => setForm((f) => ({ ...f, default_escalation_pct: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Late Payment Fee %</label>
              <input
                type="number"
                step="0.1"
                className="input input-bordered input-sm w-full"
                value={form.late_fee_pct}
                onChange={(e) => setForm((f) => ({ ...f, late_fee_pct: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Late Fee Grace Period (Days)</label>
              <input
                type="number"
                className="input input-bordered input-sm w-full"
                value={form.late_fee_grace_days}
                onChange={(e) => setForm((f) => ({ ...f, late_fee_grace_days: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Security Deposit Rule (Months of Rent)</label>
              <input
                type="number"
                className="input input-bordered input-sm w-full"
                value={form.default_deposit_months}
                onChange={(e) => setForm((f) => ({ ...f, default_deposit_months: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Default Owner Management Fee %</label>
              <input
                type="number"
                step="0.1"
                className="input input-bordered input-sm w-full"
                value={form.default_management_fee_pct}
                onChange={(e) => setForm((f) => ({ ...f, default_management_fee_pct: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Lease Expiry Alert Lead (Days)</label>
              <input
                type="number"
                className="input input-bordered input-sm w-full"
                value={form.notify_lease_expiry_days}
                onChange={(e) => setForm((f) => ({ ...f, notify_lease_expiry_days: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="checkbox checkbox-xs"
                checked={Boolean(form.auto_generate_rent_invoices)}
                onChange={(e) => setForm((f) => ({ ...f, auto_generate_rent_invoices: e.target.checked }))}
              />
              Auto-Generate Monthly Rent Invoices
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="checkbox checkbox-xs"
                checked={Boolean(form.enable_owner_portal)}
                onChange={(e) => setForm((f) => ({ ...f, enable_owner_portal: e.target.checked }))}
              />
              Enable Property Owner Portal Access
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="checkbox checkbox-xs"
                checked={Boolean(form.enable_tenant_portal)}
                onChange={(e) => setForm((f) => ({ ...f, enable_tenant_portal: e.target.checked }))}
              />
              Enable Tenant Self-Service Portal Access
            </label>
          </div>
        </div>
      )}

      {section === "insurance-options" && (
        <section className="space-y-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Insurance Companies</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Maintain insurer options for property documents and policies.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              className="input input-bordered input-sm flex-1"
              aria-label="Insurance company name"
              placeholder="Enter insurance company name"
              value={newInsurer}
              onChange={(e) => setNewInsurer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addInsurer();
                }
              }}
            />
            <button type="button" className="btn btn-secondary btn-sm gap-1" onClick={addInsurer}>
              <Plus size={14} /> Add Insurer
            </button>
          </div>
          {form.insurance_companies.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {form.insurance_companies.map((insurer) => (
                <li
                  key={insurer}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  {insurer}
                  <button
                    type="button"
                    aria-label={`Remove ${insurer}`}
                    className="text-slate-400 hover:text-rose-600"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        insurance_companies: current.insurance_companies.filter((name) => name !== insurer),
                      }))
                    }
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">No insurance companies configured yet.</p>
          )}
        </section>
      )}

      {section === "insurance-options" && (
        <section className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-5">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Document Categories</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure the categories available in the Property Document &amp; Insurance Register.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              className="input input-bordered input-sm flex-1"
              aria-label="Document category name"
              placeholder="Enter document category"
              maxLength={80}
              value={newDocumentCategory}
              onChange={(e) => setNewDocumentCategory(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addDocumentCategory();
                }
              }}
            />
            <select
              className="select select-bordered select-sm"
              aria-label="Document category section"
              value={newDocumentCategoryType}
              onChange={(e) => setNewDocumentCategoryType(e.target.value)}
            >
              <option value="DOCUMENT">Document</option>
              <option value="INSURANCE">Insurance</option>
            </select>
            <button type="button" className="btn btn-secondary btn-sm gap-1" onClick={addDocumentCategory}>
              <Plus size={14} /> Add Category
            </button>
          </div>
          {form.document_categories.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {form.document_categories.map((category) => (
                <li
                  key={category.value}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  {category.label}
                  <span className="text-slate-400">({category.type === "INSURANCE" ? "Insurance" : "Document"})</span>
                  <button
                    type="button"
                    aria-label={`Remove ${category.label}`}
                    className="text-slate-400 hover:text-rose-600"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        document_categories: current.document_categories.filter((item) => item.value !== category.value),
                      }))
                    }
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">No document categories configured yet.</p>
          )}
        </section>
      )}

      {section === "insurance-options" && (
        <section className="space-y-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Insurance Policy Types</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Maintain policy types available in the Document &amp; Insurance Registry.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              className="input input-bordered input-sm flex-1"
              aria-label="Insurance policy type"
              placeholder="Enter policy type"
              value={newPolicyType}
              onChange={(e) => setNewPolicyType(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addPolicyType();
                }
              }}
            />
            <button type="button" className="btn btn-secondary btn-sm gap-1" onClick={addPolicyType}>
              <Plus size={14} /> Add Policy Type
            </button>
          </div>
          {form.insurance_policy_types.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {form.insurance_policy_types.map((type) => (
                <li
                  key={type.value}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  {type.label}
                  <button
                    type="button"
                    aria-label={`Remove ${type.label}`}
                    className="text-slate-400 hover:text-rose-600"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        insurance_policy_types: current.insurance_policy_types.filter((item) => item.value !== type.value),
                      }))
                    }
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">No insurance policy types configured yet.</p>
          )}
        </section>
      )}
    </form>
  );
}
