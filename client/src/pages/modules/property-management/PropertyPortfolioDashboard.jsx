import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  BarChart3,
  Building2,
  CalendarCheck,
  CreditCard,
  DoorOpen,
  FileCheck2,
  PieChart,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { api } from "../../../api/client.js";
import { loadChartJs } from "@/lib/loadChartJs.js";

const fmtNum = (n) =>
  Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });

const fmtCurrency = (n) =>
  Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

/**
 * Reusable Chart.js canvas wrapper that handles lifecycle, responsiveness, and dark/light tooltips.
 */
function ChartCanvas({ type, data, options, height = 270 }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    loadChartJs()
      .then((Chart) => {
        if (!mounted || !canvasRef.current) return;
        if (chartRef.current) {
          chartRef.current.destroy();
          chartRef.current = null;
        }
        const ctx = canvasRef.current.getContext("2d");
        chartRef.current = new Chart(ctx, {
          type,
          data,
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            ...options,
          },
        });
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [type, JSON.stringify(data), JSON.stringify(options)]);

  return (
    <div style={{ height }} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  icon: Icon,
  accentClass = "text-cyan-600 bg-cyan-500/10 border-cyan-500/20",
  badgeText,
  metrics = [],
  empty = false,
  emptyText = "No process data recorded yet.",
  children,
}) {
  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3.5">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${accentClass}`}
          >
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>
        {badgeText && (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700 shrink-0">
            {badgeText}
          </span>
        )}
      </div>

      {metrics.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5">
          {metrics.map((m, idx) => (
            <div
              key={idx}
              className="rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 px-3 py-2"
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                {m.label}
              </div>
              <div
                className={`text-sm font-extrabold mt-0.5 truncate ${
                  m.tone || "text-slate-900 dark:text-white"
                }`}
              >
                {m.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {empty ? (
        <div className="h-[250px] flex items-center justify-center text-xs text-slate-400 italic border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
          {emptyText}
        </div>
      ) : (
        <div className="flex-1 min-h-0">{children}</div>
      )}
    </div>
  );
}

export default function PropertyPortfolioDashboard() {
  const [loading, setLoading] = useState(true);
  const [selectedPropertyId, setSelectedPropertyId] = useState("ALL");

  const [properties, setProperties] = useState([]);
  const [spaces, setSpaces] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [bills, setBills] = useState([]);
  const [onboarding, setOnboarding] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [slaPolicies, setSlaPolicies] = useState([]);
  const [slaCompliance, setSlaCompliance] = useState([]);
  const [pmAnalytics, setPmAnalytics] = useState({
    depositLiability: 0,
    totalExpenses: 0,
    totalMarketValuation: 0,
    totalAcquisitionCost: 0,
    lettingPipeline: [],
    inspectionsSummary: [],
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [pRes, sRes, tRes, cRes, bRes, oRes, bkRes, spRes, scRes, pmRes] =
        await Promise.all([
          api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
          api.get("/property-management/spaces").catch(() => ({ data: { data: [] } })),
          api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
          api.get("/property-management/contracts").catch(() => ({ data: { data: [] } })),
          api.get("/property-management/service-bills").catch(() => ({ data: { items: [] } })),
          api.get("/property-management/onboarding").catch(() => ({ data: { data: [] } })),
          api.get("/property-management/space/room-bookings").catch(() => ({ data: { data: [] } })),
          api.get("/property-management/sla-policies").catch(() => ({ data: { data: [] } })),
          api.get("/property-management/reports/sla-compliance").catch(() => ({ data: { data: [] } })),
          api.get(`/property-management/pm/analytics?property_id=${encodeURIComponent(selectedPropertyId)}`).catch(() => ({ data: { data: {} } })),
        ]);

      const extract = (res) =>
        Array.isArray(res?.data?.data)
          ? res.data.data
          : Array.isArray(res?.data?.items)
          ? res.data.items
          : Array.isArray(res?.data)
          ? res.data
          : [];

      setProperties(extract(pRes));
      setSpaces(extract(sRes));
      setTenants(extract(tRes));
      setContracts(extract(cRes));
      setBills(extract(bRes));
      setOnboarding(extract(oRes));
      setBookings(extract(bkRes));
      setSlaPolicies(extract(spRes));
      setSlaCompliance(extract(scRes));
      if (pmRes?.data?.data) {
        setPmAnalytics((prev) => ({ ...prev, ...pmRes.data.data }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedPropertyId]);

  const matchesProp = (item) =>
    selectedPropertyId === "ALL" ||
    String(item?.property_id || "") === String(selectedPropertyId);

  const filteredSpaces = useMemo(
    () => spaces.filter(matchesProp),
    [spaces, selectedPropertyId]
  );
  const filteredTenants = useMemo(
    () => tenants.filter(matchesProp),
    [tenants, selectedPropertyId]
  );
  const filteredContracts = useMemo(
    () => contracts.filter(matchesProp),
    [contracts, selectedPropertyId]
  );
  const filteredBills = useMemo(
    () => bills.filter(matchesProp),
    [bills, selectedPropertyId]
  );
  const filteredOnboarding = useMemo(
    () => onboarding.filter(matchesProp),
    [onboarding, selectedPropertyId]
  );
  const filteredBookings = useMemo(
    () => bookings.filter(matchesProp),
    [bookings, selectedPropertyId]
  );

  // 1. Space Occupancy & Utilization
  const occupancyAnalytics = useMemo(() => {
    let occupied = 0;
    let vacant = 0;
    let maintenance = 0;
    let totalArea = 0;
    let occupiedArea = 0;

    filteredSpaces.forEach((s) => {
      const st = String(s.status || "").toUpperCase();
      const area = Number(s.area_sqft || s.floor_area || s.area || 0);
      totalArea += area;
      if (st === "OCCUPIED" || s.is_occupied) {
        occupied += 1;
        occupiedArea += area;
      } else if (st === "MAINTENANCE" || st === "UNDER_MAINTENANCE" || st === "RESERVED") {
        maintenance += 1;
      } else {
        vacant += 1;
      }
    });

    const total = filteredSpaces.length;
    const rate = total > 0 ? Math.round((occupied / total) * 100) : 0;

    return {
      total,
      occupied,
      vacant,
      maintenance,
      rate,
      totalArea,
      occupiedArea,
      chartData: {
        labels: ["Occupied Units", "Vacant Units", "Maintenance / Reserved"],
        datasets: [
          {
            data: [occupied, vacant, maintenance],
            backgroundColor: ["#10b981", "#f59e0b", "#64748b"],
            borderWidth: 2,
            borderColor: "#ffffff",
            hoverOffset: 6,
          },
        ],
      },
    };
  }, [filteredSpaces]);

  // 2. Rent Roll & Occupancy by Property
  const propertyRentChart = useMemo(() => {
    const targetProps =
      selectedPropertyId === "ALL"
        ? properties
        : properties.filter((p) => String(p.id) === String(selectedPropertyId));

    const rows = targetProps
      .map((p) => {
        const pSpaces = spaces.filter((s) => String(s.property_id) === String(p.id));
        const pOcc = pSpaces.filter(
          (s) => String(s.status || "").toUpperCase() === "OCCUPIED" || s.is_occupied
        ).length;
        const pTenants = tenants.filter((t) => String(t.property_id) === String(p.id));
        const pRent = pTenants.reduce(
          (sum, t) => sum + Number(t.monthly_rent || t.rent_amount || 0),
          0
        );
        const occPct = pSpaces.length > 0 ? Math.round((pOcc / pSpaces.length) * 100) : 0;
        return {
          name: p.name || p.property_name || `Property #${p.id}`,
          rent: pRent,
          occupied: pOcc,
          vacant: Math.max(0, pSpaces.length - pOcc),
          occPct,
        };
      })
      .sort((a, b) => b.rent - a.rent)
      .slice(0, 8);

    const totalRent = rows.reduce((s, r) => s + r.rent, 0);
    const avgOcc =
      rows.length > 0
        ? Math.round(rows.reduce((s, r) => s + r.occPct, 0) / rows.length)
        : 0;

    return {
      rows,
      totalRent,
      avgOcc,
      chartData: {
        labels: rows.map((r) => r.name),
        datasets: [
          {
            label: "Monthly Rent Roll",
            data: rows.map((r) => r.rent),
            backgroundColor: "#0ea5e9",
            borderRadius: 6,
            yAxisID: "y",
          },
          {
            label: "Occupancy %",
            data: rows.map((r) => r.occPct),
            type: "line",
            borderColor: "#10b981",
            backgroundColor: "rgba(16, 185, 129, 0.15)",
            borderWidth: 2.5,
            pointRadius: 4,
            tension: 0.3,
            yAxisID: "y1",
          },
        ],
      },
    };
  }, [properties, spaces, tenants, selectedPropertyId]);

  // 3. Lease Expiry & Renewal Pipeline
  const leasePipeline = useMemo(() => {
    const now = new Date();
    const buckets = {
      expired: { count: 0, rent: 0 },
      d30: { count: 0, rent: 0 },
      d60: { count: 0, rent: 0 },
      d90: { count: 0, rent: 0 },
      healthy: { count: 0, rent: 0 },
    };

    filteredTenants.forEach((t) => {
      const rent = Number(t.monthly_rent || t.rent_amount || 0);
      if (!t.lease_end_date) {
        buckets.healthy.count += 1;
        buckets.healthy.rent += rent;
        return;
      }
      const end = new Date(t.lease_end_date);
      if (Number.isNaN(end.getTime())) {
        buckets.healthy.count += 1;
        buckets.healthy.rent += rent;
        return;
      }
      const days = Math.ceil((end - now) / 86400000);
      if (days < 0) {
        buckets.expired.count += 1;
        buckets.expired.rent += rent;
      } else if (days <= 30) {
        buckets.d30.count += 1;
        buckets.d30.rent += rent;
      } else if (days <= 60) {
        buckets.d60.count += 1;
        buckets.d60.rent += rent;
      } else if (days <= 90) {
        buckets.d90.count += 1;
        buckets.d90.rent += rent;
      } else {
        buckets.healthy.count += 1;
        buckets.healthy.rent += rent;
      }
    });

    const atRiskCount = buckets.expired.count + buckets.d30.count + buckets.d60.count;
    const atRiskRent = buckets.expired.rent + buckets.d30.rent + buckets.d60.rent;

    return {
      total: filteredTenants.length,
      atRiskCount,
      atRiskRent,
      chartData: {
        labels: ["Expired", "≤ 30 Days", "31–60 Days", "61–90 Days", "> 90 Days"],
        datasets: [
          {
            label: "Leases",
            data: [
              buckets.expired.count,
              buckets.d30.count,
              buckets.d60.count,
              buckets.d90.count,
              buckets.healthy.count,
            ],
            backgroundColor: ["#ef4444", "#f97316", "#f59e0b", "#06b6d4", "#10b981"],
            borderRadius: 6,
          },
        ],
      },
    };
  }, [filteredTenants]);

  // 4. Service Billing & Collection Trend
  const billingAnalytics = useMemo(() => {
    const monthMap = new Map();
    let totalBilled = 0;
    let totalPaid = 0;

    filteredBills.forEach((b) => {
      const billed = Number(b.total_amount || b.amount || 0);
      const paid = Number(b.paid_amount || 0);
      totalBilled += billed;
      totalPaid += paid;

      const rawDate = b.bill_date || b.due_date || b.created_at;
      const d = rawDate ? new Date(rawDate) : new Date();
      const key = Number.isNaN(d.getTime())
        ? "Unknown"
        : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

      if (!monthMap.has(key)) {
        monthMap.set(key, { billed: 0, paid: 0 });
      }
      const entry = monthMap.get(key);
      entry.billed += billed;
      entry.paid += paid;
    });

    const sortedKeys = Array.from(monthMap.keys()).sort().slice(-6);
    const outstanding = Math.max(0, totalBilled - totalPaid);
    const collectionPct = totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : 0;

    return {
      count: filteredBills.length,
      totalBilled,
      totalPaid,
      outstanding,
      collectionPct,
      chartData: {
        labels: sortedKeys,
        datasets: [
          {
            label: "Billed",
            data: sortedKeys.map((k) => monthMap.get(k).billed),
            backgroundColor: "#6366f1",
            borderRadius: 6,
          },
          {
            label: "Collected",
            data: sortedKeys.map((k) => monthMap.get(k).paid),
            backgroundColor: "#10b981",
            borderRadius: 6,
          },
        ],
      },
    };
  }, [filteredBills]);

  // 5. Tenant Arrears & Unpaid Aging Buckets
  const arrearsAging = useMemo(() => {
    const now = new Date();
    const buckets = {
      current: 0,
      b1_30: 0,
      b31_60: 0,
      b61_90: 0,
      b90plus: 0,
    };
    let overdueCount = 0;

    filteredBills.forEach((b) => {
      const total = Number(b.total_amount || b.amount || 0);
      const paid = Number(b.paid_amount || 0);
      const balance = Math.max(0, total - paid);
      if (balance <= 0) return;

      const dueRaw = b.due_date || b.bill_date || b.created_at;
      const due = dueRaw ? new Date(dueRaw) : now;
      const daysOverdue = Number.isNaN(due.getTime())
        ? 0
        : Math.floor((now - due) / 86400000);

      if (daysOverdue <= 0) buckets.current += balance;
      else {
        overdueCount += 1;
        if (daysOverdue <= 30) buckets.b1_30 += balance;
        else if (daysOverdue <= 60) buckets.b31_60 += balance;
        else if (daysOverdue <= 90) buckets.b61_90 += balance;
        else buckets.b90plus += balance;
      }
    });

    const totalArrears =
      buckets.current +
      buckets.b1_30 +
      buckets.b31_60 +
      buckets.b61_90 +
      buckets.b90plus;
    const critical90 = buckets.b90plus;

    return {
      totalArrears,
      overdueCount,
      critical90,
      chartData: {
        labels: ["Current (Not Due)", "1–30 Days", "31–60 Days", "61–90 Days", "90+ Days"],
        datasets: [
          {
            label: "Unpaid Balance",
            data: [
              buckets.current,
              buckets.b1_30,
              buckets.b31_60,
              buckets.b61_90,
              buckets.b90plus,
            ],
            backgroundColor: ["#0ea5e9", "#f59e0b", "#f97316", "#fb7185", "#dc2626"],
            borderRadius: 6,
          },
        ],
      },
    };
  }, [filteredBills]);

  // 6. Client FM Contracts & Recurring Revenue
  const contractsAnalytics = useMemo(() => {
    const now = new Date();
    const in30 = new Date(now.getTime() + 30 * 86400000);
    let active = 0;
    let expiring = 0;
    let pending = 0;
    let inactive = 0;
    let mrr = 0;

    filteredContracts.forEach((c) => {
      const st = String(c.contract_status || c.status || "").toUpperCase();
      const fee = Number(c.monthly_fee || 0);
      const end = c.end_date ? new Date(c.end_date) : null;

      if (st === "ACTIVE" || st === "IN_PROGRESS" || st === "OPEN") {
        mrr += fee;
        if (end && !Number.isNaN(end.getTime()) && end <= in30 && end >= now) {
          expiring += 1;
        } else {
          active += 1;
        }
      } else if (st === "PENDING" || st === "DRAFT" || st === "SUBMITTED") {
        pending += 1;
      } else {
        inactive += 1;
      }
    });

    return {
      total: filteredContracts.length,
      activeCount: active + expiring,
      mrr,
      arr: mrr * 12,
      chartData: {
        labels: ["Active", "Expiring ≤ 30d", "Pending / Draft", "Closed / Expired"],
        datasets: [
          {
            data: [active, expiring, pending, inactive],
            backgroundColor: ["#10b981", "#f59e0b", "#6366f1", "#94a3b8"],
            borderWidth: 2,
            borderColor: "#ffffff",
            hoverOffset: 6,
          },
        ],
      },
    };
  }, [filteredContracts]);

  // 7. Property Onboarding & Handover Pipeline
  const onboardingAnalytics = useMemo(() => {
    let pending = 0;
    let inProgress = 0;
    let completed = 0;
    let other = 0;

    filteredOnboarding.forEach((o) => {
      const st = String(o.status || o.onboarding_status || "").toUpperCase();
      if (st === "COMPLETED" || st === "COMPLETE" || st === "APPROVED" || st === "HANDED_OVER") {
        completed += 1;
      } else if (st === "IN_PROGRESS" || st === "ACTIVE" || st === "OPEN") {
        inProgress += 1;
      } else if (st === "PENDING" || st === "DRAFT" || st === "SUBMITTED") {
        pending += 1;
      } else {
        other += 1;
      }
    });

    const total = filteredOnboarding.length;
    const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
      total,
      completed,
      inProgress,
      pending,
      completionPct,
      chartData: {
        labels: ["Pending / Draft", "In Progress", "Completed / Handed Over", "Other"],
        datasets: [
          {
            label: "Properties",
            data: [pending, inProgress, completed, other],
            backgroundColor: ["#f59e0b", "#0ea5e9", "#10b981", "#64748b"],
            borderRadius: 6,
          },
        ],
      },
    };
  }, [filteredOnboarding]);

  // 8. Room & Space Bookings + SLA Compliance
  const bookingsAndSla = useMemo(() => {
    let confirmed = 0;
    let pending = 0;
    let completed = 0;
    let cancelled = 0;

    filteredBookings.forEach((b) => {
      const st = String(b.status || "").toUpperCase();
      if (st === "CONFIRMED" || st === "ACTIVE") confirmed += 1;
      else if (st === "COMPLETED" || st === "CLOSED") completed += 1;
      else if (st === "CANCELLED" || st === "REJECTED") cancelled += 1;
      else pending += 1;
    });

    const slaItems = Array.isArray(slaCompliance) ? slaCompliance : [];
    const avgCompliance =
      slaItems.length > 0
        ? Math.round(
            slaItems.reduce(
              (s, item) => s + Number(item.compliance_pct || item.compliance_rate || 0),
              0
            ) / slaItems.length
          )
        : 100;

    return {
      totalBookings: filteredBookings.length,
      confirmed,
      completed,
      slaPoliciesCount: slaPolicies.length,
      avgCompliance,
      chartData: {
        labels: ["Confirmed", "Pending", "Completed", "Cancelled"],
        datasets: [
          {
            label: "Bookings",
            data: [confirmed, pending, completed, cancelled],
            backgroundColor: ["#06b6d4", "#f59e0b", "#10b981", "#ef4444"],
            borderRadius: 6,
          },
        ],
      },
    };
  }, [filteredBookings, slaPolicies, slaCompliance]);

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header & Property Filter */}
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
              Property Portfolio Dashboard
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Visual analytics across occupancy, rent roll, lease renewals, billing, arrears, contracts, onboarding & bookings.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <select
            className="select select-bordered select-sm"
            value={selectedPropertyId}
            onChange={(e) => setSelectedPropertyId(e.target.value)}
          >
            <option value="ALL">All Properties ({properties.length})</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name || p.property_name || `Property #${p.id}`}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={loadData}
            className="btn btn-outline btn-sm gap-1.5"
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Charts & Graphs Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Space Occupancy & Utilization */}
        <ChartCard
          title="Space Occupancy & Utilization"
          subtitle="Unit status distribution & rentable area utilization"
          icon={DoorOpen}
          accentClass="text-emerald-600 bg-emerald-500/10 border-emerald-500/20"
          badgeText={`${occupancyAnalytics.rate}% Occupied`}
          empty={occupancyAnalytics.total === 0}
          emptyText="No spaces or units configured yet."
          metrics={[
            { label: "Total Units", value: fmtNum(occupancyAnalytics.total) },
            {
              label: "Occupied / Vacant",
              value: `${occupancyAnalytics.occupied} / ${occupancyAnalytics.vacant}`,
              tone: "text-emerald-600",
            },
            {
              label: "Occupied Area",
              value: `${fmtNum(occupancyAnalytics.occupiedArea)} sq ft`,
            },
          ]}
        >
          <ChartCanvas
            type="doughnut"
            data={occupancyAnalytics.chartData}
            height={250}
            options={{
              cutout: "62%",
              plugins: {
                legend: { position: "bottom", labels: { boxWidth: 12, padding: 14 } },
              },
            }}
          />
        </ChartCard>

        {/* 2. Monthly Rent Roll & Occupancy by Property */}
        <ChartCard
          title="Rent Roll & Occupancy by Property"
          subtitle="Top properties comparing monthly rent roll against occupancy %"
          icon={Building2}
          accentClass="text-cyan-600 bg-cyan-500/10 border-cyan-500/20"
          badgeText={`${propertyRentChart.avgOcc}% Avg Occ.`}
          empty={propertyRentChart.rows.length === 0}
          emptyText="No properties registered yet."
          metrics={[
            { label: "Properties", value: fmtNum(propertyRentChart.rows.length) },
            {
              label: "Monthly Rent Roll",
              value: fmtCurrency(propertyRentChart.totalRent),
              tone: "text-cyan-600",
            },
            {
              label: "Annualized Roll",
              value: fmtCurrency(propertyRentChart.totalRent * 12),
            },
          ]}
        >
          <ChartCanvas
            type="bar"
            data={propertyRentChart.chartData}
            height={250}
            options={{
              plugins: {
                legend: { position: "bottom", labels: { boxWidth: 12, padding: 12 } },
              },
              scales: {
                y: {
                  beginAtZero: true,
                  position: "left",
                  grid: { color: "rgba(148, 163, 184, 0.15)" },
                },
                y1: {
                  beginAtZero: true,
                  max: 100,
                  position: "right",
                  grid: { drawOnChartArea: false },
                  ticks: { callback: (v) => `${v}%` },
                },
              },
            }}
          />
        </ChartCard>

        {/* 3. Lease Expiry & Renewal Pipeline */}
        <ChartCard
          title="Lease Expiry & Renewal Pipeline"
          subtitle="Active tenant leases grouped by days remaining until expiry"
          icon={BarChart3}
          accentClass="text-amber-600 bg-amber-500/10 border-amber-500/20"
          badgeText={`${leasePipeline.atRiskCount} Action Needed`}
          empty={leasePipeline.total === 0}
          emptyText="No tenant leases recorded yet."
          metrics={[
            { label: "Total Leases", value: fmtNum(leasePipeline.total) },
            {
              label: "Expiring ≤ 60d",
              value: fmtNum(leasePipeline.atRiskCount),
              tone: leasePipeline.atRiskCount > 0 ? "text-amber-600" : "text-emerald-600",
            },
            {
              label: "At-Risk Monthly Rent",
              value: fmtCurrency(leasePipeline.atRiskRent),
              tone: "text-rose-600",
            },
          ]}
        >
          <ChartCanvas
            type="bar"
            data={leasePipeline.chartData}
            height={250}
            options={{
              plugins: { legend: { display: false } },
              scales: {
                y: {
                  beginAtZero: true,
                  ticks: { precision: 0 },
                  grid: { color: "rgba(148, 163, 184, 0.15)" },
                },
              },
            }}
          />
        </ChartCard>

        {/* 4. Service Billing & Collection Trend */}
        <ChartCard
          title="Service Billing & Collection Trend"
          subtitle="Monthly billed vs collected amounts across property service bills"
          icon={TrendingUp}
          accentClass="text-indigo-600 bg-indigo-500/10 border-indigo-500/20"
          badgeText={`${billingAnalytics.collectionPct}% Collected`}
          empty={billingAnalytics.count === 0}
          emptyText="No service bills generated yet."
          metrics={[
            { label: "Total Billed", value: fmtCurrency(billingAnalytics.totalBilled) },
            {
              label: "Total Collected",
              value: fmtCurrency(billingAnalytics.totalPaid),
              tone: "text-emerald-600",
            },
            {
              label: "Outstanding",
              value: fmtCurrency(billingAnalytics.outstanding),
              tone: "text-amber-600",
            },
          ]}
        >
          <ChartCanvas
            type="bar"
            data={billingAnalytics.chartData}
            height={250}
            options={{
              plugins: {
                legend: { position: "bottom", labels: { boxWidth: 12, padding: 12 } },
              },
              scales: {
                y: {
                  beginAtZero: true,
                  grid: { color: "rgba(148, 163, 184, 0.15)" },
                },
              },
            }}
          />
        </ChartCard>

        {/* 5. Tenant Arrears & Unpaid Aging Buckets */}
        <ChartCard
          title="Tenant Arrears & Unpaid Aging"
          subtitle="Outstanding service bill balances segmented by overdue aging bucket"
          icon={CreditCard}
          accentClass="text-rose-600 bg-rose-500/10 border-rose-500/20"
          badgeText={`${arrearsAging.overdueCount} Overdue Bills`}
          empty={arrearsAging.totalArrears <= 0}
          emptyText="No unpaid arrears — all service bills are settled."
          metrics={[
            {
              label: "Total Unpaid",
              value: fmtCurrency(arrearsAging.totalArrears),
              tone: "text-rose-600",
            },
            { label: "Overdue Bills", value: fmtNum(arrearsAging.overdueCount) },
            {
              label: "90+ Days Critical",
              value: fmtCurrency(arrearsAging.critical90),
              tone: "text-red-600",
            },
          ]}
        >
          <ChartCanvas
            type="bar"
            data={arrearsAging.chartData}
            height={250}
            options={{
              indexAxis: "y",
              plugins: { legend: { display: false } },
              scales: {
                x: {
                  beginAtZero: true,
                  grid: { color: "rgba(148, 163, 184, 0.15)" },
                },
              },
            }}
          />
        </ChartCard>

        {/* 6. Client FM Contracts & Recurring Revenue */}
        <ChartCard
          title="Client FM Contracts & Recurring Revenue"
          subtitle="Contract lifecycle status & recurring service fee yield"
          icon={PieChart}
          accentClass="text-purple-600 bg-purple-500/10 border-purple-500/20"
          badgeText={`${contractsAnalytics.activeCount} Active`}
          empty={contractsAnalytics.total === 0}
          emptyText="No client FM contracts recorded yet."
          metrics={[
            { label: "Total Contracts", value: fmtNum(contractsAnalytics.total) },
            {
              label: "Monthly Fee (MRR)",
              value: fmtCurrency(contractsAnalytics.mrr),
              tone: "text-purple-600",
            },
            {
              label: "Annualized (ARR)",
              value: fmtCurrency(contractsAnalytics.arr),
            },
          ]}
        >
          <ChartCanvas
            type="doughnut"
            data={contractsAnalytics.chartData}
            height={250}
            options={{
              cutout: "60%",
              plugins: {
                legend: { position: "bottom", labels: { boxWidth: 12, padding: 14 } },
              },
            }}
          />
        </ChartCard>

        {/* 7. Property Onboarding & Handover Pipeline */}
        <ChartCard
          title="Property Onboarding & Handover Pipeline"
          subtitle="Site onboarding checklists & handover progression by stage"
          icon={FileCheck2}
          accentClass="text-sky-600 bg-sky-500/10 border-sky-500/20"
          badgeText={`${onboardingAnalytics.completionPct}% Handed Over`}
          empty={onboardingAnalytics.total === 0}
          emptyText="No property onboarding records yet."
          metrics={[
            { label: "Total Sites", value: fmtNum(onboardingAnalytics.total) },
            {
              label: "In Progress",
              value: fmtNum(onboardingAnalytics.inProgress),
              tone: "text-sky-600",
            },
            {
              label: "Completed",
              value: fmtNum(onboardingAnalytics.completed),
              tone: "text-emerald-600",
            },
          ]}
        >
          <ChartCanvas
            type="bar"
            data={onboardingAnalytics.chartData}
            height={250}
            options={{
              plugins: { legend: { display: false } },
              scales: {
                y: {
                  beginAtZero: true,
                  ticks: { precision: 0 },
                  grid: { color: "rgba(148, 163, 184, 0.15)" },
                },
              },
            }}
          />
        </ChartCard>

        {/* 8. Room & Space Bookings + SLA Compliance */}
        <ChartCard
          title="Room & Space Bookings & SLA Health"
          subtitle="Facility reservation status alongside SLA policy compliance"
          icon={CalendarCheck}
          accentClass="text-teal-600 bg-teal-500/10 border-teal-500/20"
          badgeText={`${bookingsAndSla.avgCompliance}% SLA Compliance`}
          empty={bookingsAndSla.totalBookings === 0}
          emptyText="No room or space bookings recorded yet."
          metrics={[
            { label: "Total Bookings", value: fmtNum(bookingsAndSla.totalBookings) },
            {
              label: "Confirmed / Done",
              value: fmtNum(bookingsAndSla.confirmed + bookingsAndSla.completed),
              tone: "text-teal-600",
            },
            {
              label: "SLA Policies",
              value: fmtNum(bookingsAndSla.slaPoliciesCount),
              tone: "text-indigo-600",
            },
          ]}
        >
          <ChartCanvas
            type="bar"
            data={bookingsAndSla.chartData}
            height={250}
            options={{
              plugins: { legend: { display: false } },
              scales: {
                y: {
                  beginAtZero: true,
                  ticks: { precision: 0 },
                  grid: { color: "rgba(148, 163, 184, 0.15)" },
                },
              },
            }}
          />
        </ChartCard>

        {/* 9. Letting Pipeline & Conversion Funnel */}
        <ChartCard
          title="Letting Pipeline & Conversion"
          subtitle="Prospective enquiries, viewings, screening & lease conversions"
          icon={BarChart3}
          accentClass="text-blue-600 bg-blue-500/10 border-blue-500/20"
          badgeText={`${(pmAnalytics.lettingPipeline || []).reduce((s, r) => s + Number(r.cnt || 0), 0)} Leads`}
          empty={(pmAnalytics.lettingPipeline || []).length === 0}
          emptyText="No letting enquiries or applications recorded yet."
          metrics={[
            {
              label: "Total Enquiries",
              value: fmtNum((pmAnalytics.lettingPipeline || []).reduce((s, r) => s + Number(r.cnt || 0), 0)),
            },
            {
              label: "In Screening/Offer",
              value: fmtNum(
                (pmAnalytics.lettingPipeline || [])
                  .filter((r) => ["SCREENING", "OFFER", "ACCEPTED"].includes(r.stage))
                  .reduce((s, r) => s + Number(r.cnt || 0), 0)
              ),
              tone: "text-amber-600",
            },
            {
              label: "Converted",
              value: fmtNum(
                (pmAnalytics.lettingPipeline || [])
                  .filter((r) => r.stage === "CONVERTED")
                  .reduce((s, r) => s + Number(r.cnt || 0), 0)
              ),
              tone: "text-emerald-600",
            },
          ]}
        >
          <ChartCanvas
            type="bar"
            data={{
              labels: (pmAnalytics.lettingPipeline || []).map((r) => r.stage),
              datasets: [
                {
                  label: "Applications",
                  data: (pmAnalytics.lettingPipeline || []).map((r) => Number(r.cnt || 0)),
                  backgroundColor: "#0ea5e9",
                  borderRadius: 6,
                },
              ],
            }}
            height={250}
            options={{
              plugins: { legend: { display: false } },
              scales: {
                y: {
                  beginAtZero: true,
                  ticks: { precision: 0 },
                  grid: { color: "rgba(148, 163, 184, 0.15)" },
                },
              },
            }}
          />
        </ChartCard>

        {/* 10. Portfolio Valuation, Deposits & Expenses */}
        <ChartCard
          title="Portfolio Valuation, Deposits & Expenses"
          subtitle="Property market valuation, security deposit liabilities & maintenance expenditure"
          icon={TrendingUp}
          accentClass="text-emerald-600 bg-emerald-500/10 border-emerald-500/20"
          badgeText={`NOI: ${fmtCurrency(Math.max(0, billingAnalytics.totalPaid - Number(pmAnalytics.totalExpenses || 0)))}`}
          empty={
            Number(pmAnalytics.totalMarketValuation || 0) === 0 &&
            Number(pmAnalytics.depositLiability || 0) === 0 &&
            Number(pmAnalytics.totalExpenses || 0) === 0
          }
          emptyText="No valuations, deposits, or work-order expenses recorded yet."
          metrics={[
            {
              label: "Market Valuation",
              value: fmtCurrency(pmAnalytics.totalMarketValuation),
              tone: "text-emerald-600",
            },
            {
              label: "Deposit Liability",
              value: fmtCurrency(pmAnalytics.depositLiability),
              tone: "text-indigo-600",
            },
            {
              label: "Maint. Expenses",
              value: fmtCurrency(pmAnalytics.totalExpenses),
              tone: "text-rose-600",
            },
          ]}
        >
          <ChartCanvas
            type="bar"
            data={{
              labels: ["Market Valuation", "Acquisition Cost", "Deposit Liability", "Maint. Expenses"],
              datasets: [
                {
                  label: "Amount",
                  data: [
                    Number(pmAnalytics.totalMarketValuation || 0),
                    Number(pmAnalytics.totalAcquisitionCost || 0),
                    Number(pmAnalytics.depositLiability || 0),
                    Number(pmAnalytics.totalExpenses || 0),
                  ],
                  backgroundColor: ["#10b981", "#0ea5e9", "#6366f1", "#ef4444"],
                  borderRadius: 6,
                },
              ],
            }}
            height={250}
            options={{
              plugins: { legend: { display: false } },
              scales: {
                y: {
                  beginAtZero: true,
                  grid: { color: "rgba(148, 163, 184, 0.15)" },
                },
              },
            }}
          />
        </ChartCard>
      </div>
    </div>
  );
}
