/**
 * @fileoverview PdcPostingsList component.
 * Follows OmniSuite canonical list page header, filter bar,
 * table/grid view, action buttons, and SwalModal standards.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { api } from "api/client";
import { useViewMode } from "@/hooks/useViewMode";
import ViewToggle from "@/components/ViewToggle";
import useSort from "@/hooks/useSort.js";
import SortableHeader from "@/components/SortableHeader.jsx";
import { filterAndSort } from "@/utils/searchUtils.js";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";
import SwalModal from "@/components/common/SwalModal.jsx";

function StatusBadge({ status }) {
  const s = String(status || "").trim().toUpperCase();
  const cls =
    s === "POSTED"
      ? "badge badge-success"
      : s === "CANCELLED"
        ? "badge badge-error"
        : "badge badge-warning";

  return <span className={cls}>{s || "HELD"}</span>;
}

export default function PdcPostingsList() {
  const [viewMode, setViewMode] = useViewMode();
  const [items, setItems] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [fltStatus, setFltStatus] = useState("ALL");
  const [fltBank, setFltBank] = useState("");
  const [fltFrom, setFltFrom] = useState("");
  const [fltTo, setFltTo] = useState("");

  const [voucherId, setVoucherId] = useState("");
  const [instrumentNo, setInstrumentNo] = useState("");
  const [instrumentDate, setInstrumentDate] = useState("");
  const [bankAccountId, setBankAccountId] = useState("");
  const [vouchers, setVouchers] = useState([]);
  const [voucherSearch, setVoucherSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    try {
      setLoading(true);
      const params = {};
      if (fltStatus && fltStatus !== "ALL") params.status = fltStatus;
      if (fltBank) params.bankAccountId = fltBank;
      if (fltFrom) params.from = fltFrom;
      if (fltTo) params.to = fltTo;

      const [pRes, baRes] = await Promise.all([
        api.get("/finance/pdc-postings", { params }),
        api.get("/finance/bank-accounts"),
      ]);
      setItems(pRes.data?.items || []);
      setBankAccounts(baRes.data?.items || []);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to load PDCs");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fltStatus, fltBank, fltFrom, fltTo]);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get("/finance/vouchers");
        setVouchers(res.data?.items || []);
      } catch {
        // ignore
      }
    })();
  }, []);

  const hasActiveFilters = Boolean(
    search.trim() ||
      fltFrom ||
      fltTo ||
      fltBank ||
      (fltStatus && fltStatus !== "ALL"),
  );

  function clearFilters() {
    setSearch("");
    setFltFrom("");
    setFltTo("");
    setFltBank("");
    setFltStatus("ALL");
  }

  const filtered = useMemo(() => {
    const q = String(search || "").trim();
    if (!q) return items;
    return filterAndSort(items, {
      query: q,
      getKeys: (r) => [
        r.instrument_no,
        r.voucher_no,
        r.voucher_id ? `Voucher #${r.voucher_id}` : "",
        r.bank_account_name,
        r.creator_username,
        r.status,
      ],
    });
  }, [items, search]);

  const {
    sorted: sortedItems,
    sortKey,
    sortDir,
    toggle,
  } = useSort(filtered, "id", "desc");

  async function create(e) {
    e.preventDefault();
    if (!voucherId) {
      toast.error("Voucher is required");
      return;
    }
    if (!instrumentNo.trim()) {
      toast.error("Cheque No. is required");
      return;
    }
    if (!instrumentDate) {
      toast.error("Cheque Date is required");
      return;
    }
    const v = vouchers.find((x) => Number(x.id) === Number(voucherId));
    if (v) {
      const iDate = new Date(instrumentDate);
      const vDate = new Date(v.voucher_date);
      if (iDate < vDate) {
        toast.error("Cheque Date must be on or after voucher date");
        return;
      }
    }
    try {
      setSubmitting(true);
      await api.post("/finance/pdc-postings", {
        voucherId: Number(voucherId),
        instrumentNo: instrumentNo.trim(),
        instrumentDate,
        bankAccountId: bankAccountId ? Number(bankAccountId) : undefined,
      });
      toast.success("PDC created");
      setShowModal(false);
      setVoucherId("");
      setVoucherSearch("");
      setInstrumentNo("");
      setInstrumentDate("");
      setBankAccountId("");
      load();
    } catch (e2) {
      toast.error(e2?.response?.data?.message || "Failed to create PDC");
    } finally {
      setSubmitting(false);
    }
  }

  async function updateStatus(r, nextStatus) {
    if (!window.confirm(`Change status to ${nextStatus}?`)) return;
    try {
      await api.put(`/finance/pdc-postings/${r.id}`, {
        status: nextStatus,
      });
      toast.success("Status updated");
      load();
    } catch (e2) {
      toast.error(e2?.response?.data?.message || "Failed to update status");
    }
  }

  async function deletePdc(r) {
    if (!window.confirm("Delete this PDC?")) return;
    try {
      await api.delete(`/finance/pdc-postings/${r.id}`);
      toast.success("PDC deleted");
      load();
    } catch (e2) {
      toast.error(e2?.response?.data?.message || "Failed to delete PDC");
    }
  }

  const eligibleVouchers = useMemo(() => {
    const q = voucherSearch.trim().toLowerCase();
    return (vouchers || [])
      .filter(
        (v) =>
          v.voucher_type_code === "PV" ||
          v.voucher_type_code === "RV" ||
          v.voucher_type_code === "BPV" ||
          v.voucher_type_code === "BRV",
      )
      .filter((v) =>
        q ? String(v.voucher_no || "").toLowerCase().includes(q) : true,
      )
      .slice(0, 50);
  }, [vouchers, voucherSearch]);

  return (
    <div className="space-y-4 w-full">
      {/* Canonical List Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            to="/finance?section=Banking"
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={16} /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FileText
                size={24}
                className="text-brand-900 dark:text-brand-400"
              />
              Post-Dated Cheques (PDC)
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              Register and manage post-dated cheque postings across all bank
              accounts
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn btn-primary inline-flex items-center gap-2"
            onClick={() => setShowModal(true)}
          >
            <Plus size={16} /> Add PDC Posting
          </button>
        </div>
      </div>

      {/* Main Registry Card */}
      <div className="card">
        <div className="card-body">
          {/* Structured Filter Panel */}
          <div
            data-filter-bar
            className="rounded-xl border border-slate-200/80 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-800/40 p-4 mb-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-2 lg:col-span-4">
                <label className="label">Search</label>
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                  <input
                    type="text"
                    className="input pl-9"
                    placeholder="Cheque no, voucher, bank account..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>
              <div className="lg:col-span-2">
                <label className="label">From Date</label>
                <AntDateTimeInput
                  type="date"
                  className="input"
                  value={fltFrom}
                  onChange={(e) => setFltFrom(e.target.value)}
                />
              </div>
              <div className="lg:col-span-2">
                <label className="label">To Date</label>
                <AntDateTimeInput
                  type="date"
                  className="input"
                  value={fltTo}
                  onChange={(e) => setFltTo(e.target.value)}
                />
              </div>
              <div className="lg:col-span-2">
                <label className="label">Bank Account</label>
                <select
                  className="input"
                  value={fltBank}
                  onChange={(e) => setFltBank(e.target.value)}
                >
                  <option value="">All Banks</option>
                  {bankAccounts.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className="label">Status</label>
                <select
                  className="input"
                  value={fltStatus}
                  onChange={(e) => setFltStatus(e.target.value)}
                >
                  <option value="ALL">All Status</option>
                  <option value="HELD">Held</option>
                  <option value="POSTED">Posted</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
            </div>
          </div>

          {/* Toolbar Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Showing{" "}
                <strong className="text-slate-800 dark:text-slate-200">
                  {sortedItems.length}
                </strong>{" "}
                of{" "}
                <strong className="text-slate-800 dark:text-slate-200">
                  {items.length}
                </strong>{" "}
                PDC postings
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="btn btn-secondary btn-xs inline-flex items-center gap-1"
                >
                  <RotateCcw size={12} /> Clear Filters
                </button>
              )}
            </div>
            <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
          </div>

          {loading ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
              <div className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Loading...
              </div>
            </div>
          ) : sortedItems.length === 0 ? (
            <div className="text-center py-12 text-slate-500 dark:text-slate-400">
              No PDC postings found for the current filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table
                className={
                  "table " + (viewMode === "grid" ? "table-grid-mode" : "")
                }
              >
                <thead>
                  <tr>
                    <SortableHeader
                      label="Cheque Number"
                      sortKey="instrument_no"
                      currentKey={sortKey}
                      direction={sortDir}
                      onToggle={toggle}
                    />
                    <SortableHeader
                      label="Date"
                      sortKey="instrument_date"
                      currentKey={sortKey}
                      direction={sortDir}
                      onToggle={toggle}
                    />
                    <SortableHeader
                      label="Bank Account"
                      sortKey="bank_account_name"
                      currentKey={sortKey}
                      direction={sortDir}
                      onToggle={toggle}
                    />
                    <SortableHeader
                      label="Voucher"
                      sortKey="voucher_no"
                      currentKey={sortKey}
                      direction={sortDir}
                      onToggle={toggle}
                    />
                    <SortableHeader
                      label="Status"
                      sortKey="status"
                      currentKey={sortKey}
                      direction={sortDir}
                      onToggle={toggle}
                    />
                    <th className="text-right">Actions</th>
                    <SortableHeader
                      label="Created By"
                      sortKey="creator_username"
                      currentKey={sortKey}
                      direction={sortDir}
                      onToggle={toggle}
                      className="w-[96px] max-w-[110px]"
                    />
                    <SortableHeader
                      label="Created Date"
                      sortKey="created_at"
                      currentKey={sortKey}
                      direction={sortDir}
                      onToggle={toggle}
                      className="w-[104px] max-w-[116px]"
                    />
                  </tr>
                </thead>
                <tbody>
                  {sortedItems.map((r) => {
                    const bankDisplay =
                      r.bank_account_name ||
                      (r.bank_account_id
                        ? `Account #${r.bank_account_id}`
                        : "-");
                    const voucherDisplay =
                      r.voucher_no ||
                      (r.voucher_id ? `Voucher #${r.voucher_id}` : "-");

                    return (
                      <tr key={r.id}>
                        <td data-label="Cheque Number">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {r.instrument_no}
                          </div>
                          <div className="text-[11px] text-slate-400 uppercase">
                            ID: {r.id}
                          </div>
                        </td>
                        <td data-label="Date" className="whitespace-nowrap">
                          {r.instrument_date
                            ? String(r.instrument_date).slice(0, 10)
                            : "-"}
                        </td>
                        <td data-label="Bank Account">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {bankDisplay}
                          </span>
                        </td>
                        <td data-label="Voucher">
                          <div className="flex flex-col gap-0.5">
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {voucherDisplay}
                            </span>
                            {r.voucher_type_code && (
                              <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                                {r.voucher_type_code === "PV" ||
                                r.voucher_type_code === "BPV"
                                  ? "Payment"
                                  : r.voucher_type_code === "RV" ||
                                      r.voucher_type_code === "BRV"
                                    ? "Receipt"
                                    : r.voucher_type_code}
                              </span>
                            )}
                          </div>
                        </td>
                        <td data-label="Status">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="py-2 actions-cell">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              to={`/finance/pdc-postings/${r.id}`}
                              title="Edit"
                              aria-label="Edit"
                              className="list-doc-action-btn w-9 h-9 inline-flex items-center justify-center text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors shrink-0"
                            >
                              <Pencil
                                className="w-4 h-4 shrink-0"
                                strokeWidth={2}
                                aria-hidden
                              />
                            </Link>
                            {r.status === "HELD" && (
                              <>
                                <button
                                  type="button"
                                  className="btn-success h-9 min-h-0 px-3 py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1 shrink-0"
                                  onClick={() => updateStatus(r, "POSTED")}
                                  title="Post PDC"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  Post
                                </button>
                                <button
                                  type="button"
                                  className="list-approval-reverse-btn h-9 px-3 py-1.5 text-xs inline-flex items-center gap-1 shrink-0"
                                  onClick={() => updateStatus(r, "CANCELLED")}
                                  title="Cancel PDC"
                                >
                                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  className="btn-danger h-9 min-h-0 px-2.5 py-1.5 text-xs rounded-lg inline-flex items-center justify-center shrink-0"
                                  onClick={() => deletePdc(r)}
                                  title="Delete PDC"
                                  aria-label="Delete PDC"
                                >
                                  <Trash2 className="w-4 h-4 shrink-0" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                        <td
                          data-label="Created By"
                          className="text-xs text-slate-600 dark:text-slate-400 truncate grid-created-by-cell"
                          title={r.creator_username || "-"}
                        >
                          {r.creator_username || "-"}
                        </td>
                        <td
                          data-label="Created Date"
                          className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap grid-created-date-cell"
                        >
                          {r.created_at
                            ? new Date(r.created_at).toLocaleDateString()
                            : "-"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add PDC Posting Modal */}
      <SwalModal
        open={showModal}
        onClose={() => setShowModal(false)}
        width="44rem"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full shadow-2xl overflow-hidden text-left">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-900/30 text-brand-900 dark:text-brand-400 flex items-center justify-center font-bold flex-shrink-0 border border-brand-200/50 dark:border-brand-800/50">
                <FileText size={20} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  New PDC Posting
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Fill in the details to register a post-dated cheque posting
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={create}>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="label">Filter Vouchers</label>
                  <div className="relative">
                    <Search
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      className="input pl-9"
                      placeholder="Filter by voucher number..."
                      value={voucherSearch}
                      onChange={(e) => setVoucherSearch(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="label">
                    Voucher <span className="text-rose-500">*</span>
                  </label>
                  <select
                    className="select w-full"
                    value={voucherId}
                    onChange={(e) => setVoucherId(e.target.value)}
                    required
                  >
                    <option value="">-- Select Voucher --</option>
                    {eligibleVouchers.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.voucher_no} ({v.voucher_type_code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label">Bank Account</label>
                  <select
                    className="select w-full"
                    value={bankAccountId}
                    onChange={(e) => setBankAccountId(e.target.value)}
                  >
                    <option value="">-- Select Bank --</option>
                    {bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.account_number || "No Acc"})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label">
                    Cheque No <span className="text-rose-500">*</span>
                  </label>
                  <input
                    className="input w-full"
                    value={instrumentNo}
                    onChange={(e) => setInstrumentNo(e.target.value)}
                    placeholder="Cheque / Reference No."
                    required
                  />
                </div>

                <div>
                  <label className="label">
                    Cheque Date <span className="text-rose-500">*</span>
                  </label>
                  <AntDateTimeInput
                    className="input w-full"
                    type="date"
                    value={instrumentDate}
                    onChange={(e) => setInstrumentDate(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3 bg-white dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary"
              >
                {submitting ? "Saving..." : "Add PDC Posting"}
              </button>
            </div>
          </form>
        </div>
      </SwalModal>
    </div>
  );
}
