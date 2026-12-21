import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowLeft, CalendarClock, CheckCircle2, Clock, Search, Receipt, TrendingUp } from "lucide-react";
import { toast } from "react-toastify";
import { api } from "../../../api/client.js";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";

const fmtNum = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function LeaseRenewalsRentRollPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [tenants, setTenants] = useState([]);
  const [properties, setProperties] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [renewTarget, setRenewTarget] = useState(null);
  const [renewForm, setRenewForm] = useState({
    lease_end_date: "",
    monthly_rent: "",
    escalation_pct: "5",
  });
  const [saving, setSaving] = useState(false);
  const [generatingInvoices, setGeneratingInvoices] = useState(false);
  const [billingPeriod, setBillingPeriod] = useState(new Date().toISOString().slice(0, 7));

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const [tRes, pRes] = await Promise.all([
        api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
      ]);
      setTenants(Array.isArray(tRes.data?.data) ? tRes.data.data : tRes.data?.items || []);
      setProperties(Array.isArray(pRes.data?.data) ? pRes.data.data : pRes.data?.items || []);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const intervalId = setInterval(() => loadData({ silent: true }), 30000);
    const onFocus = () => loadData({ silent: true });
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
    };
  }, [loadData]);

  const propertyMap = useMemo(() => {
    const map = {};
    properties.forEach((p) => {
      map[String(p.id)] = p.name || p.property_name || `Property #${p.id}`;
    });
    return map;
  }, [properties]);

  const enrichedTenants = useMemo(() => {
    const now = new Date();
    return tenants.map((t) => {
      const end = t.lease_end_date ? new Date(t.lease_end_date) : null;
      let daysRemaining = null;
      let renewalState = "ACTIVE";
      if (end && !Number.isNaN(end.getTime())) {
        daysRemaining = Math.ceil((end.getTime() - now.getTime()) / 86400000);
        if (daysRemaining < 0) renewalState = "EXPIRED";
        else if (daysRemaining <= 30) renewalState = "EXPIRING_30";
        else if (daysRemaining <= 90) renewalState = "EXPIRING_90";
      }
      const monthlyRent = Number(t.monthly_rent || t.rent_amount || 0);
      return {
        ...t,
        propertyLabel: t.property_name || propertyMap[String(t.property_id)] || "—",
        monthlyRent,
        annualRent: monthlyRent * 12,
        daysRemaining,
        renewalState,
      };
    });
  }, [tenants, propertyMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedTenants.filter((t) => {
      if (statusFilter !== "ALL" && t.renewalState !== statusFilter) return false;
      if (!q) return true;
      return (
        String(t.tenant_name || t.name || "").toLowerCase().includes(q) ||
        String(t.propertyLabel || "").toLowerCase().includes(q) ||
        String(t.space_name || t.unit_no || "").toLowerCase().includes(q)
      );
    });
  }, [enrichedTenants, search, statusFilter]);

  const totals = useMemo(() => {
    const monthly = filtered.reduce((s, t) => s + t.monthlyRent, 0);
    const expiringSoon = enrichedTenants.filter(
      (t) => t.renewalState === "EXPIRING_30" || t.renewalState === "EXPIRING_90"
    ).length;
    const expired = enrichedTenants.filter((t) => t.renewalState === "EXPIRED").length;
    return { monthly, annual: monthly * 12, expiringSoon, expired };
  }, [filtered, enrichedTenants]);

  const openRenewModal = (tenant) => {
    const baseEnd = tenant.lease_end_date ? new Date(tenant.lease_end_date) : new Date();
    const nextEnd = new Date(baseEnd);
    nextEnd.setFullYear(nextEnd.getFullYear() + 1);
    const esc = 5;
    const suggestedRent = Math.round(tenant.monthlyRent * (1 + esc / 100) * 100) / 100;
    setRenewTarget(tenant);
    setRenewForm({
      lease_end_date: nextEnd.toISOString().slice(0, 10),
      monthly_rent: String(suggestedRent || tenant.monthlyRent || 0),
      escalation_pct: String(esc),
    });
  };

  const handleGenerateInvoices = async () => {
    setGeneratingInvoices(true);
    try {
      const res = await api.post("/property-management/pm/rent-invoices/generate", {
        billing_period: billingPeriod,
      });
      const { generated = 0, skipped = 0 } = res.data || {};
      toast.success(`Rent invoices for ${billingPeriod}: ${generated} generated, ${skipped} skipped (already billed or zero rent).`);
      loadData({ silent: true });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to generate rent invoices");
    } finally {
      setGeneratingInvoices(false);
    }
  };

  const handleRenewSubmit = async (e) => {
    e.preventDefault();
    if (!renewTarget) return;
    setSaving(true);
    try {
      await api.post(`/property-management/pm/tenants/${renewTarget.id}/amend-lease`, {
        amendment_type: "RENEWAL",
        new_end_date: renewForm.lease_end_date,
        new_rent: Number(renewForm.monthly_rent || 0),
        escalation_pct: Number(renewForm.escalation_pct || 0),
        notes: `Renewed with ${renewForm.escalation_pct || 0}% escalation`,
      });
      toast.success("Lease renewed and amendment history recorded");
      setRenewTarget(null);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to renew lease");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/property-management" className="btn btn-secondary btn-sm gap-1.5" title="Back to Property Management">
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Lease Renewals & Rent Roll
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Track scheduled monthly/annual rent, upcoming lease expirations, and process renewals.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            className="input input-bordered input-sm"
            value={billingPeriod}
            onChange={(e) => setBillingPeriod(e.target.value)}
            title="Billing Period"
          />
          <button
            type="button"
            onClick={handleGenerateInvoices}
            disabled={generatingInvoices}
            className="btn btn-primary btn-sm gap-1.5"
          >
            <Receipt className="w-3.5 h-3.5" />
            {generatingInvoices ? "Generating..." : "Generate Rent Invoices"}
          </button>
        </div>
      </div>

      {/* Application Default Page Cards */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">
        {[
          {
            label: "Monthly Rent Roll",
            val: fmtNum(totals.monthly),
            icon: <Receipt size={20} className="stroke-[2.5]" />,
            color: "bg-sky-600 dark:bg-sky-500 text-white",
          },
          {
            label: "Annualized Rent",
            val: fmtNum(totals.annual),
            icon: <TrendingUp size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
          },
          {
            label: "Expiring Within 90 Days",
            val: totals.expiringSoon,
            icon: <Clock size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500 text-white",
          },
          {
            label: "Expired Leases",
            val: totals.expired,
            icon: <AlertTriangle size={20} className="stroke-[2.5]" />,
            color: "bg-rose-600 text-white",
          },
        ].map((stat, i) => (
          <div
            key={i}
            className="card p-6 min-h-[160px] flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {stat.label}
              </p>
              <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
                {stat.val}
              </p>
            </div>
            <div className={`p-3 rounded-full text-white ${stat.color} shadow-sm`}>
              {stat.icon}
            </div>
          </div>
        ))}
      </MobileMovingCarousel>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            className="input input-bordered input-sm w-full pl-9"
            placeholder="Search tenant, property, or unit..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="select select-bordered select-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="ALL">All Leases</option>
          <option value="EXPIRING_30">Expiring in 30 Days</option>
          <option value="EXPIRING_90">Expiring in 90 Days</option>
          <option value="EXPIRED">Expired</option>
          <option value="ACTIVE">Active (&gt; 90 Days)</option>
        </select>
      </div>

      {/* Rent Roll Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table table-sm w-full">
            <thead>
              <tr>
                <th>Tenant</th>
                <th>Property / Unit</th>
                <th>Lease End</th>
                <th>Status</th>
                <th className="text-right">Monthly Rent</th>
                <th className="text-right">Annual Rent</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-500">
                    {loading ? "Loading rent roll..." : "No matching leases found."}
                  </td>
                </tr>
              ) : (
                filtered.map((t) => (
                  <tr key={t.id}>
                    <td className="font-medium text-slate-900 dark:text-white">
                      {t.tenant_name || t.name || `Tenant #${t.id}`}
                    </td>
                    <td className="text-xs text-slate-500">
                      {t.propertyLabel}
                      {t.space_name || t.unit_no ? ` • ${t.space_name || t.unit_no}` : ""}
                    </td>
                    <td className="text-xs font-mono">
                      {t.lease_end_date ? String(t.lease_end_date).slice(0, 10) : "—"}
                    </td>
                    <td>
                      {t.renewalState === "EXPIRED" ? (
                        <span className="badge badge-error badge-xs">Expired</span>
                      ) : t.renewalState === "EXPIRING_30" ? (
                        <span className="badge badge-warning badge-xs">Due {t.daysRemaining}d</span>
                      ) : t.renewalState === "EXPIRING_90" ? (
                        <span className="badge badge-info badge-xs">{t.daysRemaining}d left</span>
                      ) : (
                        <span className="badge badge-success badge-xs">Active</span>
                      )}
                    </td>
                    <td className="text-right font-mono">{fmtNum(t.monthlyRent)}</td>
                    <td className="text-right font-mono">{fmtNum(t.annualRent)}</td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openRenewModal(t)}
                          className="btn btn-xs btn-outline gap-1"
                        >
                          <CalendarClock className="w-3 h-3" />
                          Renew
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate("/property-management/servicebilling/new")}
                          className="btn btn-xs btn-primary gap-1"
                        >
                          <Receipt className="w-3 h-3" />
                          Bill
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Renew Lease Modal */}
      {renewTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleRenewSubmit}
            className="bg-white dark:bg-slate-900 rounded-xl shadow-xl max-w-md w-full p-5 space-y-4 border border-slate-200 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                Renew Lease
              </h2>
              <button
                type="button"
                onClick={() => setRenewTarget(null)}
                className="btn btn-ghost btn-xs"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Tenant: <span className="font-semibold text-slate-700 dark:text-slate-200">{renewTarget.tenant_name || renewTarget.name}</span>
            </p>
            <div>
              <label className="label text-xs font-semibold">New Lease End Date</label>
              <input
                type="date"
                required
                className="input input-bordered input-sm w-full"
                value={renewForm.lease_end_date}
                onChange={(e) => setRenewForm((f) => ({ ...f, lease_end_date: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label text-xs font-semibold">Escalation %</label>
                <input
                  type="number"
                  step="0.1"
                  className="input input-bordered input-sm w-full"
                  value={renewForm.escalation_pct}
                  onChange={(e) => {
                    const pct = Number(e.target.value || 0);
                    const nextRent = Math.round(renewTarget.monthlyRent * (1 + pct / 100) * 100) / 100;
                    setRenewForm((f) => ({
                      ...f,
                      escalation_pct: e.target.value,
                      monthly_rent: String(nextRent),
                    }));
                  }}
                />
              </div>
              <div>
                <label className="label text-xs font-semibold">New Monthly Rent</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  className="input input-bordered input-sm w-full"
                  value={renewForm.monthly_rent}
                  onChange={(e) => setRenewForm((f) => ({ ...f, monthly_rent: e.target.value }))}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRenewTarget(null)} className="btn btn-ghost btn-sm">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
                {saving ? "Saving..." : "Confirm Renewal"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
