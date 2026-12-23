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
        statementEndingBalance:
          hdrDraft.statement_ending_balance === "" ||
          hdrDraft.statement_ending_balance === null ||
          hdrDraft.statement_ending_balance === undefined
            ? undefined
            : Number(hdrDraft.statement_ending_balance),
        status: hdrDraft.status || undefined,
      });
      toast.success("Reconciliation header updated");
      loadAll();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to update header");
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
    try {
      if (tx.cleared) {
        const res = await api.get(`/finance/bank-reconciliations/${id}`);
        const lines = res.data?.lines || [];
        const line = lines.find((l) => l.voucher_id === tx.voucher_id);
        if (line) {
          await api.delete(`/finance/bank-reconciliation-lines/${line.id}`);
        }
      } else {
        await api.post(`/finance/bank-reconciliations/${id}/lines`, {
          voucherId: tx.voucher_id,
          statementDate: tx.voucher_date?.slice(0, 10),
          description: tx.narration,
          amount,
          cleared: 1,
        });
      }
      fetchTransactions();
      const [sRes, dRes] = await Promise.all([
        api.get(`/finance/bank-reconciliations/${id}/summary`),
        api.get(`/finance/bank-reconciliations/${id}/dashboard`).catch(() => null),
      ]);
      setSummary(sRes.data || null);
      if (dRes?.data) setDashboard(dRes.data);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to update cleared status");
    }
  }

  // Statement PDF Upload with duplicate / controlled version replacement
  async function handleUploadStatement(replaceExisting = false, replacementReason = "") {
    if (!uploadFile) {
      toast.warning("Please select a PDF bank statement file");
      return;
    }
    try {
      setUploading(true);
      const fd = new FormData();
      fd.append("file", uploadFile);
      if (uploadFormatId) fd.append("formatProfileId", uploadFormatId);
      if (uploadPassword) fd.append("password", uploadPassword);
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
      if (status === 409 && (code === "DUPLICATE_STATEMENT" || code === "STATEMENT_EXISTS")) {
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
          await handleUploadStatement(true, resSwal.value || "Corrected statement version");
        }
      } else {
        toast.error(err?.response?.data?.message || "Failed to process bank statement PDF");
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
  const isUploadedAndMatched =
    uploads.length > 0 &&
    (hasMatchedInSession ||
      Number(metrics.matchedTransactions || 0) > 0 ||
      Number(metrics.reviewRequiredCount || 0) > 0 ||
      stmtTxns.some((t) => t.matching_status && t.matching_status !== "UNMATCHED"));

  const activeUpload = uploads.find((u) => u.is_active_version) || uploads[0] || null;
  const periodFrom = hdrDraft.statement_from ?? header?.statement_from?.slice(0, 10) ?? "";
  const periodTo = hdrDraft.statement_to ?? header?.statement_to?.slice(0, 10) ?? "";

  return (
    <div className="space-y-4 w-full">
      {/* Canonical Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => (embedded && onNewReconciliation ? onNewReconciliation() : window.history.back())}
            className="btn btn-secondary inline-flex items-center gap-1.5 shrink-0"
          >
            <ArrowLeft size={16} /> Back
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
                Bank Reconciliation
              </h1>
              {Number(header?.is_locked || 0) === 1 && (
                <span className="badge badge-sm badge-success inline-flex items-center gap-1">
                  <Lock size={11} /> Locked
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              <span>
                {header?.bank_account_name} ({dashboard?.header?.masked_account_number || header?.account_number}) • {currencyCode}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                {periodFrom || "—"} → {periodTo || "—"}
                {!isLocked && (
                  <button
                    type="button"
                    onClick={() => setShowPeriodEditor((v) => !v)}
                    className="text-slate-500 hover:text-slate-900 dark:hover:text-white ml-0.5"
                    title="Edit Period & Closing Balance"
                  >
                    <Edit3 size={12} />
                  </button>
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {embedded && onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
            >
              <History size={14} /> History ({historyCount})
            </button>
          )}
          {!isLocked && (
            <>
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
              >
                <Upload size={14} /> Import Statement
              </button>
              {stmtTxns.length > 0 && (
                <button
                  type="button"
                  onClick={handleRunAutoMatch}
                  disabled={autoMatching}
                  className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
                >
                  <Sparkles size={14} /> {autoMatching ? "Reconciling..." : "Auto-Reconcile"}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleWorkflowAction("approve")}
                className="btn btn-success btn-sm inline-flex items-center gap-1.5"
              >
                <CheckCircle2 size={14} /> Approve &amp; Lock
              </button>
            </>
          )}
          {Number(header?.is_locked || 0) === 1 && !isViewMode && (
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
      <div className="card">
        <div className="card-body space-y-4">

        {/* Collapsible Period & Closing Balance Editor */}
        {showPeriodEditor && !isLocked && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 items-end bg-slate-50/80 dark:bg-slate-800/40 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">From</label>
              <AntDateTimeInput
                type="date"
                className="input w-full"
                value={periodFrom}
                readOnly={isLocked}
                onChange={(e) => setHdrDraft((p) => ({ ...p, statement_from: e.target.value }))}
                disabled={isLocked || (!!id && !hasExceptional("DOCUMENT.EDIT_DATE"))}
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
                disabled={isLocked || (!!id && !hasExceptional("DOCUMENT.EDIT_DATE"))}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Closing Balance ({currencyCode})
              </label>
              <input
                type="number"
                step="0.01"
                className="input w-full text-right"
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
                  await saveHeader();
                  setShowPeriodEditor(false);
                }}
              >
                Save
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowPeriodEditor(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Warnings (only if present) */}
        {dashboard?.continuity?.warnings?.length > 0 && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0" />
            <span>
              <strong>Period Warning:</strong> {dashboard.continuity.warnings.join(" • ")}
            </span>
          </div>
        )}

        {/* Industry-Standard Live Reconciliation Equation Bar */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 text-xs">
          <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Statement:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                  {currencyCode} {fmt(balances.adjustedBankBalance ?? balances.statementClosingBalance)}
                </span>
              </div>
              <span className="text-slate-400">−</span>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Book:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                  {currencyCode} {fmt(balances.adjustedBookBalance ?? balances.erpLedgerClosingBalance)}
                </span>
              </div>
              <span className="text-slate-400">=</span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono font-bold ${
                  isDiffZero
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                }`}
              >
                Diff: {currencyCode} {fmt(diffVal)}
                <span className="font-sans text-[10px] uppercase tracking-wider ml-1">
                  {isDiffZero ? "Balanced" : "Unbalanced"}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {isUploadedAndMatched && (
                <button
                  type="button"
                  onClick={() => setShowMatchSummaryModal(true)}
                  className="inline-flex items-center gap-1 font-semibold text-[#0E3646] dark:text-sky-400 hover:underline"
                >
                  <Sparkles size={13} /> Match Summary
                </button>
              )}
              {activeUpload && (
                <button
                  type="button"
                  onClick={() => handlePreviewPdf(activeUpload.id)}
                  className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  <Eye size={13} /> View PDF
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowBalanceDetails((v) => !v)}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                Breakdown {showBalanceDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
              <button
                type="button"
                onClick={() => setShowAuditModal(true)}
                className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                title="View Audit Trail"
              >
                <History size={13} /> Audit ({auditLogs.length})
              </button>
            </div>
          </div>

          {showBalanceDetails && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-3.5 pt-2.5 border-t border-slate-200 dark:border-slate-700">
              <div className="space-y-1">
                <div className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                  Bank-Side Reconciliation
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Bank Statement Closing Balance</span>
                  <span className="font-mono font-semibold">{currencyCode} {fmt(balances.statementClosingBalance)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Add: Deposits in Transit</span>
                  <span className="font-mono text-emerald-600">+ {fmt(balances.depositsInTransit)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Less: Outstanding Cheques &amp; Payments</span>
                  <span className="font-mono text-rose-600">- {fmt(balances.outstandingPayments)}</span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-700 font-bold">
                  <span>Adjusted Bank Balance</span>
                  <span className="font-mono">{currencyCode} {fmt(balances.adjustedBankBalance)}</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                  Book-Side Reconciliation (ERP Ledger)
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ERP Bank Ledger Closing Balance</span>
                  <span className="font-mono font-semibold">{currencyCode} {fmt(balances.erpLedgerClosingBalance)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Add: Unrecorded Bank Credits / Interest</span>
                  <span className="font-mono text-emerald-600">+ {fmt(balances.unrecordedBankCredits)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Less: Unrecorded Bank Charges / Debits</span>
                  <span className="font-mono text-rose-600">- {fmt(balances.unrecordedBankDebits)}</span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-700 font-bold">
                  <span>Adjusted Book Balance</span>
                  <span className="font-mono">{currencyCode} {fmt(balances.adjustedBookBalance)}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Simple 2-Tab Navigation (+ Exceptions when present) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("matching")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                activeTab === "matching"
                  ? "bg-[#0E3646] text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <Sparkles size={13} /> Bank Statement ({stmtTxns.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("manual")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                activeTab === "manual"
                  ? "bg-[#0E3646] text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <CheckCircle2 size={13} /> ERP Ledger ({clearedLedgerCount}/{transactions.length})
            </button>
            {(exceptions.length > 0 || adjustments.length > 0 || activeTab === "exceptions") && (
              <button
                type="button"
                onClick={() => setActiveTab("exceptions")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  activeTab === "exceptions"
                    ? "bg-[#0E3646] text-white shadow-sm"
                    : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100"
                }`}
              >
                <AlertTriangle size={13} /> Exceptions &amp; JVs ({exceptions.length + adjustments.length})
              </button>
            )}
          </div>

          {activeTab === "matching" && suggestedCount > 0 && !isLocked && (
            <button
              type="button"
              onClick={handleAcceptAllSuggested}
              disabled={acceptingAll}
              className="btn btn-success btn-sm inline-flex items-center gap-1.5"
            >
              <CheckCircle2 size={14} />
              {acceptingAll ? "Accepting..." : `Accept All Suggested (${suggestedCount})`}
            </button>
          )}
        </div>

        {/* VIEW 1: Bank Statement Auto-Reconcile & Matching */}
        {activeTab === "matching" && (
          <div className="space-y-3">
            {stmtTxns.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 p-8 text-center space-y-3">
                <div className="w-11 h-11 rounded-full bg-[#0E3646]/10 text-[#0E3646] dark:bg-sky-500/20 dark:text-sky-300 flex items-center justify-center mx-auto">
                  <Upload size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Import a Bank Statement to Auto-Reconcile
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    Upload your bank statement PDF to automatically extract transactions and match them against your ERP ledger — or switch to <strong>ERP Ledger</strong> to clear entries manually.
                  </p>
                </div>
                {!isLocked && (
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowImportModal(true)}
                      className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
                    >
                      <Upload size={14} /> Import &amp; Auto-Reconcile PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("manual")}
                      className="btn btn-secondary btn-sm"
                    >
                      Clear ERP Ledger Manually
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Clean Filter Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
                    {[
                      { id: "ALL", label: `All (${stmtTxns.length})` },
                      { id: "TO_REVIEW", label: `To Review (${toReviewCount})` },
                      { id: "MATCHED", label: `Matched (${matchedStmtCount})` },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTxnStatusFilter(f.id)}
                        className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                          txnStatusFilter === f.id
                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 flex-1 max-w-sm">
                    <div className="relative flex-1">
                      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        className="input w-full pl-8 text-xs"
                        placeholder="Search description, ref, cheque..."
                        value={txnSearch}
                        onChange={(e) => setTxnSearch(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* Clean 5-Column Statement Table */}
                <div className="overflow-x-auto">
                  <table className="table w-full text-xs">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Description &amp; Reference</th>
                        <th className="text-right">Amount ({currencyCode})</th>
                        <th>Match Status</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStmtTxns.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="text-center py-6 text-slate-400">
                            No transactions match this filter.
                          </td>
                        </tr>
                      ) : (
                        filteredStmtTxns.map((t) => {
                          const isCredit = Number(t.credit_amount) > 0;
                          const amt = isCredit ? Number(t.credit_amount) : Number(t.debit_amount);
                          const isMatched = t.matching_status === "MATCHED" || t.matching_status === "ADJUSTED";
                          return (
                            <tr key={t.id}>
                              <td className="whitespace-nowrap font-medium text-slate-700 dark:text-slate-200">
                                {t.txn_date?.slice(0, 10) || "—"}
                              </td>
                              <td className="max-w-[300px]">
                                <div className="font-medium text-slate-900 dark:text-slate-100">
                                  {t.description || "—"}
                                </div>
                                {(t.reference_no || t.cheque_no) && (
                                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                                    {t.reference_no ? `Ref: ${t.reference_no}` : ""}
                                    {t.reference_no && t.cheque_no ? " • " : ""}
                                    {t.cheque_no ? `Chq: ${t.cheque_no}` : ""}
                                  </div>
                                )}
                              </td>
                              <td className="text-right font-mono whitespace-nowrap">
                                <span className={isCredit ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>
                                  {isCredit ? "+" : "−"} {fmt(amt)}
                                </span>
                                {Number(t.remaining_amount) > 0.01 && Number(t.allocated_amount) > 0 && (
                                  <div className="text-[10px] text-slate-400">
                                    Rem: {fmt(t.remaining_amount)}
                                  </div>
                                )}
                              </td>
                              <td className="min-w-[220px]">
                                {isMatched ? (
                                  <div className="space-y-1">
                                    <span className="badge badge-sm badge-success">{t.matching_status}</span>
                                    {(t.active_allocations || []).map((a) => (
                                      <div key={a.id} className="flex items-center justify-between gap-2 text-[11px] text-emerald-700 dark:text-emerald-300">
                                        <span className="font-mono font-semibold">
                                          {a.voucher_no} ({fmt(a.allocated_amount)})
                                        </span>
                                        {!isLocked && (
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveAllocation(a.id)}
                                            className="text-rose-600 hover:underline inline-flex items-center gap-0.5"
                                          >
                                            <Unlink size={11} /> Unlink
                                          </button>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ) : (t.suggested_allocations || []).length > 0 ? (
                                  <div className="space-y-1">
                                    {(t.suggested_allocations || []).map((a) => (
                                      <div
                                        key={a.id}
                                        className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2"
                                      >
                                        <span className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                                          Suggested: {a.voucher_no} ({fmt(a.allocated_amount)})
                                        </span>
                                        {!isLocked && (
                                          <button
                                            type="button"
                                            onClick={() => handleAcceptSuggestion(a.id)}
                                            className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0"
                                          >
                                            Accept
                                          </button>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="badge badge-sm badge-info">{t.matching_status || "UNMATCHED"}</span>
                                )}
                              </td>
                              <td className="text-right whitespace-nowrap">
                                {!isLocked && (
                                  <div className="inline-flex items-center gap-1">
                                    {t.remaining_amount > 0.01 && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setManualMatchModal(t);
                                            setManualMatchAmount(String(t.remaining_amount));
                                            setManualMatchVoucherId("");
                                          }}
                                          className="btn btn-primary btn-sm"
                                        >
                                          Match
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setJvModal(t);
                                            setJvType(t.classification_category || t.classification_suggested || "BANK_CHARGES");
                                            setJvNarration(`Bank Recon Adj: ${t.description || ""}`);
                                          }}
                                          className="btn btn-secondary btn-sm"
                                        >
                                          + JV
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setEditTxnModal({ ...t })}
                                      className="btn btn-secondary btn-sm p-2"
                                      title="Edit row"
                                    >
                                      <Edit3 size={14} />
                                    </button>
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
              <div className="flex items-center gap-2 flex-1 max-w-md">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    className="input w-full pl-8 text-xs"
                    placeholder="Search voucher, narration, cheque..."
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                  />
                </div>
                <select
                  className="select text-xs w-36"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="APPROVED">Posted</option>
                  <option value="DRAFT">Draft</option>
                  <option value="BOTH">All</option>
                </select>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>
                  Cleared: <strong className="text-slate-900 dark:text-slate-100">{clearedLedgerCount}</strong> of {transactions.length}
                </span>
                {fetchingTransactions && <RefreshCw size={14} className="animate-spin text-slate-400" />}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="table w-full text-xs">
                <thead>
                  <tr>
                    <th className="w-12">Clear</th>
                    <th>Date</th>
                    <th>Voucher No</th>
                    <th>Narration &amp; Account</th>
                    <th>Cheque No</th>
                    <th className="text-right">Debit</th>
                    <th className="text-right">Credit</th>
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
                      <tr key={tx.id || idx} className={tx.cleared ? "bg-emerald-50/40 dark:bg-emerald-950/10" : ""}>
                        <td>
                          <input
                            type="checkbox"
                            className="w-4 h-4 accent-[#0E3646] cursor-pointer"
                            checked={!!tx.cleared}
                            onChange={() => toggleCleared(tx)}
                            disabled={isLocked}
                          />
                        </td>
                        <td className="whitespace-nowrap">{tx.voucher_date?.slice(0, 10)}</td>
                        <td className="font-mono font-semibold">{tx.voucher_no}</td>
                        <td>
                          <div className="font-medium text-slate-800 dark:text-slate-100">{tx.narration || "—"}</div>
                          {tx.account_name && (
                            <div className="text-[11px] text-slate-400">{tx.account_name}</div>
                          )}
                        </td>
                        <td className="font-mono">{tx.checkNumber || "—"}</td>
                        <td className="text-right font-mono text-emerald-600 font-semibold">
                          {Number(tx.debit) > 0 ? fmt(tx.debit) : "—"}
                        </td>
                        <td className="text-right font-mono text-rose-600 font-semibold">
                          {Number(tx.credit) > 0 ? fmt(tx.credit) : "—"}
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
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              />
            </label>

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
                Advanced options (PDF password / bank format)
                {showAdvancedImport ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
              {showAdvancedImport && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-700">
                  <div>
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
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">PDF Password</label>
                    <input
                      type="password"
                      className="input w-full"
                      placeholder="Optional"
                      value={uploadPassword}
                      onChange={(e) => setUploadPassword(e.target.value)}
                    />
                  </div>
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
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl"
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
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl"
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
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl"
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
        <div className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden text-left">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Sparkles size={16} className="text-emerald-600" />
                Reconciliation Match Summary
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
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
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setActiveTab("matching");
                setTxnStatusFilter("MATCHED");
                setShowMatchSummaryModal(false);
              }}
              className="text-left rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 shadow-sm hover:border-emerald-300 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Value Matched
                </span>
                <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <TrendingUp size={16} />
                </span>
              </div>
              <div className="text-2xl font-extrabold text-emerald-600 mt-2">
                {metrics.valueMatchingPct ?? 0}%
              </div>
              <div className="text-xs text-slate-400 mt-1">
                {currencyCode} {fmt(metrics.valueMatched)} • {metrics.matchedTransactions || 0}/{metrics.totalBankTransactions || 0} txns
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("matching");
                setTxnStatusFilter("UNMATCHED");
                setShowMatchSummaryModal(false);
              }}
              className="text-left rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 shadow-sm hover:border-rose-300 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Unmatched Value
                </span>
                <span className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <TrendingDown size={16} />
                </span>
              </div>
              <div className="text-2xl font-extrabold text-rose-600 mt-2">
                {currencyCode} {fmt(metrics.valueRemainingUnmatched)}
              </div>
              <div className="text-xs text-slate-400 mt-1">
                {metrics.unmatchedBankTransactions || 0} bank • {metrics.unmatchedErpTransactions || 0} ERP unmatched
              </div>
            </button>

            <div
              className={`rounded-xl p-4 shadow-sm text-white ${
                isDiffZero
                  ? "bg-gradient-to-br from-emerald-500 to-emerald-600"
                  : "bg-gradient-to-br from-rose-500 to-rose-700"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white/85 uppercase tracking-wider">
                  Reconciliation Diff
                </span>
                <span className="w-8 h-8 rounded-lg bg-white/20 text-white flex items-center justify-center shrink-0">
                  <Scale size={16} />
                </span>
              </div>
              <div className="text-2xl font-extrabold text-white mt-2">
                {currencyCode} {fmt(diffVal)}
              </div>
              <div className="text-xs font-bold uppercase tracking-wider text-white/90 mt-1">
                {isDiffZero ? "RECONCILED" : "DIFFERENCE OUTSTANDING"}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveTab("matching");
                setTxnStatusFilter("PENDING_REVIEW");
                setShowMatchSummaryModal(false);
              }}
              className="text-left rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 shadow-sm hover:border-amber-300 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Review / Exceptions
                </span>
                <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <AlertTriangle size={16} />
                </span>
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-2">
                {(metrics.reviewRequiredCount || 0) + (metrics.openExceptionsCount || 0)}
              </div>
              <div className="text-xs text-slate-400 mt-1">
                {metrics.reviewRequiredCount || 0} review • {metrics.openExceptionsCount || 0} open exceptions
              </div>
            </button>
          </div>
        </div>
      </SwalModal>
    </div>
  );
}
