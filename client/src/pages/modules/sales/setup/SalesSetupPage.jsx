/**
 * @fileoverview Setup and configuration page for the Sales module.
 * Provides tabbed management for sales zones, return reasons, price types,
 * payment days (default due date), and salespersons.
 */

import React, { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, Pencil } from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import { Guard } from "../../../../hooks/usePermissions.jsx";

const TABS = [
  { key: "zones", label: "Zones" },
  { key: "customer-types", label: "Customer Types" },
  { key: "reasons", label: "Return Reasons" },
  { key: "price-types", label: "Price Types" },
  { key: "payment-days", label: "Payment Days" },
  { key: "salespersons", label: "Salespersons" },
];

export default function SalesSetupPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "zones";
  const [activeTab, setActiveTab] = useState(
    initialTab === "payment-dates" ? "payment-days" : initialTab,
  );
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({});
  const [isEditing, setIsEditing] = useState(false);

  const changeTab = (tab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const loadData = async () => {
    setLoading(true);
    try {
      if (activeTab === "payment-days") {
        const res = await api.get("/sales/setup", { __skipWarmCache: true });
        const days = res?.data?.default_payment_days;
        setForm({
          default_payment_days:
            days !== null && days !== undefined ? String(days) : "",
        });
        setItems([]);
        return;
      }

      let endpoint = "";
      if (activeTab === "salespersons") endpoint = "/sales/sales-persons";
      else if (activeTab === "zones") endpoint = "/sales/zones";
      else if (activeTab === "customer-types") endpoint = "/sales/customer-types";
      else if (activeTab === "reasons") endpoint = "/sales/return-reasons";
      else if (activeTab === "price-types") endpoint = "/sales/price-types";

      if (endpoint) {
        const res = await api.get(endpoint, { __skipWarmCache: true });
        const dataItems = res?.data?.items;
        setItems(Array.isArray(dataItems) ? dataItems : []);
      } else {
        setItems([]);
      }
    } catch (err) {
      console.error("Sales setup load error:", err);
      toast.error("Failed to load data");
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setForm({});
    setIsEditing(false);
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (activeTab === "payment-days") {
        await api.put("/sales/setup", {
          default_payment_days:
            form.default_payment_days === "" ||
            form.default_payment_days === undefined
              ? null
              : Number(form.default_payment_days),
        });
        toast.success("Default payment days updated successfully");
        await loadData();
        return;
      }

      let endpoint = "";
      let payload = {};
      if (activeTab === "salespersons") {
        endpoint = "/sales/sales-persons";
        payload = { salespersons: [form] };
      } else if (activeTab === "zones") {
        endpoint = "/sales/zones";
        payload = { zones: [form] };
      } else if (activeTab === "customer-types") {
        endpoint = "/sales/customer-types";
        payload = { customerTypes: [form] };
      } else if (activeTab === "reasons") {
        endpoint = "/sales/return-reasons";
        payload = { reasons: [form] };
      } else if (activeTab === "price-types") {
        endpoint = "/sales/price-types";
        payload = { priceTypes: [form] };
      }

      await api.post(endpoint, payload);
      toast.success(isEditing ? "Updated successfully" : "Saved successfully");
      setForm({});
      setIsEditing(false);
      await loadData();
    } catch (err) {
      console.error("Sales setup save error:", err);
      toast.error(err?.response?.data?.message || "Failed to save");
    }
  };

  const handleEdit = (item) => {
    setForm({ ...item });
    setIsEditing(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleActive = async (item) => {
    const nextActive = item.is_active ? 0 : 1;
    const actionLabel = nextActive ? "enable" : "disable";
    if (!window.confirm(`Are you sure you want to ${actionLabel} this item?`))
      return;
    try {
      const updated = { ...item, is_active: nextActive };
      let endpoint = "";
      let payload = {};
      if (activeTab === "salespersons") {
        endpoint = "/sales/sales-persons";
        payload = { salespersons: [updated] };
      } else if (activeTab === "zones") {
        endpoint = "/sales/zones";
        payload = { zones: [updated] };
      } else if (activeTab === "customer-types") {
        endpoint = "/sales/customer-types";
        payload = { customerTypes: [updated] };
      } else if (activeTab === "reasons") {
        endpoint = "/sales/return-reasons";
        payload = { reasons: [updated] };
      } else if (activeTab === "price-types") {
        endpoint = "/sales/price-types";
        payload = { priceTypes: [updated] };
      }

      if (endpoint) {
        await api.post(endpoint, payload);
        toast.success(
          nextActive ? "Enabled successfully" : "Disabled successfully",
        );
        await loadData();
      }
    } catch (err) {
      console.error("Sales setup toggle error:", err);
      toast.error(`Failed to ${actionLabel} item`);
    }
  };

  const activeTabLabel =
    TABS.find((t) => t.key === activeTab)?.label || activeTab;

  return (
    <Guard moduleKey="sales">
      <div className="space-y-4 w-full">
        {/* Canonical Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => window.history.back()}
              className="btn btn-secondary inline-flex items-center gap-1.5"
            >
              <ArrowLeft size={16} /> Back
            </button>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                Sales Setup &amp; Parameters
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Configure sales zones, customer types, return reasons, price types, default payment days, and salespersons
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => changeTab(tab.key)}
              className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.key
                  ? "border-b-2 border-[#0E3646] text-[#0E3646] dark:border-sky-400 dark:text-sky-400 font-semibold"
                  : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Form Section */}
          <div className="lg:col-span-1">
            <div className="card">
              <div className="card-header">
                <h3 className="font-semibold text-slate-800 dark:text-slate-100">
                  {activeTab === "payment-days"
                    ? "Payment Days Configuration"
                    : `${isEditing ? "Edit" : "Add New"} ${activeTabLabel}`}
                </h3>
              </div>
              <form onSubmit={handleSubmit} className="card-body space-y-4">
                {activeTab === "payment-days" && (
                  <div>
                    <label className="label">Default Due Date (Days)</label>
                    <input
                      type="number"
                      min="0"
                      className="input w-full"
                      placeholder="e.g. 30"
                      value={form.default_payment_days ?? ""}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          default_payment_days: e.target.value,
                        }))
                      }
                    />
                    <p className="text-xs text-slate-500 mt-1.5">
                      Number of days added to Order Date or Invoice Date to auto-populate the Payment Date in Sales Orders and Invoices.
                    </p>
                  </div>
                )}

                {activeTab === "salespersons" && (
                  <>
                    <div>
                      <label className="label">Name *</label>
                      <input
                        type="text"
                        className="input w-full"
                        required
                        value={form.name || ""}
                        onChange={(e) =>
                          setForm({ ...form, name: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className="label">Email</label>
                      <input
                        type="email"
                        className="input w-full"
                        value={form.email || ""}
                        onChange={(e) =>
                          setForm({ ...form, email: e.target.value })
                        }
                      />
                    </div>
                  </>
                )}

                {activeTab === "zones" && (
                  <>
                    <div>
                      <label className="label">Zone Name *</label>
                      <input
                        className="input w-full"
                        placeholder="e.g. NORTH"
                        value={form.zone_name || ""}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            zone_name: e.target.value
                              .toUpperCase()
                              .replace(/\s+/g, "_"),
                          })
                        }
                        required
                      />
                    </div>
                    <div>
                      <label className="label">Description</label>
                      <input
                        className="input w-full"
                        placeholder="e.g. Northern Region"
                        value={form.description || ""}
                        onChange={(e) =>
                          setForm({ ...form, description: e.target.value })
                        }
                      />
                    </div>
                  </>
                )}

                {activeTab === "reasons" && (
                  <>
                    <div>
                      <label className="label">Reason Code *</label>
                      <input
                        className="input w-full"
                        placeholder="e.g. DAMAGED"
                        value={form.reason_code || ""}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            reason_code: e.target.value
                              .toUpperCase()
                              .replace(/\s+/g, "_"),
                          })
                        }
                        required
                      />
                    </div>
                    <div>
                      <label className="label">
                        Reason Name / Description *
                      </label>
                      <input
                        className="input w-full"
                        placeholder="e.g. Item Damaged in Transit"
                        value={form.reason_name || ""}
                        onChange={(e) =>
                          setForm({ ...form, reason_name: e.target.value })
                        }
                        required
                      />
                    </div>
                  </>
                )}

                {activeTab === "customer-types" && (
                  <>
                    <div>
                      <label className="label">Customer Type Name *</label>
                      <input
                        className="input w-full"
                        placeholder="e.g. Corporate"
                        value={form.name || ""}
                        onChange={(e) =>
                          setForm({ ...form, name: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div>
                      <label className="label">Description</label>
                      <input
                        className="input w-full"
                        placeholder="e.g. Corporate / Enterprise accounts"
                        value={form.description || ""}
                        onChange={(e) =>
                          setForm({ ...form, description: e.target.value })
                        }
                      />
                    </div>
                  </>
                )}

                {activeTab === "price-types" && (
                  <>
                    <div>
                      <label className="label">Price Type Name *</label>
                      <input
                        className="input w-full"
                        placeholder="e.g. Wholesale"
                        value={form.name || ""}
                        onChange={(e) =>
                          setForm({ ...form, name: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div>
                      <label className="label">Description</label>
                      <input
                        className="input w-full"
                        placeholder="e.g. Wholesale Customer Pricing"
                        value={form.description || ""}
                        onChange={(e) =>
                          setForm({ ...form, description: e.target.value })
                        }
                      />
                    </div>
                  </>
                )}

                {activeTab !== "payment-days" && (
                  <div>
                    <label className="label">Status</label>
                    <select
                      className="select w-full"
                      value={
                        form.is_active !== undefined
                          ? form.is_active
                            ? "1"
                            : "0"
                          : "1"
                      }
                      onChange={(e) =>
                        setForm({
                          ...form,
                          is_active: e.target.value === "1" ? 1 : 0,
                        })
                      }
                    >
                      <option value="1">Active</option>
                      <option value="0">Inactive</option>
                    </select>
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <button type="submit" className="btn btn-primary flex-1">
                    {isEditing && activeTab !== "payment-days"
                      ? "Update"
                      : "Save"}
                  </button>
                  {isEditing && activeTab !== "payment-days" && (
                    <button
                      type="button"
                      onClick={() => {
                        setForm({});
                        setIsEditing(false);
                      }}
                      className="btn btn-secondary"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>

          {/* List / Info Section */}
          <div className="lg:col-span-2">
            {activeTab === "payment-days" ? (
              <div className="card">
                <div className="card-body space-y-3">
                  <h3 className="font-semibold text-slate-800 dark:text-slate-100">
                    Default Due Date (Days) Help
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Mirrors Purchase Setup&rsquo;s{" "}
                    <strong>Default Due Date (Days)</strong> setting. When
                    creating a <strong>Credit</strong> Sales Order or Invoice,
                    this number of days is automatically added to the Order Date
                    or Invoice Date to populate the Payment Date field in date
                    format (<code>YYYY-MM-DD</code>).
                  </p>
                  <div className="text-sm text-slate-700 dark:text-slate-200 pt-1">
                    Current Default:{" "}
                    <strong className="font-mono">
                      {form.default_payment_days !== "" &&
                      form.default_payment_days !== undefined
                        ? `${form.default_payment_days} days`
                        : "Not set"}
                    </strong>
                  </div>
                </div>
              </div>
            ) : (
              <div className="card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="table table-zebra w-full">
                    <thead>
                      <tr>
                        {activeTab === "zones" && (
                          <>
                            <th>Zone Name</th>
                            <th>Description</th>
                          </>
                        )}
                        {activeTab === "reasons" && (
                          <>
                            <th>Reason Code</th>
                            <th>Description</th>
                          </>
                        )}
                        {activeTab === "salespersons" && (
                          <>
                            <th>Name</th>
                            <th>Email</th>
                          </>
                        )}
                        {activeTab === "customer-types" && (
                          <>
                            <th>Customer Type Name</th>
                            <th>Description</th>
                          </>
                        )}
                        {activeTab === "price-types" && (
                          <>
                            <th>Price Type Name</th>
                            <th>Description</th>
                          </>
                        )}
                        <th className="text-center">Status</th>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="text-center py-8 text-slate-500"
                          >
                            Loading...
                          </td>
                        </tr>
                      ) : items.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="text-center py-8 text-slate-500"
                          >
                            No items found.
                          </td>
                        </tr>
                      ) : (
                        items.map((item) => (
                          <tr
                            key={item.id}
                            className={
                              isEditing && form.id === item.id
                                ? "bg-sky-50/70 dark:bg-sky-900/20"
                                : ""
                            }
                          >
                            {activeTab === "zones" && (
                              <>
                                <td className="font-medium">
                                  {item.zone_name}
                                </td>
                                <td className="text-slate-500">
                                  {item.description}
                                </td>
                              </>
                            )}
                            {activeTab === "reasons" && (
                              <>
                                <td className="font-medium font-mono">
                                  {item.reason_code}
                                </td>
                                <td className="text-slate-500">
                                  {item.reason_name}
                                </td>
                              </>
                            )}
                            {activeTab === "salespersons" && (
                              <>
                                <td className="font-medium">{item.name}</td>
                                <td className="text-slate-500">{item.email}</td>
                              </>
                            )}
                            {activeTab === "customer-types" && (
                              <>
                                <td className="font-medium">{item.name}</td>
                                <td className="text-slate-500">
                                  {item.description}
                                </td>
                              </>
                            )}
                            {activeTab === "price-types" && (
                              <>
                                <td className="font-medium">{item.name}</td>
                                <td className="text-slate-500">
                                  {item.description}
                                </td>
                              </>
                            )}
                            <td className="text-center">
                              <span
                                className={`badge badge-sm ${
                                  item.is_active
                                    ? "badge-success"
                                    : "badge-secondary"
                                }`}
                              >
                                {item.is_active ? "Active" : "Inactive"}
                              </span>
                            </td>
                            <td className="text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleEdit(item)}
                                className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-xs font-medium text-brand-900 dark:text-sky-300 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors mr-2"
                              >
                                <Pencil size={13} /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(item)}
                                className={`inline-flex items-center justify-center px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                                  item.is_active
                                    ? "text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/40"
                                    : "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                                }`}
                              >
                                {item.is_active ? "Disable" : "Enable"}
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Guard>
  );
}
