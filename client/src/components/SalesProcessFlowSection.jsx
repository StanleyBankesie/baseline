import React, { useEffect, useState } from "react";
import { api } from "../api/client.js";
import { toast } from "react-toastify";
import { GitBranch, Save, CheckCircle2 } from "lucide-react";

const FLOW_OPTIONS = [
  {
    value: "INVOICE_BEFORE_DELIVERY",
    title: "Option 1: Invoice Before Delivery",
    sequence: "Sales Order → Sales Invoice → Delivery",
    description:
      "The organization creates a Sales Order, generates the Sales Invoice, and subsequently processes the physical delivery of goods.",
  },
  {
    value: "DELIVERY_BEFORE_INVOICE",
    title: "Option 2: Delivery Before Invoice",
    sequence: "Sales Order → Delivery → Sales Invoice",
    description:
      "The organization creates a Sales Order, delivers the goods to the customer (deducting inventory), and subsequently generates the Sales Invoice.",
  },
];

export default function SalesProcessFlowSection() {
  const [selectedFlow, setSelectedFlow] = useState("INVOICE_BEFORE_DELIVERY");
  const [savedFlow, setSavedFlow] = useState("INVOICE_BEFORE_DELIVERY");
  const [enableSinHybrid, setEnableSinHybrid] = useState(true);
  const [savedSinHybrid, setSavedSinHybrid] = useState(true);
  const [sinConversionTarget, setSinConversionTarget] = useState("BOTH");
  const [savedSinConversionTarget, setSavedSinConversionTarget] = useState("BOTH");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadConfig = async () => {
    try {
      setLoading(true);
      const res = await api.get("/admin/settings/sales-process-flow");
      const rawFlow = res.data?.data?.sales_process_flow || "INVOICE_BEFORE_DELIVERY";
      const flow = rawFlow === "SIN_FIRST" ? "INVOICE_BEFORE_DELIVERY" : rawFlow;
      const hybrid =
        rawFlow === "SIN_FIRST"
          ? true
          : res.data?.data?.enable_sin_hybrid === undefined
          ? true
          : Boolean(res.data?.data?.enable_sin_hybrid);
      const target = String(res.data?.data?.sin_conversion_target || "BOTH").toUpperCase();
      setSelectedFlow(flow);
      setSavedFlow(flow);
      setEnableSinHybrid(hybrid);
      setSavedSinHybrid(hybrid);
      setSinConversionTarget(target);
      setSavedSinConversionTarget(target);
    } catch (err) {
      console.warn("Failed to load sales process flow:", err?.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const hasChanges =
    selectedFlow !== savedFlow ||
    enableSinHybrid !== savedSinHybrid ||
    sinConversionTarget !== savedSinConversionTarget;

  const handleSave = async () => {
    if (!hasChanges) {
      return toast.info("No changes to save.");
    }
    const opt = FLOW_OPTIONS.find((o) => o.value === selectedFlow);
    if (
      !window.confirm(
        `Save Sales Process Flow configuration "${opt?.title}" (${opt?.sequence})?${
          selectedFlow !== "SIN_FIRST" && enableSinHybrid
            ? "\nHybrid Mode: Sales Issue Note (SIN) pre-order releases will also be enabled alongside this workflow."
            : ""
        }\n\nThis applies to new transactions only.`,
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      await api.post("/admin/settings/sales-process-flow", {
        sales_process_flow: selectedFlow,
        enable_sin_hybrid: selectedFlow === "SIN_FIRST" ? true : enableSinHybrid,
        sin_conversion_target: sinConversionTarget,
      });
      toast.success("Sales Process Flow configuration saved");
      await loadConfig();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update Sales Process Flow");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900">
      <div className="card-header border-b border-slate-100 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400">
            <GitBranch className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-white">
              Sales Process Flow Configuration
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select the default sales document sequence for this company. Option 3 (SIN) can also run in hybrid mode alongside Option 1 or Option 2.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={saving || loading || !hasChanges}
          onClick={handleSave}
          className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Save Configuration"}
        </button>
      </div>

      <div className="card-body p-5 space-y-4">
        {loading ? (
          <div className="text-sm text-slate-500 py-4">Loading configuration...</div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3">
              {FLOW_OPTIONS.map((opt) => {
                const active = selectedFlow === opt.value;
                const isCurrentSaved = savedFlow === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                      active
                        ? "border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/20"
                        : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                    }`}
                  >
                    <input
                      type="radio"
                      name="sales_process_flow"
                      value={opt.value}
                      checked={active}
                      onChange={() => setSelectedFlow(opt.value)}
                      className="radio radio-success radio-sm mt-1"
                    />
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-slate-800 dark:text-slate-100">
                          {opt.title}
                        </span>
                        <span className="px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-600 text-xs font-mono text-slate-700 dark:text-slate-200">
                          {opt.sequence}
                        </span>
                        {isCurrentSaved && (
                          <span className="bg-emerald-600 text-white px-2.5 py-0.5 rounded-full text-xs font-semibold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                        {opt.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>

            {true && (
              <label className="flex items-start gap-3 p-4 rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/10 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableSinHybrid}
                  onChange={(e) => setEnableSinHybrid(e.target.checked)}
                  className="checkbox checkbox-sm checkbox-warning mt-0.5"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-800 dark:text-slate-100">
                      Hybrid Mode: Enable Sales Issue Note (SIN) alongside {selectedFlow === "DELIVERY_BEFORE_INVOICE" ? "Option 2" : "Option 1"}
                    </span>
                    {savedSinHybrid && (
                      <span className="bg-amber-500 text-slate-950 px-2 py-0.5 rounded-full text-[11px] font-semibold">
                        Hybrid Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    Allows the warehouse to issue goods before a Sales Order using Sales Issue Notes (SIN) while standard Sales Orders continue following {selectedFlow === "DELIVERY_BEFORE_INVOICE" ? "Sales Order → Delivery → Sales Invoice" : "Sales Order → Sales Invoice → Delivery"}.
                  </p>
                </div>
              </label>
            )}

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
              <div>
                <h3 className="font-semibold text-sm text-slate-800 dark:text-slate-100">
                  Convert SIN Visibility
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Choose where the &quot;Convert Sales Issue&quot; action should appear for converting posted Sales Issue Notes.
                </p>
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                {[
                  { value: "BOTH", label: "Both Sales Order & Invoice" },
                  { value: "SALES_ORDER", label: "Sales Order Only" },
                  { value: "INVOICE", label: "Sales Invoice Only" },
                ].map((opt) => (
                  <label
                    key={opt.value}
                    className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700 dark:text-slate-200"
                  >
                    <input
                      type="radio"
                      name="sin_conversion_target"
                      value={opt.value}
                      checked={sinConversionTarget === opt.value}
                      onChange={() => setSinConversionTarget(opt.value)}
                      className="radio radio-primary radio-xs"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
