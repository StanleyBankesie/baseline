/**
 * @fileoverview Setup and configuration page for the Purchase module.
 * Provides configuration for default GL accounts, purchase rejection reasons,
 * ports of loading & destination, and countries of origin.
 */

import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Pencil } from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";

export default function PurchaseSetupPage() {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const initialTab = searchParams.get("tab") || "accounts";
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({});
  const [isEditing, setIsEditing] = useState(false);
  const [accounts, setAccounts] = useState([]);

  // Load chart of accounts for account mapping
  useEffect(() => {
    api
      .get("/finance/accounts", { params: { postable: 1, active: 1 } })
      .then((res) => setAccounts(Array.isArray(res.data?.items) ? res.data.items : []))
      .catch(() => {});
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      if (activeTab === "accounts") {
        const res = await api.get("/purchase/setup", { __skipWarmCache: true });
        const data = res?.data || {};
        setForm({
          freight_account_id: data.freight_account_id || "",
          other_charges_account_id: data.other_charges_account_id || "",
          default_due_days:
            data.default_due_days !== null && data.default_due_days !== undefined
              ? String(data.default_due_days)
              : "",
        });
        setItems([]);
      } else if (activeTab === "rejection-reasons") {
        const res = await api
          .get("/purchase/return-rejection-reasons", { __skipWarmCache: true })
          .catch(() => ({ data: { items: [] } }));
        setItems(res?.data?.items || []);
      } else if (activeTab === "ports") {
        const res = await api
          .get("/purchase/ports", { __skipWarmCache: true })
          .catch(() => ({ data: { items: [] } }));
        setItems(res?.data?.items || []);
      } else if (activeTab === "countries") {
        const res = await api
          .get("/purchase/countries", { __skipWarmCache: true })
          .catch(() => ({ data: { items: [] } }));
        setItems(res?.data?.items || []);
      } else if (activeTab === "supplier-types") {
        const res = await api
          .get("/purchase/supplier-types", { __skipWarmCache: true })
          .catch(() => ({ data: { items: [] } }));
        setItems(res?.data?.items || []);
      } else if (activeTab === "shipping-agents") {
        const res = await api
          .get("/purchase/shipping-agents", { __skipWarmCache: true })
          .catch(() => ({ data: { items: [] } }));
        setItems(res?.data?.items || []);
      }
    } catch {
      toast.error("Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    setForm({});
    setIsEditing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (activeTab === "accounts") {
        await api.put("/purchase/setup", {
          freight_account_id: form.freight_account_id || null,
          other_charges_account_id: form.other_charges_account_id || null,
          default_due_days:
            form.default_due_days === "" || form.default_due_days === undefined
              ? null
              : Number(form.default_due_days),
        });
        toast.success("Purchase setup updated successfully");
      } else if (activeTab === "rejection-reasons") {
        let updatedItems = [...items];
        if (isEditing) {
          updatedItems = updatedItems.map((it) => (it.id === form.id ? form : it));
        } else {
          updatedItems.push(form);
        }
        const payload = updatedItems.map((r) => ({
          id: r._new ? undefined : r.id,
          reason_code: r.reason_code,
          reason_name: r.reason_name,
          is_active: r.is_active !== undefined ? r.is_active : 1,
        }));
        await api.post("/purchase/return-rejection-reasons", { reasons: payload });
        toast.success("Saved successfully");
        setForm({});
        setIsEditing(false);
        loadData();
      } else if (activeTab === "ports") {
        const payload = {
          port_code: form.port_code,
          port_name: form.port_name,
          port_type: form.port_type || "BOTH",
          country: form.country || null,
          is_active: form.is_active !== undefined ? form.is_active : 1,
        };
        if (isEditing && form.id) {
          await api.put(`/purchase/ports/${form.id}`, payload);
          toast.success("Port updated successfully");
        } else {
          await api.post("/purchase/ports", payload);
          toast.success("Port added successfully");
        }
        setForm({});
        setIsEditing(false);
        loadData();
      } else if (activeTab === "countries") {
        const payload = {
          country_code: form.country_code,
          country_name: form.country_name,
          is_active: form.is_active !== undefined ? form.is_active : 1,
        };
        if (isEditing && form.id) {
          await api.put(`/purchase/countries/${form.id}`, payload);
          toast.success("Country updated successfully");
        } else {
          await api.post("/purchase/countries", payload);
          toast.success("Country added successfully");
        }
        setForm({});
        setIsEditing(false);
        loadData();
      } else if (activeTab === "supplier-types") {
        await api.post("/purchase/supplier-types", { supplierTypes: [form] });
        toast.success("Supplier type saved successfully");
        setForm({});
        setIsEditing(false);
        loadData();
      } else if (activeTab === "shipping-agents") {
        const payload = {
          agent_name: form.agent_name,
          contact_person: form.contact_person || null,
          phone: form.phone || null,
          email: form.email || null,
          is_active: form.is_active !== undefined ? form.is_active : 1,
        };
        if (isEditing && form.id) {
          await api.put(`/purchase/shipping-agents/${form.id}`, payload);
          toast.success("Shipping agent updated successfully");
        } else {
          await api.post("/purchase/shipping-agents", payload);
          toast.success("Shipping agent added successfully");
        }
        setForm({});
        setIsEditing(false);
        loadData();
      }
    } catch (err) {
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
    if (!window.confirm(`Are you sure you want to ${actionLabel} this item?`)) return;
    try {
      if (activeTab === "ports") {
        await api.put(`/purchase/ports/${item.id}`, {
          port_code: item.port_code,
          port_name: item.port_name,
          port_type: item.port_type || "BOTH",
          country: item.country || null,
          is_active: nextActive,
        });
      } else if (activeTab === "countries") {
        await api.put(`/purchase/countries/${item.id}`, {
          country_code: item.country_code,
          country_name: item.country_name,
          is_active: nextActive,
        });
      } else if (activeTab === "shipping-agents") {
        await api.put(`/purchase/shipping-agents/${item.id}`, {
          agent_code: item.agent_code,
          agent_name: item.agent_name,
          contact_person: item.contact_person || null,
          phone: item.phone || null,
          email: item.email || null,
          is_active: nextActive,
        });
      } else if (activeTab === "supplier-types") {
        await api.post("/purchase/supplier-types", {
          supplierTypes: [{ ...item, is_active: nextActive }],
        });
      } else if (activeTab === "rejection-reasons") {
        const payload = items.map((r) => ({
          id: r.id,
          reason_code: r.reason_code,
          reason_name: r.reason_name,
          is_active: r.id === item.id ? nextActive : r.is_active ? 1 : 0,
        }));
        await api.post("/purchase/return-rejection-reasons", { reasons: payload });
      }
      toast.success(nextActive ? "Enabled successfully" : "Disabled successfully");
      loadData();
    } catch {
      toast.error(`Failed to ${actionLabel} item`);
    }
  };

  const formHeading =
    activeTab === "accounts"
      ? "Financial Account Mapping"
      : activeTab === "supplier-types"
        ? `${isEditing ? "Edit" : "Add New"} Supplier Type`
        : activeTab === "ports"
          ? `${isEditing ? "Edit" : "Add New"} Port`
          : activeTab === "countries"
            ? `${isEditing ? "Edit" : "Add New"} Country of Origin`
            : activeTab === "shipping-agents"
              ? `${isEditing ? "Edit" : "Add New"} Shipping Agent / Forwarder`
              : `${isEditing ? "Edit" : "Add New"} Rejection Reason`;

  return (
    <div className="p-4">
      <div className="flex items-center gap-2 mb-4">
        <button onClick={() => window.history.back()} className="btn-secondary text-sm">
          Back to Menu
        </button>
        <h2 className="text-lg font-semibold">Purchase Setup &amp; Parameters</h2>
      </div>

      <div className="flex border-b mb-6 overflow-x-auto">
        {[
          { key: "accounts", label: "Accounts" },
          { key: "supplier-types", label: "Supplier Types" },
          { key: "rejection-reasons", label: "Rejection Reasons" },
          { key: "ports", label: "Ports (Loading & Destination)" },
          { key: "countries", label: "Countries of Origin" },
          { key: "shipping-agents", label: "Shipping Agents / Forwarders" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 text-sm font-medium whitespace-nowrap ${
              activeTab === tab.key
                ? "border-b-2 border-brand text-brand"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Section */}
        <div className="lg:col-span-1">
          <div className="bg-white dark:bg-slate-800 p-4 rounded shadow-sm">
            <h3 className="font-medium mb-4">{formHeading}</h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              {activeTab === "accounts" && (
                <>
                  <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800 rounded-lg p-3 text-xs text-blue-800 dark:text-blue-200">
                    Select default financial accounts for freight and other purchase charges.
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Freight Charges Account</label>
                    <select
                      className="input"
                      value={form.freight_account_id || ""}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          freight_account_id: e.target.value,
                        }))
                      }
                    >
                      <option value="">-- Select Account --</option>
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.code} - {acc.name}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-slate-500 mt-1">
                      Ledger account to debit for freight/shipping costs.
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Other Charges Account</label>
                    <select
                      className="input"
                      value={form.other_charges_account_id || ""}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          other_charges_account_id: e.target.value,
                        }))
                      }
                    >
                      <option value="">-- Select Account --</option>
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.code} - {acc.name}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-slate-500 mt-1">
                      Ledger account for miscellaneous purchase charges.
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm mb-1">
                      Default Due Date (Days)
                    </label>
                    <input
                      type="number"
                      min="0"
                      className="input"
                      placeholder="e.g. 30"
                      value={form.default_due_days ?? ""}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          default_due_days: e.target.value,
                        }))
                      }
                    />
                    <p className="text-xs text-slate-500 mt-1">
                      Number of days added to Invoice Date (or GRN Date) to auto-populate the Due Date in Local and Import Material Receipts.
                    </p>
                  </div>
                </>
              )}

              {activeTab === "supplier-types" && (
                <>
                  <div>
                    <label className="block text-sm mb-1">Supplier Type Name *</label>
                    <input
                      className="input"
                      placeholder="e.g. Manufacturer"
                      value={form.name || ""}
                      onChange={(e) =>
                        setForm({ ...form, name: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Description</label>
                    <input
                      className="input"
                      placeholder="e.g. Direct Manufacturer / OEM"
                      value={form.description || ""}
                      onChange={(e) =>
                        setForm({ ...form, description: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Status</label>
                    <select
                      className="input"
                      value={form.is_active !== undefined ? (form.is_active ? "1" : "0") : "1"}
                      onChange={(e) =>
                        setForm({ ...form, is_active: e.target.value === "1" ? 1 : 0 })
                      }
                    >
                      <option value="1">Active</option>
                      <option value="0">Inactive</option>
                    </select>
                  </div>
                </>
              )}

              {activeTab === "rejection-reasons" && (
                <>
                  <div>
                    <label className="block text-sm mb-1">Reason Code *</label>
                    <input
                      className="input"
                      placeholder="e.g. DAMAGED"
                      value={form.reason_code || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          reason_code: e.target.value.toUpperCase().replace(/\s+/g, "_"),
                        })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Reason Name *</label>
                    <input
                      className="input"
                      placeholder="e.g. Damaged Goods"
                      value={form.reason_name || ""}
                      onChange={(e) => setForm({ ...form, reason_name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Status</label>
                    <select
                      className="input"
                      value={form.is_active !== undefined ? (form.is_active ? "1" : "0") : "1"}
                      onChange={(e) =>
                        setForm({ ...form, is_active: e.target.value === "1" ? 1 : 0 })
                      }
                    >
                      <option value="1">Active</option>
                      <option value="0">Inactive</option>
                    </select>
                  </div>
                </>
              )}

              {activeTab === "ports" && (
                <>
                  <div>
                    <label className="block text-sm mb-1">Port Code *</label>
                    <input
                      className="input"
                      placeholder="e.g. GHTEM"
                      value={form.port_code || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          port_code: e.target.value.toUpperCase().replace(/\s+/g, ""),
                        })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Port Name *</label>
                    <input
                      className="input"
                      placeholder="e.g. Tema Port"
                      value={form.port_name || ""}
                      onChange={(e) => setForm({ ...form, port_name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Port Type *</label>
                    <select
                      className="input"
                      value={form.port_type || "BOTH"}
                      onChange={(e) => setForm({ ...form, port_type: e.target.value })}
                    >
                      <option value="BOTH">Both (Loading &amp; Destination)</option>
                      <option value="LOADING">Port of Loading</option>
                      <option value="DESTINATION">Port of Destination</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Country</label>
                    <input
                      className="input"
                      placeholder="e.g. Ghana"
                      value={form.country || ""}
                      onChange={(e) => setForm({ ...form, country: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Status</label>
                    <select
                      className="input"
                      value={form.is_active !== undefined ? (form.is_active ? "1" : "0") : "1"}
                      onChange={(e) =>
                        setForm({ ...form, is_active: e.target.value === "1" ? 1 : 0 })
                      }
                    >
                      <option value="1">Active</option>
                      <option value="0">Inactive</option>
                    </select>
                  </div>
                </>
              )}

              {activeTab === "countries" && (
                <>
                  <div>
                    <label className="block text-sm mb-1">Country Code *</label>
                    <input
                      className="input"
                      placeholder="e.g. CN, IN, DE, US"
                      value={form.country_code || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          country_code: e.target.value.toUpperCase().replace(/\s+/g, ""),
                        })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Country Name *</label>
                    <input
                      className="input"
                      placeholder="e.g. China"
                      value={form.country_name || ""}
                      onChange={(e) => setForm({ ...form, country_name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Status</label>
                    <select
                      className="input"
                      value={form.is_active !== undefined ? (form.is_active ? "1" : "0") : "1"}
                      onChange={(e) =>
                        setForm({ ...form, is_active: e.target.value === "1" ? 1 : 0 })
                      }
                    >
                      <option value="1">Active</option>
                      <option value="0">Inactive</option>
                    </select>
                  </div>
                </>
              )}

              {activeTab === "shipping-agents" && (
                <>
                  <div>
                    <label className="block text-sm mb-1">Agent / Forwarder Name *</label>
                    <input
                      className="input"
                      placeholder="e.g. Maersk Logistics"
                      value={form.agent_name || ""}
                      onChange={(e) => setForm({ ...form, agent_name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Contact Person</label>
                    <input
                      className="input"
                      placeholder="Optional"
                      value={form.contact_person || ""}
                      onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Phone</label>
                    <input
                      className="input"
                      placeholder="Optional"
                      value={form.phone || ""}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Email</label>
                    <input
                      type="email"
                      className="input"
                      placeholder="Optional"
                      value={form.email || ""}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Status</label>
                    <select
                      className="input"
                      value={form.is_active !== undefined ? (form.is_active ? "1" : "0") : "1"}
                      onChange={(e) =>
                        setForm({ ...form, is_active: e.target.value === "1" ? 1 : 0 })
                      }
                    >
                      <option value="1">Active</option>
                      <option value="0">Inactive</option>
                    </select>
                  </div>
                </>
              )}

              <div className="flex gap-2">
                <button type="submit" className="btn-primary flex-1">
                  {isEditing && activeTab !== "accounts" ? "Update" : "Save"}
                </button>
                {isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setForm({});
                      setIsEditing(false);
                    }}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        {/* List / Info Section */}
        <div className="lg:col-span-2" key={activeTab}>
          {activeTab === "accounts" && (
            <div className="bg-white dark:bg-slate-800 rounded shadow-sm p-6 space-y-4">
              <h3 className="font-semibold text-slate-700 dark:text-slate-300">
                Account Configuration Help
              </h3>
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                  Tax Accounts
                </div>
                <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm">
                  Individual tax component accounts are managed within the Finance module under{" "}
                  <strong>Finance &gt; Setup &gt; Tax Codes</strong>.
                </p>
              </div>
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                  Inventory Accounts
                </div>
                <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm">
                  Inventory clearing and stock accounts are resolved per-item based on the Inventory
                  configuration.
                </p>
              </div>
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                  Account Mapping
                </div>
                <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm">
                  Configure specific ledger accounts to debit for freight/shipping costs and
                  miscellaneous purchase charges.
                </p>
              </div>
            </div>
          )}

          {activeTab === "rejection-reasons" && (
            <div className="bg-white dark:bg-slate-800 rounded shadow-sm overflow-hidden">
              <table className="min-w-full">
                <thead className="bg-slate-50 dark:bg-slate-900/50">
                  <tr className="text-left font-bold text-xs text-slate-500 uppercase">
                    <th className="px-4 py-3">Reason Code</th>
                    <th className="px-4 py-3">Reason Name</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="text-center py-8 text-slate-500">
                        <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-brand" />
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-8 text-slate-500">
                        No rejection reasons configured.
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => (
                      <tr
                        key={item.id}
                        className={`border-t hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors ${
                          isEditing && form.id === item.id
                            ? "bg-sky-50/70 dark:bg-sky-900/20"
                            : ""
                        }`}
                      >
                        <td className="px-4 py-3 font-medium font-mono">{item.reason_code}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                          {item.reason_name}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                              item.is_active
                                ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                                : "bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {item.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-xs font-medium text-brand-900 dark:text-sky-300 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-md hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors mr-2"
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
          )}

          {activeTab === "supplier-types" && (
            <div className="bg-white dark:bg-slate-800 rounded shadow-sm overflow-hidden">
              <table className="min-w-full">
                <thead className="bg-slate-50 dark:bg-slate-900/50">
                  <tr className="text-left font-bold text-xs text-slate-500 uppercase">
                    <th className="px-4 py-3">Supplier Type Name</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="text-center py-8 text-slate-500">
                        <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-brand" />
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-8 text-slate-500">
                        No supplier types configured yet. Add Supplier Types on the left.
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => (
                      <tr
                        key={item.id}
                        className={`border-t hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors ${
                          isEditing && form.id === item.id
                            ? "bg-sky-50/70 dark:bg-sky-900/20"
                            : ""
                        }`}
                      >
                        <td className="px-4 py-3 text-slate-800 dark:text-slate-200 font-medium">
                          {item.name}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                          {item.description || "-"}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                              item.is_active
                                ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                                : "bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {item.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-xs font-medium text-brand-900 dark:text-sky-300 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-md hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors mr-2"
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
          )}

          {activeTab === "ports" && (
            <div className="bg-white dark:bg-slate-800 rounded shadow-sm overflow-hidden">
              <table className="min-w-full">
                <thead className="bg-slate-50 dark:bg-slate-900/50">
                  <tr className="text-left font-bold text-xs text-slate-500 uppercase">
                    <th className="px-4 py-3">Port Code</th>
                    <th className="px-4 py-3">Port Name</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Country</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-500">
                        <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-brand" />
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-500">
                        No ports configured yet. Add Ports of Loading and Destination on the left.
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => (
                      <tr
                        key={item.id}
                        className={`border-t hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors ${
                          isEditing && form.id === item.id
                            ? "bg-sky-50/70 dark:bg-sky-900/20"
                            : ""
                        }`}
                      >
                        <td className="px-4 py-3 font-medium font-mono">{item.port_code}</td>
                        <td className="px-4 py-3 text-slate-800 dark:text-slate-200">
                          {item.port_name}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400 text-xs font-medium">
                          {item.port_type === "LOADING"
                            ? "Port of Loading"
                            : item.port_type === "DESTINATION"
                              ? "Port of Destination"
                              : "Both"}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                          {item.country || "-"}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                              item.is_active
                                ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                                : "bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {item.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-xs font-medium text-brand-900 dark:text-sky-300 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-md hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors mr-2"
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
          )}

          {activeTab === "countries" && (
            <div className="bg-white dark:bg-slate-800 rounded shadow-sm overflow-hidden">
              <table className="min-w-full">
                <thead className="bg-slate-50 dark:bg-slate-900/50">
                  <tr className="text-left font-bold text-xs text-slate-500 uppercase">
                    <th className="px-4 py-3">Country Code</th>
                    <th className="px-4 py-3">Country Name</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="text-center py-8 text-slate-500">
                        <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-brand" />
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-8 text-slate-500">
                        No countries configured yet. Add Countries of Origin on the left.
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => (
                      <tr
                        key={item.id}
                        className={`border-t hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors ${
                          isEditing && form.id === item.id
                            ? "bg-sky-50/70 dark:bg-sky-900/20"
                            : ""
                        }`}
                      >
                        <td className="px-4 py-3 font-medium font-mono">{item.country_code}</td>
                        <td className="px-4 py-3 text-slate-800 dark:text-slate-200">
                          {item.country_name}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                              item.is_active
                                ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                                : "bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {item.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-xs font-medium text-brand-900 dark:text-sky-300 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-md hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors mr-2"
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
          )}
          {activeTab === "shipping-agents" && (
            <div className="bg-white dark:bg-slate-800 rounded shadow-sm overflow-hidden">
              <table className="min-w-full">
                <thead className="bg-slate-50 dark:bg-slate-900/50">
                  <tr className="text-left font-bold text-xs text-slate-500 uppercase">
                    <th className="px-4 py-3">Agent / Forwarder Name</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="text-center py-8 text-slate-500">
                        <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-brand" />
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-8 text-slate-500">
                        No shipping agents configured yet. Add Shipping Agents / Freight Forwarders on the left.
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => (
                      <tr
                        key={item.id}
                        className={`border-t hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors ${
                          isEditing && form.id === item.id
                            ? "bg-sky-50/70 dark:bg-sky-900/20"
                            : ""
                        }`}
                      >
                        <td className="px-4 py-3 text-slate-800 dark:text-slate-200 font-medium">
                          {item.agent_name}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400 text-xs">
                          {[item.contact_person, item.phone, item.email].filter(Boolean).join(" • ") || "-"}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                              item.is_active
                                ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                                : "bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {item.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-xs font-medium text-brand-900 dark:text-sky-300 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-md hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors mr-2"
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
          )}
        </div>
      </div>
    </div>
  );
}
