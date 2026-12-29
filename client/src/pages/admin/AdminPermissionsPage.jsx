import React, { useState, useEffect } from "react";
import { api } from "../../api/client.js";
import { toast } from "react-toastify";
import { useAuth } from "../../auth/AuthContext.jsx";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { MODULES_REGISTRY } from "../../data/modulesRegistry.js";

import { ArrowLeft, ChevronRight, Lock, ShieldCheck } from "lucide-react";

export default function AdminPermissionsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isSystemConfig = location.pathname.startsWith("/system-configuration");
  const moduleHome = isSystemConfig ? "/system-configuration" : "/administration";
  
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [superAdminId, setSuperAdminId] = useState(1);

  // Form State
  const [selectedUser, setSelectedUser] = useState("");
  const [selectedModule, setSelectedModule] = useState("");
  const [selectedFeature, setSelectedFeature] = useState("");

  useEffect(() => {
    fetchConfig();
    fetchUsers();
    fetchPermissions();
  }, []);

  const fetchConfig = async () => {
    try {
      const res = await api.get("/licenses/super-admin").catch(() => null);
      if (res?.data?.superAdminId) {
        setSuperAdminId(parseInt(res.data.superAdminId, 10));
      }
    } catch (err) {}
  };

  const fetchUsers = async () => {
    try {
      const res = await api.get("/admin/users");
      const d = res?.data;
      let items = [];
      if (Array.isArray(d)) items = d;
      else if (Array.isArray(d?.items)) items = d.items;
      else if (Array.isArray(d?.data?.items)) items = d.data.items;
      else if (Array.isArray(d?.data)) items = d.data;
      
      setUsers(items);
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || "Failed to load users");
    }
  };

  const fetchPermissions = async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/exclusive-permissions");
      setPermissions(res.data?.items || []);
    } catch (err) {
      toast.error("Failed to load permissions");
    } finally {
      setLoading(false);
    }
  };

  // Ensure only super admin can view
  if (user?.id !== superAdminId) {
    return (
      <div className="p-8 text-center">
        <h1 className="text-2xl font-bold text-red-500">Access Denied</h1>
        <p className="mt-4">Only Super Admin can access this page.</p>
        <button className="btn mt-6" onClick={() => navigate(-1)}>
          Go Back
        </button>
      </div>
    );
  }

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!selectedUser || !selectedModule || !selectedFeature) {
      toast.error("Please select a user, module, and feature");
      return;
    }
    setLoading(true);
    try {
      await api.post("/admin/exclusive-permissions", {
        user_id: selectedUser,
        module_key: selectedModule,
        feature_key: `${selectedModule}:${selectedFeature}`
      });
      toast.success("Permission granted successfully");
      window.dispatchEvent(new Event("rbac:changed"));
      setSelectedModule("");
      setSelectedFeature("");
      fetchPermissions();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to grant permission");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to revoke this permission?")) return;
    setLoading(true);
    try {
      await api.delete(`/admin/exclusive-permissions/${id}`);
      toast.success("Permission revoked");
      window.dispatchEvent(new Event("rbac:changed"));
      fetchPermissions();
    } catch (err) {
      toast.error("Failed to remove permission");
    } finally {
      setLoading(false);
    }
  };

  const exclusiveModules = Object.keys(MODULES_REGISTRY).filter(mKey => 
    (MODULES_REGISTRY[mKey]?.features || []).some(f => f.isExclusive)
  );

  const availableFeatures = selectedModule 
    ? (MODULES_REGISTRY[selectedModule]?.features || []).filter(f => f.isExclusive) 
    : [];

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
          Admin Permissions
        </span>
      </nav>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white dark:bg-slate-900 px-4 py-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/70 border border-brand-100 dark:border-brand-900 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Admin Permissions
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Exclusively grant restricted pages to specific users (hidden from Role Setup)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate(moduleHome)}
          className="btn-secondary h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Grant Permission
              </h2>
            </div>
            <form onSubmit={handleAssign} className="p-4 space-y-3">
              <div>
                <label className="label">User</label>
                <select
                  className="input"
                  value={selectedUser}
                  onChange={(e) => setSelectedUser(e.target.value)}
                  required
                >
                  <option value="">Select User...</option>
                  {users.map(u => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.username})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label">Module</label>
                <select
                  className="input"
                  value={selectedModule}
                  onChange={(e) => {
                    setSelectedModule(e.target.value);
                    setSelectedFeature("");
                  }}
                  required
                >
                  <option value="">Select Module...</option>
                  {exclusiveModules.map(mKey => (
                    <option key={mKey} value={mKey}>
                      {MODULES_REGISTRY[mKey].name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedModule && (
                <div>
                  <label className="label">Page (Feature)</label>
                  <select
                    className="input"
                    value={selectedFeature}
                    onChange={(e) => setSelectedFeature(e.target.value)}
                    required
                  >
                    <option value="">Select Page...</option>
                    {availableFeatures.map(f => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full h-10 mt-2"
              >
                {loading ? "Saving..." : "Grant Permission"}
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-8">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Assigned Exclusive Permissions
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {permissions.length} assigned
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="table w-full">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Module</th>
                    <th>Feature (Page)</th>
                    <th>Granted On</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {permissions.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center py-8 text-slate-500">
                        No exclusive page permissions found.
                      </td>
                    </tr>
                  ) : (
                    permissions.map(p => (
                      <tr key={p.id}>
                        <td>
                          <div className="font-medium text-slate-900 dark:text-slate-100">{p.full_name}</div>
                          <div className="text-xs text-slate-500">@{p.username}</div>
                        </td>
                        <td>{MODULES_REGISTRY[p.module_key]?.name || p.module_key}</td>
                        <td>
                          {
                            MODULES_REGISTRY[p.module_key]?.features?.find(f => f.key === p.feature_key.split(':')[1])?.label 
                            || p.feature_key.split(':')[1]
                          }
                        </td>
                        <td className="whitespace-nowrap">{new Date(p.created_at).toLocaleString()}</td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete(p.id)}
                            className="text-rose-600 hover:text-rose-700 text-xs font-semibold"
                            disabled={loading}
                          >
                            Revoke
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
