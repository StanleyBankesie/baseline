import React, { useState, useEffect, useMemo, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import ChartPie from "@/components/charts/ChartPie.jsx";
import { loadChartJs } from "@/lib/loadChartJs.js";
import {
  Building2,
  ShieldCheck,
  Wrench,
  AlertTriangle,
  CheckCircle,
  Sparkles,
  TrendingUp,
  ArrowUpRight,
  ShieldAlert,
  ArrowLeft,
  RefreshCw,
  Search,
  BarChart3,
  PieChart as PieChartIcon,
  LineChart as LineChartIcon,
  Flame,
  Cpu,
  Kanban,
  Radar,
  Compass,
  Zap,
  Users,
  ClipboardCheck,
} from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";

const CHART_PALETTE = [
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#06b6d4",
  "#f97316",
  "#64748b",
];

function ContractKindChartPanel({
  contractsList = [],
  kind = "SERVICE",
  summaryLeftLabel,
  summaryLeftValue,
  summaryRightLabel,
  summaryRightValue,
  accentColor = "#10b981",
  emptyText = "No contracts recorded yet.",
}) {
  const [hoveredId, setHoveredId] = useState(null);

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const items = useMemo(() => {
    return (contractsList || [])
      .filter((c) => c.contract_kind === kind)
      .map((c) => {
        const start = c.start_date ? new Date(c.start_date) : null;
        const end = c.end_date ? new Date(c.end_date) : null;
        const alertDays = Number(c.renewal_alert_days || 30);
        const daysLeft = end ? Math.ceil((end - today) / (1000 * 60 * 60 * 24)) : null;
        let progressPct = 0;
        if (start && end && end > start) {
          const totalMs = end - start;
          const elapsedMs = Math.max(0, Math.min(totalMs, today - start));
          progressPct = Math.round((elapsedMs / totalMs) * 100);
        }
        const isExpiring =
          String(c.status || "").toUpperCase() === "ACTIVE" &&
          daysLeft !== null &&
          daysLeft >= 0 &&
          daysLeft <= alertDays;

        return {
          ...c,
          valueNum: Number(c.contract_value || 0),
          billingNum: Number(c.billing_amount || 0),
          daysLeft,
          progressPct,
          isExpiring,
        };
      });
  }, [contractsList, kind, today]);

  const activeCount = items.filter((c) => String(c.status || "").toUpperCase() === "ACTIVE").length;
  const expiringCount = items.filter((c) => c.isExpiring).length;
  const activePct = items.length > 0 ? Math.round((activeCount / items.length) * 100) : 0;

  if (items.length === 0) {
    return (
      <div className="h-[190px] flex items-center justify-center text-xs text-slate-400 italic">
        {emptyText}
      </div>
    );
  }

  const size = 120;
  const strokeWidth = 16;
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;

  const healthyCount = Math.max(0, activeCount - expiringCount);
  const inactiveCount = Math.max(0, items.length - activeCount);
  const donutSegments = [
    { key: "ACTIVE", label: "Active", count: healthyCount, color: accentColor },
    { key: "EXPIRING", label: "Expiring", count: expiringCount, color: "#f59e0b" },
    { key: "INACTIVE", label: "Other", count: inactiveCount, color: "#ef4444" },
  ].filter((s) => s.count > 0);

  let strokeOffset = 0;

  return (
    <div className="space-y-3">
      {/* B: Summary KPIs on top */}
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
          <span className="text-[10px] text-slate-400 block truncate">{summaryLeftLabel}</span>
          <span className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
            {summaryLeftValue}
          </span>
        </div>
        <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
          <span className="text-[10px] text-slate-400 block truncate">{summaryRightLabel}</span>
          <span className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
            {summaryRightValue}
          </span>
        </div>
        <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-center">
          <span className="text-[10px] text-slate-500 block truncate">{items.length} Agreements</span>
          <span className={`text-[11px] truncate ${expiringCount > 0 ? "font-bold text-amber-600" : "font-semibold text-emerald-600"}`}>
            {expiringCount} Expiring Soon
          </span>
        </div>
      </div>

      {/* C (Donut) and A (Contracts List) side by side */}
      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div className="relative flex items-center justify-center shrink-0">
          <svg width={size} height={size} className="overflow-visible transform -rotate-90">
            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="transparent"
              stroke="currentColor"
              strokeWidth={strokeWidth}
              className="text-slate-100 dark:text-slate-800"
            />
            {donutSegments.map((seg) => {
              const dashLength = (seg.count / items.length) * circumference;
              const currentOffset = strokeOffset;
              strokeOffset -= dashLength;
              return (
                <circle
                  key={seg.key}
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="transparent"
                  stroke={seg.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${dashLength} ${circumference - dashLength}`}
                  strokeDashoffset={currentOffset}
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
              {activePct}%
            </span>
            <span className="text-[9px] font-bold text-slate-400 uppercase">Active</span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-1.5 max-h-[165px] overflow-y-auto pr-1">
          {items.map((c) => (
            <div
              key={c.id}
              onMouseEnter={() => setHoveredId(c.id)}
              onMouseLeave={() => setHoveredId(null)}
              className={`p-2 rounded-xl border transition-colors space-y-1 ${
                hoveredId === c.id
                  ? "bg-slate-100/80 dark:bg-slate-800 border-slate-300 dark:border-slate-600"
                  : "bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-white block truncate">
                    {c.contract_title || c.party_name || c.contract_no || "Agreement"}
                  </span>
                  {c.party_name && c.contract_title && (
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate block">
                      {c.party_name}
                    </span>
                  )}
                </div>
                <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                  {(c.valueNum > 0 ? c.valueNum : c.billingNum).toLocaleString()}
                </span>
              </div>
              <div className="w-full h-1 bg-slate-200/70 dark:bg-slate-700/60 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${c.progressPct}%`, backgroundColor: c.isExpiring ? "#f59e0b" : accentColor }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ServiceCategoryBarChart({ data }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    loadChartJs().then((Chart) => {
      if (!mounted || !canvasRef.current) return;
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
      const labels = (data || []).map((d) =>
        String(d.service_line || "GENERAL").replace(/_/g, " ")
      );
      const openVals = (data || []).map((d) => Number(d.open_count || 0));
      const completedVals = (data || []).map((d) => Number(d.completed_count || 0));

      chartRef.current = new Chart(canvasRef.current.getContext("2d"), {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "Open",
              data: openVals,
              backgroundColor: "#f59e0b",
              borderRadius: 6,
              barPercentage: 0.65,
            },
            {
              label: "Completed",
              data: completedVals,
              backgroundColor: "#10b981",
              borderRadius: 6,
              barPercentage: 0.65,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: "top",
              align: "end",
              labels: { boxWidth: 10, usePointStyle: true, color: "#64748b", font: { size: 11 } },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: "#64748b", font: { size: 10 } },
            },
            y: {
              beginAtZero: true,
              grid: { color: "rgba(148, 163, 184, 0.15)" },
              ticks: { precision: 0, color: "#64748b", font: { size: 10 } },
            },
          },
        },
      });
    });
    return () => {
      mounted = false;
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [data]);

  if (!data || data.length === 0) {
    return (
      <div className="h-[190px] flex items-center justify-center text-xs text-slate-400 italic">
        No service category requests logged yet.
      </div>
    );
  }
  return (
    <div className="h-[165px] w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}

function MonthlyTrendLineChart({ data }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    loadChartJs().then((Chart) => {
      if (!mounted || !canvasRef.current) return;
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
      const labels = (data || []).map((d) => d.label);
      const reqVals = (data || []).map((d) => Number(d.requests || 0));
      const compVals = (data || []).map((d) => Number(d.completed || 0));

      chartRef.current = new Chart(canvasRef.current.getContext("2d"), {
        type: "line",
        data: {
          labels,
          datasets: [
            {
              label: "Service Requests",
              data: reqVals,
              borderColor: "#0ea5e9",
              backgroundColor: "rgba(14, 165, 233, 0.14)",
              fill: true,
              tension: 0.35,
              borderWidth: 2.5,
              pointRadius: 3.5,
            },
            {
              label: "Completed Jobs",
              data: compVals,
              borderColor: "#10b981",
              backgroundColor: "rgba(16, 185, 129, 0.12)",
              fill: true,
              tension: 0.35,
              borderWidth: 2.5,
              pointRadius: 3.5,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: "top",
              align: "end",
              labels: { boxWidth: 10, usePointStyle: true, color: "#64748b", font: { size: 11 } },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: "#64748b", font: { size: 10 } },
            },
            y: {
              beginAtZero: true,
              grid: { color: "rgba(148, 163, 184, 0.15)" },
              ticks: { precision: 0, color: "#64748b", font: { size: 10 } },
            },
          },
        },
      });
    });
    return () => {
      mounted = false;
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [data]);

  return (
    <div className="h-[165px] w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}

function AssetsEquipmentMaintenanceBar({ kpiData }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    loadChartJs().then((Chart) => {
      if (!mounted || !canvasRef.current) return;
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }

      const labels = [
        "Total Assets",
        "Critical Assets",
        "Assets Down",
        "Total Equipment",
        "Equip. in Maint.",
        "Overdue PMs",
      ];
      const values = [
        Number(kpiData?.assets?.total || 0),
        Number(kpiData?.assets?.critical_assets || 0),
        Number(kpiData?.assets?.assets_down || 0),
        Number(kpiData?.assets?.total_equipment || 0),
        Number(kpiData?.assets?.equipment_in_maintenance || 0),
        Number(kpiData?.ppm?.overdue || 0),
      ];

      chartRef.current = new Chart(canvasRef.current.getContext("2d"), {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "Count",
              data: values,
              backgroundColor: ["#0ea5e9", "#8b5cf6", "#ef4444", "#06b6d4", "#f97316", "#f59e0b"],
              borderRadius: 5,
              barThickness: 12,
            },
          ],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              beginAtZero: true,
              grid: { color: "rgba(148, 163, 184, 0.15)" },
              ticks: { precision: 0, color: "#64748b", font: { size: 10 } },
            },
            y: {
              grid: { display: false },
              ticks: { color: "#64748b", font: { size: 10 } },
            },
          },
        },
      });
    });
    return () => {
      mounted = false;
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [kpiData]);

  return (
    <div className="h-[165px] w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}

function FMScorecardRadarChart({ slaRate, assetAvailabilityPct, pmAdherencePct, inspectionScorePct, rosterAssignedPct }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    loadChartJs().then((Chart) => {
      if (!mounted || !canvasRef.current) return;
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }

      chartRef.current = new Chart(canvasRef.current.getContext("2d"), {
        type: "radar",
        data: {
          labels: ["SLA Rate", "Asset Uptime", "PM Adherence", "Inspection Score", "Roster Assigned"],
          datasets: [
            {
              label: "Live (%)",
              data: [slaRate, assetAvailabilityPct, pmAdherencePct, inspectionScorePct, rosterAssignedPct],
              backgroundColor: "rgba(16, 185, 129, 0.2)",
              borderColor: "#10b981",
              pointBackgroundColor: "#10b981",
              borderWidth: 2,
            },
            {
              label: "Target (90%)",
              data: [90, 90, 90, 90, 90],
              backgroundColor: "rgba(14, 165, 233, 0.08)",
              borderColor: "#0ea5e9",
              borderDash: [4, 4],
              pointRadius: 2,
              borderWidth: 1.5,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            r: {
              min: 0,
              max: 100,
              ticks: { stepSize: 25, backdropColor: "transparent", color: "#64748b", font: { size: 9 } },
              grid: { color: "rgba(148, 163, 184, 0.2)" },
              angleLines: { color: "rgba(148, 163, 184, 0.2)" },
              pointLabels: { color: "#64748b", font: { size: 10, weight: "600" } },
            },
          },
          plugins: {
            legend: {
              position: "bottom",
              labels: { boxWidth: 10, usePointStyle: true, color: "#64748b", font: { size: 10 } },
            },
          },
        },
      });
    });
    return () => {
      mounted = false;
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [slaRate, assetAvailabilityPct, pmAdherencePct, inspectionScorePct, rosterAssignedPct]);

  return (
    <div className="h-[165px] w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}

function UtilitiesEnergyPanel({ utilities = {}, meterTypes = [] }) {
  const totalMeters = Number(utilities.total_meters || 0);
  const activeMeters = Number(utilities.active_meters || 0);
  const meterHealthPct = totalMeters > 0 ? Math.round((activeMeters / totalMeters) * 100) : 100;

  return (
    <div className="space-y-3">
      {/* 3-Column Utility KPI Summary */}
      <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 text-xs">
        <div className="space-y-0.5 min-w-0">
          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 block truncate">
            Active Meters
          </span>
          <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
            {activeMeters} <span className="text-[10px] font-normal text-slate-400">/ {totalMeters}</span>
          </div>
        </div>
        <div className="space-y-0.5 min-w-0">
          <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 block truncate">
            Consumption
          </span>
          <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums truncate">
            {Number(utilities.total_consumption || 0).toLocaleString()}
          </div>
        </div>
        <div className="space-y-0.5 min-w-0">
          <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 block truncate">
            Utility Spend
          </span>
          <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums truncate">
            {Number(utilities.total_spend || 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Meter Health Bar */}
      <div className="space-y-1">
        <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400">
          <span>Meter Network Online</span>
          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{meterHealthPct}%</span>
        </div>
        <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${meterHealthPct}%` }} />
        </div>
      </div>

      {/* Utility Type Breakdown */}
      {meterTypes.length === 0 ? (
        <div className="py-4 text-center text-xs text-slate-400 italic">
          No utility meters registered yet.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          {meterTypes.map((m, i) => (
            <div
              key={m.label}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
            >
              <span className="inline-flex items-center gap-1.5 truncate text-slate-700 dark:text-slate-300">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: CHART_PALETTE[i % CHART_PALETTE.length] }} />
                <span className="truncate font-medium">{m.label}</span>
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                {m.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Generator & Billing Strip */}
      <div className="grid grid-cols-3 gap-1.5 text-[10px] pt-0.5">
        <div className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-800/60">
          <span className="text-slate-400 block">Bills Logged</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white">{utilities.total_bills || 0}</span>
        </div>
        <div className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-800/60">
          <span className="text-slate-400 block">Gen kWh</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white">{Number(utilities.kwh_generated || 0).toLocaleString()}</span>
        </div>
        <div className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-800/60">
          <span className="text-slate-400 block">Fuel Used (L)</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white">{Number(utilities.fuel_liters || 0).toLocaleString()}</span>
        </div>
      </div>
    </div>
  );
}

const HEATMAP_DAYS = [
  { dow: 1, label: "Sun" },
  { dow: 2, label: "Mon" },
  { dow: 3, label: "Tue" },
  { dow: 4, label: "Wed" },
  { dow: 5, label: "Thu" },
  { dow: 6, label: "Fri" },
  { dow: 7, label: "Sat" },
];

const HEATMAP_SLOTS = [
  { slot: 0, label: "00–06" },
  { slot: 1, label: "06–12" },
  { slot: 2, label: "12–18" },
  { slot: 3, label: "18–24" },
];

function ActivityHeatMap({ cells }) {
  const map = new Map();
  let maxCount = 1;
  (cells || []).forEach((c) => {
    const key = `${c.dow}-${c.slot}`;
    const cnt = Number(c.cnt || 0);
    map.set(key, cnt);
    if (cnt > maxCount) maxCount = cnt;
  });

  const getCellStyle = (cnt) => {
    if (cnt === 0) return "bg-slate-100 dark:bg-slate-800/70 text-slate-400";
    const ratio = cnt / maxCount;
    if (ratio >= 0.75) return "bg-emerald-600 text-white font-bold";
    if (ratio >= 0.5) return "bg-emerald-500 text-white font-semibold";
    if (ratio >= 0.25) return "bg-emerald-300 dark:bg-emerald-700 text-emerald-950 dark:text-white font-medium";
    return "bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200";
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-8 gap-1.5 text-[10px] text-slate-400 font-semibold text-center">
        <div className="text-left">Window</div>
        {HEATMAP_DAYS.map((d) => (
          <div key={d.dow}>{d.label}</div>
        ))}
      </div>

      {HEATMAP_SLOTS.map((s) => (
        <div key={s.slot} className="grid grid-cols-8 gap-1.5 items-center">
          <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">{s.label}</div>
          {HEATMAP_DAYS.map((d) => {
            const cnt = map.get(`${d.dow}-${s.slot}`) || 0;
            return (
              <div
                key={`${d.dow}-${s.slot}`}
                title={`${d.label} (${s.label}): ${cnt} request(s)`}
                className={`h-8 rounded-lg flex items-center justify-center text-xs tabular-nums transition-transform hover:scale-105 ${getCellStyle(cnt)}`}
              >
                {cnt}
              </div>
            );
          })}
        </div>
      ))}

      <div className="flex items-center justify-end gap-1.5 pt-1 text-[10px] text-slate-400">
        <span>Less</span>
        <span className="w-2.5 h-2.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
        <span className="w-2.5 h-2.5 rounded bg-emerald-100 dark:bg-emerald-900/60" />
        <span className="w-2.5 h-2.5 rounded bg-emerald-300 dark:bg-emerald-700" />
        <span className="w-2.5 h-2.5 rounded bg-emerald-500" />
        <span className="w-2.5 h-2.5 rounded bg-emerald-600" />
        <span>More</span>
      </div>
    </div>
  );
}

export default function FacilitiesOperationsDashboard() {
  const navigate = useNavigate();
  const [kpiData, setKpiData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [ticketSearch, setTicketSearch] = useState("");
  const [slaFilter, setSlaFilter] = useState("ALL");
  const [selectedPropertyName, setSelectedPropertyName] = useState(null);

  useEffect(() => {
    fetchDashboardData(false);
  }, []);

  const fetchDashboardData = async (isRefresh = true) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const res = await api.get("/facilities/dashboard/kpis");
      setKpiData(res.data?.data || null);
      setLastUpdated(new Date());
    } catch (err) {
      console.error("FacilitiesOperationsDashboard load error:", err);
      toast.error(err?.response?.data?.message || err?.message || "Failed to load facilities operations data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const urgentTickets = useMemo(() => {
    const list = Array.isArray(kpiData?.urgent_tickets) ? kpiData.urgent_tickets : [];
    return list.filter((t) => {
      if (selectedPropertyName && String(t.property_name || "") !== selectedPropertyName) return false;
      if (slaFilter !== "ALL" && t.computed_sla_status !== slaFilter) return false;
      if (ticketSearch.trim()) {
        const q = ticketSearch.toLowerCase();
        const match =
          String(t.request_no || "").toLowerCase().includes(q) ||
          String(t.property_name || "").toLowerCase().includes(q) ||
          String(t.space_name || "").toLowerCase().includes(q) ||
          String(t.description || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [kpiData, selectedPropertyName, slaFilter, ticketSearch]);

  const serviceLines = Array.isArray(kpiData?.service_lines) ? kpiData.service_lines : [];
  const monthlyTrend = Array.isArray(kpiData?.charts?.monthly_trend) ? kpiData.charts.monthly_trend : [];
  const heatmapCells = Array.isArray(kpiData?.charts?.activity_heatmap) ? kpiData.charts.activity_heatmap : [];
  const propertyLoad = Array.isArray(kpiData?.charts?.property_load) ? kpiData.charts.property_load : [];
  const propertyPieData = useMemo(() => {
    return propertyLoad
      .filter((p) => Number(p.total_tickets || 0) > 0)
      .map((p) => ({
        label: p.property_name || "Property",
        value: Number(p.total_tickets || 0),
        open: Number(p.open_tickets || 0),
      }));
  }, [propertyLoad]);
  const utilityMetersChart = Array.isArray(kpiData?.charts?.utility_meters) ? kpiData.charts.utility_meters : [];
  const rosterChart = Array.isArray(kpiData?.charts?.roster_assignment) ? kpiData.charts.roster_assignment : [];

  const slaRate = kpiData?.helpdesk_tickets?.sla_compliance_rate ?? 100;
  const totalAssets = kpiData?.assets?.total || 0;
  const assetsDown = kpiData?.assets?.assets_down || 0;
  const totalEquip = kpiData?.assets?.total_equipment || 0;
  const equipInMaint = kpiData?.assets?.equipment_in_maintenance || 0;
  const combinedFleet = totalAssets + totalEquip;
  const combinedMaint = assetsDown + equipInMaint;
  const assetAvailabilityPct =
    combinedFleet > 0 ? Math.max(0, Math.round(((combinedFleet - combinedMaint) / combinedFleet) * 100)) : 100;
  const overduePm = kpiData?.ppm?.overdue || 0;
  const pmAdherencePct =
    combinedFleet > 0 ? Math.max(0, Math.round(((combinedFleet - overduePm) / combinedFleet) * 100)) : 100;
  const inspectionScorePct = kpiData?.inspections?.avg_score_pct || 100;
  const totalEmployees = kpiData?.workforce_roster?.total_employees || 0;
  const assignedEmployees = kpiData?.workforce_roster?.assigned_employees || 0;
  const unassignedEmployees = kpiData?.workforce_roster?.unassigned_employees || 0;
  const rosterAssignedPct = totalEmployees > 0 ? Math.round((assignedEmployees / totalEmployees) * 100) : 0;

  return (
    <div className="space-y-4 pb-6">
      {/* Compact Page Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 bg-white dark:bg-slate-900 px-4 py-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-xl"
            title="Go Back"
          >
            <ArrowLeft size={14} /> Back
          </button>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Facilities Operations &amp; SLA Command Center
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-[11px]">
              Live metrics across properties, equipment maintenance, contracts, helpdesks, inspections, utilities &amp; workforce roster
              {lastUpdated && (
                <span className="ml-2 text-slate-400 font-mono">
                  • {lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            disabled={refreshing}
            className="btn btn-secondary inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-xl"
          >
            <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
          <Link to="/facilities/dispatch" className="btn btn-secondary inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-xl">
            <Kanban size={13} /> Dispatch
          </Link>
          <Link to="/facilities/field-service" className="btn btn-primary inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl">
            <Wrench size={13} /> Workspace
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="p-12 flex justify-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="w-7 h-7 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          {/* Row 1: Service Categories & Helpdesks (Bar) + 6-Month Requests/Jobs (Line) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-amber-500" />
                  Service Categories &amp; Helpdesk Load (Bar)
                </h3>
                <Link to="/facilities/helpdesk" className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                  Helpdesk
                </Link>
              </div>
              <ServiceCategoryBarChart data={serviceLines} />
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <LineChartIcon className="w-4 h-4 text-sky-500" />
                  6-Month Service Requests &amp; Completion (Line)
                </h3>
                <span className="text-[11px] text-slate-400">Requests vs Jobs</span>
              </div>
              <MonthlyTrendLineChart data={monthlyTrend} />
            </div>
          </div>

          {/* Row 2: Separate Service Contracts + Contractor SLAs Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  FM Service Contracts (Client Agreements)
                </h3>
                <Link to="/facilities/contracts" className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                  Manage
                </Link>
              </div>
              <ContractKindChartPanel
                contractsList={kpiData?.contracts_list || []}
                kind="SERVICE"
                summaryLeftLabel="Total ACV"
                summaryLeftValue={Number(kpiData?.contracts?.total_acv || 0).toLocaleString()}
                summaryRightLabel="Monthly Billing"
                summaryRightValue={Number(kpiData?.contracts?.monthly_billing || 0).toLocaleString()}
                accentColor="#10b981"
                emptyText="No FM service contracts recorded yet."
              />
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-sky-500" />
                  Contractor &amp; Supplier SLAs
                </h3>
                <Link to="/facilities/contractors-vendors" className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                  Contractors
                </Link>
              </div>
              <ContractKindChartPanel
                contractsList={kpiData?.contracts_list || []}
                kind="CONTRACTOR"
                summaryLeftLabel="Active SLAs"
                summaryLeftValue={kpiData?.contracts?.contractor_active || 0}
                summaryRightLabel="Contractors"
                summaryRightValue={kpiData?.contracts?.distinct_contractors || 0}
                accentColor="#0ea5e9"
                emptyText="No contractor or supplier SLAs recorded yet."
              />
            </div>
          </div>

          {/* Row 3: Helpdesk by Property (Pie) + Property Request Heat Map */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <PieChartIcon className="w-4 h-4 text-indigo-500" />
                  Helpdesk &amp; Requests by Property (Pie)
                </h3>
                <span className="text-[11px] text-slate-400">
                  {propertyPieData.reduce((s, d) => s + d.value, 0)} Requests
                </span>
              </div>
              {propertyPieData.length === 0 ? (
                <div className="h-[190px] flex items-center justify-center text-xs text-slate-400 italic">
                  No property-linked helpdesk or service requests yet.
                </div>
              ) : (
                <>
                  <ChartPie data={propertyPieData} donut={false} colors={CHART_PALETTE} height={155} />
                  <div className="space-y-1 text-[10px]">
                    {propertyPieData.map((d, i) => (
                      <div key={`${d.label}-${i}`} className="flex items-center justify-between px-2 py-1 rounded bg-slate-50 dark:bg-slate-800/60">
                        <span className="inline-flex items-center gap-1.5 truncate text-slate-600 dark:text-slate-300">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: CHART_PALETTE[i % CHART_PALETTE.length] }} />
                          <span className="truncate font-medium">{d.label}</span>
                        </span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                          {d.value} <span className="text-[10px] font-normal text-slate-400">({d.open} open)</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-rose-500" />
                  Property Request Heat Map
                </h3>
                <span className="text-[11px] text-slate-400">90-Day Shift Peak</span>
              </div>
              <ActivityHeatMap cells={heatmapCells} />
            </div>
          </div>

          {/* Row 3: Properties/Assets/Equipment (Horiz Bar) + Utilities & Energy (Polar) + Roster Assignment (Donut) + Scorecard (Radar) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-sky-500" />
                  Assets &amp; Equipment Maintenance
                </h3>
                <Link to="/facilities/equipment" className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                  Equipment
                </Link>
              </div>
              <AssetsEquipmentMaintenanceBar kpiData={kpiData} />
              <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 pt-1">
                <span>Fleet Uptime: <strong className="text-emerald-600 dark:text-emerald-400">{assetAvailabilityPct}%</strong></span>
                <span>Active Field Jobs: <strong className="text-slate-800 dark:text-slate-200">{kpiData?.work_orders?.active_in_field || 0}</strong></span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-500" />
                  Utilities &amp; Energy Management
                </h3>
                <Link to="/facilities/utilities-energy" className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                  Manage
                </Link>
              </div>
              <UtilitiesEnergyPanel utilities={kpiData?.utilities || {}} meterTypes={utilityMetersChart} />
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <Radar className="w-4 h-4 text-emerald-500" />
                  FM Performance Scorecard (Radar)
                </h3>
                <span className="text-[11px] text-slate-400">vs 90%</span>
              </div>
              <FMScorecardRadarChart
                slaRate={slaRate}
                assetAvailabilityPct={assetAvailabilityPct}
                pmAdherencePct={pmAdherencePct}
                inspectionScorePct={inspectionScorePct}
                rosterAssignedPct={rosterAssignedPct}
              />
            </div>
          </div>

          {/* Row 4: Inspections + Property Roster + Properties & Spaces (3-Column Strip) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Scheduled, Completed & Daily Inspections */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/60 dark:bg-slate-800/30">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-emerald-500" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                    Inspections
                  </h3>
                </div>
                <Link to="/facilities/inspections" className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                  Open
                </Link>
              </div>
              <div className="p-3.5 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40">
                  <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 block">Scheduled</span>
                  <span className="text-base font-extrabold text-slate-900 dark:text-white">{kpiData?.inspections?.scheduled || 0}</span>
                </div>
                <div className="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/40">
                  <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 block">Completed</span>
                  <span className="text-base font-extrabold text-slate-900 dark:text-white">{kpiData?.inspections?.completed || 0}</span>
                </div>
                <div className="p-2 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/60 dark:border-sky-800/40">
                  <span className="text-[10px] font-semibold text-sky-700 dark:text-sky-300 block">Daily</span>
                  <span className="text-base font-extrabold text-slate-900 dark:text-white">{kpiData?.inspections?.daily || 0}</span>
                </div>
              </div>
            </div>

            {/* Assign Employee to Property Roster (Assigned vs Unassigned) */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/60 dark:bg-slate-800/30">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-500" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                    Property Roster Assignment
                  </h3>
                </div>
                <Link to="/facilities/workforce" className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                  Assign
                </Link>
              </div>
              <div className="p-3.5 flex items-center gap-3">
                <div className="w-16 h-16 shrink-0">
                  {totalEmployees > 0 ? (
                    <ChartPie data={rosterChart} donut={true} colors={["#10b981", "#f59e0b"]} height={64} />
                  ) : (
                    <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10px] text-slate-400">
                      0 Staff
                    </div>
                  )}
                </div>
                <div className="flex-1 grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/40">
                    <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 block">Assigned</span>
                    <span className="text-base font-extrabold text-slate-900 dark:text-white">{assignedEmployees}</span>
                  </div>
                  <div className="p-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40">
                    <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 block">Unassigned</span>
                    <span className="text-base font-extrabold text-slate-900 dark:text-white">{unassignedEmployees}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Properties & Spaces Portfolio */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/60 dark:bg-slate-800/30">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-sky-500" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                    Properties &amp; Spaces
                  </h3>
                </div>
                <Link to="/facilities/properties" className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                  Manage
                </Link>
              </div>
              <div className="p-3.5 grid grid-cols-3 gap-2 text-center text-xs">
                <Link to="/facilities/properties" className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Properties</span>
                  <span className="text-base font-extrabold text-slate-900 dark:text-white">{kpiData?.portfolio?.properties || 0}</span>
                </Link>
                <Link to="/facilities/properties" className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Buildings</span>
                  <span className="text-base font-extrabold text-slate-900 dark:text-white">{kpiData?.portfolio?.buildings || 0}</span>
                </Link>
                <Link to="/facilities/spaces" className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Spaces</span>
                  <span className="text-base font-extrabold text-slate-900 dark:text-white">{kpiData?.portfolio?.spaces || 0}</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Row 5: Property Helpdesk & Urgent Requests (Full-Width Compact) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60 dark:bg-slate-800/30">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                    Property Helpdesk &amp; Urgent Requests
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Requests needing immediate attention across your properties
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search size={12} className="absolute left-2.5 top-2 text-slate-400" />
                    <input
                      type="text"
                      value={ticketSearch}
                      onChange={(e) => setTicketSearch(e.target.value)}
                      placeholder="Search property or issue..."
                      className="w-36 sm:w-44 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-7 pr-2 py-1 text-[11px] text-slate-800 dark:text-slate-100 outline-none"
                    />
                  </div>
                  <select
                    value={slaFilter}
                    onChange={(e) => setSlaFilter(e.target.value)}
                    className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-800 dark:text-slate-100 outline-none"
                  >
                    <option value="ALL">All Requests</option>
                    <option value="BREACHED">Overdue</option>
                    <option value="AT_RISK">Due Soon</option>
                    <option value="ON_TRACK">On Time</option>
                    <option value="PAUSED">On Hold</option>
                  </select>
                  <Link
                    to="/facilities/helpdesk"
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 hover:bg-blue-100 transition-colors"
                  >
                    Open Helpdesk
                  </Link>
                </div>
              </div>

              {/* ProjectProfitabilityChart-style 3-Column Helpdesk Summary Bar */}
              {(() => {
                const activePropRow = selectedPropertyName
                  ? propertyLoad.find((p) => p.property_name === selectedPropertyName)
                  : null;
                const totalReqs = activePropRow
                  ? Number(activePropRow.total_tickets || 0)
                  : Number(kpiData?.helpdesk_tickets?.total || 0);
                const openReqs = activePropRow
                  ? Number(activePropRow.open_tickets || 0)
                  : Number(kpiData?.helpdesk_tickets?.open || 0);
                const resolvedReqs = Math.max(0, totalReqs - openReqs);
                const resolvedPct = totalReqs > 0 ? ((resolvedReqs / totalReqs) * 100).toFixed(1) : "100.0";

                return (
                  <div className="px-5 pt-3 space-y-2.5">
                    <div
                      className={`grid grid-cols-3 gap-2.5 p-3 rounded-xl border text-xs transition-all ${
                        selectedPropertyName
                          ? "bg-brand-50/30 dark:bg-brand-950/30 border-brand-400/80 dark:border-brand-500/80 ring-2 ring-brand-500/20"
                          : "border-slate-200/80 dark:border-slate-700/80"
                      }`}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                          <TrendingUp size={13} className="shrink-0" />
                          <span className="truncate">{selectedPropertyName ? "Property Requests" : "Total Requests"}</span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {totalReqs}
                        </div>
                      </div>

                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                          <AlertTriangle size={13} className="shrink-0" />
                          <span className="truncate">Open / Overdue</span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {openReqs}{" "}
                          <span className="text-[11px] font-semibold text-rose-500">
                            ({kpiData?.helpdesk_tickets?.breached_count || 0} overdue)
                          </span>
                        </div>
                      </div>

                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle size={13} className="shrink-0" />
                          <span className="truncate">Resolved Rate</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {resolvedReqs}
                          </span>
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            {resolvedPct}%
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Interactive Property Filter Pills */}
                    {propertyLoad.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedPropertyName(null)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
                            !selectedPropertyName
                              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                          }`}
                        >
                          All Properties
                        </button>
                        {propertyLoad.map((p, idx) => {
                          const isSel = selectedPropertyName === p.property_name;
                          return (
                            <button
                              key={`${p.property_name}-${idx}`}
                              type="button"
                              onClick={() => setSelectedPropertyName(isSel ? null : p.property_name)}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors inline-flex items-center gap-1 ${
                                isSel
                                  ? "bg-brand-600 text-white"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                              }`}
                            >
                              <span className="truncate max-w-[140px]">{p.property_name}</span>
                              <span className="font-mono opacity-80">({p.total_tickets})</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {urgentTickets.length === 0 ? (
                <div className="p-10 text-center flex-1 flex flex-col items-center justify-center">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2">
                    <CheckCircle className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    No Urgent or Overdue Requests
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    All property helpdesk tickets are currently on schedule.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {urgentTickets.map((t) => {
                    const isBreached = t.computed_sla_status === "BREACHED";
                    const isAtRisk = t.computed_sla_status === "AT_RISK";
                    const isPaused = t.computed_sla_status === "PAUSED";
                    const statusLabel = isBreached
                      ? "Overdue"
                      : isAtRisk
                      ? "Due Soon"
                      : isPaused
                      ? "On Hold"
                      : "On Time";
                    const accentBar = isBreached
                      ? "bg-rose-500"
                      : isAtRisk
                      ? "bg-amber-500"
                      : isPaused
                      ? "bg-slate-400"
                      : "bg-emerald-500";
                    return (
                      <div
                        key={t.id}
                        className="relative px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <span className={`absolute left-0 top-2 bottom-2 w-1 rounded-r-full ${accentBar}`} />

                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-xs text-slate-900 dark:text-white">
                              {t.property_name || "Property"}
                            </span>
                            <span className="text-[11px] text-slate-400">•</span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {t.space_name || "General Area"}
                            </span>
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {t.request_no}
                            </span>
                          </div>

                          <p className="text-xs text-slate-700 dark:text-slate-200 line-clamp-1">
                            {t.description || "No issue description provided"}
                          </p>

                          <div className="flex items-center gap-2 text-[10px]">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold ${
                                isBreached
                                  ? "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                                  : isAtRisk
                                  ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                                  : isPaused
                                  ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                  : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                              }`}
                            >
                              {statusLabel}
                            </span>
                            <span className="text-slate-400">
                              Priority: <strong className="text-slate-600 dark:text-slate-300">{t.priority || "Normal"}</strong>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-end shrink-0">
                          <Link
                            to={`/maintenance/maintenance-requests/${t.id}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white shadow-xs transition-all"
                          >
                            Open Ticket <ArrowUpRight size={12} />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
        </>
      )}
    </div>
  );
}
