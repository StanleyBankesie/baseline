import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Globe, Key, Lock, Unlock, Users } from "lucide-react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";

export default function PropertyPortalAccessPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("owners");
  const [tenants, setTenants] = useState([]);
  const [owners, setOwners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await api.get("/property-management/pm/portal-access");
      setTenants(res.data?.data?.tenants || []);
      setOwners(res.data?.data?.owners || []);
    } catch (err) {
      const message = err?.response?.data?.message || "Failed to load portal access directory";
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleTenant = async (t, patch) => {
    await api.put(`/property-management/pm/portal-access/tenants/${t.id}`, patch);
    toast.success("Tenant portal access updated");
    loadData();
  };

  const toggleOwner = async (o, patch) => {
    await api.put(`/property-management/pm/portal-access/owners/${o.id}`, patch);
    toast.success("Owner portal access updated");
    loadData();
  };

  const setOwnerTempPassword = async (o) => {
    const pwd = window.prompt(`Enter temporary password for ${o.owner_name} (min 6 chars):`);
    if (!pwd || pwd.length < 6) return;
    await api.put(`/property-management/pm/portal-access/owners/${o.id}`, { temporary_password: pwd });
    toast.success(`Password set & portal enabled for ${o.owner_name}`);
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate("/property-management")} className="btn btn-secondary btn-sm">
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="w-6 h-6 text-sky-500" /> Tenant &amp; Owner Portal Access
            </h1>
            <p className="text-xs text-slate-500">Enable, lock, and provision login access for standalone Tenant Portal &amp; Owner Portal apps.</p>
          </div>
        </div>
      </div>

      <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => setTab("owners")}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${tab === "owners" ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs" : "text-slate-500"}`}
        >
          <Users size={14} /> Owner Portal ({owners.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("tenants")}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${tab === "tenants" ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs" : "text-slate-500"}`}
        >
          <Users size={14} /> Tenant Portal ({tenants.length})
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
        {tab === "owners" ? (
          <table className="table w-full text-xs">
            <thead>
              <tr>
                <th>Owner Code</th>
                <th>Owner Name</th>
                <th>Email / Phone</th>
                <th>Portal Enabled</th>
                <th>Password Set</th>
                <th>Last Login</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="text-center py-8 text-slate-400">Loading...</td></tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-rose-600">
                    <p>{loadError}</p>
                    <button type="button" onClick={loadData} className="btn btn-outline btn-xs mt-2">Retry</button>
                  </td>
                </tr>
              ) : owners.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-8 text-slate-400">No property owners found.</td></tr>
              ) : (
                owners.map((o) => (
                  <tr key={o.id}>
                    <td className="font-mono">{o.owner_code || `OWN-${o.id}`}</td>
                    <td className="font-semibold">{o.owner_name}</td>
                    <td>{o.email || o.phone || "—"}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => toggleOwner(o, { portal_enabled: !o.portal_enabled })}
                        className={`badge badge-xs cursor-pointer ${o.portal_enabled ? "badge-success" : "badge-ghost"}`}
                      >
                        {o.portal_enabled ? "Enabled" : "Disabled"}
                      </button>
                    </td>
                    <td>{o.portal_password_setup ? "Yes" : "Pending"}</td>
                    <td className="font-mono">{o.last_login_at ? String(o.last_login_at).slice(0, 16).replace("T", " ") : "Never"}</td>
                    <td className="text-right space-x-1">
                      <button type="button" onClick={() => setOwnerTempPassword(o)} className="btn btn-outline btn-xs gap-1">
                        <Key size={12} /> Set Password
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleOwner(o, { portal_locked: !o.portal_locked })}
                        className="btn btn-ghost btn-xs"
                      >
                        {o.portal_locked ? <Unlock size={13} className="text-emerald-500" /> : <Lock size={13} className="text-rose-500" />}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="table w-full text-xs">
            <thead>
              <tr>
                <th>Tenant Name</th>
                <th>Property</th>
                <th>Email / Phone</th>
                <th>Portal Enabled</th>
                <th>Password Set</th>
                <th>Last Login</th>
                <th className="text-right">Lock</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="text-center py-8 text-slate-400">Loading...</td></tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-rose-600">
                    <p>{loadError}</p>
                    <button type="button" onClick={loadData} className="btn btn-outline btn-xs mt-2">Retry</button>
                  </td>
                </tr>
              ) : tenants.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-8 text-slate-400">No tenants found.</td></tr>
              ) : (
                tenants.map((t) => (
                  <tr key={t.id}>
                    <td className="font-semibold">{t.tenant_name}</td>
                    <td>{t.property_name || "—"}</td>
                    <td>{t.contact_email || t.contact_phone || "—"}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => toggleTenant(t, { portal_enabled: !t.portal_enabled })}
                        className={`badge badge-xs cursor-pointer ${t.portal_enabled ? "badge-success" : "badge-ghost"}`}
                      >
                        {t.portal_enabled ? "Enabled" : "Disabled"}
                      </button>
                    </td>
                    <td>{t.password_setup ? "Yes" : "Pending"}</td>
                    <td className="font-mono">{t.last_login_at ? String(t.last_login_at).slice(0, 16).replace("T", " ") : "Never"}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => toggleTenant(t, { is_locked: !t.is_locked })}
                        className="btn btn-ghost btn-xs"
                      >
                        {t.is_locked ? <Unlock size={13} className="text-emerald-500" /> : <Lock size={13} className="text-rose-500" />}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
