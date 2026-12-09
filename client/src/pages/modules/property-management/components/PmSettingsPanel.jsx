import React, { useEffect, useState } from "react";
import { Save, Sliders } from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";

export default function PmSettingsPanel() {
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
  });

  useEffect(() => {
    api
      .get("/facilities/pm/settings")
      .then((res) => {
        if (res.data?.data && Object.keys(res.data.data).length > 0) {
          setForm((prev) => ({ ...prev, ...res.data.data }));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post("/facilities/pm/settings", form);
      toast.success("Property Management rules & settings saved");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save PMS settings");
    } finally {
      setSaving(false);
    }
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
              Property Management Rules, Billing &amp; Portal Settings
            </h3>
            <p className="text-xs text-slate-500">
              Configure lease numbering, billing frequencies, escalation, late payment charges, deposit rules, and portal access.
            </p>
          </div>
        </div>
        <button type="submit" disabled={saving} className="btn btn-primary btn-sm gap-1.5">
          <Save size={14} /> {saving ? "Saving..." : "Save Configuration"}
        </button>
      </div>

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
    </form>
  );
}
