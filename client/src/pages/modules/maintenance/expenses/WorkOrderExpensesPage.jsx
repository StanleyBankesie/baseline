import React, { useState, useEffect, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";
import {
  Plus,
  Receipt,
  ArrowLeft,
  Search,
  CheckCircle2,
  Clock,
  Edit,
  Trash2,
  Check,
  BarChart2,
  X,
  Eye,
  XCircle,
} from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import { usePermission } from "@/auth/PermissionContext.jsx";
import { useAuth } from "@/auth/AuthContext.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

const fmt = (n) =>
  Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const EXPENSE_CATEGORIES = [
  { value: "GENERAL", label: "General Maintenance" },
  { value: "SPARE_PARTS", label: "Spare Parts & Materials" },
  { value: "CONTRACTOR", label: "Contractor / Subcontractor" },
  { value: "TOOLS_EQUIPMENT", label: "Tools & Equipment Rental" },
  { value: "UTILITIES", label: "Utilities / Fuel" },
  { value: "TRANSPORT", label: "Transport & Logistics" },
  { value: "OTHER", label: "Other" },
];

const getInitialForm = () => ({
  work_order_id: "",
  property_id: "",
  expense_date: new Date().toISOString().split("T")[0],
  category: "GENERAL",
  description: "",
  amount: "",
  currency: "GHS",
  supplier_id: "",
  supplier_name: "",
  payment_method: "Cash",
  payment_account_id: "",
  cost_center_id: "",
  reference_no: "",
  status: "PENDING",
});

export default function WorkOrderExpensesPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [workOrders, setWorkOrders] = useState([]);
  const [properties, setProperties] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [costCenters, setCostCenters] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [filterWorkOrder, setFilterWorkOrder] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  // Modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(getInitialForm());

  // Exceptional permission for cancelling approved/posted vouchers
  const { hasExceptional } = usePermission();
  const { user } = useAuth();
  const [exceptionalCancelAllowed, setExceptionalCancelAllowed] = useState(false);
  const [cancelDenied, setCancelDenied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function checkExceptional() {
      try {
        const uid = user?.id || user?.sub;
        if (!uid || cancelled) return;
        const res = await api.get(`/admin/users/${uid}/exceptional-permissions`);
        const rows = Array.isArray(res?.data?.items)
          ? res.data.items
          : Array.isArray(res?.data?.data?.items)
          ? res.data.data.items
          : [];
        const today = new Date().toISOString().slice(0, 10);
        const matches = rows.filter((p) => {
          const code = String(p.permission_code || "").toUpperCase();
          const active = p.is_active === undefined || Boolean(p.is_active);
          const fromOk = !p.effective_from || String(p.effective_from).slice(0, 10) <= today;
          const toOk = !p.effective_to || String(p.effective_to).slice(0, 10) >= today;
          return active && fromOk && toOk && code === "MAINTENANCE.WORK_ORDER_EXPENSE.CANCEL";
        });
        const denied = matches.some((p) => String(p.effect || "").toUpperCase() === "DENY");
        const allowed = matches.some((p) => String(p.effect || "").toUpperCase() === "ALLOW");
        if (!cancelled) {
          setCancelDenied(denied);
          setExceptionalCancelAllowed(allowed);
        }
      } catch {
        if (!cancelled) {
          setCancelDenied(false);
          setExceptionalCancelAllowed(false);
        }
      }
    }
    checkExceptional();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const canCancelVoucher =
    !cancelDenied && (exceptionalCancelAllowed || hasExceptional("MAINTENANCE.WORK_ORDER_EXPENSE.CANCEL"));

  const fetchExpenses = async () => {
    try {
      setLoading(true);
      const res = await api.get("/facilities/work-order-expenses");
      setItems(res.data?.items || res.data?.data || []);
    } catch {
      toast.error("Failed to load work order expenses");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
    Promise.allSettled([
      api.get("/maintenance/job-orders"),
      api.get("/facilities/properties"),
      api.get("/purchase/suppliers?contractor=Y"),
      api.get("/finance/chart-of-accounts"),
      api.get("/finance/cost-centers"),
    ]).then(([woRes, propRes, supRes, accRes, ccRes]) => {
      if (woRes.status === "fulfilled") {
        setWorkOrders(woRes.value.data?.items || woRes.value.data?.data || []);
      }
      if (propRes.status === "fulfilled") {
        setProperties(propRes.value.data?.data || propRes.value.data?.items || []);
      }
      if (supRes.status === "fulfilled") {
        setSuppliers(supRes.value.data?.items || supRes.value.data?.data?.items || []);
      }
      if (accRes.status === "fulfilled") {
        setAccounts(accRes.value.data?.items || []);
      }
      if (ccRes.status === "fulfilled") {
        setCostCenters(ccRes.value.data?.items || []);
      }
    });
  }, []);

  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      if (filterWorkOrder && String(it.work_order_id) !== String(filterWorkOrder)) return false;
      if (filterStatus && it.status !== filterStatus) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          String(it.expense_no || "").toLowerCase().includes(q) ||
          String(it.description || "").toLowerCase().includes(q) ||
          String(it.work_order_no || "").toLowerCase().includes(q) ||
          String(it.supplier_name || "").toLowerCase().includes(q) ||
          String(it.property_name || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, filterWorkOrder, filterStatus, searchTerm]);

  const totalAmount = items
    .filter((i) => i.status !== "CANCELLED")
    .reduce((acc, i) => acc + Number(i.amount || 0), 0);
  const approvedAmount = items
    .filter((i) => i.status === "APPROVED" || i.status === "POSTED")
    .reduce((acc, i) => acc + Number(i.amount || 0), 0);
  const pendingCount = items.filter((i) => i.status === "PENDING").length;

  const handleOpenCreate = () => {
    setEditing(null);
    setForm(getInitialForm());
    setShowModal(true);
  };

  const handleOpenEdit = (item) => {
    setEditing(item);
    setForm({
      work_order_id: item.work_order_id || "",
      property_id: item.property_id || "",
      expense_date: item.expense_date ? String(item.expense_date).slice(0, 10) : new Date().toISOString().split("T")[0],
      category: item.category || "GENERAL",
      description: item.description || "",
      amount: item.amount ?? "",
      currency: item.currency || "GHS",
      supplier_id: item.supplier_id || "",
      supplier_name: item.supplier_name || "",
      payment_method: item.payment_method || "Cash",
      payment_account_id: item.payment_account_id || "",
      cost_center_id: item.cost_center_id || "",
      reference_no: item.reference_no || "",
      status: item.status || "PENDING",
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.work_order_id || !form.description.trim() || !form.amount) {
      toast.warn("Work order, description, and amount are required");
      return;
    }
    try {
      setSaving(true);
      const selectedSup = suppliers.find((s) => String(s.id) === String(form.supplier_id));
      const payload = {
        ...form,
        supplier_name: selectedSup ? selectedSup.supplier_name : form.supplier_name,
      };
      if (editing) {
        await api.put(`/facilities/work-order-expenses/${editing.id}`, payload);
        toast.success("Work order expense updated");
      } else {
        await api.post("/facilities/work-order-expenses", payload);
        toast.success("Work order expense recorded");
      }
      setShowModal(false);
      fetchExpenses();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save expense");
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (id) => {
    try {
      await api.post(`/facilities/work-order-expenses/${id}/approve`);
      toast.success("Expense approved");
      fetchExpenses();
    } catch {
      toast.error("Failed to approve expense");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this work order expense?")) return;
    try {
      await api.delete(`/facilities/work-order-expenses/${id}`);
      toast.success("Expense deleted");
      fetchExpenses();
    } catch {
      toast.error("Failed to delete expense");
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <ArrowLeft size={14} /> Back
          </button>
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Receipt className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Work Order Expenses
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
              Link expenses, contractor charges, and direct costs to maintenance work orders.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/facilities/reports/property-costs"
            className="btn btn-outline inline-flex items-center gap-1.5 text-xs py-2 px-3"
          >
            <BarChart2 size={14} /> Cost Allocation Report
          </Link>
          <button
            onClick={handleOpenCreate}
            className="btn btn-primary inline-flex items-center gap-1.5 text-xs py-2 px-3.5 shadow-sm active:scale-95"
          >
            <Plus size={15} /> Record Expense
          </button>
        </div>
      </div>

      {/* Default Page Card Design */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-3" gapClass="gap-4">
        {[
          {
            label: "Total Work Order Expenses",
            val: `GH₵${fmt(totalAmount)}`,
            icon: <Receipt size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700 text-white",
          },
          {
            label: "Approved / Posted",
            val: `GH₵${fmt(approvedAmount)}`,
            icon: <CheckCircle2 size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
          },
          {
            label: "Pending Approval",
            val: pendingCount,
            icon: <Clock size={20} className="stroke-[2.5]" />,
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

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search expense #, work order, supplier, description..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
          />
        </div>

        <select
          value={filterWorkOrder}
          onChange={(e) => setFilterWorkOrder(e.target.value)}
          className="select select-bordered select-sm w-48"
        >
          <option value="">All Work Orders</option>
          {workOrders.map((wo) => (
            <option key={wo.id} value={wo.id}>
              {wo.order_no || `WO-${wo.id}`} — {(wo.instructions || wo.description || "Work Order").slice(0, 30)}
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="select select-bordered select-sm w-36"
        >
          <option value="">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="POSTED">Posted</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 uppercase">
              <tr>
                <th>Expense #</th>
                <th>Work Order</th>
                <th>Property</th>
                <th>Category</th>
                <th>Description</th>
                <th>Supplier / Payee</th>
                <th>Date</th>
                <th className="text-right">Amount</th>
                <th className="text-center">Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan="10" className="text-center py-8 text-slate-400">
                    Loading work order expenses...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan="10" className="text-center py-8 text-slate-400">
                    No work order expenses recorded yet. Click &quot;Record Expense&quot; to attach one to a work order.
                  </td>
                </tr>
              ) : (
                filteredItems.map((it) => (
                  <tr key={it.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
                      {it.expense_no || `WOE-${it.id}`}
                    </td>
                    <td>
                      <span className="font-mono font-medium text-slate-800 dark:text-slate-200 block">
                        {it.work_order_no || `WO-${it.work_order_id}`}
                      </span>
                      <span className="text-[11px] text-slate-400 line-clamp-1 max-w-[180px]">
                        {it.work_order_title || "Maintenance Job"}
                      </span>
                    </td>
                    <td className="text-slate-600 dark:text-slate-300">{it.property_name || "—"}</td>
                    <td>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">
                        {String(it.category || "GENERAL").replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="max-w-[200px] truncate text-slate-700 dark:text-slate-200">{it.description}</td>
                    <td className="text-slate-600 dark:text-slate-300">{it.supplier_name || "—"}</td>
                    <td className="font-mono">{it.expense_date ? String(it.expense_date).slice(0, 10) : "—"}</td>
                    <td className="text-right font-mono font-medium text-slate-900 dark:text-white">
                      {it.currency || "GHS"} {fmt(it.amount)}
                    </td>
                    <td className="text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                          it.status === "APPROVED" || it.status === "POSTED"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : it.status === "CANCELLED"
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                        }`}
                      >
                        {it.status}
                      </span>
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setViewing(it)}
                          className="px-2 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          View
                        </button>
                        {it.status === "PENDING" && (
                          <>
                            <button
                              onClick={() => handleApprove(it.id)}
                              className="px-2 py-1 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleOpenEdit(it)}
                              className="px-2 py-1 rounded-lg text-xs font-medium text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDelete(it.id)}
                              className="px-2 py-1 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50"
                            >
                              Delete
                            </button>
                          </>
                        )}
                        {(it.status === "APPROVED" || it.status === "POSTED") && canCancelVoucher && (
                          <button
                            onClick={async () => {
                              if (!window.confirm(`Cancel ${it.expense_no || "this voucher"}?`)) return;
                              try {
                                await api.post(`/facilities/work-order-expenses/${it.id}/cancel`);
                                toast.success("Expense voucher cancelled");
                                fetchExpenses();
                              } catch (err) {
                                toast.error(err?.response?.data?.message || "Failed to cancel expense voucher");
                              }
                            }}
                            className="px-2 py-1 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                            title="Cancel Voucher (Exceptional Permission)"
                          >
                            Cancel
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

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-600" />
                {editing ? "Edit Work Order Expense" : "Record Work Order Expense"}
              </h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-slate-600 dark:text-slate-300 mb-1">Work Order *</label>
                  <select
                    value={form.work_order_id}
                    onChange={(e) => {
                      const woId = e.target.value;
                      const wo = workOrders.find((w) => String(w.id) === String(woId));
                      setForm({
                        ...form,
                        work_order_id: woId,
                        property_id: wo?.property_id || form.property_id,
                      });
                    }}
                    className="select select-bordered select-sm w-full"
                    required
                  >
                    <option value="">Select Work Order...</option>
                    {workOrders.map((wo) => (
                      <option key={wo.id} value={wo.id}>
                        {wo.order_no || `WO-${wo.id}`} — {(wo.instructions || wo.description || "Maintenance Job").slice(0, 55)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-300 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="select select-bordered select-sm w-full"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-300 mb-1">Expense Date *</label>
                  <AntDateTimeInput
                    type="date"
                    value={form.expense_date}
                    onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                    className="input input-bordered input-sm w-full font-mono"
                    required
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-slate-600 dark:text-slate-300 mb-1">Description *</label>
                  <input
                    type="text"
                    placeholder="e.g. Replacement compressor valve & technician callout"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="input input-bordered input-sm w-full"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-300 mb-1">Amount ({form.currency}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0.00"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="input input-bordered input-sm w-full font-mono"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-300 mb-1">Supplier / Contractor</label>
                  <select
                    value={form.supplier_id}
                    onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
                    className="select select-bordered select-sm w-full"
                  >
                    <option value="">None / Direct Expense</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.supplier_name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-300 mb-1">Payment Method</label>
                  <select
                    value={form.payment_method}
                    onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                    className="select select-bordered select-sm w-full"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Mobile Money">Mobile Money</option>
                    <option value="Petty Cash">Petty Cash</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-300 mb-1">Reference / Invoice #</label>
                  <input
                    type="text"
                    placeholder="e.g. INV-0042"
                    value={form.reference_no}
                    onChange={(e) => setForm({ ...form, reference_no: e.target.value })}
                    className="input input-bordered input-sm w-full font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-300 mb-1">GL Account</label>
                  <select
                    value={form.payment_account_id}
                    onChange={(e) => setForm({ ...form, payment_account_id: e.target.value })}
                    className="select select-bordered select-sm w-full"
                  >
                    <option value="">Default Expense Account</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>{acc.code} - {acc.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-300 mb-1">Cost Center</label>
                  <select
                    value={form.cost_center_id}
                    onChange={(e) => setForm({ ...form, cost_center_id: e.target.value })}
                    className="select select-bordered select-sm w-full"
                  >
                    <option value="">None</option>
                    {costCenters.map((cc) => (
                      <option key={cc.id} value={cc.id}>{cc.code} - {cc.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-sm btn-ghost">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn btn-sm btn-primary bg-emerald-600 hover:bg-emerald-500 border-none text-white">
                  {saving ? "Saving..." : editing ? "Update Expense" : "Save Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Modal */}
      {viewing && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Eye className="w-4 h-4 text-emerald-600" />
                Expense Voucher: {viewing.expense_no || `WOE-${viewing.id}`}
              </h3>
              <button onClick={() => setViewing(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-400 block">Work Order</span>
                  <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                    {viewing.work_order_no || `WO-${viewing.work_order_id}`}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Property</span>
                  <span className="text-slate-800 dark:text-slate-200">{viewing.property_name || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Category</span>
                  <span className="text-slate-800 dark:text-slate-200">{String(viewing.category || "GENERAL").replace(/_/g, " ")}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Date</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">
                    {viewing.expense_date ? String(viewing.expense_date).slice(0, 10) : "—"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Supplier / Payee</span>
                  <span className="text-slate-800 dark:text-slate-200">{viewing.supplier_name || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Payment Method</span>
                  <span className="text-slate-800 dark:text-slate-200">{viewing.payment_method || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Reference #</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{viewing.reference_no || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Status</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">{viewing.status}</span>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 block">Description</span>
                <p className="text-slate-800 dark:text-slate-200 mt-0.5">{viewing.description}</p>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                <span className="text-slate-500 font-medium">Total Amount</span>
                <span className="font-mono text-base font-semibold text-emerald-600">
                  {viewing.currency || "GHS"} {fmt(viewing.amount)}
                </span>
              </div>
              <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setViewing(null)} className="btn btn-sm btn-ghost">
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
