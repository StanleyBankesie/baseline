import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Gauge, Plus, ArrowLeft, RefreshCw, Pencil, Trash2,
  CheckCircle, AlertTriangle, Clock, BarChart2, Eye,
  Building2, ShieldAlert, Activity, Search
} from "lucide-react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

const PRIORITY_COLORS = {
  EMERGENCY: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  CRITICAL: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300",
  HIGH: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  MEDIUM: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  LOW: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const SLA_STATUS_COLORS = {
  ON_TRACK: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  AT_RISK: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  BREACHED: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  MET: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
};

const SERVICE_CATEGORIES = [
  "HVAC_AIR_CONDITIONING",
  "PLUMBING",
  "ELECTRICAL",
  "GENERATOR_POWER",
  "FIRE_SAFETY_SYSTEMS",
  "CLEANING_JANITORIAL",
  "SECURITY_PATROL",
  "PEST_CONTROL",
  "GENERAL_FACILITIES",
];

const PRIORITIES = ["EMERGENCY", "CRITICAL", "HIGH", "MEDIUM", "LOW"];

const getInitialPolicyForm = () => ({
  policy_name: "",
  service_category: "",
  priority: "",
  ack_target_minutes: "",
  response_time_minutes: "",
  attendance_target_hours: "",
  resolution_time_hours: "",
  operating_hours: "",
  is_active: true,
});

const formatDateTime = (val) => {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 16);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function SLAPoliciesPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("performance");

  // Policies state
  const [policies, setPolicies] = useState([]);
  const [polLoading, setPolLoading] = useState(true);
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [viewingPolicy, setViewingPolicy] = useState(null);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [policyForm, setPolicyForm] = useState(getInitialPolicyForm());
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Performance state
  const [slaReport, setSlaReport] = useState(null);
  const [slaLoading, setSlaLoading] = useState(true);
  const [properties, setProperties] = useState([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [slaStatusFilter, setSlaStatusFilter] = useState("ALL");
  const [searchTerm, setSearchTerm] = useState("");

  const fetchPolicies = useCallback(async () => {
    setPolLoading(true);
    try {
      const res = await api.get("/property-management/sla-policies");
      setPolicies(res.data?.data || []);
    } catch {
      toast.error("Failed to load SLA policies");
    } finally {
      setPolLoading(false);
    }
  }, []);

  const fetchProperties = useCallback(async () => {
    try {
      const res = await api.get("/property-management/properties");
      setProperties(res.data?.data || []);
    } catch {
      // optional filter list
    }
  }, []);

  const fetchSlaReport = useCallback(async () => {
    setSlaLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.append("startDate", startDate);
      if (endDate) params.append("endDate", endDate);
      if (propertyFilter) params.append("propertyId", propertyFilter);
      if (priorityFilter) params.append("priority", priorityFilter);
      const res = await api.get(`/property-management/reports/sla-compliance?${params.toString()}`);
      setSlaReport(res.data?.data || null);
    } catch {
      toast.error("Failed to load SLA performance data");
    } finally {
      setSlaLoading(false);
    }
  }, [startDate, endDate, propertyFilter, priorityFilter]);

  useEffect(() => {
    fetchPolicies();
    fetchProperties();
  }, [fetchPolicies, fetchProperties]);

  useEffect(() => {
    fetchSlaReport();
  }, [fetchSlaReport]);

  const openCreateModal = () => {
    setEditingPolicy(null);
    setPolicyForm(getInitialPolicyForm());
    setShowPolicyModal(true);
  };

  const openEditModal = (policy) => {
    setEditingPolicy(policy);
    setPolicyForm({
      policy_name: policy.policy_name || "",
      service_category: policy.service_category || "",
      priority: policy.priority || "",
      ack_target_minutes: policy.ack_target_minutes ?? "",
      response_time_minutes: policy.response_time_minutes ?? "",
      attendance_target_hours: policy.attendance_target_hours ?? "",
      resolution_time_hours: policy.resolution_time_hours ?? "",
      operating_hours: policy.operating_hours || "",
      is_active: policy.is_active !== false && policy.is_active !== 0,
    });
    setShowPolicyModal(true);
  };

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    if (!policyForm.policy_name.trim() || !policyForm.priority) {
      toast.warn("Policy Name and Priority are required.");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ...policyForm,
        is_active: policyForm.is_active ? 1 : 0,
      };
      if (editingPolicy) {
        await api.put(`/property-management/sla-policies/${editingPolicy.id}`, payload);
        toast.success("SLA policy updated successfully");
      } else {
        await api.post("/property-management/sla-policies", payload);
        toast.success("SLA policy created successfully");
      }
      setShowPolicyModal(false);
      fetchPolicies();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save SLA policy");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePolicyActive = async (pol) => {
    const nextActive = !(pol.is_active !== false && pol.is_active !== 0);
    try {
      await api.put(`/property-management/sla-policies/${pol.id}`, { is_active: nextActive ? 1 : 0 });
      setPolicies((prev) =>
        prev.map((p) => (p.id === pol.id ? { ...p, is_active: nextActive ? 1 : 0 } : p))
      );
      toast.success(`Policy ${nextActive ? "activated" : "deactivated"}`);
    } catch {
      toast.error("Failed to update policy status");
    }
  };

  const handleDeletePolicy = async (id) => {
    try {
      await api.delete(`/property-management/sla-policies/${id}`);
      toast.success("SLA policy deleted");
      setConfirmDeleteId(null);
      fetchPolicies();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete policy");
    }
  };

  const summary = slaReport?.summary || {};
  const priorityBreakdown = slaReport?.priority_breakdown || [];
  const propertyBreakdown = slaReport?.property_breakdown || [];
  const rawTickets = slaReport?.detailed_tickets || [];

  const filteredTickets = useMemo(() => {
    return rawTickets.filter((t) => {
      if (slaStatusFilter !== "ALL" && t.computed_sla_status !== slaStatusFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const hay = `${t.request_no || ""} ${t.subject || ""} ${t.property_name || ""} ${t.client_name || ""} ${t.service_line || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rawTickets, slaStatusFilter, searchTerm]);

  const totalRequests = Number(summary.total_requests ?? rawTickets.length ?? 0);
  const openRequests = Number(summary.open_count ?? 0);
  const resolvedCount = Number(summary.resolved_count ?? 0);
  const breachedCount = Number(summary.resolution_breached_count ?? 0);
  const compliancePct = summary.sla_compliance_pct ?? 100;
  const responseCompliancePct = summary.response_compliance_pct ?? 100;
  const avgResponseHrs = summary.avg_response_hours ?? 0;
  const avgResolutionHrs = summary.avg_resolution_hours ?? 0;
  const activePoliciesCount = policies.filter((p) => p.is_active !== false && p.is_active !== 0).length;

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-[1440px] mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/property-management")}
            className="btn btn-secondary inline-flex items-center gap-2 px-3 py-1.5 text-xs"
            title="Go Back"
          >
            <ArrowLeft size={14} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Gauge className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              SLA Policies &amp; Performance Management
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
              Define response and resolution targets by priority and service category, and monitor live SLA compliance across facilities.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              fetchPolicies();
              fetchSlaReport();
            }}
            className="btn btn-secondary inline-flex items-center gap-1.5 text-xs py-2 px-3"
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            onClick={openCreateModal}
            className="btn btn-primary inline-flex items-center gap-1.5 text-xs py-2 px-3.5 shadow-sm active:scale-95"
          >
            <Plus size={15} /> Add SLA Policy
          </button>
        </div>
      </div>

      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">SLA Compliance</span>
            <CheckCircle size={16} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {slaLoading ? "—" : `${compliancePct}%`}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Response SLA: {slaLoading ? "—" : `${responseCompliancePct}%`}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Requests Monitored</span>
            <Activity size={16} className="text-blue-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {slaLoading ? "—" : totalRequests}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {slaLoading ? "—" : `${openRequests} open • ${resolvedCount} resolved`}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-600 uppercase tracking-wider">SLA Breaches</span>
            <ShieldAlert size={16} className="text-rose-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-rose-600 mt-1">
            {slaLoading ? "—" : breachedCount}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Active Policies: {activePoliciesCount} / {policies.length}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Avg Turnaround</span>
            <Clock size={16} className="text-amber-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {slaLoading ? "—" : `${avgResolutionHrs}h`}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Avg Response: {slaLoading ? "—" : `${avgResponseHrs}h`}
          </p>
        </div>
      </div>

      {/* Section Switcher */}
      <div className="flex items-center justify-start overflow-x-auto">
        <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
          {[
            { key: "performance", label: "Performance & Compliance Monitor", icon: <BarChart2 size={14} /> },
            { key: "policies", label: `SLA Policy Configuration (${policies.length})`, icon: <Gauge size={14} /> },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === tab.key
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── TAB 1: PERFORMANCE & COMPLIANCE ───────────────────────────────── */}
      {activeTab === "performance" && (
        <div className="space-y-6">
          {/* Filters Bar */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center gap-3 justify-between">
            <div className="relative flex-1 min-w-[220px]">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search request no, subject, property, client..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={propertyFilter}
                onChange={(e) => setPropertyFilter(e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs"
              >
                <option value="">All Properties</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.property_name}
                  </option>
                ))}
              </select>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs"
              >
                <option value="">All Priorities</option>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <select
                value={slaStatusFilter}
                onChange={(e) => setSlaStatusFilter(e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs"
              >
                <option value="ALL">All SLA Statuses</option>
                <option value="BREACHED">Breached</option>
                <option value="AT_RISK">At Risk</option>
                <option value="ON_TRACK">On Track</option>
                <option value="MET">Met</option>
              </select>
              <AntDateTimeInput
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs"
                title="From Date"
              />
              <AntDateTimeInput
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs"
                title="To Date"
              />
            </div>
          </div>

          {/* Priority & Property Breakdown Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Priority Breakdown */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <Gauge size={14} className="text-emerald-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Compliance by Priority Tier
                </h3>
              </div>
              <div className="p-4">
                {priorityBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 italic text-center py-4">No priority breakdown data available.</p>
                ) : (
                  <div className="space-y-3">
                    {priorityBreakdown.map((p) => (
                      <div key={p.priority_level} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${PRIORITY_COLORS[p.priority_level] || "bg-slate-100 text-slate-700"}`}>
                              {p.priority_level}
                            </span>
                            <span className="text-slate-500">
                              {p.resolved_count}/{p.total_count} resolved • {p.breached_count} breached
                            </span>
                          </div>
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                            {p.compliance_pct}% ({p.avg_resolution_hours}h avg)
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              p.compliance_pct >= 90 ? "bg-emerald-500" : p.compliance_pct >= 75 ? "bg-amber-500" : "bg-rose-500"
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, p.compliance_pct))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Property Breakdown */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <Building2 size={14} className="text-blue-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Compliance by Property
                </h3>
              </div>
              <div className="p-4 max-h-[240px] overflow-y-auto">
                {propertyBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 italic text-center py-4">No property breakdown data available.</p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-400 border-b border-slate-100 dark:border-slate-800">
                      <tr>
                        <th className="pb-2">Property</th>
                        <th className="pb-2 text-center">Total</th>
                        <th className="pb-2 text-center">Open</th>
                        <th className="pb-2 text-center">Breached</th>
                        <th className="pb-2 text-right">Compliance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {propertyBreakdown.map((prop) => (
                        <tr key={prop.property_id || prop.property_name}>
                          <td className="py-2 font-semibold text-slate-800 dark:text-slate-200">{prop.property_name}</td>
                          <td className="py-2 text-center font-mono">{prop.total_requests}</td>
                          <td className="py-2 text-center font-mono text-blue-600">{prop.open_requests}</td>
                          <td className="py-2 text-center font-mono text-rose-600">{prop.breached_requests}</td>
                          <td className="py-2 text-right font-mono font-bold text-emerald-600">{prop.compliance_pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>

          {/* Detailed Requests SLA Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Service Requests — Live SLA Tracking ({filteredTickets.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Request No</th>
                    <th className="px-3 py-3">Subject</th>
                    <th className="px-3 py-3">Property / Client</th>
                    <th className="px-3 py-3">Service Line</th>
                    <th className="px-3 py-3">Priority</th>
                    <th className="px-3 py-3">Ticket Status</th>
                    <th className="px-3 py-3">Resolution Due</th>
                    <th className="px-3 py-3">SLA Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {slaLoading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400 italic">
                        Loading SLA performance data...
                      </td>
                    </tr>
                  ) : filteredTickets.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400 italic">
                        No service requests match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredTickets.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono font-bold text-slate-800 dark:text-white">
                          {t.request_no || `REQ-${t.id}`}
                        </td>
                        <td className="px-3 py-3 text-slate-700 dark:text-slate-300 max-w-[220px] truncate" title={t.subject}>
                          {t.subject || "—"}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-medium text-slate-800 dark:text-slate-200">{t.property_name || "—"}</div>
                          {t.client_name && <div className="text-[11px] text-slate-400">{t.client_name}</div>}
                        </td>
                        <td className="px-3 py-3 text-slate-500">
                          {t.service_line?.replace(/_/g, " ") || "—"}
                        </td>
                        <td className="px-3 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${PRIORITY_COLORS[t.priority] || "bg-slate-100 text-slate-700"}`}>
                            {t.priority || "—"}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-slate-600 dark:text-slate-300 font-medium">
                          {t.status?.replace(/_/g, " ") || "—"}
                        </td>
                        <td className="px-3 py-3 font-mono text-slate-500">
                          {formatDateTime(t.sla_resolution_due)}
                        </td>
                        <td className="px-3 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${SLA_STATUS_COLORS[t.computed_sla_status] || "bg-slate-100 text-slate-700"}`}>
                            {t.computed_sla_status?.replace(/_/g, " ") || "—"}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: POLICY CONFIGURATION ───────────────────────────────────── */}
      {activeTab === "policies" && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <Gauge size={14} />
              Configured SLA Policies
            </h3>
            <button
              onClick={openCreateModal}
              className="btn btn-primary text-xs py-1.5 px-3 inline-flex items-center gap-1"
            >
              <Plus size={13} /> New Policy
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Policy Name</th>
                  <th className="px-3 py-3">Service Category</th>
                  <th className="px-3 py-3">Priority</th>
                  <th className="px-3 py-3 text-center">Ack (mins)</th>
                  <th className="px-3 py-3 text-center">Response (mins)</th>
                  <th className="px-3 py-3 text-center">Attendance (hrs)</th>
                  <th className="px-3 py-3 text-center">Resolution (hrs)</th>
                  <th className="px-3 py-3">Operating Hours</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {polLoading ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-slate-400 italic">
                      Loading SLA policies...
                    </td>
                  </tr>
                ) : policies.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-slate-400 italic">
                      No SLA policies configured yet. Click &apos;Add SLA Policy&apos; to create one.
                    </td>
                  </tr>
                ) : (
                  policies.map((pol) => {
                    const isActive = pol.is_active !== false && pol.is_active !== 0;
                    return (
                      <tr key={pol.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-bold text-slate-800 dark:text-white">{pol.policy_name}</td>
                        <td className="px-3 py-3 text-slate-500 dark:text-slate-400">
                          {pol.service_category?.replace(/_/g, " ") || "ALL CATEGORIES"}
                        </td>
                        <td className="px-3 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${PRIORITY_COLORS[pol.priority] || "bg-slate-100 text-slate-700"}`}>
                            {pol.priority}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                          {pol.ack_target_minutes ?? "—"}
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                          {pol.response_time_minutes ?? "—"}
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                          {pol.attendance_target_hours ?? "—"}
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                          {pol.resolution_time_hours ?? "—"}
                        </td>
                        <td className="px-3 py-3 text-slate-500">{pol.operating_hours || "—"}</td>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => handleTogglePolicyActive(pol)}
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold cursor-pointer transition-opacity hover:opacity-80 ${
                              isActive
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                : "bg-slate-100 text-slate-500 dark:bg-slate-800"
                            }`}
                            title="Click to toggle Active/Inactive"
                          >
                            {isActive ? "Active" : "Inactive"}
                          </button>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setViewingPolicy(pol)}
                              className="p-1.5 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-lg transition-colors"
                              title="View Policy Details"
                            >
                              <Eye size={13} />
                            </button>
                            <button
                              onClick={() => openEditModal(pol)}
                              className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded-lg transition-colors"
                              title="Edit Policy"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(pol.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors"
                              title="Delete Policy"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── MODAL: Create / Edit SLA Policy ───────────────────────────────── */}
      {showPolicyModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex justify-center items-start p-4 sm:p-6 md:p-10 animate-fadeIn">
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden my-auto sm:my-8">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-850/95 backdrop-blur-md">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Gauge size={18} className="text-emerald-500" />
                {editingPolicy ? "Edit SLA Policy" : "Add SLA Policy"}
              </h3>
              <button type="button" onClick={() => setShowPolicyModal(false)} className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1">✕</button>
            </div>
            <form onSubmit={handleSavePolicy} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold mb-1">Policy Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Emergency HVAC Response Policy"
                  value={policyForm.policy_name}
                  onChange={(e) => setPolicyForm({ ...policyForm, policy_name: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2 text-xs"
                  required
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold mb-1">Service Category</label>
                  <select
                    value={policyForm.service_category}
                    onChange={(e) => setPolicyForm({ ...policyForm, service_category: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2 text-xs"
                  >
                    <option value="">-- All Categories --</option>
                    {SERVICE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c.replace(/_/g, " ")}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Priority *</label>
                  <select
                    value={policyForm.priority}
                    onChange={(e) => setPolicyForm({ ...policyForm, priority: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2 text-xs"
                    required
                  >
                    <option value="">-- Select Priority --</option>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block font-semibold mb-1">Ack Target (mins)</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 15"
                    value={policyForm.ack_target_minutes}
                    onChange={(e) => setPolicyForm({ ...policyForm, ack_target_minutes: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Response Time (mins)</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 60"
                    value={policyForm.response_time_minutes}
                    onChange={(e) => setPolicyForm({ ...policyForm, response_time_minutes: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Attendance Target (hrs)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    placeholder="e.g. 4"
                    value={policyForm.attendance_target_hours}
                    onChange={(e) => setPolicyForm({ ...policyForm, attendance_target_hours: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Resolution Time (hrs)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    placeholder="e.g. 24"
                    value={policyForm.resolution_time_hours}
                    onChange={(e) => setPolicyForm({ ...policyForm, resolution_time_hours: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block font-semibold mb-1">Operating Hours</label>
                  <input
                    type="text"
                    placeholder='e.g. "24/7" or "08:00-18:00 Mon-Fri"'
                    value={policyForm.operating_hours}
                    onChange={(e) => setPolicyForm({ ...policyForm, operating_hours: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2 text-xs"
                  />
                </div>
                {editingPolicy && (
                  <label className="flex items-center gap-2 font-semibold pt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!policyForm.is_active}
                      onChange={(e) => setPolicyForm({ ...policyForm, is_active: e.target.checked })}
                      className="rounded"
                    />
                    Policy is Active
                  </label>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowPolicyModal(false)}
                  className="px-4 py-2 border rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5"
                >
                  <CheckCircle size={14} />
                  {submitting ? "Saving..." : editingPolicy ? "Update Policy" : "Create Policy"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: Confirm Delete ─────────────────────────────────────────── */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-6 max-w-sm w-full">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-rose-100 dark:bg-rose-950 rounded-xl">
                <AlertTriangle size={20} className="text-rose-600 dark:text-rose-400" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm">Delete SLA Policy</h4>
                <p className="text-xs text-slate-500 mt-0.5">This action cannot be undone.</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mb-5">
              Are you sure you want to delete this SLA policy? Any existing service requests linked to it will lose their SLA targets.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 border rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeletePolicy(confirmDeleteId)}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold shadow-sm"
              >
                Delete Policy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: View Policy Details ── */}
      {viewingPolicy && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex justify-center items-start p-4 sm:p-6 md:p-10 animate-fadeIn">
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden my-auto sm:my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-850/95 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <Gauge size={18} className="text-emerald-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  SLA Policy Details — {viewingPolicy.policy_name}
                </h3>
              </div>
              <button onClick={() => setViewingPolicy(null)} className="text-slate-400 hover:text-slate-600 p-1">✕</button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl">
                <div>
                  <span className="text-slate-400 block text-xs">Policy Name</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{viewingPolicy.policy_name}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-xs">Service Category</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{viewingPolicy.service_category?.replace(/_/g, " ") || "All Categories"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-xs">Priority Tier</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold inline-block mt-0.5 ${PRIORITY_COLORS[viewingPolicy.priority] || ""}`}>
                    {viewingPolicy.priority}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-xs">Status</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold inline-block mt-0.5 ${viewingPolicy.is_active !== false && viewingPolicy.is_active !== 0 ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"}`}>
                    {viewingPolicy.is_active !== false && viewingPolicy.is_active !== 0 ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 border border-slate-100 dark:border-slate-800 rounded-xl">
                <div>
                  <span className="text-slate-400 block text-xs">Ack Target</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{viewingPolicy.ack_target_minutes != null ? `${viewingPolicy.ack_target_minutes} min` : "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-xs">Response Target</span>
                  <span className="font-mono font-bold text-blue-600">{viewingPolicy.response_time_minutes != null ? `${viewingPolicy.response_time_minutes} min` : "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-xs">Attendance Target</span>
                  <span className="font-mono font-bold text-amber-600">{viewingPolicy.attendance_target_hours != null ? `${viewingPolicy.attendance_target_hours} hrs` : "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-xs">Resolution Target</span>
                  <span className="font-mono font-bold text-emerald-600">{viewingPolicy.resolution_time_hours != null ? `${viewingPolicy.resolution_time_hours} hrs` : "—"}</span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 block text-xs font-semibold uppercase mb-1">Operating Hours Schedule</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">{viewingPolicy.operating_hours || "24/7 (Continuous)"}</span>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <button
                  onClick={() => {
                    const p = viewingPolicy;
                    setViewingPolicy(null);
                    openEditModal(p);
                  }}
                  className="btn btn-primary text-xs px-4 py-2"
                >
                  Edit Policy
                </button>
                <button onClick={() => setViewingPolicy(null)} className="px-4 py-2 border rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100">
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
