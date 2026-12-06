import React, { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";
import {
  Wallet,
  PieChart,
  TrendingUp,
  Plus,
  ArrowLeft,
  RefreshCw,
  Trash2,
  Edit,
  BarChart2,
  XCircle,
  AlertCircle,
  FileSpreadsheet,
  Send,
  History,
  Briefcase,
  Building,
  Check,
  X,
} from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";

const MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

const fmt = (n) =>
  Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

function PeriodMultiSelect({ value = [], onChange }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 220 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const selected = Array.isArray(value)
    ? value.map(Number).filter((n) => n >= 1 && n <= 12)
    : [];

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (
        btnRef.current &&
        !btnRef.current.contains(e.target) &&
        menuRef.current &&
        !menuRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const handleScroll = () => setOpen(false);
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open]);

  const toggleOpen = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + 4,
        left: Math.min(rect.left, window.innerWidth - 240),
        width: Math.max(rect.width, 220),
      });
    }
    setOpen((prev) => !prev);
  };

  const toggleMonth = (m) => {
    const exists = selected.includes(m);
    const next = exists
      ? selected.filter((x) => x !== m)
      : [...selected, m].sort((a, b) => a - b);
    onChange(next);
  };

  const label =
    selected.length === 0
      ? "Select Period"
      : selected.length === 12
      ? "All Months"
      : selected
          .map((m) => MONTHS.find((item) => item.value === m)?.label)
          .filter(Boolean)
          .join(", ");

  return (
    <div className="relative w-full">
      <button
        ref={btnRef}
        type="button"
        onClick={toggleOpen}
        className="select select-bordered select-sm w-full text-left flex items-center justify-between font-normal truncate"
        title={label}
      >
        <span className="truncate">{label}</span>
      </button>

      {open && (
        <div
          ref={menuRef}
          style={{ top: coords.top, left: coords.left, width: coords.width }}
          className="fixed z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl p-2 space-y-1.5"
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-gray-100 dark:border-gray-700 text-[11px]">
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 px-2 py-0.5 rounded"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => onChange(MONTHS.map((m) => m.value))}
              className="text-emerald-600 hover:underline px-1"
            >
              Select All
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1 max-h-52 overflow-y-auto">
            {MONTHS.map((m) => {
              const checked = selected.includes(m.value);
              return (
                <label
                  key={m.value}
                  className="flex items-center gap-1.5 px-1.5 py-1 rounded hover:bg-gray-50 dark:hover:bg-gray-700/60 cursor-pointer text-xs font-normal"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleMonth(m.value)}
                    className="checkbox checkbox-xs checkbox-success"
                  />
                  <span>{m.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function FacilitiesBudgetingFinancePage() {
  const navigate = useNavigate();
  const [budgets, setBudgets] = useState([]);
  const [fiscalYears, setFiscalYears] = useState([]);
  const [costCenters, setCostCenters] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [projects, setProjects] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterFy, setFilterFy] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterType, setFilterType] = useState("");

  // Create / Edit Form Page
  const [showFormPage, setShowFormPage] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  // Modals
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const [showReviseModal, setShowReviseModal] = useState(false);
  const [revisingBudget, setRevisingBudget] = useState(null);
  const [revisionReason, setRevisionReason] = useState("");

  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyBudget, setHistoryBudget] = useState(null);

  const [formData, setFormData] = useState({
    fiscal_year_id: "",
    budget_code: "",
    budget_name: "",
    budget_type: "OPEX",
    cost_center_id: "",
    department_id: "",
    project_id: "",
    currency_id: "",
    start_date: "",
    end_date: "",
    description: "",
    notes: "",
    lines: [],
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const [budgetsRes, fyRes, ccRes, deptRes, projRes, accRes] = await Promise.allSettled([
        api.get("/finance/budgets", {
          params: {
            fiscal_year_id: filterFy || undefined,
            status: filterStatus || undefined,
            budget_type: filterType || undefined,
          },
        }),
        api.get("/finance/fiscal-years"),
        api.get("/finance/cost-centers"),
        api.get("/admin/departments"),
        api.get("/projects"),
        api.get("/finance/chart-of-accounts"),
      ]);

      if (budgetsRes.status === "fulfilled") {
        setBudgets(budgetsRes.value.data?.data || []);
      }
      if (fyRes.status === "fulfilled") {
        setFiscalYears(fyRes.value.data?.items || []);
      }
      if (ccRes.status === "fulfilled") {
        setCostCenters(ccRes.value.data?.items || []);
      }
      if (deptRes.status === "fulfilled") {
        setDepartments(deptRes.value.data?.data || deptRes.value.data?.items || []);
      }
      if (projRes.status === "fulfilled") {
        setProjects(
          projRes.value.data?.items ||
            projRes.value.data?.projects ||
            projRes.value.data?.data ||
            []
        );
      }
      if (accRes.status === "fulfilled") {
        setAccounts(accRes.value.data?.items || []);
      }
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to load budget data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filterFy, filterStatus, filterType]);

  const handleOpenCreate = () => {
    setEditingId(null);
    const openFy = fiscalYears.find((fy) => fy.is_open) || fiscalYears[0];
    setFormData({
      fiscal_year_id: openFy?.id || "",
      budget_code: `BUD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      budget_name: "",
      budget_type: "OPEX",
      cost_center_id: "",
      department_id: "",
      project_id: "",
      currency_id: "",
      start_date: openFy?.start_date?.substring(0, 10) || "",
      end_date: openFy?.end_date?.substring(0, 10) || "",
      description: "",
      notes: "",
      lines: [
        {
          account_id: "",
          cost_center_id: "",
          project_id: "",
          department_id: "",
          period_months: [],
          planned_quantity: 1,
          unit_cost: 0,
          budget_amount: 0,
          notes: "",
        },
      ],
    });
    setShowFormPage(true);
  };

  const handleOpenEdit = async (budget) => {
    try {
      setLoading(true);
      const res = await api.get(`/finance/budgets/${budget.id}`);
      const b = res.data?.data;
      setEditingId(budget.id);

      const groupedLines = [];
      const lineIndexByKey = new Map();
      for (const l of b.lines || []) {
        const key = [
          l.account_id,
          l.cost_center_id || "",
          l.project_id || "",
          l.department_id || "",
          Number(l.unit_cost) || 0,
          l.notes || "",
        ].join("|");

        if (l.period_month && lineIndexByKey.has(key)) {
          const idx = lineIndexByKey.get(key);
          const m = Number(l.period_month);
          if (!groupedLines[idx].period_months.includes(m)) {
            groupedLines[idx].period_months.push(m);
            groupedLines[idx].period_months.sort((a, b) => a - b);
          }
          groupedLines[idx].planned_quantity =
            Math.round(((Number(groupedLines[idx].planned_quantity) || 0) + (Number(l.planned_quantity) || 0)) * 10000) / 10000;
          groupedLines[idx].budget_amount =
            Math.round(((Number(groupedLines[idx].budget_amount) || 0) + (Number(l.budget_amount) || 0)) * 100) / 100;
        } else {
          const entry = {
            account_id: l.account_id,
            cost_center_id: l.cost_center_id || "",
            project_id: l.project_id || "",
            department_id: l.department_id || "",
            period_months: l.period_month ? [Number(l.period_month)] : [],
            planned_quantity: Number(l.planned_quantity) || 0,
            unit_cost: Number(l.unit_cost) || 0,
            budget_amount: Number(l.budget_amount) || 0,
            notes: l.notes || "",
          };
          if (l.period_month) {
            lineIndexByKey.set(key, groupedLines.length);
          }
          groupedLines.push(entry);
        }
      }

      setFormData({
        fiscal_year_id: b.fiscal_year_id || "",
        budget_code: b.budget_code || "",
        budget_name: b.budget_name || "",
        budget_type: b.budget_type || "OPEX",
        cost_center_id: b.cost_center_id || "",
        department_id: b.department_id || "",
        project_id: b.project_id || "",
        currency_id: b.currency_id || "",
        start_date: b.start_date ? String(b.start_date).substring(0, 10) : "",
        end_date: b.end_date ? String(b.end_date).substring(0, 10) : "",
        description: b.description || "",
        notes: b.notes || "",
        lines: groupedLines,
      });
      setShowFormPage(true);
    } catch {
      toast.error("Failed to fetch budget details");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitApproval = async (id) => {
    if (!window.confirm("Submit this budget for official approval?")) return;
    try {
      await api.post(`/finance/budgets/${id}/submit`);
      toast.success("Budget submitted for approval");
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to submit budget");
    }
  };

  const handleApprove = async (id) => {
    if (!window.confirm("Approve this budget and lock it as the official financial baseline?")) return;
    try {
      await api.post(`/finance/budgets/${id}/approve`);
      toast.success("Budget approved and locked as baseline");
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to approve budget");
    }
  };

  const handleOpenReject = (id) => {
    setRejectingId(id);
    setRejectionReason("");
    setShowRejectModal(true);
  };

  const handleConfirmReject = async () => {
    if (!rejectionReason.trim()) {
      toast.error("Please enter a rejection reason");
      return;
    }
    try {
      await api.post(`/finance/budgets/${rejectingId}/reject`, { reason: rejectionReason });
      toast.success("Budget rejected");
      setShowRejectModal(false);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to reject budget");
    }
  };

  const handleOpenRevise = async (budget) => {
    try {
      setLoading(true);
      const res = await api.get(`/finance/budgets/${budget.id}`);
      setRevisingBudget(res.data?.data);
      setRevisionReason("");
      setShowReviseModal(true);
    } catch {
      toast.error("Failed to load budget details for revision");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmRevision = async () => {
    if (!revisionReason.trim()) {
      toast.error("Please provide a reason for this revision");
      return;
    }
    try {
      await api.post(`/finance/budgets/${revisingBudget.id}/revise`, {
        reason: revisionReason,
        lines: revisingBudget.lines,
      });
      toast.success("Budget revised and baseline preserved");
      setShowReviseModal(false);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to revise budget");
    }
  };

  const handleViewHistory = async (budget) => {
    try {
      setLoading(true);
      const res = await api.get(`/finance/budgets/${budget.id}`);
      setHistoryBudget(res.data?.data);
      setShowHistoryModal(true);
    } catch {
      toast.error("Failed to fetch revision history");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this draft budget?")) return;
    try {
      await api.delete(`/finance/budgets/${id}`);
      toast.success("Budget deleted");
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to delete budget");
    }
  };

  const handleAddLine = () => {
    setFormData((prev) => ({
      ...prev,
      lines: [
        ...prev.lines,
        {
          account_id: "",
          cost_center_id: prev.cost_center_id || "",
          project_id: prev.project_id || "",
          department_id: prev.department_id || "",
          period_months: [],
          planned_quantity: 1,
          unit_cost: 0,
          budget_amount: 0,
          notes: "",
        },
      ],
    }));
  };

  const handleRemoveLine = (idx) => {
    setFormData((prev) => ({
      ...prev,
      lines: prev.lines.filter((_, i) => i !== idx),
    }));
  };

  const handleLineChange = (idx, field, val) => {
    setFormData((prev) => {
      const nextLines = [...prev.lines];
      const updatedLine = { ...nextLines[idx], [field]: val };
      if (field === "planned_quantity" || field === "unit_cost") {
        const qty = field === "planned_quantity" ? Number(val) || 0 : Number(updatedLine.planned_quantity) || 0;
        const uc = field === "unit_cost" ? Number(val) || 0 : Number(updatedLine.unit_cost) || 0;
        if (qty > 0 && uc > 0) {
          updatedLine.budget_amount = Math.round(qty * uc * 100) / 100;
        }
      }
      nextLines[idx] = updatedLine;
      return { ...prev, lines: nextLines };
    });
  };

  const totalCalculated = (formData.lines || []).reduce(
    (acc, l) => acc + (Number(l.budget_amount) || 0),
    0
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.fiscal_year_id) {
      toast.error("Please select a Fiscal Year");
      return;
    }
    if (!formData.budget_name.trim()) {
      toast.error("Please provide a Budget Name");
      return;
    }

    const expandedLines = [];
    for (const line of formData.lines || []) {
      if (!line.account_id) continue;
      const months = Array.isArray(line.period_months) ? line.period_months : [];
      if (months.length === 0) {
        expandedLines.push({ ...line, period_month: null });
      } else {
        const count = months.length;
        const totalAmt = Number(line.budget_amount) || 0;
        const totalQty = Number(line.planned_quantity) || 0;
        const baseAmt = Math.floor((totalAmt / count) * 100) / 100;
        const baseQty = Math.floor((totalQty / count) * 10000) / 10000;

        months.forEach((m, i) => {
          const isLast = i === count - 1;
          expandedLines.push({
            ...line,
            period_month: Number(m),
            planned_quantity: isLast
              ? Math.round((totalQty - baseQty * (count - 1)) * 10000) / 10000
              : baseQty,
            budget_amount: isLast
              ? Math.round((totalAmt - baseAmt * (count - 1)) * 100) / 100
              : baseAmt,
          });
        });
      }
    }

    const payload = { ...formData, lines: expandedLines };

    try {
      setSaving(true);
      if (editingId) {
        await api.put(`/finance/budgets/${editingId}`, payload);
        toast.success("Budget updated");
      } else {
        await api.post("/finance/budgets", payload);
        toast.success("Draft budget created");
      }
      setShowFormPage(false);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Error saving budget");
    } finally {
      setSaving(false);
    }
  };

  // Summary KPIs
  const totalBudgetAmount = budgets.reduce(
    (acc, b) => acc + Number(b.calculated_total || b.total_budget || 0),
    0
  );
  const approvedCount = budgets.filter(
    (b) => b.status === "APPROVED" || b.status === "ACTIVE"
  ).length;
  const pendingCount = budgets.filter((b) => b.status === "PENDING_APPROVAL").length;

  if (showFormPage) {
    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowFormPage(false)}
              className="btn btn-secondary inline-flex items-center gap-1.5 text-xs px-3 py-1.5"
            >
              <ArrowLeft size={14} /> Back
            </button>
            <div>
              <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-600" />
                {editingId ? "Edit Draft Budget" : "Prepare Maintenance Budget"}
              </h1>
              <p className="text-slate-500 text-xs">
                Allocate amounts across GL accounts, cost centers, and periods.
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-normal text-gray-600 dark:text-gray-300">Fiscal Year *</label>
              <select
                value={formData.fiscal_year_id}
                onChange={(e) => setFormData({ ...formData, fiscal_year_id: e.target.value })}
                className="select select-bordered select-sm w-full mt-1"
                required
              >
                <option value="">Select Fiscal Year</option>
                {fiscalYears.map((fy) => (
                  <option key={fy.id} value={fy.id}>
                    {fy.code} ({fy.start_date?.substring(0, 10)} to {fy.end_date?.substring(0, 10)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-normal text-gray-600 dark:text-gray-300">Budget Code</label>
              <input
                type="text"
                value={formData.budget_code}
                onChange={(e) => setFormData({ ...formData, budget_code: e.target.value })}
                className="input input-bordered input-sm w-full mt-1 font-mono"
                placeholder="e.g. BUD-2026-001"
              />
            </div>

            <div>
              <label className="text-xs font-normal text-gray-600 dark:text-gray-300">Budget Name *</label>
              <input
                type="text"
                value={formData.budget_name}
                onChange={(e) => setFormData({ ...formData, budget_name: e.target.value })}
                className="input input-bordered input-sm w-full mt-1"
                placeholder="e.g. FY2026 Facilities & Maintenance Budget"
                required
              />
            </div>

            <div>
              <label className="text-xs font-normal text-gray-600 dark:text-gray-300">Budget Type</label>
              <select
                value={formData.budget_type}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    budget_type: e.target.value,
                    department_id: e.target.value === "DEPARTMENTAL" ? formData.department_id : "",
                  })
                }
                className="select select-bordered select-sm w-full mt-1"
              >
                <option value="OPEX">Operating Expense (OPEX)</option>
                <option value="CAPEX">Capital Expenditure (CAPEX)</option>
                <option value="PROJECT">Project Specific Budget</option>
                <option value="DEPARTMENTAL">Departmental Budget</option>
                <option value="REVENUE">Revenue Target</option>
              </select>
            </div>

            {formData.budget_type === "DEPARTMENTAL" && (
              <div>
                <label className="text-xs font-normal text-gray-600 dark:text-gray-300">Department</label>
                <select
                  value={formData.department_id}
                  onChange={(e) => setFormData({ ...formData, department_id: e.target.value })}
                  className="select select-bordered select-sm w-full mt-1"
                >
                  <option value="">Select Department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name || d.dept_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="text-xs font-normal text-gray-600 dark:text-gray-300">Project Dimension</label>
              <select
                value={formData.project_id}
                onChange={(e) => setFormData({ ...formData, project_id: e.target.value })}
                className="select select-bordered select-sm w-full mt-1"
              >
                <option value="">None / Corporate</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_code ? `${p.project_code} - ${p.project_name || p.name}` : p.project_name || p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-normal text-gray-600 dark:text-gray-300">Cost Center</label>
              <select
                value={formData.cost_center_id}
                onChange={(e) => setFormData({ ...formData, cost_center_id: e.target.value })}
                className="select select-bordered select-sm w-full mt-1"
              >
                <option value="">All / Entire Company</option>
                {costCenters.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.code} - {cc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Line Items */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Account Allocations ({formData.lines.length})
              </h4>
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-500">
                  Total:{" "}
                  <span className="text-emerald-700 dark:text-emerald-400 font-mono font-semibold">
                    GH₵{fmt(totalCalculated)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleAddLine}
                  className="btn btn-xs btn-outline border-emerald-600 text-emerald-600 hover:bg-emerald-50 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Line
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border rounded-xl border-slate-200 dark:border-slate-700">
              <table className="table table-compact w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 [&_th]:font-medium">
                  <tr>
                    <th className="min-w-[220px]">GL Account *</th>
                    <th className="min-w-[160px]">Period</th>
                    <th className="min-w-[100px] text-right">Qty</th>
                    <th className="min-w-[120px] text-right">Unit Cost</th>
                    <th className="min-w-[140px] text-right">Amount *</th>
                    <th className="min-w-[180px]">Notes</th>
                    <th className="w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {formData.lines.map((line, idx) => (
                    <tr key={idx}>
                      <td>
                        <select
                          value={line.account_id}
                          onChange={(e) => handleLineChange(idx, "account_id", e.target.value)}
                          className="select select-bordered select-sm w-full"
                          required
                        >
                          <option value="">Select Account</option>
                          {accounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.code} - {acc.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <PeriodMultiSelect
                          value={line.period_months}
                          onChange={(months) => handleLineChange(idx, "period_months", months)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="1"
                          value={line.planned_quantity}
                          onChange={(e) => handleLineChange(idx, "planned_quantity", e.target.value)}
                          className="input input-bordered input-sm w-full text-right"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="0.01"
                          value={line.unit_cost}
                          onChange={(e) => handleLineChange(idx, "unit_cost", e.target.value)}
                          className="input input-bordered input-sm w-full text-right"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="0.01"
                          value={line.budget_amount}
                          onChange={(e) => handleLineChange(idx, "budget_amount", e.target.value)}
                          className="input input-bordered input-sm w-full text-right font-mono"
                          required
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={line.notes}
                          onChange={(e) => handleLineChange(idx, "notes", e.target.value)}
                          className="input input-bordered input-sm w-full"
                          placeholder="Remarks"
                        />
                      </td>
                      <td className="text-center">
                        {formData.lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(idx)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-between items-center pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Total Budget:{" "}
              <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                GH₵{fmt(totalCalculated)}
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowFormPage(false)}
                className="btn btn-sm btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn btn-sm btn-primary bg-emerald-600 hover:bg-emerald-700 border-none text-white"
              >
                {saving ? "Saving..." : editingId ? "Update Draft" : "Save Draft"}
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            title="Go Back"
          >
            <ArrowLeft size={14} /> Back
          </button>
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Wallet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Budgeting and Financial Management
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
              Create, approve, and revise maintenance budgets linked to Finance GL accounts.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/finance/reports/budget-vs-actual"
            className="btn btn-outline inline-flex items-center gap-1.5 text-xs py-2 px-3"
          >
            <FileSpreadsheet size={14} /> Variance Report
          </Link>
          <button
            onClick={handleOpenCreate}
            className="btn btn-primary inline-flex items-center gap-1.5 text-xs py-2 px-3.5 shadow-sm active:scale-95"
          >
            <Plus size={15} /> Prepare Maintenance Budget
          </button>
        </div>
      </div>

      {/* Default Page Card Design */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-3" gapClass="gap-4">
        {[
          {
            label: "Total Budgeted Value",
            val: `GH₵${fmt(totalBudgetAmount)}`,
            icon: <PieChart size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700 text-white",
          },
          {
            label: "Approved Baselines",
            val: approvedCount,
            icon: <TrendingUp size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
          },
          {
            label: "Pending Approval",
            val: pendingCount,
            icon: <Wallet size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500 text-white",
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

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-500">Fiscal Year:</label>
          <select
            value={filterFy}
            onChange={(e) => setFilterFy(e.target.value)}
            className="select select-bordered select-sm w-40"
          >
            <option value="">All Fiscal Years</option>
            {fiscalYears.map((fy) => (
              <option key={fy.id} value={fy.id}>
                {fy.code} {fy.is_open ? "(Open)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-500">Type:</label>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="select select-bordered select-sm w-36"
          >
            <option value="">All Types</option>
            <option value="OPEX">OPEX</option>
            <option value="CAPEX">CAPEX</option>
            <option value="PROJECT">Project</option>
            <option value="DEPARTMENTAL">Departmental</option>
            <option value="REVENUE">Revenue</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-500">Status:</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="select select-bordered select-sm w-40"
          >
            <option value="">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PENDING_APPROVAL">Pending Approval</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>
      </div>

      {/* Budgets Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 uppercase">
              <tr>
                <th>Code &amp; Version</th>
                <th>Budget Name</th>
                <th>Type</th>
                <th>Fiscal Year</th>
                <th>Dimension Scope</th>
                <th className="text-right">Total Budget</th>
                <th className="text-center">Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan="8" className="text-center py-10 text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                    Loading budgets...
                  </td>
                </tr>
              ) : budgets.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-10 text-slate-500">
                    <AlertCircle className="w-7 h-7 mx-auto mb-2 text-slate-400" />
                    No budgets configured yet. Click &quot;Prepare Maintenance Budget&quot; above.
                  </td>
                </tr>
              ) : (
                budgets.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td>
                      <div className="font-mono font-medium text-blue-600 dark:text-blue-400">
                        {b.budget_code}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        v{b.version || "1.0"} (Rev #{b.revision_no || 0})
                      </span>
                    </td>
                    <td>
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {b.budget_name}
                      </div>
                      {b.description && (
                        <div className="text-[11px] text-slate-400 truncate max-w-xs">{b.description}</div>
                      )}
                    </td>
                    <td>
                      <span className="badge badge-sm badge-ghost font-medium">
                        {b.budget_type || "OPEX"}
                      </span>
                    </td>
                    <td>{b.fiscal_year_code || `FY #${b.fiscal_year_id}`}</td>
                    <td>
                      {b.project_name ? (
                        <span className="flex items-center gap-1 text-purple-600 dark:text-purple-400">
                          <Briefcase className="w-3.5 h-3.5" /> {b.project_name}
                        </span>
                      ) : b.department_name ? (
                        <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                          <Building className="w-3.5 h-3.5" /> {b.department_name}
                        </span>
                      ) : b.cost_center_name ? (
                        <span>{b.cost_center_name}</span>
                      ) : (
                        <span className="text-slate-400 italic">Corporate Global</span>
                      )}
                    </td>
                    <td className="text-right font-mono font-medium text-emerald-700 dark:text-emerald-400">
                      GH₵{fmt(b.calculated_total || b.total_budget)}
                    </td>
                    <td className="text-center">
                      <span
                        className={`badge badge-sm font-medium ${
                          b.status === "APPROVED" || b.status === "ACTIVE"
                            ? "badge-success text-white"
                            : b.status === "PENDING_APPROVAL"
                            ? "badge-warning"
                            : b.status === "REJECTED"
                            ? "badge-error text-white"
                            : "badge-ghost"
                        }`}
                      >
                        {b.status}
                      </span>
                      {b.rejection_reason && (
                        <div className="text-[10px] text-red-500 truncate max-w-xs">
                          {b.rejection_reason}
                        </div>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {(b.status === "DRAFT" || b.status === "REJECTED") && (
                          <button
                            onClick={() => handleSubmitApproval(b.id)}
                            className="btn btn-xs btn-outline border-blue-600 text-blue-600 hover:bg-blue-50"
                            title="Submit for Approval"
                          >
                            <Send className="w-3.5 h-3.5" /> Submit
                          </button>
                        )}

                        {b.status === "PENDING_APPROVAL" && (
                          <>
                            <button
                              onClick={() => handleApprove(b.id)}
                              className="btn btn-xs btn-success text-white"
                              title="Approve Budget"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleOpenReject(b.id)}
                              className="btn btn-xs btn-error text-white"
                              title="Reject Budget"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        {(b.status === "APPROVED" || b.status === "ACTIVE") && (
                          <button
                            onClick={() => handleOpenRevise(b)}
                            className="btn btn-xs btn-outline border-purple-600 text-purple-600 hover:bg-purple-50"
                            title="Create Revision / Amendment"
                          >
                            Revise
                          </button>
                        )}

                        <button
                          onClick={() => handleViewHistory(b)}
                          className="btn btn-xs btn-ghost text-slate-500"
                          title="Revision History"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>

                        <Link
                          to={`/finance/reports/budget-vs-actual?fiscal_year_id=${b.fiscal_year_id}&budget_id=${b.id}`}
                          className="btn btn-xs btn-ghost text-blue-600"
                          title="View Variance Report"
                        >
                          <BarChart2 className="w-3.5 h-3.5" />
                        </Link>

                        {b.status === "DRAFT" && (
                          <button
                            onClick={() => handleOpenEdit(b)}
                            className="btn btn-xs btn-ghost text-slate-600"
                            title="Edit Draft"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {(b.status === "DRAFT" || b.status === "REJECTED") && (
                          <button
                            onClick={() => handleDelete(b.id)}
                            className="btn btn-xs btn-ghost text-red-600 hover:bg-red-50"
                            title="Delete Draft"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reject Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-5 shadow-xl border border-slate-200 dark:border-slate-700">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <XCircle className="w-5 h-5 text-red-500" /> Reject Budget Submission
            </h3>
            <p className="text-xs text-slate-500 mb-3">
              Enter the official reason for rejecting this budget submission.
            </p>
            <textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="textarea textarea-bordered w-full h-24 mb-4 text-xs"
              placeholder="e.g. Allocation exceeds quarterly limits..."
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="btn btn-sm btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="btn btn-sm btn-error text-white"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Revision Modal */}
      {showReviseModal && revisingBudget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-2xl w-full p-5 shadow-xl border border-slate-200 dark:border-slate-700">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <History className="w-5 h-5 text-purple-600" /> Create Budget Revision
            </h3>
            <p className="text-xs text-slate-500 mb-3">
              Amendment for <span className="font-medium">{revisingBudget.budget_name}</span> (baseline v{revisingBudget.version} preserved).
            </p>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-500 block mb-1">
                  Revision Justification *
                </label>
                <textarea
                  value={revisionReason}
                  onChange={(e) => setRevisionReason(e.target.value)}
                  className="textarea textarea-bordered w-full h-20 text-xs"
                  placeholder="e.g. Scope variation requiring updated allocation..."
                  required
                />
              </div>

              <div className="overflow-x-auto max-h-52 border rounded-lg p-2">
                <table className="table table-compact w-full text-xs">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th className="text-right">Current Amount</th>
                      <th className="text-right">Revised Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(revisingBudget.lines || []).map((l, idx) => (
                      <tr key={idx}>
                        <td>{l.account_code} - {l.account_name}</td>
                        <td className="text-right font-mono text-slate-500">GH₵{fmt(l.budget_amount)}</td>
                        <td>
                          <input
                            type="number"
                            step="0.01"
                            value={l.budget_amount}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              const updated = [...revisingBudget.lines];
                              updated[idx].budget_amount = val;
                              setRevisingBudget({ ...revisingBudget, lines: updated });
                            }}
                            className="input input-bordered input-xs w-full text-right font-mono"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => setShowReviseModal(false)}
                className="btn btn-sm btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRevision}
                className="btn btn-sm btn-primary bg-purple-600 hover:bg-purple-700 border-none text-white"
              >
                Authorize Revision
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Revision History Modal */}
      {showHistoryModal && historyBudget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-2xl w-full p-5 shadow-xl border border-slate-200 dark:border-slate-700 max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-700">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-5 h-5 text-indigo-600" /> Revision History: {historyBudget.budget_name}
              </h3>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="btn btn-sm btn-circle btn-ghost"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2.5">
              {(!historyBudget.revisions || historyBudget.revisions.length === 0) ? (
                <div className="text-center py-8 text-slate-400 text-xs">
                  No revisions on record. Budget is at original baseline.
                </div>
              ) : (
                historyBudget.revisions.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 space-y-1"
                  >
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-medium text-indigo-600">Revision #{rev.revision_no}</span>
                      <span className="text-slate-400">
                        {rev.revision_date ? new Date(rev.revision_date).toLocaleString() : ""}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      Reason: <span className="font-normal">{rev.reason || "N/A"}</span>
                    </p>
                    <div className="flex gap-3 text-xs font-mono pt-1 text-slate-500">
                      <span>Previous: GH₵{fmt(rev.previous_total)}</span>
                      <span>&rarr;</span>
                      <span className="font-medium text-emerald-600">New Total: GH₵{fmt(rev.new_total)}</span>
                    </div>
                    {rev.revised_by_name && (
                      <p className="text-[11px] text-slate-400">Authorized by: {rev.revised_by_name}</p>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-700">
              <button
                onClick={() => setShowHistoryModal(false)}
                className="btn btn-sm btn-ghost"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
