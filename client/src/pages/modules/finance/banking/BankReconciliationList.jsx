/**
 * @fileoverview Single-page Bank Reconciliation Workspace.
 * Follows OmniSuite canonical page header, card, button, and form control standards.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  FileText,
  History,
  Play,
  RotateCcw,
  Search,
  XCircle,
  CheckCircle2,
  Landmark,
} from "lucide-react";
import { api } from "api/client";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";
import SwalModal from "@/components/common/SwalModal.jsx";
import BankReconciliationForm from "./BankReconciliationForm.jsx";

export default function BankReconciliationList() {
  const [searchParams] = useSearchParams();
  const selectedBankId = searchParams.get("bankId") || "";

  const [bankAccounts, setBankAccounts] = useState([]);
  const [recons, setRecons] = useState([]);
  const [loading, setLoading] = useState(true);

  // Active reconciliation shown inline on the single-page workspace
  const [activeReconId, setActiveReconId] = useState(null);

  // Setup form state
  const [bankAccountId, setBankAccountId] = useState("");
  const [statementFrom, setStatementFrom] = useState("");
  const [statementTo, setStatementTo] = useState("");
  const [endingBalance, setEndingBalance] = useState("");
  const [openingBalance, setOpeningBalance] = useState(0);
  const [erpOpeningBalance, setErpOpeningBalance] = useState(0);
  const [loadingErpOb, setLoadingErpOb] = useState(false);
  const [isFromLocked, setIsFromLocked] = useState(false);
  const [creating, setCreating] = useState(false);

  // History modal state
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState("ALL");
  const [confirmingId, setConfirmingId] = useState(null);

  async function load() {
    try {
      setLoading(true);
      const [baRes, rcRes] = await Promise.all([
        api.get("/finance/bank-accounts"),
        api.get("/finance/bank-reconciliations"),
      ]);
      const accounts = baRes.data?.items || [];
      const items = rcRes.data?.items || [];
      setBankAccounts(accounts);
      setRecons(items);
      if (!bankAccountId && !selectedBankId && accounts.length === 1) {
        setBankAccountId(String(accounts[0].id));
      }
    } catch (e) {
      toast.error(
        e?.response?.data?.message ||
          "Failed to load bank accounts / reconciliations",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (selectedBankId) {
      setBankAccountId(selectedBankId);
    }
  }, [selectedBankId]);

  const userEditedFromRef = React.useRef(false);
  const userEditedToRef = React.useRef(false);
  const userEditedOpeningRef = React.useRef(false);
  const lastBankForDefaultsRef = React.useRef("");

  useEffect(() => {
    const bankChanged = lastBankForDefaultsRef.current !== String(bankAccountId || "");
    if (bankChanged) {
      lastBankForDefaultsRef.current = String(bankAccountId || "");
      userEditedFromRef.current = false;
      userEditedToRef.current = false;
      userEditedOpeningRef.current = false;
    }
    if (bankAccountId) {
      const completedRecons = recons
        .filter(
          (r) =>
            String(r.bank_account_id) === String(bankAccountId) &&
            r.status === "COMPLETED",
        )
        .sort((a, b) => new Date(b.statement_to) - new Date(a.statement_to));

      if (completedRecons.length > 0) {
        const lastTo = completedRecons[0].statement_to?.slice(0, 10);

        if (lastTo) {
          setStatementFrom(lastTo);
          if (!userEditedToRef.current) setStatementTo(lastTo);
          setIsFromLocked(true);
        } else {
          if (!userEditedFromRef.current) setStatementFrom("");
          setIsFromLocked(false);
        }
      } else {
        if (!userEditedFromRef.current) setStatementFrom("");
        if (!userEditedToRef.current) setStatementTo("");
        setIsFromLocked(false);
      }
    } else {
      if (!userEditedFromRef.current) setStatementFrom("");
      if (!userEditedToRef.current) setStatementTo("");
      setOpeningBalance(0);
      setErpOpeningBalance(0);
      setIsFromLocked(false);
    }
  }, [bankAccountId, recons]);

  // Fetch ERP opening balance based on selected bankAccountId + statementFrom/statementTo
  useEffect(() => {
    if (!bankAccountId || !statementFrom) {
      setErpOpeningBalance(0);
      if (!userEditedOpeningRef.current) setOpeningBalance(0);
      return;
    }
    let cancelled = false;
    setLoadingErpOb(true);
    api
      .get("/finance/bank-reconciliations/erp-opening-balance", {
        params: {
          bankAccountId,
          statementFrom,
          statementTo: statementTo || statementFrom,
        },
      })
      .then((res) => {
        if (cancelled) return;
        const ob = Number(res.data?.erpOpeningBalance ?? 0);
        setErpOpeningBalance(ob);
        if (!userEditedOpeningRef.current) {
          setOpeningBalance(ob);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setErpOpeningBalance(0);
      })
      .finally(() => {
        if (!cancelled) setLoadingErpOb(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bankAccountId, statementFrom, statementTo]);

  const openDraftForSelectedBank = useMemo(() => {
    if (!bankAccountId) return null;
    return (
      recons.find(
        (r) =>
          String(r.bank_account_id) === String(bankAccountId) &&
          r.status !== "COMPLETED",
      ) || null
    );
  }, [bankAccountId, recons]);

  const filteredHistory = useMemo(() => {
    return (recons || []).filter((r) => {
      if (historyFilter === "DRAFT" && r.status === "COMPLETED") return false;
      if (historyFilter === "COMPLETED" && r.status !== "COMPLETED")
        return false;
      if (historySearch.trim()) {
        const ba = bankAccounts.find(
          (b) => String(b.id) === String(r.bank_account_id),
        );
        const hay =
          `${ba?.bank_name || ba?.name || r.bank_account_name || ""} ${ba?.account_number || ""} ${r.statement_from || ""} ${r.statement_to || ""} ${r.status || ""}`.toLowerCase();
        if (!hay.includes(historySearch.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [recons, bankAccounts, historyFilter, historySearch]);

  async function handleStartReconciliation(e) {
    e.preventDefault();
    if (!bankAccountId || !statementFrom || !statementTo) {
      toast.error("Bank Account, From Date, and To Date are required");
      return;
    }
    if (statementFrom > statementTo) {
      toast.error("Statement From date cannot be after Statement To date");
      return;
    }
    try {
      setCreating(true);
      const res = await api.post("/finance/bank-reconciliations", {
        bankAccountId: Number(bankAccountId),
        statementFrom,
        statementTo,
        statementOpeningBalance:
          openingBalance === "" || openingBalance === null || openingBalance === undefined
            ? undefined
            : Number(openingBalance),
        statementEndingBalance: endingBalance ? Number(endingBalance) : 0,
        status: "DRAFT",
      });
      toast.success("Reconciliation started");
      await load();
      setActiveReconId(res.data.id);
    } catch (e2) {
      toast.error(
        e2?.response?.data?.message || "Failed to start reconciliation",
      );
    } finally {
      setCreating(false);
    }
  }

  async function confirmReconciliation(recon) {
    if (
      !window.confirm(
        `Confirm reconciliation for period ${recon.statement_from?.slice(0, 10)} to ${recon.statement_to?.slice(0, 10)}? This will mark it as Completed and lock it.`,
      )
    )
      return;
    try {
      setConfirmingId(recon.id);
      await api.post(`/finance/bank-reconciliations/${recon.id}/confirm`);
      toast.success("Reconciliation confirmed successfully");
      load();
    } catch (e) {
      toast.error(
        e?.response?.data?.message || "Failed to confirm reconciliation",
      );
    } finally {
      setConfirmingId(null);
    }
  }

  function statusBadge(status) {
    if (status === "COMPLETED")
      return <span className="badge badge-sm badge-success">Completed</span>;
    if (status === "PENDING")
      return <span className="badge badge-sm badge-warning">Pending</span>;
    return <span className="badge badge-sm badge-info">Draft</span>;
  }

  return (
    <div className="space-y-4 w-full !shadow-none [&_*]:!shadow-none">
      {activeReconId ? (
        <BankReconciliationForm
          key={activeReconId}
          reconId={activeReconId}
          embedded
          historyCount={recons.length}
          onOpenHistory={() => setShowHistoryModal(true)}
          onNewReconciliation={() => {
            setActiveReconId(null);
            load();
          }}
        />
      ) : (
        <>
          {/* Canonical Page Header */}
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
                  <Landmark
                    size={24}
                    className="text-brand-900 dark:text-brand-400"
                  />
                  Bank Reconciliation
                </h1>
                <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
                  Select a bank account and statement period to start reconciling
                </p>
              </div>
            </div>
          </div>

          {/* Resume Open Draft Banner */}
          {openDraftForSelectedBank && (
            <div className="card !shadow-none border border-slate-200 dark:border-slate-700">
              <div className="card-body py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Open Draft Reconciliation Available
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Period{" "}
                    <span className="tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                      {openDraftForSelectedBank.statement_from?.slice(0, 10)} →{" "}
                      {openDraftForSelectedBank.statement_to?.slice(0, 10)}
                    </span>{" "}
                    • Bank Account:{" "}
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {bankAccounts.find(
                        (b) =>
                          String(b.id) ===
                          String(openDraftForSelectedBank.bank_account_id),
                      )?.name ||
                        openDraftForSelectedBank.bank_account_name ||
                        "—"}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveReconId(openDraftForSelectedBank.id)}
                  className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
                >
                  <RotateCcw size={14} /> Resume Draft
                </button>
              </div>
            </div>
          )}

          {/* Setup Card */}
          <div className="card !shadow-none border border-slate-200 dark:border-slate-700">
            <div className="card-header flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Statement Details
              </h2>
              {bankAccountId && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  ERP Opening Balance{statementFrom ? ` (as of ${statementFrom})` : ""}:{" "}
                  <strong className="tabular-nums text-slate-900 dark:text-slate-100">
                    {loadingErpOb
                      ? "..."
                      : Number(erpOpeningBalance || 0).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                        })}
                  </strong>
                </span>
              )}
            </div>
            <form onSubmit={handleStartReconciliation} className="card-body space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div className="md:col-span-2">
                  <label className="label">
                    Bank Account <span className="text-rose-500">*</span>
                  </label>
                  <select
                    className="select w-full"
                    value={bankAccountId}
                    onChange={(e) => setBankAccountId(e.target.value)}
                    disabled={loading}
                    required
                  >
                    <option value="">-- Select Bank Account --</option>
                    {bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.account_number})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label">
                    Statement From <span className="text-rose-500">*</span>
                  </label>
                  <AntDateTimeInput
                    type="date"
                    className={`input w-full ${isFromLocked ? "bg-slate-100 dark:bg-slate-800 cursor-not-allowed opacity-80" : ""}`}
                    value={statementFrom}
                    onChange={(e) => {
                      if (isFromLocked) return;
                      userEditedFromRef.current = true;
                      userEditedOpeningRef.current = false;
                      setStatementFrom(e.target.value);
                    }}
                    disabled={isFromLocked}
                    required
                  />
                </div>

                <div>
                  <label className="label">
                    Statement To <span className="text-rose-500">*</span>
                  </label>
                  <AntDateTimeInput
                    type="date"
                    className="input w-full"
                    value={statementTo}
                    onChange={(e) => {
                      userEditedToRef.current = true;
                      setStatementTo(e.target.value);
                    }}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div>
                  <label className="label">Statement Opening Balance</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input w-full tabular-nums"
                    value={openingBalance}
                    onChange={(e) => {
                      userEditedOpeningRef.current = true;
                      setOpeningBalance(e.target.value);
                    }}
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="label">Statement Ending Balance</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input w-full tabular-nums"
                    value={endingBalance}
                    onChange={(e) => setEndingBalance(e.target.value)}
                    placeholder="0.00"
                  />
                </div>

                <div className="md:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    id="btn-start-reconciliation"
                    disabled={creating || loading}
                    className="btn btn-primary inline-flex items-center gap-2"
                  >
                    <Play size={16} />
                    {creating ? "Starting..." : "Start Reconciling"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </>
      )}

      {/* Reconciliation History Modal */}
      <SwalModal
        open={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        width="56rem"
      >
        <div className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden text-left">
          <div className="card-header flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FileText size={16} /> Reconciliation History ({recons.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Open a draft to continue reconciling or view a completed statement
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHistoryModal(false)}
              className="btn btn-secondary btn-sm p-2"
            >
              <XCircle size={16} />
            </button>
          </div>

          <div className="card-body space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
                {[
                  { id: "ALL", label: `All (${recons.length})` },
                  {
                    id: "DRAFT",
                    label: `Draft (${recons.filter((r) => r.status !== "COMPLETED").length})`,
                  },
                  {
                    id: "COMPLETED",
                    label: `Completed (${recons.filter((r) => r.status === "COMPLETED").length})`,
                  },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                      historyFilter === f.id
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 max-w-xs">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  className="input w-full pl-9"
                  placeholder="Search bank, account, period..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                />
              </div>
            </div>

            <div className="max-h-[58vh] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="table table-zebra w-full">
                <thead>
                  <tr>
                    <th>Bank Account</th>
                    <th>Period</th>
                    <th className="text-right">Ending Balance</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="text-center py-8 text-slate-400"
                      >
                        No reconciliations found.
                      </td>
                    </tr>
                  ) : (
                    filteredHistory.map((r) => {
                      const ba = bankAccounts.find(
                        (b) => String(b.id) === String(r.bank_account_id),
                      );
                      const isCompleted = r.status === "COMPLETED";
                      const isConfirming = confirmingId === r.id;
                      return (
                        <tr key={r.id}>
                          <td>
                            <div className="font-semibold text-slate-800 dark:text-slate-100">
                              {ba?.bank_name ||
                                ba?.name ||
                                r.bank_account_name ||
                                "-"}
                            </div>
                            <div className="text-xs font-mono text-slate-400">
                              {ba?.account_number || "-"}
                            </div>
                          </td>
                          <td className="whitespace-nowrap">
                            {r.statement_from?.slice(0, 10)} →{" "}
                            {r.statement_to?.slice(0, 10)}
                          </td>
                          <td className="text-right font-mono font-semibold">
                            {Number(
                              r.statement_ending_balance || 0,
                            ).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                            })}
                          </td>
                          <td>{statusBadge(r.status)}</td>
                          <td className="text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveReconId(r.id);
                                  setShowHistoryModal(false);
                                }}
                                className={`btn btn-sm ${
                                  isCompleted ? "btn-secondary" : "btn-primary"
                                }`}
                              >
                                {isCompleted ? "View" : "Open"}
                              </button>
                              {!isCompleted && (
                                <button
                                  type="button"
                                  disabled={isConfirming}
                                  onClick={() => confirmReconciliation(r)}
                                  className="btn btn-sm btn-secondary inline-flex items-center gap-1"
                                >
                                  <CheckCircle2 size={14} />
                                  {isConfirming ? "..." : "Confirm"}
                                </button>
                              )}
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
        </div>
      </SwalModal>
    </div>
  );
}
