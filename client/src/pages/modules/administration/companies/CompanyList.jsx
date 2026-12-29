/**
 * @fileoverview CompanyList component.
 * Provides functionality for CompanyList.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Building2, ChevronRight, Plus, Search } from "lucide-react";
import { api } from "api/client";
import { useAuth } from "@/auth/AuthContext.jsx";
import { useViewMode } from "@/hooks/useViewMode";
import ViewToggle from "@/components/ViewToggle";

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function CompanyList() {
  const [viewMode, setViewMode] = useViewMode();
  const { user } = useAuth();
  const location = useLocation();
  const isSystemConfig = location.pathname.startsWith("/system-configuration");
  const moduleHome = isSystemConfig ? "/system-configuration" : "/administration";
  const basePath = isSystemConfig ? "/system-configuration/companies" : "/administration/companies";
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    fetchCompanies();
  }, []);

  const fetchCompanies = async () => {
    try {
      setLoading(true);
      const res = await api.get("/admin/companies");
      setItems(res.data.items || []);
    } catch (err) {
      setError(err.message || "Failed to fetch companies");
    } finally {
      setLoading(false);
    }
  };

  if (
    Number(user?.id) !== 1 &&
    !user?.isSuperAdmin &&
    Number(user?.role_id) !== 1 &&
    Number(user?.roleId) !== 1
  ) {
    return (
      <div className="p-8 text-center">
        <h2 className="text-2xl font-bold text-red-600 mb-4">Access Denied</h2>
        <p className="text-slate-600 dark:text-slate-400">
          You do not have permission to view the Company Setup page.
        </p>
      </div>
    );
  }

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((c) =>
      [c.code, c.name, c.created_by_name]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [items, search]);

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-8">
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
        <span className="text-slate-800 dark:text-slate-200 font-semibold">
          Company Setup
        </span>
      </nav>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white dark:bg-slate-900 px-4 py-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/70 border border-brand-100 dark:border-brand-900 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Company Setup
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage company profiles, branding, and fiscal settings
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Link
            to={moduleHome}
            className="btn-secondary h-9 px-3.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </Link>
          <Link
            to={`${basePath}/new`}
            className="btn-primary h-9 px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>New Company</span>
          </Link>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-900/50">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              className="input pl-9 h-9 text-xs w-full"
              placeholder="Search companies by code or name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="text-center py-8 text-sm text-slate-500">Loading...</div>
          ) : error ? (
            <div className="text-rose-600 p-4 text-sm">{error}</div>
          ) : (
            <table className={"table " + (viewMode === "grid" ? "table-grid-mode" : "")}>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Status</th>
                  <th>Created By</th>
                  <th>Created Date</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center py-8 text-slate-500">
                      No companies found.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((c) => (
                    <tr key={c.id}>
                      <td className="font-mono font-medium">{c.code}</td>
                      <td className="font-medium text-slate-900 dark:text-slate-100">{c.name}</td>
                      <td>
                        {c.is_active ? (
                          <span className="badge badge-success">Active</span>
                        ) : (
                          <span className="badge badge-error">Inactive</span>
                        )}
                      </td>
                      <td>{c.created_by_name || "-"}</td>
                      <td className="whitespace-nowrap">
                        {c.created_at ? new Date(c.created_at).toLocaleDateString() : "-"}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <Link
                          to={`${basePath}/${c.id}`}
                          className="btn btn-sm btn-secondary"
                        >
                          Edit
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
