import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { api } from "api/client";
import {
  ArrowLeft,
  Search,
  RefreshCw,
  Download,
  Bell,
  Eye,
  AlertTriangle,
} from "lucide-react";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

const STATUS_BADGE = {
  PENDING_SALES_ORDER: "bg-amber-500 text-slate-950 border-amber-600",
  PARTIALLY_CONVERTED: "bg-blue-600 text-white border-blue-700",
  SALES_ORDER_CREATED: "bg-indigo-600 text-white border-indigo-700",
  PARTIALLY_INVOICED: "bg-blue-600 text-white border-blue-700",
  FULLY_INVOICED: "bg-emerald-600 text-white border-emerald-700",
  OVERDUE: "bg-red-600 text-white border-red-700",
  UNDER_INVESTIGATION: "bg-red-600 text-white border-red-700",
};

export default function PendingSalesDocumentationPage() {
  const [items, setItems] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    search: "",
    from: "",
    to: "",
    customer_id: "",
    warehouse_id: "",
    requested_by: "",
    issued_by: "",
    status: "",
    ageing: "",
  });

  const loadLookups = async () => {
    const [cRes, wRes] = await Promise.allSettled([
      api.get("/sales/customers"),
      api.get("/inventory/warehouses"),
    ]);
    if (cRes.status === "fulfilled") setCustomers(cRes.value.data?.items || cRes.value.data?.data || []);
    if (wRes.status === "fulfilled") setWarehouses(wRes.value.data?.items || wRes.value.data?.data || []);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await api.get("/sales/issue-notes/pending-documentation", {
        params: Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== "")),
      });
      setItems(res.data?.items || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load pending documentation");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLookups();
    loadData();
  }, []);

  const handleRunEscalations = async () => {
    try {
      const res = await api.post("/sales/issue-notes/run-escalations");
      toast.success(`Escalation check complete (${res.data?.escalations_triggered || 0} alerts sent)`);
    } catch {
      toast.error("Failed to run escalations");
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "SIN Number",
      "Issue Date",
      "Customer",
      "Warehouse",
      "Items Issued",
      "Total Qty",
      "Expected Sales Value",
      "Requested By",
      "Authorized By",
      "Issued By",
      "Sales Order Reference",
      "Invoice Reference",
      "Days Outstanding",
      "Documentation Status",
    ];
    const rows = items.map((r) => [
      r.sin_no,
      String(r.issue_date || "").slice(0, 10),
      r.customer_name || "",
      r.warehouse_name || "",
      r.items_issued_count || 0,
      r.total_qty_issued || 0,
      r.total_expected_amount || 0,
      r.requested_by || "",
      r.authorized_by || "",
      r.issued_by || "",
      r.sales_order_refs || "",
      r.invoice_refs || "",
      r.days_outstanding || 0,
      r.derived_status || r.status,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pending-sales-documentation-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/sales/issue-notes" className="btn btn-secondary btn-sm gap-1.5">
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              Pending Sales Documentation
            </h1>
            <p className="text-sm text-slate-500">
              Posted customer Sales Issue Notes awaiting formal Sales Order conversion and/or Sales Invoicing.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleRunEscalations} className="btn btn-outline btn-sm gap-1.5">
            <Bell className="w-4 h-4" /> Run Escalations
          </button>
          <button type="button" onClick={handleExportCsv} className="btn btn-outline btn-sm gap-1.5">
            <Download className="w-4 h-4" /> Export Excel/CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search SIN #, customer..."
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            className="input input-bordered input-sm w-full pl-9"
          />
        </div>
        <select
          value={filters.customer_id}
          onChange={(e) => setFilters({ ...filters, customer_id: e.target.value })}
          className="select select-bordered select-sm w-full"
        >
          <option value="">All Customers</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>{c.customer_name}</option>
          ))}
        </select>
        <select
          value={filters.warehouse_id}
          onChange={(e) => setFilters({ ...filters, warehouse_id: e.target.value })}
          className="select select-bordered select-sm w-full"
        >
          <option value="">All Warehouses</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>{w.warehouse_name}</option>
          ))}
        </select>
        <select
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          className="select select-bordered select-sm w-full"
        >
          <option value="">All Pending Statuses</option>
          <option value="PENDING_SALES_ORDER">Awaiting Conversion</option>
          <option value="PARTIALLY_CONVERTED">Partially Converted</option>
          <option value="SALES_ORDER_CREATED">Sales Order Created</option>
          <option value="PARTIALLY_INVOICED">Partially Invoiced</option>
          <option value="OVERDUE">Overdue</option>
          <option value="UNDER_INVESTIGATION">Under Investigation</option>
        </select>
        <select
          value={filters.ageing}
          onChange={(e) => setFilters({ ...filters, ageing: e.target.value })}
          className="select select-bordered select-sm w-full"
        >
          <option value="">All Ageing</option>
          <option value="0-1">0 - 1 Day</option>
          <option value="2-3">2 - 3 Days</option>
          <option value="4-7">4 - 7 Days</option>
          <option value="7+">Over 7 Days</option>
        </select>
        <AntDateTimeInput
          type="date"
          value={filters.from}
          onChange={(e) => setFilters({ ...filters, from: e.target.value })}
          className="input input-bordered input-sm w-full"
        />
        <AntDateTimeInput
          type="date"
          value={filters.to}
          onChange={(e) => setFilters({ ...filters, to: e.target.value })}
          className="input input-bordered input-sm w-full"
        />
        <input
          type="text"
          placeholder="Requesting Manager"
          value={filters.requested_by}
          onChange={(e) => setFilters({ ...filters, requested_by: e.target.value })}
          className="input input-bordered input-sm w-full"
        />
        <input
          type="text"
          placeholder="Warehouse Officer"
          value={filters.issued_by}
          onChange={(e) => setFilters({ ...filters, issued_by: e.target.value })}
          className="input input-bordered input-sm w-full"
        />
        <button type="button" onClick={loadData} className="btn btn-primary btn-sm gap-1.5">
          <RefreshCw className="w-4 h-4" /> Apply Filters
        </button>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="table table-compact w-full text-xs">
            <thead className="bg-gray-50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-300 uppercase">
              <tr>
                <th>SIN Number</th>
                <th>Issue Date</th>
                <th>Customer</th>
                <th>Warehouse</th>
                <th className="text-right">Items</th>
                <th className="text-right">Total Qty</th>
                <th className="text-right">Expected Value</th>
                <th>Requested By</th>
                <th>Authorized By</th>
                <th>Issued By</th>
                <th>SO Ref</th>
                <th>Invoice Ref</th>
                <th className="text-right">Days</th>
                <th className="text-center">Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {loading ? (
                <tr>
                  <td colSpan="15" className="text-center py-10 text-gray-500">Loading...</td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan="15" className="text-center py-10 text-gray-500">No pending sales documentation found.</td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/40">
                    <td className="font-mono font-semibold text-blue-600">{r.sin_no}</td>
                    <td>{String(r.issue_date || "").slice(0, 10)}</td>
                    <td>{r.customer_name || "-"}</td>
                    <td>{r.warehouse_name || "-"}</td>
                    <td className="text-right">{r.items_issued_count || 0}</td>
                    <td className="text-right font-mono">{Number(r.total_qty_issued || 0).toFixed(2)}</td>
                    <td className="text-right font-mono font-semibold">
                      GH₵{Number(r.total_expected_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td>{r.requested_by || "-"}</td>
                    <td>{r.authorized_by || "-"}</td>
                    <td>{r.issued_by || "-"}</td>
                    <td>{r.sales_order_refs || "-"}</td>
                    <td>{r.invoice_refs || "-"}</td>
                    <td className="text-right font-mono">
                      <span className={Number(r.days_outstanding) > 3 ? "text-red-600 font-bold" : ""}>
                        {r.days_outstanding || 0}d
                      </span>
                    </td>
                    <td className="text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                          STATUS_BADGE[r.derived_status] || "bg-slate-200 text-slate-800 border-slate-300"
                        }`}
                      >
                        {r.derived_status === "PENDING_SALES_ORDER"
                          ? "AWAITING CONVERSION"
                          : String(r.derived_status).replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="text-right">
                      <Link
                        to={`/sales/issue-notes/${r.id}`}
                        className="btn btn-xs btn-primary gap-1"
                      >
                        <Eye className="w-3 h-3" /> Open / Convert
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
