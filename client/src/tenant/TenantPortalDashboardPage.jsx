import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, ReceiptText, Wallet } from "lucide-react";
import logoClear from "../assets/resources/OMNISUITE_LOGO_CLEAR.png";
import tenantApi, { clearTenantToken } from "./tenantClient.js";

export default function TenantPortalDashboardPage() {
  const navigate = useNavigate();
  const [customer, setCustomer] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([tenantApi.get("/me"), tenantApi.get("/dashboard")])
      .then(([profile, dashboard]) => {
        if (!active) return;
        setCustomer(profile.data.customer);
        setStats(dashboard.data.stats);
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.message || "We couldn't load your tenant account. Please try again.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await tenantApi.post("/auth/logout");
    } catch (err) {
      setError(err.response?.data?.message || "The session could not be closed on the server.");
      return;
    }
    clearTenantToken();
    navigate("/tenant/login", { replace: true });
  };

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 text-slate-100 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <header className="flex items-center justify-between border-b border-slate-800 pb-5">
          <div className="flex items-center gap-3">
            <img src={logoClear} alt="OmniSuite" className="h-10 w-10 rounded-xl border border-teal-400/25 bg-teal-500/10 p-1.5" />
            <div>
              <h1 className="font-semibold text-white">Tenant Portal</h1>
              <p className="text-sm text-slate-400">Account overview</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 transition hover:border-slate-500 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-400"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </header>

        <section className="py-8">
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {customer ? `Welcome, ${customer.customer_name}` : "Your account"}
          </h2>
          <p className="mt-2 text-sm text-slate-400">View your tenancy and service bill summary.</p>
        </section>

        {error && (
          <p role="alert" className="mb-5 rounded-xl border border-rose-400/25 bg-rose-400/10 p-3 text-sm text-rose-200">
            {error}
          </p>
        )}

        {loading ? (
          <p role="status" className="text-sm text-slate-400">Loading your account…</p>
        ) : stats ? (
          <section aria-label="Tenant account summary" className="grid gap-4 sm:grid-cols-2">
            <Summary label="Service bills" value={stats.total_bills} icon={ReceiptText} />
            <Summary label="Outstanding balance" value={Number(stats.total_outstanding || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} icon={Wallet} />
          </section>
        ) : null}
      </div>
    </main>
  );
}

function Summary({ label, value, icon: Icon }) {
  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <div className="flex items-center gap-3 text-slate-400">
        <Icon className="h-5 w-5 text-teal-300" />
        <h3 className="text-sm font-medium">{label}</h3>
      </div>
      <p className="mt-4 text-2xl font-semibold tabular-nums text-white">{value ?? 0}</p>
    </article>
  );
}
