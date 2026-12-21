import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Receipt } from "lucide-react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";

const serviceCategories = [
  { value: "SANITATION", label: "Sanitation" },
  { value: "WASTE", label: "Waste collection" },
  { value: "WATER", label: "Water" },
  { value: "ELECTRICITY", label: "Electricity" },
  { value: "SECURITY", label: "Security" },
  { value: "CLEANING", label: "Cleaning" },
  { value: "OTHER", label: "Other service" },
];

const today = new Date().toISOString().slice(0, 10);
const dueDateDefault = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

export default function TenantServiceBillForm() {
  const navigate = useNavigate();
  const [tenants, setTenants] = useState([]);
  const [loadingTenants, setLoadingTenants] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tenantError, setTenantError] = useState("");
  const [form, setForm] = useState({
    tenant_id: "",
    service_category: "SANITATION",
    description: "",
    amount: "",
    bill_date: today,
    due_date: dueDateDefault,
    billing_period: today.slice(0, 7),
    notes: "",
  });

  useEffect(() => {
    let active = true;
    api.get("/property-management/space/tenants")
      .then((res) => {
        if (active) setTenants(Array.isArray(res.data?.data) ? res.data.data : []);
      })
      .catch((err) => {
        if (active) {
          setTenantError(err?.response?.data?.message || "Tenant records could not be loaded.");
        }
      })
      .finally(() => {
        if (active) setLoadingTenants(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const billableTenants = useMemo(
    () => tenants.filter((tenant) =>
      tenant.client_id &&
      ["ACTIVE_OCCUPIED", "RENEWAL_PENDING"].includes(String(tenant.occupancy_status || "").toUpperCase())
    ),
    [tenants],
  );

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setTenantError("");
    try {
      const res = await api.post("/property-management/pm/tenant-service-bills", {
        ...form,
        tenant_id: Number(form.tenant_id),
        amount: Number(form.amount),
      });
      toast.success(`Service bill ${res.data?.bill_no || ""} created for the tenant portal.`);
      navigate("/property-management/collections");
    } catch (err) {
      const message = err?.response?.data?.message || "The tenant service bill could not be created.";
      setTenantError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Link
            to="/property-management/collections"
            className="btn btn-secondary btn-sm mt-1 gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            Collections
          </Link>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
              <Receipt className="h-6 w-6 text-brand" />
              New Tenant Service Bill
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              Issue a sanitation, waste, utility, or other service charge. The bill will appear in the tenant portal for online payment.
            </p>
          </div>
        </div>
      </header>

      {tenantError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
          {tenantError}
        </div>
      )}

      {!loadingTenants && billableTenants.length === 0 && !tenantError && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          No active tenant accounts are ready for portal billing. Link an active tenant record to a customer account, then try again.
        </div>
      )}

      <form onSubmit={handleSubmit} className="card max-w-4xl p-5 sm:p-7">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="service-bill-tenant" className="label">Tenant *</label>
            <select
              id="service-bill-tenant"
              className="input"
              value={form.tenant_id}
              onChange={(event) => update("tenant_id", event.target.value)}
              required
              disabled={loadingTenants || billableTenants.length === 0 || saving}
            >
              <option value="">
                {loadingTenants ? "Loading tenants…" : "Select an active tenant"}
              </option>
              {billableTenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>
                  {tenant.tenant_name} — {tenant.property_name || "Property"}{tenant.space_id ? ` · Unit ${tenant.space_id}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="service-bill-category" className="label">Service *</label>
            <select
              id="service-bill-category"
              className="input"
              value={form.service_category}
              onChange={(event) => update("service_category", event.target.value)}
              required
              disabled={saving}
            >
              {serviceCategories.map((category) => (
                <option key={category.value} value={category.value}>{category.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="service-bill-amount" className="label">Amount (GHS) *</label>
            <input
              id="service-bill-amount"
              type="number"
              className="input text-right tabular-nums"
              min="0.01"
              step="0.01"
              value={form.amount}
              onChange={(event) => update("amount", event.target.value)}
              placeholder="0.00"
              required
              disabled={saving}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="service-bill-description" className="label">Service description *</label>
            <input
              id="service-bill-description"
              type="text"
              className="input"
              maxLength={255}
              value={form.description}
              onChange={(event) => update("description", event.target.value)}
              placeholder="For example, monthly waste collection"
              required
              disabled={saving}
            />
          </div>

          <div>
            <label htmlFor="service-bill-date" className="label">Bill date *</label>
            <input
              id="service-bill-date"
              type="date"
              className="input"
              value={form.bill_date}
              onChange={(event) => update("bill_date", event.target.value)}
              required
              disabled={saving}
            />
          </div>

          <div>
            <label htmlFor="service-bill-due-date" className="label">Due date</label>
            <input
              id="service-bill-due-date"
              type="date"
              className="input"
              value={form.due_date}
              onChange={(event) => update("due_date", event.target.value)}
              disabled={saving}
            />
          </div>

          <div>
            <label htmlFor="service-bill-period" className="label">Billing period</label>
            <input
              id="service-bill-period"
              type="month"
              className="input"
              value={form.billing_period}
              onChange={(event) => update("billing_period", event.target.value)}
              disabled={saving}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="service-bill-notes" className="label">Additional notes</label>
            <textarea
              id="service-bill-notes"
              className="input min-h-24"
              value={form.notes}
              onChange={(event) => update("notes", event.target.value)}
              placeholder="Optional details the tenant should see"
              disabled={saving}
            />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
          <Link to="/property-management/collections" className="btn btn-secondary">
            Cancel
          </Link>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || loadingTenants || billableTenants.length === 0}
          >
            {saving ? "Creating bill…" : "Create service bill"}
          </button>
        </div>
      </form>
    </div>
  );
}
