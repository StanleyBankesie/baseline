/**
 * @fileoverview BranchForm component.
 * Provides functionality for BranchForm.
 */

import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useLocation } from "react-router-dom";
import { ArrowLeft, Check, ChevronRight, MapPin, Store } from "lucide-react";
import { api } from "api/client";
import { useAuth } from "@/auth/AuthContext.jsx";

function generateBranchCode(name) {
  if (!name) return "";
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    return words.map(w => w[0]).join("").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  }
  return name.trim().slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function BranchForm() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const isEdit = Boolean(id);
  const isSystemConfig = location.pathname.startsWith("/system-configuration");
  const backPath = isSystemConfig ? "/system-configuration/branches" : "/administration/branches";

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    company_id: 1,
    code: "",
    name: "",
    isActive: true,
    is_superbranch: false,
    address: "",
    city: "",
    state: "",
    postal_code: "",
    country: "",
    location: "",
    telephone: "",
    email: "",
    remarks: "",
    stock_upload_user_id: "",
  });
  const [users, setUsers] = useState([]);
  const [companies, setCompanies] = useState([]);

  useEffect(() => {
    fetchUsers();
    fetchCompanies();
    if (!isEdit) return;
    fetchBranch();
  }, [id]);

  async function fetchCompanies() {
    try {
      const res = await api.get("/admin/companies");
      const items = Array.isArray(res.data?.items) ? res.data.items : [];
      setCompanies(items);
      if (!isEdit && items.length > 0) {
        setForm((p) => ({ ...p, company_id: p.company_id || items[0].id }));
      }
    } catch {}
  }

  async function fetchUsers() {
    try {
      const res = await api.get("/admin/users");
      setUsers(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch {}
  }

  async function fetchBranch() {
    try {
      setLoading(true);
      setError("");
      const response = await api.get(`/admin/branches/${id}`);
      if (response.data?.item) {
        const item = response.data.item;
        setForm({
          company_id: item.company_id,
          code: item.code,
          name: item.name,
          isActive: Boolean(item.is_active),
          is_superbranch: Boolean(Number(item.is_superbranch)),
          address: item.address || "",
          city: item.city || "",
          state: item.state || "",
          postal_code: item.postal_code || "",
          country: item.country || "",
          location: item.location || "",
          telephone: item.telephone || "",
          email: item.email || "",
          remarks: item.remarks || "",
          stock_upload_user_id: item.stock_upload_user_id ? String(item.stock_upload_user_id) : "",
        });
      }
    } catch (err) {
      setError(err?.response?.data?.message || "Error fetching branch");
    } finally {
      setLoading(false);
    }
  }

  function update(name, value) {
    setForm((p) => ({ ...p, [name]: value }));
  }

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload = {
        company_id: form.company_id,
        name: form.name,
        code: form.code,
        is_active: form.isActive ? 1 : 0,
        is_superbranch: form.is_superbranch ? 1 : 0,
        address: form.address || null,
        city: form.city || null,
        state: form.state || null,
        postal_code: form.postal_code || null,
        country: form.country || null,
        location: form.location || null,
        telephone: form.telephone || null,
        email: form.email || null,
        remarks: form.remarks || null,
        stock_upload_user_id: form.stock_upload_user_id ? Number(form.stock_upload_user_id) : null,
      };
      if (isEdit) {
        await api.put(`/admin/branches/${id}`, payload);
      } else {
        await api.post("/admin/branches", payload);
      }
      navigate(backPath);
    } catch (err) {
      setError(err?.response?.data?.message || "Error saving branch");
    } finally {
      setLoading(false);
    }
  }

  if (Number(user?.id) !== 1) {
    return (
      <div className="p-8 text-center">
        <h2 className="text-2xl font-bold text-red-600 mb-4">Access Denied</h2>
        <p className="text-slate-600 dark:text-slate-400">
          You do not have permission to view the Branch Setup page.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-8 [&::-webkit-scrollbar]:hidden">
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium pt-1"
      >
        <Link
          to={moduleHome}
          className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
        >
          {isSystemConfig ? "System Configuration" : "Administration"}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <Link
          to={backPath}
          className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
        >
          Branch Setup
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-800 dark:text-slate-200 font-semibold">
          {isEdit ? form.name || "Edit Branch" : "New Branch"}
        </span>
      </nav>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white dark:bg-slate-900 px-4 py-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/70 border border-brand-100 dark:border-brand-900 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {isEdit ? "Edit Branch" : "New Branch"}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold ${
                form.isActive
                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  form.isActive ? "bg-emerald-500" : "bg-slate-400"
                }`}
              />
              {form.isActive ? "Active" : "Inactive"}
            </span>
          </div>
        </div>

        <Link
          to={backPath}
          className="btn-secondary h-9 px-3.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Branches</span>
        </Link>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm font-medium">
          {error}
        </div>
      )}

      <form onSubmit={submit} className="space-y-4">
        {/* Section 1: Branch Identity */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
              <Store className="w-3.5 h-3.5" />
            </div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Branch Identity &amp; Access
            </h2>
          </div>
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="label">Company *</label>
              <select
                className="input"
                value={form.company_id}
                onChange={(e) =>
                  update("company_id", parseInt(e.target.value) || 1)
                }
                required
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Code *</label>
              <input
                className="input"
                value={form.code}
                onChange={(e) => update("code", e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label">Name *</label>
              <input
                className="input"
                value={form.name}
                onChange={(e) => {
                  const nameVal = e.target.value;
                  update("name", nameVal);
                  if (!isEdit) {
                    update("code", generateBranchCode(nameVal));
                  }
                }}
                required
              />
            </div>
            <div>
              <label className="label">Status</label>
              <select
                className="input"
                value={form.isActive ? "1" : "0"}
                onChange={(e) => update("isActive", e.target.value === "1")}
              >
                <option value="1">Active</option>
                <option value="0">Inactive</option>
              </select>
            </div>

            {/* Superbranch toggle */}
            <div className="md:col-span-2 flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
              <button
                type="button"
                role="switch"
                aria-checked={form.is_superbranch}
                onClick={() => update("is_superbranch", !form.is_superbranch)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 ${
                  form.is_superbranch ? "bg-brand" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    form.is_superbranch ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
              <div>
                <label
                  className="text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                  onClick={() => update("is_superbranch", !form.is_superbranch)}
                >
                  Superbranch
                </label>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {form.is_superbranch
                    ? "Users assigned here can also be given access to child branches."
                    : "This is a regular standalone branch."}
                </p>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="label">Stock Upload &amp; Opening Balances — Allowed User</label>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                Only the selected user (plus system admin) will be allowed to access Stock Upload and Opening Balances pages.
              </p>
              <select
                className="input"
                value={form.stock_upload_user_id}
                onChange={(e) => update("stock_upload_user_id", e.target.value)}
              >
                <option value="">-- Any authorised user --</option>
                {users.map((u) => (
                  <option key={u.id} value={String(u.id)}>
                    {u.username || u.name || `User #${u.id}`}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: Location & Contact */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
              <MapPin className="w-3.5 h-3.5" />
            </div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Location &amp; Contact
            </h2>
          </div>
          <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="label">Address</label>
              <input
                className="input"
                value={form.address}
                onChange={(e) => update("address", e.target.value)}
              />
            </div>
            <div>
              <label className="label">Location</label>
              <input
                className="input"
                value={form.location}
                onChange={(e) => update("location", e.target.value)}
              />
            </div>
            <div>
              <label className="label">City</label>
              <input
                className="input"
                value={form.city}
                onChange={(e) => update("city", e.target.value)}
              />
            </div>
            <div>
              <label className="label">State / Region</label>
              <input
                className="input"
                value={form.state}
                onChange={(e) => update("state", e.target.value)}
              />
            </div>
            <div>
              <label className="label">Postal Code</label>
              <input
                className="input"
                value={form.postal_code}
                onChange={(e) => update("postal_code", e.target.value)}
              />
            </div>
            <div>
              <label className="label">Country</label>
              <input
                className="input"
                value={form.country}
                onChange={(e) => update("country", e.target.value)}
              />
            </div>
            <div>
              <label className="label">Telephone</label>
              <input
                className="input"
                value={form.telephone}
                onChange={(e) => update("telephone", e.target.value)}
              />
            </div>
            <div className="md:col-span-2">
              <label className="label">Email</label>
              <input
                className="input"
                type="email"
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
              />
            </div>
            <div className="md:col-span-3">
              <label className="label">Remarks</label>
              <textarea
                className="input py-2 resize-none"
                rows={2}
                value={form.remarks}
                onChange={(e) => update("remarks", e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Sticky Bottom Action Dock */}
        <div className="sticky bottom-3 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-erp-md px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Required fields are marked with <span className="text-rose-500 font-bold">*</span>
          </span>
          <div className="flex items-center gap-2.5">
            <Link to={backPath} className="btn-secondary h-10 px-4 inline-flex items-center">
              Cancel
            </Link>
            <button
              type="submit"
              className="btn-primary h-10 px-6 inline-flex items-center gap-2"
              disabled={loading}
            >
              <Check className="w-4 h-4" />
              <span>{loading ? "Saving..." : isEdit ? "Update Branch" : "Create Branch"}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
