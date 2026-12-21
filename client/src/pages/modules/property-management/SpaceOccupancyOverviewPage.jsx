import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users, Calendar, ArrowLeft,
  Building2, DoorOpen, BarChart3
} from "lucide-react";
import { api } from "../../../api/client.js";

export default function SpaceOccupancyOverviewPage() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState({
    properties: 0,
    spaces: 0,
    occupiedSpaces: 0,
    tenants: 0,
    bookings: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
      api.get("/property-management/spaces").catch(() => ({ data: { data: [] } })),
      api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
      api.get("/property-management/space/room-bookings").catch(() => ({ data: { data: [] } })),
    ])
      .then(([pRes, sRes, tRes, bRes]) => {
        if (!mounted) return;
        const props = pRes.data?.data || [];
        const spaces = sRes.data?.data || [];
        const tenants = tRes.data?.data || [];
        const bookings = bRes.data?.data || [];
        const occupiedSpaces = spaces.filter(
          (s) => String(s.occupancy_status || s.status || "").toUpperCase() === "OCCUPIED"
        ).length;
        setSummary({
          properties: props.length,
          spaces: spaces.length,
          occupiedSpaces,
          tenants: tenants.length,
          bookings: bookings.length,
        });
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const occupancyRate =
    summary.spaces > 0 ? Math.round((summary.occupiedSpaces / summary.spaces) * 100) : 0;

  const cards = [
    {
      title: "Room & Space Bookings",
      badge: `${summary.bookings} Bookings`,
      description: "Meeting rooms, conference halls, and shared facility reservations.",
      path: "/property-management/bookings",
      cta: "Open Bookings",
      icon: <Calendar size={20} />,
      iconBg: "bg-gradient-to-br from-blue-500 to-indigo-600",
    },
    {
      title: "Tenant & Lease Occupancy",
      badge: `${summary.tenants} Tenants`,
      description: "Active tenant leases, unit allocations, and monthly service charges.",
      path: "/property-management/tenants",
      cta: "Open Tenants",
      icon: <Users size={20} />,
      iconBg: "bg-gradient-to-br from-violet-500 to-purple-600",
    },
    {
      title: "Spaces & Units Directory",
      badge: `${summary.spaces} Spaces`,
      description: "Floor zones, room dimensions, seat capacities, and unit occupancy status.",
      path: "/property-management/spaces",
      cta: "Open Directory",
      icon: <Building2 size={20} />,
      iconBg: "bg-gradient-to-br from-emerald-500 to-teal-600",
    },
    {
      title: "Occupancy & Vacancy Report",
      badge: `${occupancyRate}% Occupied`,
      description: "Portfolio utilization, vacant area, and rent yield with CSV/print export.",
      path: "/property-management/reports/occupancy-vacancy",
      cta: "View Report",
      icon: <BarChart3 size={20} />,
      iconBg: "bg-gradient-to-br from-amber-500 to-orange-600",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/property-management")}
            className="btn btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-sm"
          >
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <LayoutDashboard className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
              Space & Occupancy Overview
            </h1>
            <p className="text-slate-500 text-sm mt-0.5">
              Portfolio space utilization summary and quick navigation to bookings, leases, and unit directories.
            </p>
          </div>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Managed Properties", value: loading ? "—" : summary.properties, icon: <Building2 size={18} className="text-emerald-500" /> },
          { label: "Total Spaces / Units", value: loading ? "—" : summary.spaces, sub: `${summary.occupiedSpaces} occupied (${occupancyRate}%)`, icon: <DoorOpen size={18} className="text-blue-500" /> },
          { label: "Active Tenants", value: loading ? "—" : summary.tenants, icon: <Users size={18} className="text-violet-500" /> },
          { label: "Space Bookings", value: loading ? "—" : summary.bookings, icon: <Calendar size={18} className="text-amber-500" /> },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between"
          >
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{kpi.value}</div>
              {kpi.sub && <div className="text-[11px] text-slate-500 mt-0.5">{kpi.sub}</div>}
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">{kpi.icon}</div>
          </div>
        ))}
      </div>

      {/* Navigation Launchpad */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <div
            key={card.path}
            onClick={() => navigate(card.path)}
            className="card relative overflow-hidden rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md p-4 sm:p-5 border border-slate-200/90 dark:border-slate-800/90 shadow-smoky-card hover:shadow-smoky-lg hover:-translate-y-1 hover:border-brand-300/80 dark:hover:border-brand-500/50 transition-all duration-300 group cursor-pointer flex flex-col justify-between"
          >
            <div className="relative z-10">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div
                  className={`w-11 h-11 rounded-full flex items-center justify-center ${card.iconBg} shadow-sm group-hover:scale-110 transition-all duration-300 text-white shrink-0`}
                >
                  {card.icon}
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700/60">
                  {card.badge}
                </span>
              </div>
              <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors line-clamp-1 mb-1 tracking-tight">
                {card.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed min-h-[2rem]">
                {card.description}
              </p>
            </div>
            <div className="relative z-10 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-brand-700 dark:text-brand-300">
              <span>{card.cta}</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
