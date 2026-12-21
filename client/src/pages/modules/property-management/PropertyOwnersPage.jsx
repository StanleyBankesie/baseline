import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Building2, DollarSign, Plus, UserCheck, Users } from "lucide-react";
import { api } from "../../../api/client.js";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";
import PropertyOwnersTab from "./components/PropertyOwnersTab.jsx";

const fmtNum = (n) =>
  Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function PropertyOwnersPage() {
  const [properties, setProperties] = useState([]);
  const [owners, setOwners] = useState([]);
  const [distributions, setDistributions] = useState([]);
  const [registerTrigger, setRegisterTrigger] = useState(0);

  const loadSummary = useCallback(async () => {
    const [pRes, oRes, dRes] = await Promise.all([
      api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
      api.get("/property-management/pm/owners").catch(() => ({ data: { data: [] } })),
      api.get("/property-management/pm/owner-distributions").catch(() => ({ data: { data: [] } })),
    ]);
    setProperties(Array.isArray(pRes.data?.data) ? pRes.data.data : []);
    setOwners(Array.isArray(oRes.data?.data) ? oRes.data.data : []);
    setDistributions(Array.isArray(dRes.data?.data) ? dRes.data.data : []);
  }, []);

  useEffect(() => {
    loadSummary();
    const id = setInterval(loadSummary, 30000);
    return () => clearInterval(id);
  }, [loadSummary]);

  const stats = useMemo(() => {
    const corporate = owners.filter((o) => o.owner_type === "CORPORATE").length;
    const portalEnabled = owners.filter((o) => Boolean(o.portal_enabled)).length;
    const totalDist = distributions.reduce(
      (sum, d) => sum + Number(d.net_distribution || 0),
      0
    );
    return {
      totalOwners: owners.length,
      corporate,
      portalEnabled,
      totalDist,
    };
  }, [owners, distributions]);

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/property-management"
            className="btn btn-secondary btn-sm gap-1.5"
            title="Back to Property Management"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Property Owners &amp; Distributions
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Manage individual and corporate property owners, co-ownership splits, management fees, and periodic payout distributions.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setRegisterTrigger((n) => n + 1)}
          className="btn btn-primary btn-sm gap-1.5"
        >
          <Plus size={14} /> Register Owner
        </button>
      </div>

      {/* Application Default Page Cards */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">
        {[
          {
            label: "Registered Owners",
            val: stats.totalOwners,
            icon: <Users size={20} className="stroke-[2.5]" />,
            color: "bg-sky-600 dark:bg-sky-500 text-white",
          },
          {
            label: "Corporate Owners",
            val: stats.corporate,
            icon: <Building2 size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700 text-white",
          },
          {
            label: "Portal Enabled",
            val: stats.portalEnabled,
            icon: <UserCheck size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500 text-white",
          },
          {
            label: "Net Distributions",
            val: fmtNum(stats.totalDist),
            icon: <DollarSign size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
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

      <PropertyOwnersTab
        properties={properties}
        hideRegisterButton={true}
        registerTrigger={registerTrigger}
        onOwnerSaved={loadSummary}
      />
    </div>
  );
}
