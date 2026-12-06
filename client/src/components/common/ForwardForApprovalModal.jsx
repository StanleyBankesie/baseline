import React, { useMemo, useState } from "react";
import {
  Send,
  X,
  CheckCircle2,
  GitBranch,
  UserCheck,
  ArrowRight,
  RefreshCw,
  AlertTriangle,
  Search,
  ShieldCheck,
  Sparkles,
  FileText,
} from "lucide-react";

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Graphical Forward-for-Approval modal with visual workflow pipeline stepper,
 * interactive approver avatar cards, and document summary chips.
 */
export default function ForwardForApprovalModal({
  open,
  onClose,
  onSubmit,
  title = "Forward for Approval",
  subtitle = "Submit document into the approval workflow",
  documentLabel = "Document",
  documentNo = "",
  summaryItems = [],
  candidateWorkflow = null,
  workflowSteps = [],
  firstApprover = null,
  approverOptions = [],
  targetApproverId,
  onChangeTargetApprover,
  comments = "",
  onChangeComments,
  wfLoading = false,
  wfError = "",
  submitting = false,
  fallbackMessage = "No multi-level workflow assigned. Forwarding will route for direct supervisor approval.",
}) {
  const [approverSearch, setApproverSearch] = useState("");

  const normalizedApprovers = useMemo(() => {
    return (approverOptions || []).map((u) => ({
      id: Number(u.id),
      name: u.name || u.username || `User #${u.id}`,
      fullName: u.fullName || u.full_name || "",
      email: u.email || "",
      role: u.role || u.role_name || "",
    }));
  }, [approverOptions]);

  const effectiveApproverId =
    targetApproverId || (normalizedApprovers.length === 1 ? normalizedApprovers[0].id : null);

  const filteredApprovers = useMemo(() => {
    const q = approverSearch.trim().toLowerCase();
    if (!q) return normalizedApprovers;
    return normalizedApprovers.filter((u) =>
      `${u.name} ${u.fullName} ${u.email} ${u.role}`.toLowerCase().includes(q)
    );
  }, [normalizedApprovers, approverSearch]);

  if (!open) return null;

  const wfName =
    candidateWorkflow?.name ||
    candidateWorkflow?.workflow_name ||
    null;

  const stepsToRender =
    Array.isArray(workflowSteps) && workflowSteps.length > 0
      ? workflowSteps.map((s, idx) => ({
          order: s.step_order || s.stepOrder || idx + 1,
          name: s.step_name || s.stepName || `Step ${idx + 1}`,
          limit: s.approval_limit ?? s.approvalLimit ?? null,
          approverCount: Array.isArray(s.approvers)
            ? s.approvers.length
            : s.approver_user_id
              ? 1
              : 0,
        }))
      : firstApprover
        ? [
            {
              order: firstApprover.stepOrder || 1,
              name: firstApprover.stepName || "Step 1",
              limit: firstApprover.approvalLimit ?? null,
              approverCount: normalizedApprovers.length,
            },
          ]
        : [];

  return (
    <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm flex justify-center items-start p-4 sm:p-6 md:p-8 z-50 animate-fadeIn overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto sm:my-6 flex flex-col max-h-[92vh]">
        {/* Graphical Header */}
        <div className="shrink-0 relative overflow-hidden px-6 py-5 bg-gradient-to-r from-emerald-600 via-teal-600 to-brand-700 text-white">
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-inner shrink-0">
                <Send size={20} className="text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-bold tracking-tight">{title}</h3>
                  {documentNo && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-white/20 border border-white/25">
                      {documentNo}
                    </span>
                  )}
                </div>
                <p className="text-xs text-emerald-50/90 mt-0.5">{subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 transition-colors"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>

          {/* Summary Chips */}
          {summaryItems.length > 0 && (
            <div className="relative z-10 mt-4 flex flex-wrap gap-2">
              {summaryItems.map((item, idx) => (
                <div
                  key={idx}
                  className="px-3 py-1.5 rounded-xl bg-white/12 backdrop-blur-sm border border-white/20 text-[11px] flex items-center gap-1.5"
                >
                  <span className="text-emerald-100/80">{item.label}:</span>
                  <span className="font-semibold text-white">{item.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {wfError && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs rounded-xl flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{wfError}</span>
            </div>
          )}

          {/* Visual Approval Pipeline */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <GitBranch size={14} className="text-emerald-600 dark:text-emerald-400" />
                Approval Workflow Route
              </div>
              {wfLoading ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                  <RefreshCw size={12} className="animate-spin" /> Loading route...
                </span>
              ) : wfName ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <ShieldCheck size={12} /> {wfName}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                  Direct Routing
                </span>
              )}
            </div>

            {!wfLoading && stepsToRender.length > 0 ? (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {/* Originator Node */}
                <div className="shrink-0 flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xs">
                  <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
                    <FileText size={13} />
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Origin
                    </div>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {documentLabel}
                    </div>
                  </div>
                </div>

                {stepsToRender.map((step, idx) => {
                  const isNext = idx === 0;
                  return (
                    <React.Fragment key={step.order}>
                      <ArrowRight
                        size={15}
                        className={`shrink-0 ${
                          isNext ? "text-emerald-500" : "text-slate-300 dark:text-slate-600"
                        }`}
                      />
                      <div
                        className={`shrink-0 flex items-center gap-2.5 px-3 py-2 rounded-xl border transition-all ${
                          isNext
                            ? "bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 shadow-sm ring-2 ring-emerald-500/15"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 opacity-80"
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                            isNext
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                          }`}
                        >
                          {step.order}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                            {step.name}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {isNext ? "Next Approver" : "Pending"}
                            {step.limit != null && ` • Limit ${Number(step.limit).toLocaleString()}`}
                          </div>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            ) : (
              !wfLoading && (
                <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900 rounded-xl p-3">
                  {fallbackMessage}
                </div>
              )
            )}
          </div>

          {/* Interactive Approver Selector */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <UserCheck size={14} className="text-emerald-600" />
                Select Target Approver <span className="text-rose-500">*</span>
              </label>
              {normalizedApprovers.length > 4 && (
                <div className="relative w-full sm:w-56">
                  <Search size={13} className="absolute left-2.5 top-2 text-slate-400" />
                  <input
                    type="text"
                    value={approverSearch}
                    onChange={(e) => setApproverSearch(e.target.value)}
                    placeholder="Filter approvers..."
                    className="w-full pl-8 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}
            </div>

            {filteredApprovers.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-48 overflow-y-auto pr-1">
                {filteredApprovers.map((u) => {
                  const selected = Number(effectiveApproverId) === Number(u.id);
                  const displayName = u.fullName || u.name;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => onChangeTargetApprover?.(u.id)}
                      className={`text-left p-3 rounded-xl border transition-all flex items-center gap-3 ${
                        selected
                          ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/35 ring-2 ring-emerald-500/20 shadow-sm"
                          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70"
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          selected
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {getInitials(displayName)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {displayName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {u.email || (u.fullName ? `@${u.name}` : u.role || "Approver")}
                        </div>
                      </div>
                      {selected && (
                        <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-500 text-center">
                {wfLoading ? "Loading available approvers..." : "No matching approvers found."}
              </div>
            )}
          </div>

          {/* Comments + Quick Reason Chips */}
          {typeof onChangeComments === "function" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Sparkles size={13} className="text-amber-500" />
                  Comments / Justification (Optional)
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {["Urgent", "SLA Priority", "Budget Reviewed"].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        onChangeComments(comments ? `${comments} • ${tag}` : tag)
                      }
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={2}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5 text-xs resize-none focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                placeholder="Enter justification, urgency, or notes for the approver..."
                value={comments}
                onChange={(e) => onChangeComments(e.target.value)}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            {effectiveApproverId
              ? "Ready to route to selected approver"
              : "Select an approver to continue"}
          </span>
          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onSubmit}
              disabled={submitting || (normalizedApprovers.length > 0 && !effectiveApproverId)}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-sm inline-flex items-center gap-2 transition-all active:scale-95"
            >
              <Send size={14} />
              {submitting ? "Forwarding..." : "Forward for Approval"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
