/**
 * @fileoverview ServiceSuppliersPage component for the Procurement module.
 * Standalone page for managing Service Contractors / Suppliers, separated from
 * Service Management's ServiceParametersPage and Procurement's SuppliersList.
 */

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import { Plus, Trash2, Loader2, X, Building2, Pencil } from "lucide-react";
import PhoneInput from "../../../../components/PhoneInput.jsx";

function ModalForm({ open, onClose, title, children }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[99] flex items-center justify-center bg-black/30"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-800 rounded-lg shadow-xl w-full max-w-4xl mx-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-700">
          <h3 className="font-semibold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

function CrudSection({
  title,
  icon,
  emptyMsg,
  columns,
  rows,
  loading,
  onAdd,
  onEdit,
  onDelete,
  renderRow,
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
          {icon} {title}
        </h3>
        <button
          onClick={onAdd}
          className="btn-primary text-xs py-1.5 px-3 rounded flex items-center gap-1"
        >
          <Plus size={14} /> Add New
        </button>
      </div>
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shadow-sm overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-slate-50 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-700">
            <tr>
              {columns.map((c, i) => (
                <th
                  key={i}
                  className="px-4 py-2 text-xs font-semibold text-slate-500 uppercase"
                >
                  {c}
                </th>
              ))}
              <th className="px-4 py-2 text-xs font-semibold text-slate-500 uppercase text-right w-24">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
            {loading ? (
              <tr>
                <td colSpan={columns.length + 1} className="p-8 text-center">
                  <Loader2 className="animate-spin inline-block" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + 1}
                  className="p-8 text-center text-slate-500 text-sm"
                >
                  {emptyMsg}
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr
                  key={r.id ?? i}
                  className="hover:bg-slate-50 dark:hover:bg-slate-700/40"
                >
                  {renderRow(r)}
                  <td className="px-4 py-2 text-right space-x-2 w-24">
                    {onEdit && (
                      <button
                        type="button"
                        onClick={() => onEdit(r)}
                        className="p-1 text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-900/30 rounded"
                        title="Edit"
                      >
                        <Pencil size={14} />
                      </button>
                    )}
                    {onDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(r)}
                        className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded"
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const INITIAL_FORM = {
  supplier_name: "",
  supplier_code: "",
  contact_person: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  country: "Ghana",
  payment_terms: "",
  tax_id: "",
  business_reg_no: "",
  supplier_type: "LOCAL",
  service_contractor: true,
  industry: "Services",
  is_active: 1,
  expense_account_id: "",
  currency_id: "",
};

export default function ServiceSuppliersPage() {
  const [loading, setLoading] = useState(false);
  const [suppliers, setSuppliers] = useState([]);
  const [supModal, setSupModal] = useState(false);
  const [editingSup, setEditingSup] = useState(null);
  const [supForm, setSupForm] = useState(INITIAL_FORM);
  const [supSaving, setSupSaving] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [supExpenseAccountSearch, setSupExpenseAccountSearch] = useState("");

  const supExpenseAccountResults = useMemo(() => {
    if (!supExpenseAccountSearch) return [];
    const q = supExpenseAccountSearch.toLowerCase();
    return accounts
      .filter(
        (a) =>
          String(a.name || "").toLowerCase().includes(q) ||
          String(a.code || "").toLowerCase().includes(q)
      )
      .slice(0, 50)
      .map((a) => ({
        value: String(a.id),
        label: String(a.name),
        code: String(a.code),
      }));
  }, [supExpenseAccountSearch, accounts]);

  const loadSuppliers = useCallback(async () => {
    try {
      const res = await api.get("/purchase/suppliers?contractor=Y&active=all");
      setSuppliers(res.data?.data?.items || res.data?.items || []);
    } catch {
      toast.error("Failed to load suppliers");
    }
  }, []);

  const loadAccountsAndCurrencies = useCallback(async () => {
    try {
      const [accRes, curRes] = await Promise.all([
        api.get("/finance/accounts").catch(() => ({ data: { items: [] } })),
        api.get("/finance/currencies").catch(() => ({ data: { items: [] } })),
      ]);
      setAccounts(accRes.data?.items || accRes.data || []);
      setCurrencies(curRes.data?.items || curRes.data || []);
    } catch {
      console.error("Failed to load accounts or currencies");
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([loadSuppliers(), loadAccountsAndCurrencies()]).finally(() =>
      setLoading(false)
    );
  }, [loadSuppliers, loadAccountsAndCurrencies]);

  const openSupAdd = () => {
    setEditingSup(null);
    setSupExpenseAccountSearch("");
    setSupForm({ ...INITIAL_FORM });
    setSupModal(true);
  };

  const openSupEdit = (s) => {
    setEditingSup(s);
    setSupExpenseAccountSearch(
      s.expense_account_id
        ? String(
            accounts.find((a) => String(a.id) === String(s.expense_account_id))
              ?.name || ""
          )
        : ""
    );
    setSupForm({
      supplier_name: s.supplier_name || "",
      supplier_code: s.supplier_code || "",
      contact_person: s.contact_person || "",
      email: s.email || "",
      phone: s.phone || "",
      address: s.address || "",
      city: s.city || "",
      state: s.state || "",
      country: s.country || "Ghana",
      payment_terms: s.payment_terms || "",
      tax_id: s.tax_id || "",
      business_reg_no: s.business_reg_no || "",
      supplier_type: s.supplier_type || "LOCAL",
      service_contractor:
        s.service_contractor === "Y" || s.service_contractor === true,
      industry: "Services",
      is_active: s.is_active ?? 1,
      expense_account_id: s.expense_account_id || "",
      currency_id: s.currency_id || "",
    });
    setSupModal(true);
  };

  const saveSup = async () => {
    if (!supForm.supplier_name.trim()) {
      toast.error("Supplier name is required");
      return;
    }
    setSupSaving(true);
    try {
      const payload = {
        ...supForm,
        service_contractor: supForm.service_contractor ? "Y" : "N",
      };

      if (editingSup) {
        await api.put(`/purchase/suppliers/${editingSup.id}`, payload);
        toast.success("Supplier updated");
      } else {
        await api.post("/purchase/suppliers", payload);
        toast.success("Supplier created");
      }
      setSupModal(false);
      loadSuppliers();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to save supplier");
    } finally {
      setSupSaving(false);
    }
  };

  const deleteSup = async (rowOrId) => {
    const id = typeof rowOrId === "object" ? rowOrId?.id : rowOrId;
    if (!id) return;
    if (!window.confirm("Delete this supplier?")) return;
    try {
      await api.delete(`/purchase/suppliers/${id}`);
      toast.success("Supplier deleted");
      loadSuppliers();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to delete supplier");
    }
  };

  return (
    <div className="p-4 space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/purchase" className="btn-secondary text-sm">
          Back to Menu
        </Link>
        <h2 className="text-lg font-semibold">
          Service Suppliers/Contractors
        </h2>
      </div>

      <CrudSection
        title="Service Suppliers/Contractors"
        icon={<Building2 size={18} className="text-brand" />}
        emptyMsg="No suppliers defined yet."
        columns={["Name", "Contact Person", "Phone", "Status"]}
        rows={suppliers}
        loading={loading}
        onAdd={openSupAdd}
        onEdit={openSupEdit}
        onDelete={deleteSup}
        renderRow={(s) => (
          <>
            <td className="px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200">
              {s.supplier_name}
            </td>
            <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
              {s.contact_person || "-"}
            </td>
            <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
              {s.phone || "-"}
            </td>
            <td className="px-4 py-3 text-sm">
              {s.is_active ? (
                <span className="badge badge-success badge-sm">Active</span>
              ) : (
                <span className="badge badge-neutral badge-sm">Inactive</span>
              )}
            </td>
          </>
        )}
      />

      <ModalForm
        open={supModal}
        onClose={() => setSupModal(false)}
        title={editingSup ? "Edit Supplier" : "New Supplier"}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Supplier Name *
            </label>
            <input
              type="text"
              className="input w-full"
              placeholder="Company Name"
              value={supForm.supplier_name}
              onChange={(e) =>
                setSupForm((p) => ({ ...p, supplier_name: e.target.value }))
              }
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Supplier Type
            </label>
            <select
              className="select w-full"
              value={supForm.supplier_type}
              onChange={(e) =>
                setSupForm((p) => ({ ...p, supplier_type: e.target.value }))
              }
            >
              <option value="LOCAL">LOCAL</option>
              <option value="FOREIGN">FOREIGN</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Contact Person
            </label>
            <input
              type="text"
              className="input w-full"
              placeholder="John Doe"
              value={supForm.contact_person}
              onChange={(e) =>
                setSupForm((p) => ({ ...p, contact_person: e.target.value }))
              }
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Email
            </label>
            <input
              type="email"
              className="input w-full"
              placeholder="contact@example.com"
              value={supForm.email}
              onChange={(e) =>
                setSupForm((p) => ({ ...p, email: e.target.value }))
              }
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Phone
            </label>
            <PhoneInput
              value={supForm.phone}
              onChange={(v) => setSupForm((p) => ({ ...p, phone: v }))}
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Tax ID / TIN
            </label>
            <input
              type="text"
              className="input w-full"
              placeholder="Tax ID"
              value={supForm.tax_id}
              onChange={(e) =>
                setSupForm((p) => ({ ...p, tax_id: e.target.value }))
              }
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Address
            </label>
            <input
              type="text"
              className="input w-full"
              placeholder="123 Street Name"
              value={supForm.address}
              onChange={(e) =>
                setSupForm((p) => ({ ...p, address: e.target.value }))
              }
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              City
            </label>
            <input
              type="text"
              className="input w-full"
              placeholder="City"
              value={supForm.city}
              onChange={(e) =>
                setSupForm((p) => ({ ...p, city: e.target.value }))
              }
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              State/Region
            </label>
            <input
              type="text"
              className="input w-full"
              placeholder="State"
              value={supForm.state}
              onChange={(e) =>
                setSupForm((p) => ({ ...p, state: e.target.value }))
              }
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Country
            </label>
            <input
              type="text"
              className="input w-full"
              placeholder="Country"
              value={supForm.country}
              onChange={(e) =>
                setSupForm((p) => ({ ...p, country: e.target.value }))
              }
            />
          </div>
          <div className="relative">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Expense Account
            </label>
            <input
              type="text"
              className="input w-full"
              placeholder="Search account..."
              value={supExpenseAccountSearch || ""}
              onChange={(e) => {
                setSupExpenseAccountSearch(e.target.value);
                if (!e.target.value) {
                  setSupForm((p) => ({ ...p, expense_account_id: "" }));
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && supExpenseAccountResults.length) {
                  const selected = supExpenseAccountResults[0];
                  const acc = accounts.find(
                    (a) => String(a.id) === selected.value
                  );
                  if (acc) {
                    setSupExpenseAccountSearch(acc.name || "");
                    setSupForm((p) => ({
                      ...p,
                      expense_account_id: String(acc.id),
                    }));
                  }
                }
              }}
            />
            {supExpenseAccountSearch && supExpenseAccountResults.length > 0 && (
              <div className="absolute z-50 mt-1 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg max-h-48 overflow-auto">
                {supExpenseAccountResults.map((o) => (
                  <button
                    type="button"
                    key={o.value}
                    className="block w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm"
                    onClick={() => {
                      const acc = accounts.find(
                        (a) => String(a.id) === o.value
                      );
                      if (acc) {
                        setSupExpenseAccountSearch(acc.name || "");
                        setSupForm((p) => ({
                          ...p,
                          expense_account_id: String(acc.id),
                        }));
                      }
                    }}
                  >
                    {o.label} {o.code ? `(${o.code})` : ""}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Default Currency
            </label>
            <select
              className="select w-full"
              value={supForm.currency_id}
              onChange={(e) =>
                setSupForm((p) => ({ ...p, currency_id: e.target.value }))
              }
            >
              <option value="">-- Select Currency --</option>
              {currencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} - {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 flex items-center gap-6 mt-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="checkbox"
                checked={supForm.service_contractor}
                onChange={(e) =>
                  setSupForm((p) => ({
                    ...p,
                    service_contractor: e.target.checked,
                  }))
                }
              />
              <span className="text-sm font-medium">Service Contractor</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="checkbox"
                checked={Number(supForm.is_active) === 1}
                onChange={(e) =>
                  setSupForm((p) => ({
                    ...p,
                    is_active: e.target.checked ? 1 : 0,
                  }))
                }
              />
              <span className="text-sm font-medium">Active</span>
            </label>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-4">
          <button
            type="button"
            className="btn-outline"
            onClick={() => setSupModal(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary flex items-center gap-2"
            disabled={supSaving}
            onClick={saveSup}
          >
            {supSaving ? <Loader2 size={14} className="animate-spin" /> : null}{" "}
            Save
          </button>
        </div>
      </ModalForm>
    </div>
  );
}
