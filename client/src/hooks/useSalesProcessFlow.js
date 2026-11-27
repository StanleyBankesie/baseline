import { useEffect, useState } from "react";
import { api } from "../api/client.js";

export const SALES_FLOW_LABELS = {
  INVOICE_BEFORE_DELIVERY: "Workflow 1: Sales Order → Sales Invoice → Delivery",
  DELIVERY_BEFORE_INVOICE: "Workflow 2: Sales Order → Delivery → Sales Invoice",
  SIN_FIRST: "Workflow 3: Sales Issue Note → Sales Order → Sales Invoice",
};

export function useSalesProcessFlow() {
  const [salesFlow, setSalesFlow] = useState("INVOICE_BEFORE_DELIVERY");
  const [enableSinHybrid, setEnableSinHybrid] = useState(true);
  const [sinConversionTarget, setSinConversionTarget] = useState("BOTH");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/sales/process-flow")
      .then((res) => {
        if (!cancelled) {
          if (res.data?.sales_process_flow) {
            setSalesFlow(res.data.sales_process_flow);
          }
          if (res.data?.enable_sin_hybrid !== undefined) {
            setEnableSinHybrid(Boolean(res.data.enable_sin_hybrid));
          }
          if (res.data?.sin_conversion_target) {
            setSinConversionTarget(
              String(res.data.sin_conversion_target).toUpperCase(),
            );
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isSinEnabled = salesFlow === "SIN_FIRST" || enableSinHybrid;
  const showConvertSinForOrder =
    sinConversionTarget === "BOTH" || sinConversionTarget === "SALES_ORDER";
  const showConvertSinForInvoice =
    sinConversionTarget === "BOTH" || sinConversionTarget === "INVOICE";

  return {
    salesFlow,
    enableSinHybrid,
    isSinEnabled,
    sinConversionTarget,
    showConvertSinForOrder,
    showConvertSinForInvoice,
    loading,
  };
}
