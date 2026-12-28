/**
 * @fileoverview Enhanced BankReconciliationForm component.
 * Preserves existing manual reconciliation while adding automated PDF/OCR statement import,
 * authenticated PDF preview, extraction review/correction, deterministic weighted matching
 * (1-to-1, 1-to-many, many-to-1, partial, inter-bank transfers), bank/book balance validation,
 * exception management, DRAFT Journal Voucher initiation, approval/locking, format profiles,
 * audit trail, and PDF/Excel reconciliation statement exports.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import {
  ArrowLeft,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  FileText,
  FileSpreadsheet,
  Lock,
  Unlock,
  ShieldCheck,
  XCircle,
  Eye,
  Edit3,
  Link2,
  Unlink,
  Plus,
  RefreshCw,
  History,
  Settings2,
  Scale,
  TrendingUp,
  TrendingDown,
  Search,
  ChevronDown,
  ChevronUp,
  Pause,
} from "lucide-react";
import { api } from "api/client";
import { usePermission } from "@/auth/PermissionContext.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";
import SwalModal from "@/components/common/SwalModal.jsx";

const EXCEPTION_CATEGORIES = [
  { value: "BANK_CHARGES", label: "Bank Charges" },
  { value: "TRANSFER_FEES", label: "Transfer Fees" },
  { value: "SMS_CHARGES", label: "SMS / Notification Charges" },
  { value: "INTEREST_RECEIVED", label: "Interest Received" },
  { value: "INTEREST_CHARGED", label: "Interest Charged" },
  { value: "DIRECT_DEBIT", label: "Direct Debit" },
  { value: "DIRECT_CREDIT", label: "Direct Credit" },
  { value: "WITHHOLDING_TAX", label: "Withholding Tax" },
  { value: "FX_GAIN_LOSS", label: "Realized FX Gain / Loss" },
  { value: "OUTSTANDING_CHEQUE", label: "Outstanding Cheque" },
  { value: "UNPRESENTED_PAYMENT", label: "Unpresented Payment" },
  { value: "DEPOSIT_IN_TRANSIT", label: "Deposit in Transit" },
  { value: "PENDING_TRANSFER", label: "Pending Inter-Bank Transfer" },
  { value: "REVERSAL", label: "Reversal" },
  { value: "DUPLICATE_TRANSACTION", label: "Duplicate Transaction" },
  { value: "UNKNOWN_TRANSACTION", label: "Unknown Transaction" },
  { value: "OTHER", label: "Other" },
];

const fmt = (n) =>
  Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function BankReconciliationForm({
  reconId = null,
  embedded = false,
  historyCount = 0,
  onOpenHistory = null,
  onNewReconciliation = null,
} = {}) {
  const { hasExceptional } = usePermission();
  const { id: routeId } = useParams();
  const id = reconId ?? routeId;
  const location = useLocation();
  const isViewMode = !embedded && new URLSearchParams(location.search).get("mode") === "view";

  const [activeTab, setActiveTab] = useState("matching");
  const [loading, setLoading] = useState(true);
  const [header, setHeader] = useState(null);
  const [hdrDraft, setHdrDraft] = useState({});
  const [summary, setSummary] = useState(null);
  const [dashboard, setDashboard] = useState(null);

  // Manual clearing state (existing functionality preserved)
  const [transactions, setTransactions] = useState([]);
  const [fetchingTransactions, setFetchingTransactions] = useState(false);
  const [statusFilter, setStatusFilter] = useState("APPROVED");

  // Enhanced state
  const [uploads, setUploads] = useState([]);
  const [formats, setFormats] = useState([]);
  const [stmtTxns, setStmtTxns] = useState([]);
  const [erpTxns, setErpTxns] = useState([]);
  const [exceptions, setExceptions] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [glAccounts, setGlAccounts] = useState([]);

  // Filters for statement transactions
  const [txnStatusFilter, setTxnStatusFilter] = useState("ALL");
  const [txnDirFilter, setTxnDirFilter] = useState("ALL");
  const [txnConfFilter, setTxnConfFilter] = useState("ALL");
  const [txnSearch, setTxnSearch] = useState("");
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [showPeriodEditor, setShowPeriodEditor] = useState(false);

  // Temporary Match Debug modal state
  const [showDebugModal, setShowDebugModal] = useState(false);
  const [debugLoading, setDebugLoading] = useState(false);
  const [debugData, setDebugData] = useState(null);
  const [debugFilter, setDebugFilter] = useState("UNMATCHED");
  const [debugPairStmtId, setDebugPairStmtId] = useState("");
  const [debugPairErpId, setDebugPairErpId] = useState("");

  async function openMatchDebugModal() {
    setShowDebugModal(true);
    try {
      setDebugLoading(true);
      const res = await api.get(`/finance/bank-reconciliations/${id}/debug-matching`, {
        __skipWarmCache: true,
        params: { _t: Date.now() },
      });
      setDebugData(res.data || null);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to load match debug diagnostics");
    } finally {
      setDebugLoading(false);
    }
  }
  const [showBalanceDetails, setShowBalanceDetails] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [autoReconcileOnUpload, setAutoReconcileOnUpload] = useState(true);
  const [showAdvancedImport, setShowAdvancedImport] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [showMatchSummaryModal, setShowMatchSummaryModal] = useState(false);
  const [hasMatchedInSession, setHasMatchedInSession] = useState(false);
  const [acceptingAll, setAcceptingAll] = useState(false);

  // Upload state
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadFormatId, setUploadFormatId] = useState("");
  const [uploadPassword, setUploadPassword] = useState("");
  const [uploading, setUploading] = useState(false);
  const [autoMatching, setAutoMatching] = useState(false);
  const [togglingAllCleared, setTogglingAllCleared] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState("");
  const [pdfPreviewUploadId, setPdfPreviewUploadId] = useState(null);

  // Modals
  const [editTxnModal, setEditTxnModal] = useState(null);
  const [manualMatchModal, setManualMatchModal] = useState(null);
  const [manualMatchVoucherId, setManualMatchVoucherId] = useState("");
  const [manualMatchAmount, setManualMatchAmount] = useState("");
  const [manualMatchNotes, setManualMatchNotes] = useState("");
  const [jvModal, setJvModal] = useState(null);
  const [jvType, setJvType] = useState("BANK_CHARGES");
  const [jvContraAccountId, setJvContraAccountId] = useState("");
  const [jvNarration, setJvNarration] = useState("");
  const [jvCustomAmount, setJvCustomAmount] = useState("");
  const [jvCustomDirection, setJvCustomDirection] = useState("BANK_DEBIT");
  const [newFormat, setNewFormat] = useState({
    bank_name: "",
    format_code: "",
    date_format: "DD/MM/YYYY",
    amount_mode: "SEPARATE_DEBIT_CREDIT",
    currency_default: "GHS",
  });

  const isLocked =
    Number(header?.is_locked || dashboard?.header?.is_locked || 0) === 1 ||
    header?.status === "COMPLETED" ||
    isViewMode;

  const currencyCode = dashboard?.balances?.currencyCode || header?.currency_code || "GHS";

  async function loadAll() {
    try {
      setLoading(true);
      const [hRes, sRes, dRes, uRes, fRes, stRes, erpRes, exRes, adjRes, audRes, accRes] =
        await Promise.all([
          api.get(`/finance/bank-reconciliations/${id}`),
          api.get(`/finance/bank-reconciliations/${id}/summary`),
          api.get(`/finance/bank-reconciliations/${id}/dashboard`).catch(() => null),
          api.get(`/finance/bank-reconciliations/${id}/statements`).catch(() => ({ data: { items: [] } })),
          api.get(`/finance/bank-statement-formats`).catch(() => ({ data: { items: [] } })),
          api.get(`/finance/bank-reconciliations/${id}/statement-transactions`).catch(() => ({ data: { items: [] } })),
          api.get(`/finance/bank-reconciliations/${id}/erp-transactions`).catch(() => ({ data: { items: [] } })),
          api.get(`/finance/bank-reconciliations/${id}/exceptions`).catch(() => ({ data: { items: [] } })),
          api.get(`/finance/bank-reconciliations/${id}/adjustments`).catch(() => ({ data: { items: [] } })),
          api.get(`/finance/bank-reconciliations/${id}/audit-log`).catch(() => ({ data: { items: [] } })),
          api.get(`/finance/accounts`).catch(() => ({ data: { items: [] } })),
        ]);

      setHeader(dRes?.data?.header || hRes.data?.header || null);
      setHdrDraft({});
      setSummary(sRes.data || null);
      setDashboard(dRes?.data || null);
      setUploads(uRes?.data?.items || []);
      setFormats(fRes?.data?.items || []);
      setStmtTxns(stRes?.data?.items || []);
      setErpTxns(erpRes?.data?.items || []);
      setExceptions(exRes?.data?.items || []);
      setAdjustments(adjRes?.data?.items || []);
      setAuditLogs(audRes?.data?.items || []);
      setGlAccounts(accRes?.data?.items || []);

      fetchTransactions();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to load reconciliation");
    } finally {
      setLoading(false);
    }
  }

  async function fetchTransactions() {
    try {
      setFetchingTransactions(true);
      const res = await api.get(`/finance/bank-reconciliations/${id}/transactions`, {
        params: { status: statusFilter },
      });
      setTransactions(res.data?.items || []);
    } catch (e) {
      console.error("Failed to fetch manual transactions", e);
    } finally {
      setFetchingTransactions(false);
    }
  }

  useEffect(() => {
    loadAll();
    return () => {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    };
  }, [id]);

  useEffect(() => {
    fetchTransactions();
  }, [statusFilter]);

  // Live poll OCR/extraction progress every 2.5s while any upload is actively processing
  useEffect(() => {
    const isProcessing = uploads.some((u) => u.processing_status === "PROCESSING");
    if (!isProcessing) return;
    const timer = setInterval(async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const uRes = await api.get(`/finance/bank-reconciliations/${id}/statements`);
        const nextUploads = uRes.data?.items || [];
        setUploads(nextUploads);
        if (!nextUploads.some((u) => u.processing_status === "PROCESSING")) {
          loadAll();
        }
      } catch {}
    }, 2500);
    return () => clearInterval(timer);
  }, [uploads, id]);

  async function saveHeader() {
    try {
      await api.put(`/finance/bank-reconciliations/${id}`, {
        statementFrom: hdrDraft.statement_from || undefined,
        statementTo: hdrDraft.statement_to || undefined,
        statementOpeningBalance:
          hdrDraft.statement_opening_balance === "" ||
          hdrDraft.statement_opening_balance === null ||
          hdrDraft.statement_opening_balance === undefined
            ? undefined
            : Number(hdrDraft.statement_opening_balance),
        statementEndingBalance:
          hdrDraft.statement_ending_balance === "" ||
          hdrDraft.statement_ending_balance === null ||
          hdrDraft.statement_ending_balance === undefined
            ? undefined
            : Number(hdrDraft.statement_ending_balance),
        status: hdrDraft.status || undefined,
      });
      toast.success("Reconciliation header updated");
      await loadAll();
      return true;
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to update header");
      return false;
    }
  }

  // Existing manual clearing preserved 100%
  async function toggleCleared(tx) {
    if (isLocked) return;
    if (!tx.voucher_id) {
      toast.error("Voucher ID missing for this transaction");
      return;
    }
    const amount = Number(tx.debit) || -Number(tx.credit);
    if (isNaN(amount) || amount === 0) {
      toast.error("Cannot clear transaction with zero amount");
      return;
    }
    const wasCleared = !!tx.cleared;
    const targetVoucherId = Number(tx.voucher_id);

    // Optimistic UI update: checkbox and Section A respond immediately on first click
    setTransactions((prev) =>
      (prev || []).map((row) =>
        Number(row.voucher_id) === targetVoucherId
          ? { ...row, cleared: wasCleared ? 0 : 1 }
          : row,
      ),
    );

    try {
      if (wasCleared) {
        const res = await api.get(`/finance/bank-reconciliations/${id}`);
        const lines = res.data?.lines || [];
        const matchingLines = lines.filter(
          (l) => Number(l.voucher_id) === targetVoucherId,
        );
        await Promise.all(
          matchingLines.map((line) =>
            api.delete(`/finance/bank-reconciliation-lines/${line.id}`),
          ),
        );
      } else {
        await api.post(`/finance/bank-reconciliations/${id}/lines`, {
          voucherId: targetVoucherId,
          statementDate: tx.voucher_date?.slice(0, 10),
          description: tx.narration,
          amount,
          cleared: 1,
        });
      }
      const [sRes, dRes] = await Promise.all([
        api.get(`/finance/bank-reconciliations/${id}/summary`).catch(() => null),
        api.get(`/finance/bank-reconciliations/${id}/dashboard`).catch(() => null),
      ]);
      if (sRes?.data) setSummary(sRes.data);
      if (dRes?.data) setDashboard(dRes.data);
    } catch (e) {
      // Revert optimistic update on failure
      setTransactions((prev) =>
        (prev || []).map((row) =>
          Number(row.voucher_id) === targetVoucherId
            ? { ...row, cleared: wasCleared ? 1 : 0 }
            : row,
        ),
      );
      toast.error(e?.response?.data?.message || "Failed to update cleared status");
    }
  }

  async function toggleAllCleared() {
    if (isLocked || togglingAllCleared || !filteredLedgerTxns.length) return;
    const allCleared = filteredLedgerTxns.every((tx) => !!tx.cleared);
    const visibleVoucherIds = new Set(
      filteredLedgerTxns.map((tx) => Number(tx.voucher_id || 0)).filter(Boolean),
    );
    const previousTransactions = transactions;

    // Optimistic UI update for all visible rows immediately
    setTransactions((prev) =>
      (prev || []).map((row) =>
        visibleVoucherIds.has(Number(row.voucher_id || 0))
          ? { ...row, cleared: allCleared ? 0 : 1 }
          : row,
      ),
    );

    try {
      setTogglingAllCleared(true);
      if (allCleared) {
        const res = await api.get(`/finance/bank-reconciliations/${id}`);
        const lines = res.data?.lines || [];
        const toDelete = lines.filter((l) => visibleVoucherIds.has(Number(l.voucher_id || 0)));
        await Promise.all(
          toDelete.map((l) => api.delete(`/finance/bank-reconciliation-lines/${l.id}`)),
        );
      } else {
        const toClear = filteredLedgerTxns.filter((tx) => {
          if (tx.cleared || !tx.voucher_id) return false;
          const amt = Number(tx.debit) || -Number(tx.credit);
          return !isNaN(amt) && amt !== 0;
        });
        await Promise.all(
          toClear.map((tx) =>
            api.post(`/finance/bank-reconciliations/${id}/lines`, {
              voucherId: Number(tx.voucher_id),
              statementDate: tx.voucher_date?.slice(0, 10),
              description: tx.narration,
              amount: Number(tx.debit) || -Number(tx.credit),
              cleared: 1,
            }),
          ),
        );
      }
      const [sRes, dRes] = await Promise.all([
        api.get(`/finance/bank-reconciliations/${id}/summary`).catch(() => null),
        api.get(`/finance/bank-reconciliations/${id}/dashboard`).catch(() => null),
      ]);
      if (sRes?.data) setSummary(sRes.data);
      if (dRes?.data) setDashboard(dRes.data);
    } catch (e) {
      setTransactions(previousTransactions);
      toast.error(e?.response?.data?.message || "Failed to update cleared transactions");
    } finally {
      setTogglingAllCleared(false);
    }
  }

  async function handlePauseReconciliation() {
    if (isLocked || pausing) return;
    try {
      setPausing(true);
      await api
        .put(`/finance/bank-reconciliations/${id}`, {
          statementFrom: periodFrom || undefined,
          statementTo: periodTo || undefined,
          statementOpeningBalance:
            hdrDraft.statement_opening_balance !== undefined &&
            hdrDraft.statement_opening_balance !== ""
              ? Number(hdrDraft.statement_opening_balance)
              : undefined,
          statementEndingBalance:
            hdrDraft.statement_ending_balance !== undefined &&
            hdrDraft.statement_ending_balance !== ""
              ? Number(hdrDraft.statement_ending_balance)
              : undefined,
          status: "DRAFT",
        })
        .catch(() => {});
      toast.success("Reconciliation saved. You can resume it anytime from Open Draft or History.");
      if (embedded && onNewReconciliation) {
        onNewReconciliation();
      } else {
        window.history.back();
      }
    } finally {
      setPausing(false);
    }
  }

  // Statement PDF Upload with duplicate / controlled version replacement
  async function handleUploadStatement(
    replaceExisting = false,
    replacementReason = "",
    passwordOverride = null,
  ) {
    if (!uploadFile) {
      toast.warning("Please select a PDF bank statement file");
      return;
    }
    const effectivePassword =
      passwordOverride !== null ? String(passwordOverride) : String(uploadPassword || "");
    try {
      setUploading(true);
      const fd = new FormData();
      fd.append("file", uploadFile);
      if (uploadFormatId) fd.append("formatProfileId", uploadFormatId);
      if (effectivePassword) fd.append("password", effectivePassword);
      if (replaceExisting) {
        fd.append("replaceExisting", "true");
        fd.append("replacementReason", replacementReason || "Corrected bank statement uploaded");
      }

      const res = await api.post(`/finance/bank-reconciliations/${id}/statements/upload`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const d = res.data || {};
      toast.success(
        `Extracted ${d.totalTransactions || 0} transaction(s) (${d.extractionMethod}, ${d.pageCount} page${d.pageCount === 1 ? "" : "s"})`,
      );
      setUploadFile(null);
      setUploadPassword("");

      if (autoReconcileOnUpload && Number(d.totalTransactions || 0) > 0) {
        try {
          setAutoMatching(true);
          const matchRes = await api.post(`/finance/bank-reconciliations/${id}/auto-match`);
          const r = matchRes.data || {};
          toast.success(
            `Auto-reconcile complete: ${r.autoConfirmed || 0} matched, ${r.suggested || 0} suggested`,
          );
          await loadAll();
          setHasMatchedInSession(true);
          setShowImportModal(false);
          setActiveTab("matching");
          setShowMatchSummaryModal(true);
        } catch (matchErr) {
          await loadAll();
          setShowImportModal(false);
          setActiveTab("matching");
          toast.warning(matchErr?.response?.data?.message || "Statement imported, but auto-matching could not run yet.");
        } finally {
          setAutoMatching(false);
        }
      } else {
        await loadAll();
        setShowImportModal(false);
        setActiveTab("matching");
      }
    } catch (err) {
      const status = err?.response?.status;
      const code = err?.response?.data?.code;
      const errMsg = String(err?.response?.data?.message || "");
      const isPdfPasswordError =
        code === "PDF_PASSWORD_REQUIRED" ||
        code === "PDF_INCORRECT_PASSWORD" ||
        /password-protected|incorrect pdf password|provide the pdf password/i.test(errMsg);

      if (isPdfPasswordError) {
        const resSwal = await Swal.fire({
          title:
            code === "PDF_INCORRECT_PASSWORD"
              ? "Incorrect PDF Password"
              : "PDF Password Required",
          text:
            errMsg ||
            "This bank statement PDF is password-protected. Enter the password to unlock and process it.",
          input: "password",
          inputLabel: "PDF Password",
          inputPlaceholder: "Enter PDF password",
          inputAttributes: {
            autocapitalize: "off",
            autocorrect: "off",
            autocomplete: "off",
          },
          showCancelButton: true,
          confirmButtonText: "Unlock & Upload",
          confirmButtonColor: "#0E3646",
          inputValidator: (val) => {
            if (!val) return "Please enter the PDF password";
            return null;
          },
        });
        if (resSwal.isConfirmed && resSwal.value) {
          setUploadPassword(resSwal.value);
          await handleUploadStatement(replaceExisting, replacementReason, resSwal.value);
        } else {
          setShowImportModal(true);
        }
      } else if (status === 409 && (code === "DUPLICATE_STATEMENT" || code === "STATEMENT_EXISTS")) {
        const resSwal = await Swal.fire({
          title: code === "DUPLICATE_STATEMENT" ? "Duplicate Statement Detected" : "Replace Existing Statement?",
          text: err?.response?.data?.message,
          input: "text",
          inputLabel: "Reason for replacement / corrected version",
          inputPlaceholder: "e.g. Bank issued corrected statement",
          showCancelButton: true,
          confirmButtonText: "Upload New Version",
          confirmButtonColor: "#0E3646",
        });
        if (resSwal.isConfirmed) {
          await handleUploadStatement(
            true,
            resSwal.value || "Corrected statement version",
            effectivePassword,
          );
        } else {
          setShowImportModal(true);
        }
      } else {
        toast.error(errMsg || "Failed to process bank statement PDF");
      }
    } finally {
      setUploading(false);
    }
  }

  async function handlePreviewPdf(uploadId) {
    try {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
      const res = await api.get(`/finance/bank-reconciliations/${id}/statements/${uploadId}/pdf`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      setPdfPreviewUrl(url);
      setPdfPreviewUploadId(uploadId);
    } catch (e) {
      toast.error("Failed to load statement PDF preview");
    }
  }

  async function handleRunAutoMatch() {
    try {
      setAutoMatching(true);
      const res = await api.post(`/finance/bank-reconciliations/${id}/auto-match`);
      const r = res.data || {};
      toast.success(
        `Matching complete: ${r.autoConfirmed || 0} auto-matched, ${r.suggested || 0} suggested, ${r.multiSuggested || 0} group matches`,
      );
      await loadAll();
      setHasMatchedInSession(true);
      setShowMatchSummaryModal(true);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Auto-matching failed");
    } finally {
      setAutoMatching(false);
    }
  }

  async function handleAcceptSuggestion(allocId) {
    try {
      await api.post(`/finance/bank-reconciliations/${id}/allocations/${allocId}/accept`);
      toast.success("Suggested match confirmed");
      await loadAll();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to confirm match");
    }
  }

  async function handleAcceptAllSuggested() {
    const allocIds = [];
    for (const t of stmtTxns || []) {
      for (const a of t.suggested_allocations || []) {
        if (a?.id) allocIds.push(a.id);
      }
    }
    if (!allocIds.length) return;
    try {
      setAcceptingAll(true);
      let ok = 0;
      for (const allocId of allocIds) {
        try {
          await api.post(`/finance/bank-reconciliations/${id}/allocations/${allocId}/accept`);
          ok++;
        } catch {}
      }
      toast.success(`Accepted ${ok} suggested match${ok === 1 ? "" : "es"}`);
      await loadAll();
    } finally {
      setAcceptingAll(false);
    }
  }

  async function handleRemoveAllocation(allocId) {
    const resSwal = await Swal.fire({
      title: "Remove Match Allocation?",
      input: "text",
      inputLabel: "Reason for removal (audited)",
      inputPlaceholder: "e.g. Matched to wrong voucher",
      showCancelButton: true,
      confirmButtonText: "Remove Match",
      confirmButtonColor: "#dc2626",
    });
    if (!resSwal.isConfirmed) return;
    try {
      await api.delete(`/finance/bank-reconciliations/${id}/allocations/${allocId}`, {
        data: { reason: resSwal.value || "Removed by accountant" },
      });
      toast.success("Match allocation removed");
      await loadAll();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to remove allocation");
    }
  }

  async function handleVerifyTxn(txnId) {
    try {
      await api.post(`/finance/bank-reconciliations/${id}/statement-transactions/${txnId}/verify`);
      toast.success("Transaction verified");
      await loadAll();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Verification failed");
    }
  }

  async function handleSaveTxnCorrection(e) {
    e.preventDefault();
    if (!editTxnModal) return;
    try {
      await api.put(
        `/finance/bank-reconciliations/${id}/statement-transactions/${editTxnModal.id}`,
        editTxnModal,
      );
      toast.success("Extraction correction saved & audited");
      setEditTxnModal(null);
      await loadAll();
    } catch (e2) {
      toast.error(e2?.response?.data?.message || "Failed to save correction");
    }
  }

  async function handleSubmitManualMatch(e) {
    e.preventDefault();
    if (!manualMatchModal || !manualMatchVoucherId || !manualMatchAmount) return;
    const chosenErp = erpTxns.find((x) => String(x.voucher_line_id) === String(manualMatchVoucherId));
    try {
      await api.post(`/finance/bank-reconciliations/${id}/allocations`, {
        statementTxnId: manualMatchModal.id,
        voucherId: chosenErp ? chosenErp.voucher_id : Number(manualMatchVoucherId),
        voucherLineId: chosenErp ? chosenErp.voucher_line_id : null,
        allocatedAmount: Number(manualMatchAmount),
        notes: manualMatchNotes,
      });
      toast.success("Allocation saved");
      setManualMatchModal(null);
      setManualMatchVoucherId("");
      setManualMatchAmount("");
      setManualMatchNotes("");
      await loadAll();
    } catch (e2) {
      toast.error(e2?.response?.data?.message || "Failed to create allocation");
    }
  }

  async function handleInitiateJv(e) {
    e.preventDefault();
    if (!jvModal || !jvContraAccountId) return;
    try {
      const res = await api.post(`/finance/bank-reconciliations/${id}/adjustments/initiate-jv`, {
        statementTxnId: jvModal.id,
        adjustmentType: jvType,
        contraAccountId: Number(jvContraAccountId),
        narration: jvNarration,
        ...(jvType === "FX_GAIN_LOSS" && Number(jvCustomAmount) > 0
          ? { customAmount: Number(jvCustomAmount), customDirection: jvCustomDirection }
          : {}),
      });
      toast.success(
        `Draft Journal Voucher ${res.data?.journalVoucherNo} initiated (pending approval — not auto-posted)`,
      );
      setJvModal(null);
      setJvContraAccountId("");
      setJvNarration("");
      setJvCustomAmount("");
      setJvCustomDirection("BANK_DEBIT");
      await loadAll();
    } catch (e2) {
      toast.error(e2?.response?.data?.message || "Failed to initiate Journal Voucher");
    }
  }

  async function handleFlagException(st) {
    const resSwal = await Swal.fire({
      title: "Flag Reconciliation Exception",
      input: "textarea",
      inputLabel: `Investigation notes for ${st.description || "transaction"} (${currencyCode} ${fmt(st.amount)})`,
      inputPlaceholder: "Describe discrepancy or investigation action...",
      showCancelButton: true,
      confirmButtonText: "Create Exception",
      confirmButtonColor: "#0E3646",
    });
    if (!resSwal.isConfirmed) return;
    try {
      await api.post(`/finance/bank-reconciliations/${id}/exceptions`, {
        statementTxnId: st.id,
        category: st.classification_category || st.classification_suggested || "UNKNOWN_TRANSACTION",
        amount: st.amount,
        txnDate: st.txn_date ? String(st.txn_date).slice(0, 10) : null,
        investigationNotes: resSwal.value || "Flagged for investigation",
      });
      toast.success("Exception logged");
      await loadAll();
    } catch (e2) {
      toast.error(e2?.response?.data?.message || "Failed to create exception");
    }
  }

  async function handleResolveException(ex, status) {
    const resSwal = await Swal.fire({
      title: status === "RESOLVED" ? "Resolve Exception" : "Update Exception",
      input: "textarea",
      inputLabel: "Resolution / Investigation Notes",
      inputValue: ex.resolution || "",
      showCancelButton: true,
      confirmButtonText: status === "RESOLVED" ? "Mark Resolved" : "Save",
      confirmButtonColor: "#0E3646",
    });
    if (!resSwal.isConfirmed) return;
    try {
      await api.put(`/finance/bank-reconciliations/${id}/exceptions/${ex.id}`, {
        status,
        resolution: resSwal.value || "",
      });
      toast.success("Exception updated");
      await loadAll();
    } catch (e2) {
      toast.error(e2?.response?.data?.message || "Failed to update exception");
    }
  }

  async function handleWorkflowAction(action) {
    if (action === "submit") {
      const isBalanced = dashboard?.balances?.isReconciled && dashboard?.balances?.statementBalanceValid;
      const resSwal = await Swal.fire({
        title: "Submit Reconciliation for Approval",
        text: isBalanced
          ? "Balances are reconciled. Submit this reconciliation for manager approval?"
          : `Difference of ${currencyCode} ${fmt(dashboard?.balances?.finalReconciliationDifference || 0)} remains. Provide an authorised exception reason to submit.`,
        input: isBalanced ? undefined : "text",
        inputPlaceholder: "Mandatory exception justification...",
        showCancelButton: true,
        confirmButtonText: "Submit",
        confirmButtonColor: "#0E3646",
      });
      if (!resSwal.isConfirmed) return;
      try {
        await api.post(`/finance/bank-reconciliations/${id}/submit`, {
          overrideReason: resSwal.value || "",
        });
        toast.success("Reconciliation submitted for approval");
        await loadAll();
      } catch (e) {
        toast.error(e?.response?.data?.message || "Submission blocked");
      }
    } else if (action === "approve") {
      const resSwal = await Swal.fire({
        title: "Approve & Lock Reconciliation Period",
        text: "Once approved, this reconciliation period will be locked against edits.",
        input: "text",
        inputLabel: "Approval Notes (optional)",
        showCancelButton: true,
        confirmButtonText: "Approve & Lock",
        confirmButtonColor: "#059669",
      });
      if (!resSwal.isConfirmed) return;
      try {
        await api.post(`/finance/bank-reconciliations/${id}/approve`, { notes: resSwal.value || "" });
        toast.success("Reconciliation approved and period locked");
        await loadAll();
      } catch (e) {
        toast.error(e?.response?.data?.message || "Approval failed");
      }
    } else if (action === "reject") {
      const resSwal = await Swal.fire({
        title: "Reject Reconciliation",
        input: "text",
        inputLabel: "Rejection Reason *",
        showCancelButton: true,
        confirmButtonText: "Reject",
        confirmButtonColor: "#dc2626",
      });
      if (!resSwal.isConfirmed || !resSwal.value) return;
      try {
        await api.post(`/finance/bank-reconciliations/${id}/reject`, { reason: resSwal.value });
        toast.success("Reconciliation rejected");
        await loadAll();
      } catch (e) {
        toast.error(e?.response?.data?.message || "Rejection failed");
      }
    } else if (action === "reopen") {
      const resSwal = await Swal.fire({
        title: "Reopen Approved Reconciliation",
        input: "text",
        inputLabel: "Mandatory Reason for Reopening (audited)",
        showCancelButton: true,
        confirmButtonText: "Reopen Period",
        confirmButtonColor: "#d97706",
      });
      if (!resSwal.isConfirmed || !resSwal.value) return;
      try {
        await api.post(`/finance/bank-reconciliations/${id}/reopen`, { reason: resSwal.value });
        toast.success("Reconciliation reopened for controlled revision");
        await loadAll();
      } catch (e) {
        toast.error(e?.response?.data?.message || "Reopen failed");
      }
    }
  }

  async function handleCreateFormat(e) {
    e.preventDefault();
    if (!newFormat.bank_name || !newFormat.format_code) {
      toast.warning("Bank Name and Format Code are required");
      return;
    }
    try {
      await api.post("/finance/bank-statement-formats", newFormat);
      toast.success("Bank statement format profile saved");
      setNewFormat({
        bank_name: "",
        format_code: "",
        date_format: "DD/MM/YYYY",
        amount_mode: "SEPARATE_DEBIT_CREDIT",
        currency_default: "GHS",
      });
      await loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save format profile");
    }
  }

  function exportReconciliationExcel() {
    const b = dashboard?.balances || {};
    const m = dashboard?.metrics || {};
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      { Section: "Bank Reconciliation Statement", Value: `${header?.bank_account_name || ""} (${dashboard?.header?.masked_account_number || ""})` },
      { Section: "Statement Period", Value: `${header?.statement_from?.slice(0, 10) || ""} to ${header?.statement_to?.slice(0, 10) || ""}` },
      { Section: "Currency", Value: currencyCode },
      { Section: "Statement Opening Balance", Value: b.statementOpeningBalance ?? 0 },
      { Section: "Statement Closing Balance", Value: b.statementClosingBalance ?? 0 },
      { Section: "Add: Deposits in Transit", Value: b.depositsInTransit ?? 0 },
      { Section: "Less: Outstanding Cheques & Payments", Value: b.outstandingPayments ?? 0 },
      { Section: "Adjusted Bank Balance", Value: b.adjustedBankBalance ?? 0 },
      { Section: "ERP Bank Ledger Closing Balance", Value: b.erpLedgerClosingBalance ?? 0 },
      { Section: "Add: Unrecorded Bank Credits", Value: b.unrecordedBankCredits ?? 0 },
      { Section: "Less: Unrecorded Bank Debits / Charges", Value: b.unrecordedBankDebits ?? 0 },
      { Section: "Adjusted Book Balance", Value: b.adjustedBookBalance ?? 0 },
      { Section: "Final Reconciliation Difference", Value: b.finalReconciliationDifference ?? 0 },
      { Section: "Matching Coverage (Count %)", Value: `${m.countMatchingPct ?? 0}%` },
      { Section: "Matching Coverage (Value %)", Value: `${m.valueMatchingPct ?? 0}%` },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), "Reconciliation Statement");
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        stmtTxns.map((t) => ({
          Date: t.txn_date?.slice(0, 10),
          Description: t.description,
          Reference: t.reference_no || "",
          Cheque: t.cheque_no || "",
          Debit: t.debit_amount,
          Credit: t.credit_amount,
          Balance: t.running_balance ?? "",
          Page: t.source_page,
          Method: t.extraction_method,
          Confidence: t.confidence_score,
          Status: t.matching_status,
          Allocated: t.allocated_amount,
          Remaining: t.remaining_amount,
          Category: t.classification_category || t.classification_suggested || "",
        })),
      ),
      "Statement Transactions",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        erpTxns
          .filter((e) => e.remaining_amount > 0)
          .map((e) => ({
            Date: e.voucher_date?.slice(0, 10),
            VoucherNo: e.voucher_no,
            Type: e.voucher_type_code,
            Description: e.description,
            Debit: e.erp_debit,
            Credit: e.erp_credit,
            Outstanding: e.remaining_amount,
            CarryForward: e.is_carry_forward ? "Yes" : "No",
          })),
      ),
      "Unmatched ERP",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        exceptions.map((ex) => ({
          Ref: ex.exception_ref,
          Category: ex.category,
          Amount: ex.amount,
          Status: ex.status,
          Notes: ex.investigation_notes || "",
          Resolution: ex.resolution || "",
        })),
      ),
      "Exceptions",
    );
    XLSX.writeFile(wb, `Bank-Reconciliation-${id}-${header?.statement_to?.slice(0, 10) || "report"}.xlsx`);
  }

  function exportReconciliationPdf() {
    const b = dashboard?.balances || {};
    const m = dashboard?.metrics || {};
    const doc = new jsPDF("p", "mm", "a4");
    let y = 16;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("BANK RECONCILIATION STATEMENT", 14, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(
      `Bank Account: ${header?.bank_account_name || ""} (${dashboard?.header?.masked_account_number || ""}) | Currency: ${currencyCode}`,
      14,
      y,
    );
    y += 5;
    doc.text(
      `Period: ${header?.statement_from?.slice(0, 10) || ""} to ${header?.statement_to?.slice(0, 10) || ""} | Status: ${header?.workflow_status || header?.status || ""}`,
      14,
      y,
    );
    y += 9;

    const lines = [
      ["BANK-SIDE RECONCILIATION", ""],
      ["Bank Statement Closing Balance", `${currencyCode} ${fmt(b.statementClosingBalance)}`],
      ["Add: Deposits in Transit (Unmatched ERP Debits)", `${currencyCode} ${fmt(b.depositsInTransit)}`],
      ["Less: Outstanding Cheques & Payments (Unmatched ERP Credits)", `(${currencyCode} ${fmt(b.outstandingPayments)})`],
      ["Adjusted Bank Balance", `${currencyCode} ${fmt(b.adjustedBankBalance)}`],
      ["", ""],
      ["BOOK-SIDE RECONCILIATION", ""],
      ["ERP Bank Ledger Closing Balance", `${currencyCode} ${fmt(b.erpLedgerClosingBalance)}`],
      ["Add: Unrecorded Bank Credits / Interest", `${currencyCode} ${fmt(b.unrecordedBankCredits)}`],
      ["Less: Unrecorded Bank Charges / Debits", `(${currencyCode} ${fmt(b.unrecordedBankDebits)})`],
      ["Adjusted Book Balance", `${currencyCode} ${fmt(b.adjustedBookBalance)}`],
      ["", ""],
      ["FINAL RECONCILIATION DIFFERENCE", `${currencyCode} ${fmt(b.finalReconciliationDifference)}`],
      ["Value Matching Coverage", `${m.valueMatchingPct || 0}% (${currencyCode} ${fmt(m.valueMatched)} of ${fmt(m.totalBankValue)})`],
      ["Prepared By / Approved By", `${dashboard?.header?.prepared_by_name || "-"} / ${dashboard?.header?.approved_by_name || "Pending"}`],
    ];

    for (const [label, val] of lines) {
      if (!label && !val) {
        y += 3;
        continue;
      }
      const isBold =
        label === label.toUpperCase() ||
        label.startsWith("Adjusted ") ||
        label.startsWith("FINAL ");
      doc.setFont("helvetica", isBold ? "bold" : "normal");
      doc.text(label, 14, y);
      if (val) doc.text(val, 196, y, { align: "right" });
      y += 6;
    }

    doc.save(`Bank-Reconciliation-Statement-${id}.pdf`);
  }

  const filteredStmtTxns = useMemo(() => {
    return (stmtTxns || []).filter((t) => {
      if (txnStatusFilter !== "ALL") {
        if (txnStatusFilter === "TO_REVIEW") {
          if (t.matching_status === "MATCHED" || t.matching_status === "ADJUSTED") {
            return false;
          }
        } else if (txnStatusFilter === "MATCHED") {
          if (t.matching_status !== "MATCHED" && t.matching_status !== "ADJUSTED") {
            return false;
          }
        } else if (txnStatusFilter === "PENDING_REVIEW") {
          if (
            t.extraction_status !== "NEEDS_REVIEW" &&
            t.validation_status === "VALID" &&
            t.matching_status !== "SUGGESTED"
          ) {
            return false;
          }
        } else if (t.matching_status !== txnStatusFilter) {
          return false;
        }
      }
      if (txnDirFilter === "DEBIT" && !(Number(t.debit_amount) > 0)) return false;
      if (txnDirFilter === "CREDIT" && !(Number(t.credit_amount) > 0)) return false;
      if (txnConfFilter !== "ALL") {
        const all = [...(t.active_allocations || []), ...(t.suggested_allocations || [])];
        if (!all.some((a) => a.confidence_level === txnConfFilter)) return false;
      }
      if (txnSearch.trim()) {
        const q = txnSearch.trim().toLowerCase();
        const hay = `${t.description || ""} ${t.reference_no || ""} ${t.cheque_no || ""} ${t.txn_date || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [stmtTxns, txnStatusFilter, txnDirFilter, txnConfFilter, txnSearch]);

  const filteredLedgerTxns = useMemo(() => {
    if (!ledgerSearch.trim()) return transactions || [];
    const q = ledgerSearch.trim().toLowerCase();
    return (transactions || []).filter((tx) => {
      const hay = `${tx.voucher_no || ""} ${tx.narration || ""} ${tx.checkNumber || ""} ${tx.account_name || ""} ${tx.voucher_date || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [transactions, ledgerSearch]);

  const suggestedCount = useMemo(
    () => (stmtTxns || []).reduce((acc, t) => acc + (t.suggested_allocations?.length || 0), 0),
    [stmtTxns],
  );
  const toReviewCount = useMemo(
    () => (stmtTxns || []).filter((t) => t.matching_status !== "MATCHED" && t.matching_status !== "ADJUSTED").length,
    [stmtTxns],
  );
  const matchedStmtCount = useMemo(
    () => (stmtTxns || []).filter((t) => t.matching_status === "MATCHED" || t.matching_status === "ADJUSTED").length,
    [stmtTxns],
  );
  const clearedLedgerCount = useMemo(
    () => (transactions || []).filter((t) => !!t.cleared).length,
    [transactions],
  );
  const txnAccountByVoucherId = useMemo(() => {
    const map = new Map();
    for (const t of transactions || []) {
      if (t.voucher_id && t.account_name) {
        map.set(Number(t.voucher_id), String(t.account_name));
      }
    }
    for (const e of erpTxns || []) {
      if (e.voucher_id && e.counterparty_account && !map.has(Number(e.voucher_id))) {
        map.set(Number(e.voucher_id), String(e.counterparty_account));
      }
    }
    return map;
  }, [transactions, erpTxns]);

  // Primary Bank Statement section rows: sourced from ERP transactions in period, matched against uploaded bank statement
  const erpReconRows = useMemo(() => {
    const activeByVline = new Map();
    const activeByVoucher = new Map();
    const suggestedByVline = new Map();
    const suggestedByVoucher = new Map();

    for (const st of stmtTxns || []) {
      for (const a of st.active_allocations || []) {
        const entry = { alloc: a, stmt: st };
        if (a.voucher_line_id) {
          const k = Number(a.voucher_line_id);
          if (!activeByVline.has(k)) activeByVline.set(k, []);
          activeByVline.get(k).push(entry);
        }
        if (a.voucher_id) {
          const k = Number(a.voucher_id);
          if (!activeByVoucher.has(k)) activeByVoucher.set(k, []);
          activeByVoucher.get(k).push(entry);
        }
      }
      for (const a of st.suggested_allocations || []) {
        const entry = { alloc: a, stmt: st };
        if (a.voucher_line_id) {
          const k = Number(a.voucher_line_id);
          if (!suggestedByVline.has(k)) suggestedByVline.set(k, []);
          suggestedByVline.get(k).push(entry);
        }
        if (a.voucher_id) {
          const k = Number(a.voucher_id);
          if (!suggestedByVoucher.has(k)) suggestedByVoucher.set(k, []);
          suggestedByVoucher.get(k).push(entry);
        }
      }
    }

    return (erpTxns || []).map((e) => {
      const vlineId = Number(e.voucher_line_id || 0);
      const vid = Number(e.voucher_id || 0);
      const activeLinks =
        (vlineId && activeByVline.get(vlineId)) ||
        (vid && activeByVoucher.get(vid)) ||
        [];
      const suggestedLinks =
        (vlineId && suggestedByVline.get(vlineId)) ||
        (vid && suggestedByVoucher.get(vid)) ||
        [];
      const isMatched =
        activeLinks.length > 0 ||
        (Number(e.txn_amount || 0) > 0 &&
          Number(e.allocated_this_period || 0) >= Number(e.txn_amount || 0) - 0.01);
      const accountName =
        activeLinks[0]?.alloc?.other_account_name ||
        suggestedLinks[0]?.alloc?.other_account_name ||
        e.counterparty_account ||
        txnAccountByVoucherId.get(vid) ||
        "";
      const accountCode =
        activeLinks[0]?.alloc?.other_account_code ||
        suggestedLinks[0]?.alloc?.other_account_code ||
        "";
      return {
        ...e,
        activeLinks,
        suggestedLinks,
        isMatched,
        matchingStatus: isMatched
          ? "MATCHED"
          : suggestedLinks.length > 0
            ? "SUGGESTED"
            : "NOT_MATCHED",
        accountName,
        accountCode,
        receiptAmt: Number(e.erp_debit || 0),
        paymentAmt: Number(e.erp_credit || 0),
      };
    });
  }, [erpTxns, stmtTxns, txnAccountByVoucherId]);

  const erpMatchedCount = useMemo(
    () => erpReconRows.filter((r) => r.isMatched).length,
    [erpReconRows],
  );
  const erpUnmatchedCount = useMemo(
    () => erpReconRows.filter((r) => !r.isMatched).length,
    [erpReconRows],
  );

  const filteredErpReconRows = useMemo(() => {
    return erpReconRows.filter((r) => {
      if (txnStatusFilter === "MATCHED" && !r.isMatched) return false;
      if (
        (txnStatusFilter === "TO_REVIEW" || txnStatusFilter === "UNMATCHED" || txnStatusFilter === "PENDING_REVIEW") &&
        r.isMatched
      ) {
        return false;
      }
      if (txnSearch.trim()) {
        const q = txnSearch.trim().toLowerCase();
        const hay = `${r.voucher_no || ""} ${r.accountName || ""} ${r.narration || ""} ${r.voucher_date || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [erpReconRows, txnStatusFilter, txnSearch]);

  // Real-time Section A calculations based on live reconciling progress
  const periodStatementAmount = useMemo(() => {
    if ((stmtTxns || []).length > 0) {
      const net = (stmtTxns || []).reduce(
        (sum, t) => sum + Number(t.credit_amount || 0) - Number(t.debit_amount || 0),
        0,
      );
      return Math.round(net * 100) / 100;
    }
    const m = dashboard?.metrics || {};
    return (
      Math.round(
        (Number(m.totalBankCredits || 0) - Number(m.totalBankDebits || 0)) * 100,
      ) / 100
    );
  }, [stmtTxns, dashboard?.metrics]);

  const periodErpAmount = useMemo(() => {
    if (activeTab === "manual" || (stmtTxns || []).length === 0) {
      const net = (transactions || [])
        .filter((tx) => !!tx.cleared)
        .reduce((sum, tx) => sum + Number(tx.debit || 0) - Number(tx.credit || 0), 0);
      return Math.round(net * 100) / 100;
    }
    const net = (erpReconRows || [])
      .filter((r) => r.isMatched)
      .reduce((sum, r) => sum + Number(r.receiptAmt || 0) - Number(r.paymentAmt || 0), 0);
    return Math.round(net * 100) / 100;
  }, [activeTab, stmtTxns, transactions, erpReconRows]);

  if (!header && !loading) {
    return (
      <div className="card p-6">
        <div className="text-rose-600 font-semibold mb-4">Reconciliation not found</div>
        <button type="button" onClick={() => window.history.back()} className="btn btn-secondary">
          ← Back to List
        </button>
      </div>
    );
  }

  const metrics = dashboard?.metrics || {};
  const balances = dashboard?.balances || {};
  const diffVal = balances.finalReconciliationDifference ?? summary?.diffBankVsBook ?? 0;
  const isDiffZero = Math.abs(Number(diffVal || 0)) <= 0.02;

  // Reconciliation Difference = Reconciled ERP - Bank Statement
  // When Statement > ERP -> negative (red); when Statement < ERP -> positive (green); when equal -> 0.00 (green)
  const periodDiffAmount = Math.round((periodErpAmount - periodStatementAmount) * 100) / 100;
  const isPeriodDiffZero = Math.abs(periodDiffAmount) <= 0.02;
  const isUploadedAndMatched =
    uploads.length > 0 &&
    (hasMatchedInSession ||
      Number(metrics.matchedTransactions || 0) > 0 ||
      Number(metrics.reviewRequiredCount || 0) > 0 ||
      stmtTxns.some((t) => t.matching_status && t.matching_status !== "UNMATCHED"));
  const hasStartedReconciliation =
    uploads.length > 0 ||
    stmtTxns.length > 0 ||
    clearedLedgerCount > 0 ||
    activeTab === "manual";

  const activeUpload = uploads.find((u) => u.is_active_version) || uploads[0] || null;
  const periodFrom = hdrDraft.statement_from ?? header?.statement_from?.slice(0, 10) ?? "";
  const periodTo = hdrDraft.statement_to ?? header?.statement_to?.slice(0, 10) ?? "";

  return (
    <div className="space-y-2.5 w-full [&_*]:!shadow-none">
      {/* Compact Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => (embedded && onNewReconciliation ? onNewReconciliation() : window.history.back())}
            className="btn btn-secondary btn-sm inline-flex items-center gap-1 shrink-0"
          >
            <ArrowLeft size={14} /> Back
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight">
                Bank Reconciliation
              </h1>
              {(Number(header?.is_locked || 0) === 1 || header?.status === "COMPLETED") && (
                <span className="badge badge-sm badge-success inline-flex items-center gap-1">
                  <Lock size={11} /> Locked
                </span>
              )}
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {header?.bank_account_name} ({dashboard?.header?.masked_account_number || header?.account_number}) • {currencyCode}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium">
                {periodFrom || "—"} → {periodTo || "—"}
                {!isLocked && (
                  <button
                    type="button"
                    onClick={() => setShowPeriodEditor((v) => !v)}
                    className="text-slate-500 hover:text-slate-900 dark:hover:text-white ml-0.5"
                    title="Edit Period & Closing Balance"
                  >
                    <Edit3 size={11} />
                  </button>
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isLocked && (
            <>
              <button
                type="button"
                onClick={handlePauseReconciliation}
                disabled={pausing}
                className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
                title="Save draft progress and continue reconciliation later"
              >
                {pausing ? "Saving Draft..." : "Save Draft"}
              </button>
              {activeTab !== "manual" && stmtTxns.length > 0 && (
                <button
                  type="button"
                  onClick={handleRunAutoMatch}
                  disabled={autoMatching}
                  className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
                >
                  {autoMatching ? "Reconciling..." : "Auto-Reconcile"}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleWorkflowAction("approve")}
                className="btn btn-success btn-sm inline-flex items-center gap-1.5"
              >
                <CheckCircle2 size={14} /> Finalize &amp; Save
              </button>
            </>
          )}
          {(Number(header?.is_locked || 0) === 1 || header?.status === "COMPLETED") && !isViewMode && (
            <button
              type="button"
              onClick={() => handleWorkflowAction("reopen")}
              className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
            >
              <Unlock size={14} /> Reopen
            </button>
          )}
        </div>
      </div>

      {/* Main Reconciliation Card */}
      <div className="card !shadow-none border border-slate-200 dark:border-slate-700">
        <div className="card-body p-4 space-y-3">

        {/* Collapsible Period & Opening/Closing Balance Editor */}
        {showPeriodEditor && !isLocked && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end bg-slate-50/80 dark:bg-slate-800/40 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">From</label>
              <AntDateTimeInput
                type="date"
                className="input w-full"
                value={periodFrom}
                readOnly={isLocked}
                onChange={(e) => setHdrDraft((p) => ({ ...p, statement_from: e.target.value }))}
                disabled={isLocked}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">To</label>
              <AntDateTimeInput
                type="date"
                className="input w-full"
                value={periodTo}
                readOnly={isLocked}
                onChange={(e) => setHdrDraft((p) => ({ ...p, statement_to: e.target.value }))}
                disabled={isLocked}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Opening Balance ({currencyCode})
              </label>
              <input
                type="number"
                step="0.01"
                className="input w-full text-right font-mono"
                disabled={isLocked}
                value={
                  hdrDraft.statement_opening_balance ??
                  header?.statement_opening_balance ??
                  balances.statementOpeningBalance ??
                  ""
                }
                onChange={(e) => setHdrDraft((p) => ({ ...p, statement_opening_balance: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Closing Balance ({currencyCode})
              </label>
              <input
                type="number"
                step="0.01"
                className="input w-full text-right font-mono"
                disabled={isLocked}
                value={hdrDraft.statement_ending_balance ?? header?.statement_ending_balance ?? ""}
                onChange={(e) => setHdrDraft((p) => ({ ...p, statement_ending_balance: e.target.value }))}
              />
            </div>
            <div className="flex gap-1.5 col-span-2 md:col-span-1">
              <button
                type="button"
                className="btn btn-primary flex-1"
                onClick={async () => {
                  const ok = await saveHeader();
                  if (ok) setShowPeriodEditor(false);
                }}
              >
                Save
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setHdrDraft({});
                  setShowPeriodEditor(false);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Unified Single-Row Tab & Search Toolbar (hidden until statement uploaded or manual recon started) */}
        {hasStartedReconciliation && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-slate-200 dark:border-slate-700 pb-2.5">
          <div className="hidden lg:block" />
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab("matching")}
              className={`px-6 py-2.5 rounded-lg text-base font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === "matching"
                  ? "bg-[#0E3646] text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <Sparkles size={18} /> Automatic Reconciliation ({erpReconRows.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("manual")}
              className={`px-6 py-2.5 rounded-lg text-base font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === "manual"
                  ? "bg-[#0E3646] text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <CheckCircle2 size={18} /> Manual Reconciliation ({clearedLedgerCount}/{transactions.length})
            </button>
            {(exceptions.length > 0 || adjustments.length > 0 || activeTab === "exceptions") && (
              <button
                type="button"
                onClick={() => setActiveTab("exceptions")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  activeTab === "exceptions"
                    ? "bg-[#0E3646] text-white"
                    : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100"
                }`}
              >
                <AlertTriangle size={12} /> Exceptions &amp; JVs ({exceptions.length + adjustments.length})
              </button>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            {activeTab === "matching" && stmtTxns.length > 0 && (
              <div className="relative w-52 sm:w-64">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  className="input w-full pl-8 py-1 text-xs !min-h-[32px]"
                  placeholder="Search voucher, account..."
                  value={txnSearch}
                  onChange={(e) => setTxnSearch(e.target.value)}
                />
              </div>
            )}
            {activeTab === "matching" && suggestedCount > 0 && !isLocked && (
              <button
                type="button"
                onClick={handleAcceptAllSuggested}
                disabled={acceptingAll}
                className="btn btn-success btn-sm inline-flex items-center gap-1"
              >
                <CheckCircle2 size={13} />
                {acceptingAll ? "Accepting..." : `Accept Suggested (${suggestedCount})`}
              </button>
            )}
          </div>
        </div>
        )}

        {/* Period Reconciliation Summary Bar & Match Filter Row */}
        {hasStartedReconciliation && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-fit min-w-[320px] max-w-full rounded-lg border border-slate-200 dark:border-slate-700 text-[15px]">
            <div className="px-4 py-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-6">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    Bank Statement:
                  </span>
                  <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {currencyCode} {fmt(periodStatementAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-6">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    ERP Ledger:
                  </span>
                  <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {currencyCode} {fmt(periodErpAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-6 pt-1 border-t border-slate-200 dark:border-slate-700">
                  <span className="text-slate-700 dark:text-slate-200 font-semibold">
                    Reconciliation Difference:
                  </span>
                  <span
                    className={`tabular-nums font-semibold ${
                      periodDiffAmount < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {currencyCode} {fmt(periodDiffAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-6">
                  <span className="text-slate-700 dark:text-slate-200 font-semibold">
                    Reconciliation Status:
                  </span>
                  <span
                    className={`font-semibold ${
                      isPeriodDiffZero
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {isPeriodDiffZero ? "Reconciled" : "Not Reconciled"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {activeTab === "matching" && stmtTxns.length > 0 && (
            <div className="flex items-center gap-3 ml-auto">
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px]">
                {[
                  { id: "ALL", label: `All (${erpReconRows.length})` },
                  { id: "TO_REVIEW", label: `Not Matched (${erpUnmatchedCount})` },
                  { id: "MATCHED", label: `Matched (${erpMatchedCount})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTxnStatusFilter(f.id)}
                    className={`px-2.5 py-0.5 rounded-md font-semibold transition-colors ${
                      txnStatusFilter === f.id
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {isUploadedAndMatched && (
                <button
                  type="button"
                  onClick={() => setShowMatchSummaryModal(true)}
                  className="text-xs font-semibold text-[#0E3646] dark:text-sky-400 hover:underline"
                >
                  Match Summary
                </button>
              )}
            </div>
          )}
        </div>
        )}

        {/* VIEW 1: Bank Statement Auto-Reconcile & Matching */}
        {activeTab === "matching" && (
          <div className="space-y-3">
            {stmtTxns.length === 0 ? (
              <div className="min-h-[52vh] flex items-center justify-center p-4">
                <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 text-center space-y-4">
                  <div className="w-11 h-11 rounded-xl bg-[#0E3646]/10 text-[#0E3646] dark:bg-sky-500/20 dark:text-sky-300 flex items-center justify-center mx-auto">
                    <Upload size={20} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Import a Bank Statement to Auto-Reconcile
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Upload a bank statement PDF to auto-match, or reconcile ERP ledger entries manually.
                    </p>
                  </div>
                  {!isLocked && (
                    <div className="flex items-center justify-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowImportModal(true)}
                        className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
                      >
                        <Upload size={14} /> Import PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("manual")}
                        className="btn btn-secondary btn-sm"
                      >
                        Manual Reconcile
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                {/* Clean 8-Column ERP-Primary Bank Statement Matching Table */}
                <div className="overflow-x-auto">
                  <table className="table w-full text-xs [&_td]:!py-2 [&_th]:!py-2">
                    <thead>
                      <tr>
                        <th className="w-[95px]">Date</th>
                        <th className="w-[110px]">Voucher No</th>
                        <th className="w-[155px] max-w-[155px]">Account</th>
                        <th className="text-left w-[105px]">Receipt</th>
                        <th className="text-left w-[105px]">Payment</th>
                        <th className="w-[75px]">Currency</th>
                        <th className="w-[115px]">Match Status</th>
                        <th className="text-right w-[110px]">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredErpReconRows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-6 text-slate-400">
                            No ERP transactions found for this period/filter.
                          </td>
                        </tr>
                      ) : (
                        filteredErpReconRows.map((r) => {
                          const rowCurrency = r.currency_code || currencyCode || "GHS";
                          const acctTitle =
                            r.accountName && r.accountCode
                              ? `${r.accountCode} - ${r.accountName}`
                              : r.accountName || "";
                          const firstUnmatchedStmt = (stmtTxns || []).find(
                            (st) => Number(st.remaining_amount || 0) > 0.01,
                          );
                          return (
                            <tr key={r.voucher_line_id || r.voucher_id}>
                              <td className="whitespace-nowrap font-medium text-slate-700 dark:text-slate-200">
                                {r.voucher_date?.slice(0, 10) || "—"}
                              </td>
                              <td className="whitespace-nowrap font-semibold text-slate-900 dark:text-slate-100">
                                {r.voucher_no || "—"}
                              </td>
                              <td className="w-[155px] max-w-[155px]">
                                <div
                                  className="text-slate-700 dark:text-slate-200 truncate max-w-[145px]"
                                  title={acctTitle}
                                >
                                  {r.accountName || "—"}
                                </div>
                              </td>
                              <td className="text-left tabular-nums whitespace-nowrap">
                                {r.receiptAmt > 0 ? (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                    {fmt(r.receiptAmt)}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="text-left tabular-nums whitespace-nowrap">
                                {r.paymentAmt > 0 ? (
                                  <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                    {fmt(r.paymentAmt)}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="whitespace-nowrap text-slate-600 dark:text-slate-300 select-none">
                                {rowCurrency}
                              </td>
                              <td className="whitespace-nowrap">
                                {r.isMatched ? (
                                  <span className="badge badge-sm badge-success">MATCHED</span>
                                ) : r.suggestedLinks.length > 0 ? (
                                  <div className="space-y-1">
                                    {r.suggestedLinks.map((link) => (
                                      <div
                                        key={link.alloc.id}
                                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800"
                                      >
                                        <span className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                                          Suggested
                                        </span>
                                        {!isLocked && (
                                          <button
                                            type="button"
                                            onClick={() => handleAcceptSuggestion(link.alloc.id)}
                                            className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold shrink-0"
                                          >
                                            Accept
                                          </button>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="badge badge-sm badge-error">NOT MATCHED</span>
                                )}
                              </td>
                              <td className="text-right whitespace-nowrap w-[110px]">
                                {!isLocked && (
                                  <div className="inline-flex items-center gap-1">
                                    {r.isMatched &&
                                      r.activeLinks.map((link) => (
                                        <button
                                          key={link.alloc.id}
                                          type="button"
                                          onClick={() => handleRemoveAllocation(link.alloc.id)}
                                          className="btn btn-secondary btn-sm !px-2 !py-1 text-[11px] !text-rose-600 hover:!border-rose-300 inline-flex items-center gap-1"
                                          title={`Unlink ${r.voucher_no || ""}`}
                                        >
                                          <Unlink size={11} /> Unlink
                                        </button>
                                      ))}
                                    {!r.isMatched && firstUnmatchedStmt && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setManualMatchModal(firstUnmatchedStmt);
                                          setManualMatchAmount(String(r.remaining_amount || r.txn_amount || 0));
                                          setManualMatchVoucherId(String(r.voucher_line_id || r.voucher_id || ""));
                                        }}
                                        className="btn btn-primary btn-sm !px-2 !py-1 text-[11px]"
                                      >
                                        Match
                                      </button>
                                    )}
                                    {r.activeLinks[0]?.stmt && (
                                      <button
                                        type="button"
                                        onClick={() => setEditTxnModal({ ...r.activeLinks[0].stmt })}
                                        className="btn btn-secondary btn-sm !p-1.5"
                                        title="Edit matched bank row"
                                      >
                                        <Edit3 size={13} />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* VIEW 2: ERP Ledger Manual Clearing */}
        {activeTab === "manual" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>
                  Cleared: <strong className="text-slate-900 dark:text-slate-100">{clearedLedgerCount}</strong> of {transactions.length}
                </span>
                {fetchingTransactions && <RefreshCw size={14} className="animate-spin text-slate-400" />}
              </div>
              <div className="relative w-52 sm:w-64">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  className="input w-full pl-8 py-1 text-xs !min-h-[32px]"
                  placeholder="Search voucher, account..."
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="table w-full text-xs [&_td]:!py-2 [&_th]:!py-2">
                <thead>
                  <tr>
                    <th className="w-12">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          className="w-4 h-4 accent-[#0E3646] cursor-pointer"
                          checked={
                            filteredLedgerTxns.length > 0 &&
                            filteredLedgerTxns.every((tx) => !!tx.cleared)
                          }
                          onChange={toggleAllCleared}
                          disabled={isLocked || togglingAllCleared || filteredLedgerTxns.length === 0}
                          title="Select / deselect all"
                        />
                        <span>Clear</span>
                      </label>
                    </th>
                    <th className="w-[95px]">Date</th>
                    <th className="w-[110px]">Voucher No</th>
                    <th className="w-[155px] max-w-[155px]">Account</th>
                    <th className="text-right w-[105px]">Receipt</th>
                    <th className="text-right w-[105px]">Payment</th>
                    <th className="w-[75px]">Currency</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLedgerTxns.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-6 text-slate-400">
                        No ERP bank ledger transactions found for this period.
                      </td>
                    </tr>
                  ) : (
                    filteredLedgerTxns.map((tx, idx) => (
                      <tr key={tx.voucher_id || tx.id || idx} className={tx.cleared ? "bg-emerald-50/30 dark:bg-emerald-950/10" : ""}>
                        <td
                          className="cursor-pointer"
                          onClick={(e) => {
                            if (e.target.tagName !== "INPUT") toggleCleared(tx);
                          }}
                        >
                          <input
                            type="checkbox"
                            className="w-4 h-4 accent-[#0E3646] cursor-pointer"
                            checked={!!tx.cleared}
                            onChange={() => toggleCleared(tx)}
                            disabled={isLocked}
                          />
                        </td>
                        <td className="whitespace-nowrap font-medium text-slate-700 dark:text-slate-200">
                          {tx.voucher_date?.slice(0, 10) || "—"}
                        </td>
                        <td className="whitespace-nowrap font-semibold text-slate-900 dark:text-slate-100">
                          {tx.voucher_no || "—"}
                        </td>
                        <td className="w-[155px] max-w-[155px]">
                          <div
                            className="text-slate-700 dark:text-slate-200 truncate max-w-[145px]"
                            title={tx.account_name || ""}
                          >
                            {tx.account_name || "—"}
                          </div>
                        </td>
                        <td className="text-right tabular-nums whitespace-nowrap">
                          {Number(tx.debit) > 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              {fmt(tx.debit)}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="text-right tabular-nums whitespace-nowrap">
                          {Number(tx.credit) > 0 ? (
                            <span className="text-rose-600 dark:text-rose-400 font-semibold">
                              {fmt(tx.credit)}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap text-slate-600 dark:text-slate-300 select-none">
                          {tx.currency_code || currencyCode || "GHS"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW 3: Exceptions & Adjustments (only when needed) */}
        {activeTab === "exceptions" && (
          <div className="space-y-5">
            {exceptions.length > 0 && (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Exceptions ({exceptions.length})
                </h3>
                <div className="overflow-x-auto">
                  <table className="table w-full text-xs">
                    <thead>
                      <tr>
                        <th>Ref</th>
                        <th>Category</th>
                        <th>Date</th>
                        <th className="text-right">Amount</th>
                        <th>Notes</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {exceptions.map((ex) => (
                        <tr key={ex.id}>
                          <td className="font-mono font-bold">{ex.exception_ref}</td>
                          <td>{String(ex.category || "").replace(/_/g, " ")}</td>
                          <td>{ex.txn_date?.slice(0, 10) || "—"}</td>
                          <td className="text-right font-mono font-semibold">{fmt(ex.amount)}</td>
                          <td>{ex.investigation_notes || ex.resolution || "—"}</td>
                          <td><span className="badge badge-sm badge-warning">{ex.status}</span></td>
                          <td>
                            {!isLocked && ex.status !== "RESOLVED" && (
                              <button
                                type="button"
                                onClick={() => handleResolveException(ex, "RESOLVED")}
                                className="btn btn-primary btn-xs"
                              >
                                Resolve
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Adjustment Journal Vouchers ({adjustments.length})
              </h3>
              <div className="overflow-x-auto">
                <table className="table w-full text-xs">
                  <thead>
                    <tr>
                      <th>JV No</th>
                      <th>Type</th>
                      <th>Contra Account</th>
                      <th className="text-right">Amount</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {adjustments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-5 text-slate-400">
                          No adjustment JVs created yet.
                        </td>
                      </tr>
                    ) : (
                      adjustments.map((adj) => (
                        <tr key={adj.id}>
                          <td className="font-mono font-bold">{adj.journal_voucher_no}</td>
                          <td>{String(adj.adjustment_type || "").replace(/_/g, " ")}</td>
                          <td>{adj.contra_account_code} - {adj.contra_account_name}</td>
                          <td className="text-right font-mono font-semibold">{fmt(adj.amount)}</td>
                          <td><span className="badge badge-sm badge-info">{adj.jv_status || adj.status}</span></td>
                          <td>
                            {adj.journal_voucher_id && (
                              <Link
                                to={`/finance/journal-voucher/${adj.journal_voucher_id}`}
                                className="text-[#0E3646] font-semibold hover:underline"
                              >
                                Open JV →
                              </Link>
                            )}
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
      </div>
      </div>

      {/* Modal: Temporary Match Debug Window */}
      <SwalModal open={showDebugModal} onClose={() => setShowDebugModal(false)} width="68rem">
        <div className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden text-left">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 bg-amber-50/70 dark:bg-amber-950/20">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <AlertTriangle size={15} className="text-amber-600" />
                Temporary Match Debug Inspector
              </h3>
              {debugData?.context && (
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  Bank: <strong>{debugData.context.bankAccountName}</strong> → Linked GL:{" "}
                  <strong className="font-mono">
                    {debugData.context.glAccountCode} - {debugData.context.glAccountName} (#{debugData.context.glAccountId})
                  </strong>{" "}
                  • Period: <strong className="font-mono">{debugData.context.statementFrom} → {debugData.context.statementTo}</strong>{" "}
                  (±{debugData.context.dateToleranceDays}d) • Eligible ERP Lines:{" "}
                  <strong>{debugData.context.eligibleErpCount}</strong> / {debugData.context.totalErpLinesOnGl}
                  {debugData.context.ineligibleErpCount > 0 && (
                    <span className="text-amber-700 dark:text-amber-400 ml-1">
                      ({debugData.context.ineligibleErpCount} ineligible/draft)
                    </span>
                  )}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openMatchDebugModal}
                className="btn btn-secondary btn-sm text-xs"
                disabled={debugLoading}
              >
                <RefreshCw size={12} className={debugLoading ? "animate-spin" : ""} /> Refresh
              </button>
              <button
                type="button"
                onClick={() => setShowDebugModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <XCircle size={18} />
              </button>
            </div>
          </div>

          <div className="p-4 space-y-3 max-h-[75vh] overflow-y-auto text-xs">
            {debugLoading ? (
              <div className="py-10 text-center text-slate-500">Analyzing statement &amp; ERP transactions...</div>
            ) : !debugData ? (
              <div className="py-10 text-center text-slate-400">No diagnostic data loaded.</div>
            ) : (
              <>
                {debugData.context?.totalErpLinesOnGl === 0 && (
                  <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200">
                    <strong>No ERP voucher lines found on GL Account {debugData.context.glAccountCode} - {debugData.context.glAccountName} (#{debugData.context.glAccountId}).</strong>{" "}
                    Verify that your Receipt/Payment/Contra vouchers were posted to this exact GL account.
                  </div>
                )}

                {/* Interactive Side-by-Side Pair Tester */}
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
                  <div className="font-bold text-slate-700 dark:text-slate-200">
                    Compare Any Statement Row vs Any ERP Voucher Row
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <select
                      className="select w-full text-xs"
                      value={debugPairStmtId}
                      onChange={(e) => setDebugPairStmtId(e.target.value)}
                    >
                      <option value="">-- Pick Bank Statement Transaction --</option>
                      {(debugData.statementTxns || []).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.txn_date} | {s.direction === "CREDIT" ? "+" : "-"}{fmt(s.amount)} | {(s.description || "").slice(0, 45)} [{s.matching_status}]
                        </option>
                      ))}
                    </select>
                    <select
                      className="select w-full text-xs"
                      value={debugPairErpId}
                      onChange={(e) => setDebugPairErpId(e.target.value)}
                    >
                      <option value="">-- Pick ERP Voucher Line --</option>
                      {(debugData.erpTxns || []).map((e) => (
                        <option key={e.voucher_line_id} value={e.voucher_line_id}>
                          {e.voucher_date} | {e.voucher_no} | {e.erp_debit > 0 ? `DR ${fmt(e.erp_debit)}` : `CR ${fmt(e.erp_credit)}`} | [{e.posting_status}] {(e.description || "").slice(0, 35)}
                        </option>
                      ))}
                    </select>
                  </div>
                  {debugPairStmtId && debugPairErpId && (() => {
                    const st = (debugData.statementTxns || []).find((x) => String(x.id) === String(debugPairStmtId));
                    const erp = (debugData.erpTxns || []).find((x) => String(x.voucher_line_id) === String(debugPairErpId));
                    if (!st || !erp) return null;
                    const reasons = [...(erp.ineligible_reasons || [])];
                    const stmtIsDebit = st.direction === "DEBIT";
                    const erpIsDebit = erp.erp_debit > 0 && erp.erp_credit === 0;
                    const erpIsCredit = erp.erp_credit > 0 && erp.erp_debit === 0;
                    if (!((stmtIsDebit && erpIsCredit) || (!stmtIsDebit && erpIsDebit))) {
                      reasons.push(`Direction mismatch: Bank is ${st.direction} (${stmtIsDebit ? "money out" : "money in"}) vs ERP is ${erpIsDebit ? "DEBIT (money in)" : "CREDIT (money out)"}`);
                    }
                    const amtDiff = Math.abs(Number(st.amount || 0) - Number(erp.txn_amount || 0));
                    if (amtDiff > 0.01) {
                      reasons.push(`Amount mismatch: Bank ${fmt(st.amount)} vs ERP ${fmt(erp.txn_amount)} (diff: ${fmt(amtDiff)})`);
                    }
                    if (String(st.currency_code || "").toUpperCase() !== String(erp.currency_code || "").toUpperCase()) {
                      reasons.push(`Currency mismatch: Bank ${st.currency_code} vs ERP ${erp.currency_code}`);
                    }
                    const d1 = st.txn_date ? new Date(`${st.txn_date}T00:00:00Z`).getTime() : NaN;
                    const d2 = erp.voucher_date ? new Date(`${erp.voucher_date}T00:00:00Z`).getTime() : NaN;
                    const days = Number.isFinite(d1) && Number.isFinite(d2) ? Math.round(Math.abs(d1 - d2) / 86400000) : null;
                    if (days !== null && days > Math.max((debugData.context?.dateToleranceDays || 3) * 4, 14)) {
                      reasons.push(`Date gap too large: ${st.txn_date} vs ${erp.voucher_date} (${days} days apart)`);
                    }
                    (st.extraction_warnings || []).forEach((w) => reasons.push(`Statement warning: ${w}`));
                    return (
                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1">
                        <div className="flex flex-wrap justify-between gap-2 font-semibold">
                          <span>Bank: {st.txn_date} • {st.direction} {st.currency_code} {fmt(st.amount)} • Ref: {st.reference_no || "—"}</span>
                          <span>ERP: {erp.voucher_date} • {erp.voucher_no} • {erpIsDebit ? "DEBIT" : "CREDIT"} {erp.currency_code} {fmt(erp.txn_amount)} • Status: {erp.posting_status}</span>
                        </div>
                        {reasons.length === 0 ? (
                          <div className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            ✓ All mandatory checks pass! (Date gap: {days ?? "?"}d). If not auto-matched, check if score is 60–84 (Suggested) or if another ERP line had the same score (ambiguous tie).
                          </div>
                        ) : (
                          <ul className="list-disc pl-5 text-rose-700 dark:text-rose-400 space-y-0.5">
                            {reasons.map((r, i) => <li key={i}>{r}</li>)}
                          </ul>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Filter toggle */}
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px]">
                    {[
                      { id: "UNMATCHED", label: `Unmatched (${(debugData.statementTxns || []).filter((s) => s.matching_status !== "MATCHED" && s.matching_status !== "ADJUSTED").length})` },
                      { id: "ALL", label: `All Statement Rows (${(debugData.statementTxns || []).length})` },
                      { id: "ERP", label: `All ERP Lines (${(debugData.erpTxns || []).length})` },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDebugFilter(t.id)}
                        className={`px-2.5 py-1 rounded-md font-semibold ${
                          debugFilter === t.id
                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                            : "text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {debugFilter === "ERP" ? (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                    <table className="table w-full text-xs [&_td]:!py-1.5 [&_th]:!py-1.5">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Voucher</th>
                          <th>Status</th>
                          <th className="text-right">ERP Side &amp; Amt</th>
                          <th>Eligibility / Why Excluded</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(debugData.erpTxns || []).map((e) => (
                          <tr key={e.voucher_line_id}>
                            <td className="whitespace-nowrap">{e.voucher_date}</td>
                            <td className="font-mono font-semibold">{e.voucher_no}</td>
                            <td>
                              <span className={`badge badge-sm ${["APPROVED", "POSTED"].includes(String(e.posting_status).toUpperCase()) ? "badge-success" : "badge-warning"}`}>
                                {e.posting_status}
                              </span>
                            </td>
                            <td className="text-right font-mono whitespace-nowrap">
                              {e.erp_debit > 0 ? `DR ${fmt(e.erp_debit)}` : `CR ${fmt(e.erp_credit)}`}
                              <div className="text-[10px] text-slate-400">Rem: {fmt(e.remaining_amount)}</div>
                            </td>
                            <td>
                              {e.is_eligible ? (
                                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">✓ Eligible for matching</span>
                              ) : (
                                <ul className="list-disc pl-4 text-rose-700 dark:text-rose-400">
                                  {(e.ineligible_reasons || []).map((r, i) => <li key={i}>{r}</li>)}
                                </ul>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(debugData.statementTxns || [])
                      .filter((s) => debugFilter === "ALL" || (s.matching_status !== "MATCHED" && s.matching_status !== "ADJUSTED"))
                      .map((s) => (
                        <div
                          key={s.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 bg-white dark:bg-slate-900"
                        >
                          {/* Left: Bank Statement Transaction */}
                          <div className="lg:col-span-5 space-y-1 border-b lg:border-b-0 lg:border-r border-slate-100 dark:border-slate-800 pb-2 lg:pb-0 lg:pr-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                                {s.txn_date}
                              </span>
                              <span className={`font-mono font-bold ${s.direction === "CREDIT" ? "text-emerald-600" : "text-rose-600"}`}>
                                {s.direction === "CREDIT" ? "+" : "−"} {s.currency_code} {fmt(s.amount)} ({s.direction})
                              </span>
                            </div>
                            <div className="text-slate-700 dark:text-slate-300 font-medium break-words">
                              {s.description || "—"}
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                              <span>Status: <strong>{s.matching_status}</strong></span>
                              <span>Ref: <strong>{s.reference_no || "—"}</strong></span>
                              <span>Chq: <strong>{s.cheque_no || "—"}</strong></span>
                              <span>Conf: <strong>{s.confidence_score}%</strong></span>
                            </div>
                            {s.extraction_warnings?.length > 0 && (
                              <div className="text-[11px] text-amber-700 dark:text-amber-400">
                                ⚠ {s.extraction_warnings.join(" • ")}
                              </div>
                            )}
                          </div>

                          {/* Right: Linked ERP / Closest Candidates & Exact Mismatch Reasons */}
                          <div className="lg:col-span-7 space-y-1.5">
                            {s.allocations?.length > 0 ? (
                              <div className="space-y-1">
                                <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                  Linked ERP Transaction(s):
                                </div>
                                {s.allocations.map((a) => (
                                  <div key={a.id} className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2">
                                    <span className="font-mono font-semibold">
                                      {a.voucher_no} ({a.voucher_date}) — {fmt(a.allocated_amount)}
                                    </span>
                                    <span className="badge badge-sm badge-success">
                                      {a.status} • {a.confidence_score}% ({a.match_method})
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : s.closest_erp_candidates?.length > 0 ? (
                              <div className="space-y-1.5">
                                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                  Closest ERP Candidate(s) &amp; Why Not Matched:
                                </div>
                                {s.closest_erp_candidates.map((c, idx) => (
                                  <div
                                    key={`${s.id}-${c.voucher_line_id}-${idx}`}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[11px]">
                                      <span>
                                        <strong>{c.voucher_no}</strong> ({c.voucher_date}) •{" "}
                                        {c.erp_debit > 0 ? `ERP DR ${fmt(c.erp_debit)}` : `ERP CR ${fmt(c.erp_credit)}`} •{" "}
                                        <span className="font-sans font-semibold">[{c.posting_status}]</span>
                                      </span>
                                      <span className="text-slate-500">Score: {c.score}/100</span>
                                    </div>
                                    {c.reasons?.length > 0 && (
                                      <ul className="list-disc pl-4 text-[11px] text-rose-700 dark:text-rose-400 space-y-0.5">
                                        {c.reasons.map((r, ri) => <li key={ri}>{r}</li>)}
                                      </ul>
                                    )}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="text-rose-600 dark:text-rose-400 font-medium">
                                No ERP voucher lines exist on this bank account's GL account to compare against.
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </SwalModal>

      {/* Modal: Import Bank Statement & Auto-Reconcile */}
      <SwalModal open={showImportModal} onClose={() => setShowImportModal(false)} width="38rem">
        <div className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden text-left">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Upload size={16} className="text-[#0E3646] dark:text-sky-400" />
                Import Bank Statement
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload a bank statement PDF to extract transactions and auto-reconcile
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowImportModal(false)}
              className="text-slate-400 hover:text-slate-600"
            >
              <XCircle size={18} />
            </button>
          </div>

          <div className="p-5 space-y-4 text-xs">
            <label className="block rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-5 text-center cursor-pointer hover:border-[#0E3646] transition-colors">
              <Upload size={22} className="mx-auto text-slate-400 mb-2" />
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                {uploadFile ? uploadFile.name : "Click to select Bank Statement PDF"}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Supports digital &amp; scanned PDF bank statements
              </div>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  setUploadFile(e.target.files?.[0] || null);
                  e.target.value = "";
                }}
              />
            </label>

            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                <Lock size={12} className="text-slate-400" />
                PDF Password <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                type="password"
                className="input w-full"
                placeholder="Enter PDF password if protected — leave blank if not required"
                autoComplete="off"
                value={uploadPassword}
                onChange={(e) => setUploadPassword(e.target.value)}
              />
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                className="w-4 h-4 accent-[#0E3646]"
                checked={autoReconcileOnUpload}
                onChange={(e) => setAutoReconcileOnUpload(e.target.checked)}
              />
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Auto-reconcile immediately after import
              </span>
            </label>

            <div>
              <button
                type="button"
                onClick={() => setShowAdvancedImport((v) => !v)}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 font-semibold"
              >
                Advanced options (bank format)
                {showAdvancedImport ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
              {showAdvancedImport && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-700">
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Format Profile</label>
                  <select
                    className="select w-full"
                    value={uploadFormatId}
                    onChange={(e) => setUploadFormatId(e.target.value)}
                  >
                    <option value="">Auto-Detect</option>
                    {formats.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.bank_name} ({f.format_code})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {uploads.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Uploaded Statements ({uploads.length})
                </div>
                {uploads.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">
                        v{u.version_no} • {u.original_filename}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {u.total_extracted_txns} txns • {u.page_count} pg • {u.processing_status}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowImportModal(false);
                        handlePreviewPdf(u.id);
                      }}
                      className="btn btn-secondary btn-xs inline-flex items-center gap-1 shrink-0"
                    >
                      <Eye size={12} /> Preview
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImportModal(false)}
              className="btn btn-secondary btn-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!uploadFile || uploading || autoMatching}
              onClick={() => handleUploadStatement(false)}
              className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
            >
              <Sparkles size={13} />
              {uploading
                ? "Extracting..."
                : autoMatching
                  ? "Reconciling..."
                  : autoReconcileOnUpload
                    ? "Import & Auto-Reconcile"
                    : "Import Statement"}
            </button>
          </div>
        </div>
      </SwalModal>

      {/* Modal: PDF Preview */}
      <SwalModal
        open={Boolean(pdfPreviewUrl)}
        onClose={() => {
          if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
          setPdfPreviewUrl("");
        }}
        width="56rem"
      >
        {pdfPreviewUrl && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden text-left">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs font-semibold">
              <span>Bank Statement PDF Preview</span>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(pdfPreviewUrl);
                  setPdfPreviewUrl("");
                }}
                className="btn btn-secondary btn-xs"
              >
                Close
              </button>
            </div>
            <iframe src={pdfPreviewUrl} title="Bank Statement Preview" className="w-full h-[72vh]" />
          </div>
        )}
      </SwalModal>

      {/* Modal: Audit Trail */}
      <SwalModal open={showAuditModal} onClose={() => setShowAuditModal(false)} width="48rem">
        <div className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden text-left">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <h3 className="text-base font-bold flex items-center gap-2">
              <History size={16} /> Reconciliation Audit Trail ({auditLogs.length})
            </h3>
            <button
              type="button"
              onClick={() => setShowAuditModal(false)}
              className="btn btn-secondary btn-xs"
            >
              Close
            </button>
          </div>
          <div className="p-4 max-h-[65vh] overflow-y-auto">
            <table className="table w-full text-xs">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-6 text-slate-400">
                      No audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((a) => (
                    <tr key={a.id}>
                      <td className="whitespace-nowrap">{new Date(a.created_at).toLocaleString()}</td>
                      <td className="font-mono font-semibold">{a.action}</td>
                      <td>{a.actor_name || a.actor_id || "System"}</td>
                      <td className="max-w-xs truncate">{a.reason || a.after_json || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </SwalModal>

      {/* Modal: Edit / Correct Extracted Statement Transaction */}
      <SwalModal open={Boolean(editTxnModal)} onClose={() => setEditTxnModal(null)} width="34rem">
        {editTxnModal && (
          <form
            onSubmit={handleSaveTxnCorrection}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
              <h3 className="text-base font-bold">Correct Extracted Transaction</h3>
              <button type="button" onClick={() => setEditTxnModal(null)} className="text-slate-400 hover:text-slate-600">
                <XCircle size={18} />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="label">Transaction Date</label>
                <input
                  type="date"
                  className="input w-full"
                  value={editTxnModal.txn_date?.slice(0, 10) || ""}
                  onChange={(e) => setEditTxnModal((p) => ({ ...p, txn_date: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">Category</label>
                <select
                  className="select w-full"
                  value={editTxnModal.classification_category || editTxnModal.classification_suggested || ""}
                  onChange={(e) => setEditTxnModal((p) => ({ ...p, classification_category: e.target.value }))}
                >
                  <option value="">Uncategorized</option>
                  {EXCEPTION_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Bank Debit</label>
                <input
                  type="number"
                  step="0.01"
                  className="input w-full"
                  value={editTxnModal.debit_amount ?? 0}
                  onChange={(e) => setEditTxnModal((p) => ({ ...p, debit_amount: e.target.value, credit_amount: Number(e.target.value) > 0 ? 0 : p.credit_amount }))}
                />
              </div>
              <div>
                <label className="label">Bank Credit</label>
                <input
                  type="number"
                  step="0.01"
                  className="input w-full"
                  value={editTxnModal.credit_amount ?? 0}
                  onChange={(e) => setEditTxnModal((p) => ({ ...p, credit_amount: e.target.value, debit_amount: Number(e.target.value) > 0 ? 0 : p.debit_amount }))}
                />
              </div>
              <div>
                <label className="label">Reference No</label>
                <input
                  className="input w-full"
                  value={editTxnModal.reference_no || ""}
                  onChange={(e) => setEditTxnModal((p) => ({ ...p, reference_no: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">Cheque No</label>
                <input
                  className="input w-full"
                  value={editTxnModal.cheque_no || ""}
                  onChange={(e) => setEditTxnModal((p) => ({ ...p, cheque_no: e.target.value }))}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Description</label>
                <textarea
                  rows={2}
                  className="input w-full"
                  value={editTxnModal.description || ""}
                  onChange={(e) => setEditTxnModal((p) => ({ ...p, description: e.target.value }))}
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
              <button type="button" onClick={() => setEditTxnModal(null)} className="btn btn-secondary btn-sm">
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Save Correction
              </button>
            </div>
          </form>
        )}
      </SwalModal>

      {/* Modal: Manual / Partial Allocation Match */}
      <SwalModal open={Boolean(manualMatchModal)} onClose={() => setManualMatchModal(null)} width="36rem">
        {manualMatchModal && (
          <form
            onSubmit={handleSubmitManualMatch}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
              <h3 className="text-base font-bold">Manual / Partial Match Allocation</h3>
              <button type="button" onClick={() => setManualMatchModal(null)} className="text-slate-400 hover:text-slate-600">
                <XCircle size={18} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="font-semibold">{manualMatchModal.description}</div>
                <div className="text-slate-500 mt-0.5">
                  {manualMatchModal.txn_date?.slice(0, 10)} •{" "}
                  {Number(manualMatchModal.debit_amount) > 0 ? "Bank Debit" : "Bank Credit"}{" "}
                  <strong>{currencyCode} {fmt(manualMatchModal.amount)}</strong> (Remaining: {fmt(manualMatchModal.remaining_amount)})
                </div>
              </div>
              <div>
                <label className="label">Select Eligible ERP Bank Ledger Transaction *</label>
                <select
                  className="select w-full"
                  required
                  value={manualMatchVoucherId}
                  onChange={(e) => {
                    setManualMatchVoucherId(e.target.value);
                    const found = erpTxns.find((x) => String(x.voucher_line_id) === String(e.target.value));
                    if (found) {
                      setManualMatchAmount(String(Math.min(manualMatchModal.remaining_amount, found.remaining_amount)));
                    }
                  }}
                >
                  <option value="">Choose ERP voucher...</option>
                  {erpTxns
                    .filter((e) => {
                      if (e.remaining_amount <= 0.01) return false;
                      const isBankDr = Number(manualMatchModal.debit_amount) > 0;
                      return isBankDr ? e.erp_credit > 0 : e.erp_debit > 0;
                    })
                    .map((e) => (
                      <option key={e.voucher_line_id} value={e.voucher_line_id}>
                        {e.voucher_no} | {e.voucher_date?.slice(0, 10)} | Rem: {fmt(e.remaining_amount)} | {String(e.description || "").slice(0, 40)}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="label">Allocated Amount ({currencyCode}) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={manualMatchModal.remaining_amount}
                  className="input w-full"
                  required
                  value={manualMatchAmount}
                  onChange={(e) => setManualMatchAmount(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Notes (Optional)</label>
                <input
                  className="input w-full"
                  placeholder="Reason or partial allocation note"
                  value={manualMatchNotes}
                  onChange={(e) => setManualMatchNotes(e.target.value)}
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
              <button type="button" onClick={() => setManualMatchModal(null)} className="btn btn-secondary btn-sm">
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Confirm Allocation
              </button>
            </div>
          </form>
        )}
      </SwalModal>

      {/* Modal: Initiate Adjustment Journal Voucher (DRAFT, never auto-posted) */}
      <SwalModal open={Boolean(jvModal)} onClose={() => setJvModal(null)} width="34rem">
        {jvModal && (
          <form
            onSubmit={handleInitiateJv}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
              <h3 className="text-base font-bold">Initiate Adjustment Journal Voucher</h3>
              <button type="button" onClick={() => setJvModal(null)} className="text-slate-400 hover:text-slate-600">
                <XCircle size={18} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 text-amber-800 dark:text-amber-300">
                This creates a <strong>DRAFT</strong> Journal Voucher in OmniSuite&apos;s Journal Entry workflow. It will <strong>not</strong> be auto-posted or auto-approved.
              </div>
              <div>
                <label className="label">Adjustment Category *</label>
                <select className="select w-full" value={jvType} onChange={(e) => setJvType(e.target.value)}>
                  {EXCEPTION_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
              {jvType === "FX_GAIN_LOSS" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div>
                    <label className="label">FX Variance Amount ({currencyCode}) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      className="input w-full"
                      placeholder="e.g. 25.00"
                      value={jvCustomAmount}
                      onChange={(e) => setJvCustomAmount(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label">Variance Type *</label>
                    <select
                      className="select w-full"
                      value={jvCustomDirection}
                      onChange={(e) => setJvCustomDirection(e.target.value)}
                    >
                      <option value="BANK_DEBIT">Realized FX Loss (DR FX Loss / CR Bank)</option>
                      <option value="BANK_CREDIT">Realized FX Gain (DR Bank / CR FX Gain)</option>
                    </select>
                  </div>
                </div>
              )}
              <div>
                <label className="label">Contra GL Account (Expense / Income / Tax) *</label>
                <select
                  className="select w-full"
                  required
                  value={jvContraAccountId}
                  onChange={(e) => setJvContraAccountId(e.target.value)}
                >
                  <option value="">Select GL account...</option>
                  {glAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} - {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Narration</label>
                <input
                  className="input w-full"
                  value={jvNarration}
                  onChange={(e) => setJvNarration(e.target.value)}
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
              <button type="button" onClick={() => setJvModal(null)} className="btn btn-secondary btn-sm">
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Create Draft JV
              </button>
            </div>
          </form>
        )}
      </SwalModal>

      {/* Match Summary Modal (shown after PDF upload & matching) */}
      <SwalModal
        open={showMatchSummaryModal && isUploadedAndMatched}
        onClose={() => setShowMatchSummaryModal(false)}
        width="44rem"
      >
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden text-left">
          <div className="card-header flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Sparkles size={16} className="text-[#0E3646] dark:text-sky-400" />
                Reconciliation Match Summary
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Click any card to filter the matching table
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowMatchSummaryModal(false)}
              className="btn btn-secondary btn-sm"
            >
              Close
            </button>
          </div>
          <div className="card-body grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab("matching");
                setTxnStatusFilter("MATCHED");
                setShowMatchSummaryModal(false);
              }}
              className="text-left rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 hover:border-[#0E3646]/60 dark:hover:border-sky-400/60 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Matched Transactions
                </span>
                <span className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={16} />
                </span>
              </div>
              <div className="text-2xl font-bold font-mono text-teal-700 dark:text-teal-400 mt-2">
                {metrics.matchedTransactions ?? matchedStmtCount}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                of {metrics.totalBankTransactions ?? stmtTxns.length} bank txns •{" "}
                {Math.max(
                  0,
                  (metrics.totalErpTransactions ?? transactions.length) -
                    (metrics.unmatchedErpTransactions ?? 0),
                )}
                /{metrics.totalErpTransactions ?? transactions.length} ERP matched
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("matching");
                setTxnStatusFilter("TO_REVIEW");
                setShowMatchSummaryModal(false);
              }}
              className="text-left rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 hover:border-[#0E3646]/60 dark:hover:border-sky-400/60 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Unmatched Transactions
                </span>
                <span className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <XCircle size={16} />
                </span>
              </div>
              <div className="text-2xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-2">
                {metrics.unmatchedBankTransactions ?? toReviewCount}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {metrics.unmatchedBankTransactions ?? toReviewCount} bank • {metrics.unmatchedErpTransactions || 0} ERP unmatched
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("matching");
                setTxnStatusFilter("TO_REVIEW");
                setShowMatchSummaryModal(false);
              }}
              className="text-left rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 hover:border-[#0E3646]/60 dark:hover:border-sky-400/60 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Unmatched Value
                </span>
                <span className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <TrendingDown size={16} />
                </span>
              </div>
              <div className="text-2xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-2">
                {currencyCode} {fmt(metrics.valueRemainingUnmatched)}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {metrics.unmatchedBankTransactions || 0} bank • {metrics.unmatchedErpTransactions || 0} ERP unmatched
              </div>
            </button>

            <div className="rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-[#0E3646]/60 dark:hover:border-sky-400/60 transition-colors p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Reconciliation Diff
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    isDiffZero
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                      : "bg-rose-50 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                  }`}
                >
                  {isDiffZero ? "Reconciled" : "Out of Balance"}
                </span>
              </div>
              <div
                className={`text-2xl font-bold font-mono mt-2 ${
                  isDiffZero
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {currencyCode} {fmt(diffVal)}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
                <Scale size={12} />
                {isDiffZero ? "Bank and book balances match" : "Difference outstanding"}
              </div>
            </div>
          </div>
        </div>
      </SwalModal>
    </div>
  );
}
