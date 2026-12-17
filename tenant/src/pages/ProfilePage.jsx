import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import tenantApi from "../api/client.js";
import { toast } from "react-toastify";
import { User, Mail, Phone, Building2, Lock, ArrowLeft } from "lucide-react";

export default function ProfilePage() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const token = localStorage.getItem("tenant_portal_token");
  const navigate = useNavigate();

  useEffect(() => {
    tenantApi
      .me(token)
      .then((res) => setUser(res.data.customer || res.data.tenant || res.data || null))
      .catch(() => toast.error("Failed to load profile"))
      .finally(() => setLoading(false));
  }, [token]);

  const handleLogout = () => {
    localStorage.removeItem("tenant_portal_token");
    navigate("/login", { replace: true });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">Loading profile...</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-2">
        <ArrowLeft size={18} className="text-slate-400 hover:text-slate-600 cursor-pointer" onClick={() => navigate("/")} />
        <Link to="/" className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
          Back to Dashboard
        </Link>
      </div>

      <div className="card p-6">
        <div className="flex items-center gap-4 mb-6">
          <div className="w-16 h-16 bg-brand-600 rounded-2xl flex items-center justify-center text-white text-2xl font-bold">
            {(user?.tenant_name || "T").charAt(0).toUpperCase()}
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {user?.tenant_name || "Tenant"}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {user?.tenant_type || "Tenant"} • {user?.property_name || "Property"}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <User size={20} className="text-slate-400" />
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Tenant Name</p>
              <p className="text-sm text-slate-900 dark:text-white">{user?.tenant_name}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <Mail size={20} className="text-slate-400" />
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Email</p>
              <p className="text-sm text-slate-900 dark:text-white">{user?.contact_email || "—"}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <Phone size={20} className="text-slate-400" />
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Phone</p>
              <p className="text-sm text-slate-900 dark:text-white">{user?.contact_phone || "—"}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <Building2 size={20} className="text-slate-400" />
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Property</p>
              <p className="text-sm text-slate-900 dark:text-white">{user?.property_name || "—"}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <Lock size={20} className="text-slate-400" />
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Monthly Rent</p>
              <p className="text-sm text-slate-900 dark:text-white">
                ₵{Number(user?.monthly_rent || 0).toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={handleLogout}
            className="w-full py-3 px-4 text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            <Lock size={18} /> Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
