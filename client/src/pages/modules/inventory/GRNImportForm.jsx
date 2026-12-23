import {
  Send,
  Eye,
  X as LucideX,
  ArrowLeft,
  FileText,
  Receipt,
  Ship,
  Package,
  Plus,
} from "lucide-react";
/**
 * @fileoverview GRNImportForm component.
 * Provides functionality for GRNImportForm.
 */

import React, {
  useEffect,
  useMemo,
  useState,
  useRef,
  useCallback,
} from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { toast } from "react-toastify";

import { api } from "api/client";
import { useUoms } from "@/hooks/useUoms";
import UnitConversionModal from "@/components/UnitConversionModal";
import { filterByPrefix } from "@/utils/searchUtils.js";
import { usePermission } from "@/auth/PermissionContext.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

function toISODate(v) {
  if (!v) return "";
  try {
    return new Date(v).toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function GRNImportForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = id === "new";
  const { hasExceptional } = usePermission();
  const [searchParams] = useSearchParams();
  const mode = (searchParams.get("mode") || "").toLowerCase();
  const isView = !isNew && mode === "view";

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showForwardModal, setShowForwardModal] = useState(false);
  const [forwardComments, setForwardComments] = useState("");
  const [wfLoading, setWfLoading] = useState(false);
  const [wfError, setWfError] = useState("");
  const [candidateWorkflow, setCandidateWorkflow] = useState(null);
  const [firstApprover, setFirstApprover] = useState(null);
  const [workflowSteps, setWorkflowSteps] = useState([]);
  const [submittingForward, setSubmittingForward] = useState(false);
  const [workflowsCache, setWorkflowsCache] = useState(null);
  const [targetApproverId, setTargetApproverId] = useState(null);

  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [portClearances, setPortClearances] = useState([]);
  const { uoms, loading: uomsLoading } = useUoms();
  const [standardPrices, setStandardPrices] = useState([]);
  const [unitConversions, setUnitConversions] = useState([]);
  const [shippingAdvices, setShippingAdvices] = useState([]);
  const [importShipments, setImportShipments] = useState([]);
  const [ports, setPorts] = useState([]);
  const [shippingAgents, setShippingAgents] = useState([]);
  const [defaultDueDays, setDefaultDueDays] = useState(null);
  const [itemQueries, setItemQueries] = useState({});
  const adviceById = useMemo(() => {
    const m = new Map();
    for (const sa of Array.isArray(shippingAdvices) ? shippingAdvices : []) {
      m.set(String(sa.id), sa);
    }
    return m;
  }, [shippingAdvices]);
  const [convModal, setConvModal] = useState({
    open: false,
    itemId: null,
    defaultUom: "",
    currentUom: "",
    lineIdx: null,
  });
  const allowPoPopulateRef = useRef(isNew);

  const [formData, setFormData] = useState({
    grn_no: "",
    grn_date: toISODate(new Date()),
    supplier_id: "",
    warehouse_id: "",
    po_id: "",
    port_clearance_id: "", // For referencing
    import_shipment_id: searchParams.get("import_shipment_id") || "",
    pipeline_id: "",
    invoice_no: "",
    invoice_date: "",
    invoice_amount: "",
    invoice_due_date: "",
    delivery_number: "",
    delivery_date: "",
    bill_of_lading: "",
    customs_entry_no: "",
    shipping_company: "",
    port_of_entry: "",
    status: "DRAFT",
    auto_create_bill: true,
    remarks: "",
    details: [],
  });

  const importShipmentsForSelectedSupplier = useMemo(() => {
    const supplierId = String(formData.supplier_id || "");
    const list = Array.isArray(importShipments) ? importShipments : [];
    if (!supplierId) return [];
    return list.filter((sh) => String(sh.supplier_id || "") === supplierId);
  }, [importShipments, formData.supplier_id]);

  const portClearancesForSelectedSupplier = useMemo(() => {
    const supplierId = String(formData.supplier_id || "");
    const poId = String(formData.po_id || "");
    const list = Array.isArray(portClearances) ? portClearances : [];
    if (!supplierId) return [];
    return list.filter((pc) => {
      const sa = adviceById.get(String(pc.advice_id || pc.adviceId || ""));
      if (!sa) return false;
      if (String(sa.supplier_id || "") !== supplierId) return false;
      if (poId && String(sa.po_id || "") !== poId) return false;
      return true;
    });
  }, [portClearances, formData.supplier_id, formData.po_id, adviceById]);

  const defaultUomCode = useMemo(() => {
    const list = Array.isArray(uoms) ? uoms : [];
    const pcs =
      list.find((u) => String(u.uom_code || "").toUpperCase() === "PCS") ||
      list[0];
    if (pcs && pcs.uom_code) return pcs.uom_code;
    return "PCS";
  }, [uoms]);

  const itemSelectOptions = useMemo(
    () =>
      Array.isArray(items)
        ? items.map((i) => ({
            value: String(i.id),
            label: `${i.item_code || ""} - ${i.item_name || ""}`,
          }))
        : [],
    [items],
  );

  const pickStandardCost = useCallback(
    (productId, uom) => {
      const list = Array.isArray(standardPrices) ? standardPrices : [];
      const pid = String(productId || "");
      const u = uom ? String(uom) : "";
      const filtered = list
        .filter(
          (p) =>
            String(p.product_id) === pid &&
            (u ? String(p.uom || "") === u : true),
        )
        .sort((a, b) => {
          const ad = a.effective_date
            ? new Date(a.effective_date).getTime()
            : 0;
          const bd = b.effective_date
            ? new Date(b.effective_date).getTime()
            : 0;
          return (
            bd - ad ||
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
        });
      if (filtered.length > 0 && filtered[0].cost_price != null) {
        return String(filtered[0].cost_price);
      }
      const any = list
        .filter((p) => String(p.product_id) === pid)
        .sort((a, b) => {
          const ad = a.effective_date
            ? new Date(a.effective_date).getTime()
            : 0;
          const bd = b.effective_date
            ? new Date(b.effective_date).getTime()
            : 0;
          return (
            bd - ad ||
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
        });
      return any.length > 0 && any[0].cost_price != null
        ? String(any[0].cost_price)
        : (() => {
            const it = (Array.isArray(items) ? items : []).find(
              (i) => String(i.id) === pid,
            );
            return it && it.cost_price != null ? String(it.cost_price) : "";
          })();
    },
    [standardPrices, items],
  );

  useEffect(() => {
    let mounted = true;
    setError("");

    Promise.all([
      api.get("/inventory/items"),
      api.get("/purchase/suppliers"),
      api.get("/inventory/warehouses"),
      api.get("/purchase/orders"),
      api.get("/purchase/port-clearances"),
      api.get("/purchase/shipping-advices"),
      api.get("/sales/prices/standard"),
      api.get("/inventory/unit-conversions"),
      api.get("/purchase/import-shipments", { params: { limit: 200 } }).catch(() => ({ data: { items: [] } })),
      api.get("/purchase/ports", { params: { active: "true" } }).catch(() => ({ data: { items: [] } })),
      api.get("/purchase/shipping-agents", { params: { active: "true" } }).catch(() => ({ data: { items: [] } })),
      api.get("/purchase/setup").catch(() => ({ data: {} })),
    ])
      .then(
        ([
          itemsRes,
          suppliersRes,
          whRes,
          poRes,
          pcRes,
          saRes,
          stdRes,
          convRes,
          ishRes,
          portsRes,
          agentsRes,
          setupRes,
        ]) => {
          if (!mounted) return;
          setItems(
            Array.isArray(itemsRes.data?.items) ? itemsRes.data.items : [],
          );
          setSuppliers(
            Array.isArray(suppliersRes.data?.items)
              ? suppliersRes.data.items
              : [],
          );
          setWarehouses(
            Array.isArray(whRes.data?.items) ? whRes.data.items : [],
          );
          const allPOs = Array.isArray(poRes.data?.items)
            ? poRes.data.items
            : [];
          const importPOs = allPOs.filter(
            (po) => String(po.po_type || "").toUpperCase() === "IMPORT",
          );
          const allPCs = Array.isArray(pcRes.data?.items)
            ? pcRes.data.items
            : [];
          const allSAs = Array.isArray(saRes.data?.items)
            ? saRes.data.items
            : [];
          setShippingAdvices(allSAs);
          const clearedPCs = allPCs.filter(
            (pc) => String(pc.status || "").toUpperCase() === "CLEARED",
          );
          const clearedPoIds = new Set(
            clearedPCs
              .map((pc) => {
                const aid = pc.advice_id || pc.adviceId;
                const sa =
                  aid != null
                    ? allSAs.find((s) => String(s.id) === String(aid))
                    : null;
                return sa && sa.po_id != null ? String(sa.po_id) : null;
              })
              .filter((v) => v != null),
          );
          const eligiblePOs = importPOs.filter((po) =>
            clearedPoIds.has(String(po.id)),
          );
          setPurchaseOrders(eligiblePOs);
          setPortClearances(clearedPCs);
          setStandardPrices(
            Array.isArray(stdRes.data?.items) ? stdRes.data.items : [],
          );
          setUnitConversions(
            Array.isArray(convRes.data?.items) ? convRes.data.items : [],
          );
          const allIsh = Array.isArray(ishRes?.data?.items) ? ishRes.data.items : [];
          setImportShipments(
            isNew
              ? allIsh.filter((sh) => !["DRAFT", "CANCELLED", "FULLY_RECEIVED"].includes(String(sh.status || "").toUpperCase()))
              : allIsh,
          );
          setPorts(
            Array.isArray(portsRes?.data?.items) ? portsRes.data.items : [],
          );
          setShippingAgents(
            Array.isArray(agentsRes?.data?.items) ? agentsRes.data.items : [],
          );
          const dueDaysRaw = setupRes?.data?.default_due_days;
          if (
            dueDaysRaw !== null &&
            dueDaysRaw !== undefined &&
            dueDaysRaw !== "" &&
            Number.isFinite(Number(dueDaysRaw))
          ) {
            setDefaultDueDays(Number(dueDaysRaw));
          }
          if (isNew) {
            api
              .get("/inventory/grn/po-summary")
              .then((sumRes) => {
                const summary = Array.isArray(sumRes.data?.items)
                  ? sumRes.data.items
                  : [];
                const fullPoIds = new Set(
                  summary
                    .filter(
                      (s) =>
                        Number(s.total_accepted) >= Number(s.total_ordered),
                    )
                    .map((s) => String(s.po_id)),
                );
                setPurchaseOrders((prev) =>
                  prev
                    .filter((po) => !fullPoIds.has(String(po.id)))
                    .filter((po) => clearedPoIds.has(String(po.id))),
                );
              })
              .catch(() => {});
            api
              .get("/inventory/grn", { params: { grn_type: "IMPORT" } })
              .then((grnRes) => {
                const grnItems = Array.isArray(grnRes.data?.items)
                  ? grnRes.data.items
                  : [];
                const usedPcIds = new Set(
                  grnItems
                    .map((g) => g.port_clearance_id || g.port_clearanceId)
                    .filter((v) => v != null)
                    .map((v) => String(v)),
                );
                setPortClearances((prev) =>
                  prev
                    .filter((pc) => !usedPcIds.has(String(pc.id)))
                    .filter(
                      (pc) =>
                        String(pc.status || "").toUpperCase() === "CLEARED",
                    ),
                );
              })
              .catch(() => {});
          }
        },
      )
      .catch((e) => {
        if (!mounted) return;
        setError(e?.response?.data?.message || "Failed to load lookups");
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isNew) return;
    api
      .get("/purchase/grns/next-no?type=IMPORT")
      .then((res) => {
        if (res.data?.nextNo) {
          setFormData((prev) => ({ ...prev, grn_no: res.data.nextNo }));
        }
      })
      .catch(console.error);
  }, [isNew]);

  // --- Handle Port Clearance Selection ---
  useEffect(() => {
    if (!formData.port_clearance_id) return;

    // Fetch Port Clearance details
    api
      .get(`/purchase/port-clearances/${formData.port_clearance_id}`)
      .then((res) => {
        const pc = res.data?.item;
        if (!pc) return;

        // Update fields from PC
        setFormData((prev) => ({
          ...prev,
          customs_entry_no: pc.customs_entry_no || prev.customs_entry_no,
        }));

        // If we have advice_id, fetch SA to get PO and BL
        if (pc.advice_id) {
          api
            .get(`/purchase/shipping-advices/${pc.advice_id}`)
            .then((saRes) => {
              const sa = saRes.data?.item;
              if (sa) {
                setFormData((prev) => ({
                  ...prev,
                  po_id: sa.po_id ? String(sa.po_id) : prev.po_id,
                  bill_of_lading: sa.bill_of_lading || prev.bill_of_lading,
                  shipping_company: sa.vessel_name || prev.shipping_company,
                  // shipping_company in GRN is text, SA has vessel_name.
                }));

                if (sa.po_id) {
                  api
                    .get(`/purchase/orders/${sa.po_id}`)
                    .then((poRes) => {
                      const po = poRes.data?.item;
                      if (po) {
                        setFormData((prev) => ({
                          ...prev,
                          supplier_id: po.supplier_id
                            ? String(po.supplier_id)
                            : prev.supplier_id,
                          warehouse_id: po.warehouse_id
                            ? String(po.warehouse_id)
                            : prev.warehouse_id,
                        }));
                      }
                    })
                    .catch(console.error);
                }
              }
            })
            .catch(console.error);
        }
      })
      .catch(console.error);
  }, [formData.port_clearance_id]);

  // --- Auto-populate Port Clearance when PO is selected (via SA linkage) ---
  useEffect(() => {
    const poId = String(formData.po_id || "");
    if (!poId) return;
    const list = Array.isArray(portClearances) ? portClearances : [];
    const candidates = list.filter((pc) => {
      const sa = adviceById.get(String(pc.advice_id || pc.adviceId || ""));
      return (
        String(pc.status || "").toUpperCase() === "CLEARED" &&
        sa &&
        String(sa.po_id || "") === poId
      );
    });
    if (candidates.length > 0) {
      const chosen = [...candidates].sort((a, b) => {
        const ad = a.clearance_date ? new Date(a.clearance_date).getTime() : 0;
        const bd = b.clearance_date ? new Date(b.clearance_date).getTime() : 0;
        return bd - ad;
      })[0];
      setFormData((prev) => ({
        ...prev,
        port_clearance_id: String(chosen.id),
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        port_clearance_id: "",
      }));
    }
  }, [formData.po_id, portClearances, adviceById]);

  useEffect(() => {
    if (isNew) return;

    let mounted = true;
    setLoading(true);
    setError("");

    api
      .get(`/inventory/grn/${id}`)
      .then((res) => {
        if (!mounted) return;
        const g = res.data?.item;
        const details = Array.isArray(g?.details) ? g.details : [];
        if (!g) return;

        setFormData({
          grn_no: g.grn_no || "",
          grn_date: toISODate(g.grn_date),
          supplier_id: g.supplier_id ? String(g.supplier_id) : "",
          warehouse_id: g.warehouse_id ? String(g.warehouse_id) : "",
          po_id: g.po_id ? String(g.po_id) : "",
          port_clearance_id: g.port_clearance_id
            ? String(g.port_clearance_id)
            : "",
          import_shipment_id: g.import_shipment_id
            ? String(g.import_shipment_id)
            : "",
          pipeline_id: g.pipeline_id ? String(g.pipeline_id) : "",
          invoice_no: g.invoice_no || "",
          invoice_date: toISODate(g.invoice_date),
          invoice_amount:
            g.invoice_amount != null ? String(g.invoice_amount) : "",
          invoice_due_date: toISODate(g.invoice_due_date),
          delivery_number: g.delivery_number || "",
          delivery_date: toISODate(g.delivery_date),
          bill_of_lading: g.bill_of_lading || "",
          customs_entry_no: g.customs_entry_no || "",
          shipping_company: g.shipping_company || "",
          port_of_entry: g.port_of_entry || "",
          status: g.status || "DRAFT",
          auto_create_bill: Boolean(g.auto_create_bill),
          remarks: g.remarks || "",
          details: details.map((d) => ({
            item_id: d.item_id ? String(d.item_id) : "",
            import_shipment_item_id: d.import_shipment_item_id || null,
            qty_ordered: d.qty_ordered ?? "",
            input_qty: d.input_qty ?? d.qty_received ?? "",
            input_uom: d.input_uom || d.uom || "",
            qty_received: d.qty_received ?? "",
            qty_accepted: d.qty_accepted ?? "",
            qty_rejected: d.qty_rejected ?? "",
            uom: d.uom || "",
            unit_price: d.unit_price != null ? String(d.unit_price) : "",
            amount:
              d.line_amount != null
                ? String(d.line_amount)
                : (() => {
                    const up = d.unit_price != null ? Number(d.unit_price) : 0;
                    const qa =
                      d.qty_accepted != null
                        ? Number(d.qty_accepted)
                        : d.qty_received != null
                          ? Number(d.qty_received)
                          : d.qty_ordered != null
                            ? Number(d.qty_ordered)
                            : 0;
                    return String(Number(qa || 0) * Number(up || 0));
                  })(),
            batch_serial: d.batch_serial || d.batch_number || "",
            mfg_date: toISODate(d.mfg_date),
            expiry_date: toISODate(d.expiry_date),
            inspection_status: d.inspection_status || "PENDING",
            line_remarks: d.remarks || "",
          })),
        });
        allowPoPopulateRef.current = false;
        if (g.po_id) {
          api
            .get(`/purchase/orders/${g.po_id}`)
            .then((poRes) => {
              const po = poRes.data?.item;
              if (!po) return;
              setPurchaseOrders((prev) => {
                const exists = prev.some((p) => String(p.id) === String(po.id));
                if (exists) return prev;
                return [...prev, po];
              });
            })
            .catch(() => {});
        }
      })
      .catch((e) => {
        if (!mounted) return;
        setError(e?.response?.data?.message || "Failed to load GRN");
      })
      .finally(() => {
        if (!mounted) return;
        setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [id, isNew]);

  const itemById = useMemo(() => {
    const m = new Map();
    for (const it of items) m.set(String(it.id), it);
    return m;
  }, [items]);
  const conversionByKey = useMemo(() => {
    const m = new Map();
    for (const c of Array.isArray(unitConversions) ? unitConversions : []) {
      if (!Number(c.is_active)) continue;
      const key = `${c.item_id}|${c.from_uom}|${c.to_uom}`;
      const factor = Number(c.conversion_factor || 0);
      if (Number.isFinite(factor) && factor > 0) m.set(key, factor);
    }
    return m;
  }, [unitConversions]);
  const standardPriceByProduct = useMemo(() => {
    const m = new Map();
    for (const p of Array.isArray(standardPrices) ? standardPrices : []) {
      const key = String(p.product_id);
      if (!m.has(key)) m.set(key, p);
    }
    return m;
  }, [standardPrices]);

  const addLine = () => {
    const newIdx = formData.details.length;
    setFormData((prev) => ({
      ...prev,
      details: [
        ...prev.details,
        {
          item_id: "",
          qty_ordered: "",
          input_qty: "",
          input_uom: defaultUomCode ? String(defaultUomCode) : "",
          qty_received: "",
          uom: defaultUomCode ? String(defaultUomCode) : "",
          unit_price: "",
        },
      ],
    }));
    setItemQueries((prev) => ({ ...prev, [newIdx]: "" }));
  };

  const removeLine = (idx) => {
    setFormData((prev) => ({
      ...prev,
      details: prev.details.filter((_, i) => i !== idx),
    }));
  };

  const updateLine = (idx, patch) => {
    setFormData((prev) => {
      const details = prev.details.map((d, i) =>
        i === idx ? { ...d, ...patch } : d,
      );
      let row = details[idx];
      if (
        Object.prototype.hasOwnProperty.call(patch, "qty_ordered") &&
        (row.qty_received === "" || row.qty_received == null)
      ) {
        row = { ...row, qty_received: patch.qty_ordered };
        details[idx] = row;
      }
      const directReceived =
        Object.prototype.hasOwnProperty.call(patch, "qty_received_direct") &&
        patch.qty_received_direct != null &&
        Number.isFinite(Number(patch.qty_received_direct))
          ? Number(patch.qty_received_direct)
          : null;
      if (Object.prototype.hasOwnProperty.call(patch, "item_id")) {
        const it = itemById.get(String(patch.item_id));
        const nextUom =
          (it?.uom && String(it.uom)) ||
          (row.uom && String(row.uom)) ||
          (defaultUomCode ? String(defaultUomCode) : "");
        const nextUnitPrice = String(it?.cost_price ?? "");
        row = {
          ...row,
          uom: nextUom,
          input_uom: nextUom,
          input_qty: "",
          qty_received: "",
          qty_accepted: "",
          unit_price: nextUnitPrice,
        };
        details[idx] = row;
      }
      const defaultUom =
        (row.uom && String(row.uom)) ||
        (defaultUomCode ? String(defaultUomCode) : "");
      const inputUom =
        row.input_uom && String(row.input_uom)
          ? String(row.input_uom)
          : defaultUom;
      const hasInputQty = !(row.input_qty === "" || row.input_qty == null);
      const inputQty = hasInputQty ? Number(row.input_qty) : null;
      const fallbackQty =
        !hasInputQty && Number.isFinite(Number(row.qty_received))
          ? Number(row.qty_received)
          : null;
      let baseQty =
        inputQty != null && Number.isFinite(inputQty) ? inputQty : fallbackQty;
      if (directReceived != null) {
        baseQty = directReceived;
      }
      if (
        directReceived == null &&
        baseQty != null &&
        inputUom &&
        defaultUom &&
        inputUom !== defaultUom
      ) {
        const key = `${row.item_id}|${inputUom}|${defaultUom}`;
        const factor = conversionByKey.get(key);
        if (Number.isFinite(factor) && factor > 0) {
          baseQty = baseQty * factor;
        }
      }
      const nextReceived =
        baseQty != null && Number.isFinite(baseQty) ? baseQty : "";
      const unitPrice = row.unit_price === "" ? 0 : Number(row.unit_price || 0);
      const qtyAccepted =
        row.qty_accepted === "" || row.qty_accepted == null
          ? null
          : Number(row.qty_accepted || 0);
      const qtyReceived =
        nextReceived === "" || nextReceived == null
          ? null
          : Number(nextReceived || 0);
      const qtyOrdered =
        row.qty_ordered === "" || row.qty_ordered == null
          ? null
          : Number(row.qty_ordered || 0);
      const effectiveQty =
        (qtyAccepted != null ? qtyAccepted : null) ??
        (qtyReceived != null ? qtyReceived : null) ??
        (qtyOrdered != null ? qtyOrdered : 0);
      details[idx] = {
        ...row,
        uom: defaultUom,
        input_uom: inputUom,
        qty_received: nextReceived,
        qty_accepted:
          row.qty_accepted === "" || row.qty_accepted == null
            ? nextReceived
            : row.qty_accepted,
        amount: String(Number(effectiveQty || 0) * unitPrice),
      };
      return { ...prev, details };
    });
  };
  useEffect(() => {
    if (!isNew || defaultDueDays === null) return;
    const baseStr = formData.invoice_date || formData.grn_date;
    if (!baseStr) return;
    const d = new Date(`${String(baseStr).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return;
    d.setDate(d.getDate() + Math.trunc(defaultDueDays));
    const computed = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    setFormData((prev) =>
      prev.invoice_due_date === computed
        ? prev
        : { ...prev, invoice_due_date: computed }
    );
  }, [isNew, defaultDueDays, formData.invoice_date, formData.grn_date]);

  useEffect(() => {
    if (!isNew || !formData.import_shipment_id) return;
    let mounted = true;
    setLoading(true);
    api
      .get(`/purchase/import-shipments/${formData.import_shipment_id}`)
      .then((res) => {
        if (!mounted) return;
        const sh = res.data?.item;
        if (!sh) return;
        const sItems = Array.isArray(sh.items) ? sh.items : [];
        setFormData((prev) => ({
          ...prev,
          supplier_id: sh.supplier_id ? String(sh.supplier_id) : prev.supplier_id,
          pipeline_id: sh.pipeline_id ? String(sh.pipeline_id) : prev.pipeline_id,
          po_id: "",
          port_clearance_id: "",
          bill_of_lading: sh.bill_of_lading_no || sh.bl_awb_no || "",
          shipping_company: sh.shipping_agent || prev.shipping_company,
          port_of_entry: sh.port_of_destination || prev.port_of_entry,
          details: sItems
            .filter((it) => Number(it.remaining_to_receive_qty ?? it.shipped_qty ?? 0) > 0)
            .map((it) => {
              const rem = Number(it.remaining_to_receive_qty ?? it.shipped_qty ?? 0);
              const up = Number(it.unit_price || 0);
              return {
                import_shipment_item_id: it.id,
                item_id: it.item_id ? String(it.item_id) : "",
                qty_ordered: rem,
                input_qty: "",
                input_uom: it.uom || "PCS",
                qty_received: rem,
                qty_accepted: rem,
                qty_rejected: 0,
                uom: it.uom || "PCS",
                unit_price: String(up),
                amount: String(rem * up),
                batch_serial: "",
                mfg_date: "",
                expiry_date: "",
                inspection_status: "PENDING",
                line_remarks: "",
              };
            }),
        }));
      })
      .catch((e) => {
        setError(e?.response?.data?.message || "Failed to load Import Shipment details");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [isNew, formData.import_shipment_id]);

  useEffect(() => {
    if (!formData.po_id || !allowPoPopulateRef.current) return;

    let mounted = true;
    setLoading(true);
    api
      .get(`/purchase/orders/${formData.po_id}`)
      .then((res) => {
        if (!mounted) return;
        const po = res.data?.item;
        const details = Array.isArray(res.data?.item?.details)
          ? res.data.item.details
          : [];
        if (!po) return;
        setFormData((prev) => ({
          ...prev,
          supplier_id: po.supplier_id
            ? String(po.supplier_id)
            : prev.supplier_id,
          details: details.map((d) => {
            const it = items.find((i) => String(i.id) === String(d.item_id));
            const fallbackUom =
              (it?.uom && String(it.uom)) ||
              (defaultUomCode ? String(defaultUomCode) : "");
            return {
              item_id: d.item_id ? String(d.item_id) : "",
              qty_ordered: d.qty ?? "",
              input_qty: "",
              input_uom: fallbackUom,
              qty_received: d.qty ?? "",
              qty_accepted: "",
              qty_rejected: "",
              uom: fallbackUom,
              unit_price: String(it?.cost_price ?? ""),
              amount: "",
              batch_serial: "",
              mfg_date: "",
              expiry_date: "",
              inspection_status: "PENDING",
              line_remarks: "",
            };
          }),
        }));
      })
      .catch((e) => {
        setError(e?.response?.data?.message || "Failed to load PO details");
      })
      .finally(() => {
        if (!mounted) return;
        setLoading(false);
      });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.po_id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    try {
      const payload = {
        grn_no: formData.grn_no || null,
        grn_date: formData.grn_date,
        grn_type: "IMPORT",
        supplier_id: formData.supplier_id ? Number(formData.supplier_id) : null,
        warehouse_id: formData.warehouse_id
          ? Number(formData.warehouse_id)
          : null,
        po_id: formData.po_id ? Number(formData.po_id) : null,
        import_shipment_id: formData.import_shipment_id ? Number(formData.import_shipment_id) : null,
        pipeline_id: formData.pipeline_id ? Number(formData.pipeline_id) : null,
        invoice_no: formData.invoice_no || null,
        invoice_date: formData.invoice_date || null,
        invoice_amount:
          formData.invoice_amount === "" || formData.invoice_amount == null
            ? null
            : Number(formData.invoice_amount),
        invoice_due_date: formData.invoice_due_date || null,
        delivery_number: formData.delivery_number || null,
        delivery_date: formData.delivery_date || null,
        bill_of_lading: formData.bill_of_lading || null,
        customs_entry_no: formData.customs_entry_no || null,
        shipping_company: formData.shipping_company || null,
        port_of_entry: formData.port_of_entry || null,
        remarks: formData.remarks || null,
        auto_create_bill: Boolean(formData.auto_create_bill),
        details: (formData.details || []).map((d) => ({
          item_id: d.item_id ? Number(d.item_id) : null,
          import_shipment_item_id: d.import_shipment_item_id ? Number(d.import_shipment_item_id) : null,
          qty_ordered: d.qty_ordered === "" ? null : Number(d.qty_ordered),
          qty_received: d.qty_received === "" ? null : Number(d.qty_received),
          qty_accepted: d.qty_accepted === "" ? null : Number(d.qty_accepted),
          qty_rejected: d.qty_rejected === "" || d.qty_rejected == null ? 0 : Number(d.qty_rejected),
          input_qty: d.input_qty === "" ? null : Number(d.input_qty),
          input_uom: d.input_uom || null,
          uom: d.uom || null,
          unit_price: d.unit_price === "" ? null : Number(d.unit_price),
          line_amount: d.amount === "" ? null : Number(d.amount),
          batch_serial: d.batch_serial || null,
          mfg_date: d.mfg_date || null,
          expiry_date: d.expiry_date || null,
          inspection_status: d.inspection_status || "PENDING",
          remarks: d.line_remarks || null,
        })),
      };

      if (!payload.grn_date || !payload.supplier_id) {
        throw new Error("GRN date and supplier are required");
      }
      if (!payload.po_id && !payload.import_shipment_id) {
        throw new Error("Purchase Order or Import Shipment is required");
      }
      if (!payload.import_shipment_id && (!payload.invoice_no || !payload.invoice_date)) {
        throw new Error("Invoice number and date are required");
      }

      if (isNew) {
        await api.post("/inventory/grn", {
          ...payload,
          port_clearance_id: formData.port_clearance_id
            ? Number(formData.port_clearance_id)
            : null,
        
          comments: forwardComments || "Forwarded for Approval",
        });
      } else {
        await api.put(`/inventory/grn/${id}`, {
          ...payload,
          port_clearance_id: formData.port_clearance_id
            ? Number(formData.port_clearance_id)
            : null,
        });
      }

      toast.success(
        isNew
          ? "Import GRN created successfully"
          : "Import GRN updated successfully",
      );
      navigate("/inventory/grn-import");
    } catch (e2) {
      setError(
        e2?.response?.data?.message || e2?.message || "Failed to save GRN",
      );
    } finally {
      setSaving(false);
    }
  };

  const forwardForApproval = async () => {
    if (isNew) return;
    setSubmittingForward(true);
    setWfError("");
    try {
      const res = await api.post(`/inventory/grn/${id}/submit`, {
        amount:
          formData.invoice_amount === "" || formData.invoice_amount == null
            ? null
            : Number(formData.invoice_amount || 0),
        workflow_id: candidateWorkflow ? candidateWorkflow.id : null,
        target_user_id: targetApproverId || null,
        comments: forwardComments,
        });
      const newStatus = res.data?.status || "APPROVED";
      setFormData((prev) => ({ ...prev, status: newStatus }));
      setShowForwardModal(false);
      toast.success("Import GRN submitted for approval successfully");
    } catch (e) {
      setWfError(
        e?.response?.data?.message || "Failed to forward for approval",
      );
    } finally {
      setSubmittingForward(false);
    }
  };
  const openForwardModal = async () => {
    if (isNew) return;
    setShowForwardModal(true);
    setWfError("");
    if (!workflowsCache) {
      try {
        setWfLoading(true);
        const res = await api.get("/workflows");
        const items = Array.isArray(res.data?.items) ? res.data.items : [];
        setWorkflowsCache(items);
        await computeCandidateFromList(items);
      } catch (e) {
        setWfError(e?.response?.data?.message || "Failed to load workflows");
      } finally {
        setWfLoading(false);
      }
    } else {
      await computeCandidate();
    }
  };
  const computeCandidate = async () => {
    if (!workflowsCache || !workflowsCache.length) {
      setCandidateWorkflow(null);
      setFirstApprover(null);
      setWfError("");
      return;
    }
    const route = "/inventory/grn-import";
    const normalize = (s) =>
      String(s || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "_");
    const chosen =
      workflowsCache.find(
        (w) => Number(w.is_active) === 1 && String(w.document_route) === route,
      ) ||
      workflowsCache.find(
        (w) =>
          Number(w.is_active) === 1 &&
          ["GOODS_RECEIPT", "GRN", "GOODS_RECEIPT_NOTE"].includes(
            normalize(w.document_type),
          ),
      ) ||
      null;
    setCandidateWorkflow(chosen || null);
    setFirstApprover(null);
    if (!chosen) return;
    try {
      setWfLoading(true);
      const res = await api.get(`/workflows/${chosen.id}`);
      const item = res.data?.item;
      const steps = Array.isArray(item?.steps) ? item.steps : [];
      setWorkflowSteps(steps);
      const first = steps[0] || null;
      setFirstApprover(
        first
          ? {
              userId: first.approver_user_id,
              name: first.approver_name,
              stepName: first.step_name,
              stepOrder: first.step_order,
              approvalLimit: first.approval_limit,
            }
          : null,
      );
      if (first) {
        const defaultTarget =
          (Array.isArray(first.approvers) && first.approvers.length
            ? first.approvers[0].id
            : first.approver_user_id) || null;
        setTargetApproverId(defaultTarget);
      } else {
        setTargetApproverId(null);
      }
    } catch (e) {
      setWfError(
        e?.response?.data?.message || "Failed to load workflow details",
      );
    } finally {
      setWfLoading(false);
    }
  };
  const computeCandidateFromList = async (items) => {
    if (!items || !items.length) {
      setCandidateWorkflow(null);
      setFirstApprover(null);
      setWfError("");
      return;
    }
    const route = "/inventory/grn-import";
    const normalize = (s) =>
      String(s || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "_");
    const chosen =
      items.find(
        (w) => Number(w.is_active) === 1 && String(w.document_route) === route,
      ) ||
      items.find(
        (w) =>
          Number(w.is_active) === 1 &&
          ["GOODS_RECEIPT", "GRN", "GOODS_RECEIPT_NOTE"].includes(
            normalize(w.document_type),
          ),
      ) ||
      null;
    setCandidateWorkflow(chosen || null);
    setFirstApprover(null);
    if (!chosen) return;
    try {
      setWfLoading(true);
      const res = await api.get(`/workflows/${chosen.id}`);
      const item = res.data?.item;
      const steps = Array.isArray(item?.steps) ? item.steps : [];
      setWorkflowSteps(steps);
      const first = steps[0] || null;
      setFirstApprover(
        first
          ? {
              userId: first.approver_user_id,
              name: first.approver_name,
              stepName: first.step_name,
              stepOrder: first.step_order,
              approvalLimit: first.approval_limit,
            }
          : null,
      );
      if (first) {
        const defaultTarget =
          (Array.isArray(first.approvers) && first.approvers.length
            ? first.approvers[0].id
            : first.approver_user_id) || null;
        setTargetApproverId(defaultTarget);
      } else {
        setTargetApproverId(null);
      }
    } catch (e) {
      setWfError(
        e?.response?.data?.message || "Failed to load workflow details",
      );
    } finally {
      setWfLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Tier 1: Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="btn btn-secondary btn-icon"
            title="Back to List"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
              {isNew
                ? "New GRN (Import)"
                : isView
                  ? "View GRN (Import)"
                  : "Edit GRN (Import)"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Goods receipt note for import purchases and pipeline shipments
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="btn btn-secondary"
          >
            Back to List
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {loading ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3 text-sm text-slate-500">
            Loading...
          </div>
        ) : null}
        {error ? (
          <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-5 py-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        ) : null}

        <fieldset
          disabled={isView}
          className={`space-y-5 ${isView ? "disabled-light-blue" : ""}`}
        >
          {/* Section 1: Receipt, Invoice & Import Details (Combined) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/70 dark:border-slate-700/70 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#0E3646]/10 dark:bg-sky-500/15 text-[#0E3646] dark:text-sky-300 flex items-center justify-center flex-shrink-0">
                <FileText size={16} />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Receipt, Invoice &amp; Import Details
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Receipt references, supplier invoice, delivery, and import documentation
                </p>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className="hidden">
                <label className="label">GRN No</label>
                <input
                  type="text"
                  className="input w-full"
                  value={formData.grn_no}
                  onChange={(e) =>
                    setFormData({ ...formData, grn_no: e.target.value })
                  }
                  placeholder="Auto-generated if blank"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div>
                  <label className="label">GRN Date *</label>
                  <AntDateTimeInput
                    type="date"
                    className="input w-full"
                    value={formData.grn_date}
                    onChange={(e) =>
                      setFormData({ ...formData, grn_date: e.target.value })
                    }
                    disabled={!isNew && !hasExceptional("DOCUMENT.EDIT_DATE")}
                    required
                  />
                </div>
                <div>
                  <label className="label">Supplier *</label>
                  <select
                    className="input w-full"
                    value={formData.supplier_id}
                    onChange={(e) => {
                      const nextSupplierId = e.target.value;
                      const currentSh = importShipments.find(
                        (sh) =>
                          String(sh.id) === String(formData.import_shipment_id)
                      );
                      const keepShipment =
                        currentSh &&
                        String(currentSh.supplier_id || "") ===
                          String(nextSupplierId);
                      setFormData({
                        ...formData,
                        supplier_id: nextSupplierId,
                        import_shipment_id: keepShipment
                          ? formData.import_shipment_id
                          : "",
                        pipeline_id: keepShipment ? formData.pipeline_id : "",
                      });
                    }}
                    required
                  >
                    <option value="">Select supplier...</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.supplier_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Import Shipment (Pipeline)</label>
                  <select
                    className="input w-full"
                    value={formData.import_shipment_id}
                    onChange={(e) => {
                      const val = e.target.value;
                      const picked = importShipments.find(
                        (sh) => String(sh.id) === String(val)
                      );
                      setFormData({
                        ...formData,
                        import_shipment_id: val,
                        po_id: val ? "" : formData.po_id,
                        port_clearance_id: val
                          ? ""
                          : formData.port_clearance_id,
                        bill_of_lading: val
                          ? picked?.bill_of_lading_no ||
                            picked?.bl_awb_no ||
                            formData.bill_of_lading
                          : formData.bill_of_lading,
                        shipping_company: val
                          ? picked?.shipping_agent || formData.shipping_company
                          : formData.shipping_company,
                        port_of_entry: val
                          ? picked?.port_of_destination ||
                            formData.port_of_entry
                          : formData.port_of_entry,
                      });
                    }}
                    disabled={!isNew}
                  >
                    <option value="">Select import shipment (optional)...</option>
                    {importShipmentsForSelectedSupplier.map((sh) => (
                      <option key={sh.id} value={String(sh.id)}>
                        {sh.shipment_no} ({sh.pipeline_no}) - {sh.supplier_name}
                      </option>
                    ))}
                  </select>
                </div>
                {!formData.import_shipment_id && (
                  <div>
                    <label className="label">Port Clearance</label>
                    <select
                      className="input w-full"
                      value={formData.port_clearance_id}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          port_clearance_id: e.target.value,
                        })
                      }
                    >
                      <option value="">Select port clearance...</option>
                      {portClearancesForSelectedSupplier.map((pc) => (
                        <option key={pc.id} value={String(pc.id)}>
                          {pc.clearance_no} — {pc.advice_no || ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="label">Warehouse *</label>
                  <select
                    required
                    className="input w-full"
                    value={formData.warehouse_id}
                    onChange={(e) =>
                      setFormData({ ...formData, warehouse_id: e.target.value })
                    }
                  >
                    <option value="">Select warehouse...</option>
                    {warehouses.map((w) => (
                      <option key={w.id} value={String(w.id)}>
                        {w.warehouse_name || w.name || "Unknown Warehouse"}
                      </option>
                    ))}
                  </select>
                </div>
                {!formData.import_shipment_id && (
                  <div>
                    <label className="label">Purchase Order *</label>
                    <select
                      className="input w-full"
                      value={formData.po_id}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          po_id: e.target.value,
                          import_shipment_id: e.target.value
                            ? ""
                            : formData.import_shipment_id,
                        })
                      }
                      required
                    >
                      <option value="">Select purchase order...</option>
                      {purchaseOrders.map((po) => (
                        <option key={po.id} value={String(po.id)}>
                          {po.po_no}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="label">
                    Supplier's Invoice Number {!formData.import_shipment_id ? "*" : ""}
                  </label>
                  <input
                    type="text"
                    className="input w-full"
                    value={formData.invoice_no}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        invoice_no: e.target.value,
                      })
                    }
                    required={!formData.import_shipment_id}
                  />
                </div>
                <div>
                  <label className="label">
                    Invoice Date {!formData.import_shipment_id ? "*" : ""}
                  </label>
                  <AntDateTimeInput
                    type="date"
                    className="input w-full"
                    value={formData.invoice_date}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        invoice_date: e.target.value,
                      })
                    }
                    required={!formData.import_shipment_id}
                    disabled={!isNew && !hasExceptional("DOCUMENT.EDIT_DATE")}
                  />
                </div>
                <div>
                  <label className="label">Due Date</label>
                  <AntDateTimeInput
                    type="date"
                    className="input w-full"
                    value={formData.invoice_due_date}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        invoice_due_date: e.target.value,
                      })
                    }
                    disabled={!isNew && !hasExceptional("DOCUMENT.EDIT_DATE")}
                  />
                </div>
                <div>
                  <label className="label">Delivery Number</label>
                  <input
                    type="text"
                    className="input w-full"
                    value={formData.delivery_number}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        delivery_number: e.target.value,
                      })
                    }
                  />
                </div>
                <div>
                  <label className="label">Delivery Date</label>
                  <AntDateTimeInput
                    type="date"
                    className="input w-full"
                    value={formData.delivery_date}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        delivery_date: e.target.value,
                      })
                    }
                    disabled={!isNew && !hasExceptional("DOCUMENT.EDIT_DATE")}
                  />
                </div>
                <div className="hidden">
                  <label className="label">Bill of Lading</label>
                  <input
                    type="text"
                    className="input w-full"
                    value={formData.bill_of_lading}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        bill_of_lading: e.target.value,
                      })
                    }
                  />
                </div>
                <div>
                  <label className="label">Packing List</label>
                  <input
                    type="text"
                    className="input w-full"
                    value={formData.customs_entry_no}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        customs_entry_no: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="hidden">
                  <label className="label">Shipping Company</label>
                  <select
                    className="input w-full"
                    value={formData.shipping_company}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        shipping_company: e.target.value,
                      })
                    }
                  >
                    <option value="" hidden></option>
                    {formData.shipping_company &&
                      !shippingAgents.some(
                        (a) => a.agent_name === formData.shipping_company
                      ) && (
                        <option value={formData.shipping_company}>
                          {formData.shipping_company}
                        </option>
                      )}
                    {shippingAgents.map((a) => (
                      <option key={a.id} value={a.agent_name}>
                        {a.agent_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="hidden">
                  <label className="label">Port of Entry</label>
                  <select
                    className="input w-full"
                    value={formData.port_of_entry}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        port_of_entry: e.target.value,
                      })
                    }
                  >
                    <option value="" hidden></option>
                    {formData.port_of_entry &&
                      !ports.some(
                        (p) => p.port_name === formData.port_of_entry
                      ) && (
                        <option value={formData.port_of_entry}>
                          {formData.port_of_entry}
                        </option>
                      )}
                    {ports.map((p) => (
                      <option key={p.id} value={p.port_name}>
                        {p.port_name}
                        {p.country ? ` (${p.country})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3">
                  <label className="label">Remarks</label>
                  <textarea
                    className="input w-full min-h-[84px]"
                    rows="3"
                    placeholder="Add any inspection, delivery, or clearance notes..."
                    value={formData.remarks}
                    onChange={(e) =>
                      setFormData({ ...formData, remarks: e.target.value })
                    }
                  />
                </div>

                <div className="md:col-span-3 pt-1">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded border-slate-300 text-[#0E3646] focus:ring-[#0E3646]/20"
                      checked={Boolean(formData.auto_create_bill)}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          auto_create_bill: Boolean(e.target.checked),
                        })
                      }
                    />
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      Auto create Purchase Bill from this GRN
                    </span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Section 5: Items */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/70 dark:border-slate-700/70 flex flex-wrap justify-between items-center gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#0E3646]/10 dark:bg-sky-500/15 text-[#0E3646] dark:text-sky-300 flex items-center justify-center flex-shrink-0">
                  <Package size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Items
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Record received, accepted, and rejected quantities per product
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-primary inline-flex items-center gap-1.5"
                onClick={addLine}
              >
                <Plus size={14} />
                Add Item
              </button>
            </div>
            <div className="p-6">
                  <div className="overflow-x-auto">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Item</th>
                          <th>Ordered Qty</th>
                          <th>Input UOM</th>
                          <th></th>
                          <th>Received Qty</th>
                          <th>Accepted Qty</th>
                          <th>Rejected Qty</th>
                          <th>Unit Price</th>
                          <th>Amount</th>
                          <th>Batch/Serial</th>
                          <th>Mfg Date</th>
                          <th>Expiry Date</th>
                          <th>Inspection</th>
                          <th>Remarks</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {!formData.details.length ? (
                          <tr>
                            <td
                              colSpan="14"
                              className="text-center py-6 text-slate-500 dark:text-slate-400"
                            >
                              No items. Click "Add Item" to begin.
                            </td>
                          </tr>
                        ) : null}

                        {formData.details.map((d, idx) => {
                          const it = d.item_id
                            ? itemById.get(String(d.item_id))
                            : null;
                          const label = it
                            ? `${it.item_code} - ${it.item_name}`
                            : "Select item...";
                          const itemQuery = itemQueries[idx] || "";
                          const searchResults = itemQuery.trim()
                            ? filterByPrefix(items, {
                                query: itemQuery,
                                searchFields: ["item_code", "item_name"],
                              })
                            : [];

                          return (
                            <tr key={idx}>
                              <td>
                                <div className="relative">
                                  <input
                                    id={`grni-item-search-${idx}`}
                                    autoComplete="off"
                                    className="input min-w-[256px] w-[384px]"
                                    placeholder="Scan barcode or type item name"
                                    value={itemQueries[idx] !== undefined ? itemQueries[idx] : (it ? it.item_name || it.name || "" : "")}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setItemQueries((prev) => ({
                                        ...prev,
                                        [idx]: val,
                                      }));
                                      if (d.item_id) {
                                        updateLine(idx, {
                                          item_id: "",
                                          uom: defaultUomCode
                                            ? String(defaultUomCode)
                                            : "",
                                          input_uom: defaultUomCode
                                            ? String(defaultUomCode)
                                            : "",
                                          unit_price: "",
                                        });
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        const query = (
                                          itemQueries[idx] || ""
                                        ).trim();
                                        if (!query || !searchResults.length)
                                          return;
                                        updateLine(idx, {
                                          item_id: searchResults[0].id,
                                        });
                                        setItemQueries((prev) => ({
                                          ...prev,
                                          [idx]: searchResults[0].item_name,
                                        }));
                                      }
                                    }}
                                  />
                                  {searchResults.length && !d.item_id
                                    ? (() => {
                                        const el = document.getElementById(
                                          `grni-item-search-${idx}`,
                                        );
                                        const r = el
                                          ? el.getBoundingClientRect()
                                          : { bottom: 0, left: 0, width: 0 };
                                        return (
                                          <div
                                            className="bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-auto"
                                            style={{
                                              position: "fixed",
                                              top: `${r.bottom + 4}px`,
                                              left: `${r.left}px`,
                                              width: `${r.width}px`,
                                              zIndex: 9999,
                                            }}
                                          >
                                            {searchResults.map((o) => (
                                              <button
                                                type="button"
                                                key={o.id}
                                                className="block w-full text-left px-3 py-2 hover:bg-slate-50 text-xs"
                                                  onClick={() => {
                                                  updateLine(idx, {
                                                    item_id: o.id,
                                                  });
                                                  setItemQueries((prev) => ({
                                                    ...prev,
                                                    [idx]: o.item_name,
                                                  }));
                                                }}
                                              >
                                                {o.item_code} - {o.item_name}
                                              </button>
                                            ))}
                                          </div>
                                        );
                                      })()
                                    : null}
                                </div>
                              </td>
                              <td>
                                <input
                                  type="number"
                                  step="1"
                                  className="input min-w-[140px]"
                                  value={d.qty_ordered}
                                  onChange={(e) =>
                                    updateLine(idx, {
                                      qty_ordered: e.target.value,
                                    })
                                  }
                                />
                              </td>

                              <td className="pr-6 pl-2">
                                <div className="flex items-center gap-2">
                                  <select
                                    className="input w-auto min-w-[160px] flex-none"
                                    value={d.input_uom || defaultUomCode || ""}
                                    onChange={(e) =>
                                      updateLine(idx, {
                                        input_uom: e.target.value,
                                      })
                                    }
                                  >
                                    <option value="">Select UOM</option>
                                    {uomsLoading ? (
                                      <option>Loading...</option>
                                    ) : (
                                      Array.isArray(uoms) &&
                                      uoms.map(
                                        (u) =>
                                          u && (
                                            <option
                                              key={u.id}
                                              value={u.uom_code}
                                            >
                                              {u.uom_code}
                                            </option>
                                          ),
                                      )
                                    )}
                                  </select>
                                  {/* verify button moved to Input Qty cell */}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-1">
                                  {(() => {
                                    const from = String(d.input_uom || "");
                                    const to = String(
                                      d.uom || defaultUomCode || "",
                                    );
                                    const key = `${d.item_id}|${from}|${to}`;
                                    const factor = conversionByKey.get(key);
                                    if (Number(factor) > 0) {
                                      return `Conversion: 1 ${from} = ${Number(factor).toFixed(6)} ${to}`;
                                    }
                                    if (from && to && from === to) {
                                      return "";
                                    }
                                    return (
                                      <>
                                        No conversion defined for {from} → {to}.{" "}
                                        <Link
                                          to="/inventory/unit-conversions"
                                          className="text-brand font-medium underline"
                                        >
                                          Define conversion
                                        </Link>
                                      </>
                                    );
                                  })()}
                                </div>
                              </td>
                              <td>
                                {(() => {
                                  const defaultUom = String(
                                    d.uom || defaultUomCode || "",
                                  );
                                  const nonDefaults = (
                                    Array.isArray(unitConversions)
                                      ? unitConversions
                                      : []
                                  )
                                    .filter(
                                      (c) =>
                                        Number(c.is_active) &&
                                        Number(c.item_id) ===
                                          Number(d.item_id) &&
                                        String(c.to_uom) === defaultUom,
                                    )
                                    .map((c) => String(c.from_uom));
                                  const currentUom = String(d.input_uom || "");
                                  const preferredUom =
                                    currentUom && currentUom !== defaultUom
                                      ? currentUom
                                      : nonDefaults[0] || "";
                                  const hasConv =
                                    nonDefaults.length > 0 &&
                                    preferredUom &&
                                    preferredUom !== defaultUom;
                                  return hasConv ? (
                                    <button
                                      type="button"
                                      className="px-2 py-1 text-xs border border-brand text-brand rounded hover:bg-brand hover:text-white transition-colors flex-none"
                                      onClick={() =>
                                        setConvModal({
                                          open: true,
                                          itemId: d.item_id,
                                          defaultUom: defaultUom,
                                          currentUom: preferredUom,
                                          lineIdx: idx,
                                        })
                                      }
                                    >
                                      {`number of ${preferredUom}`}
                                    </button>
                                  ) : null;
                                })()}
                              </td>
                              <td>
                                <input
                                  type="number"
                                  step="1"
                                  className="input min-w-[140px]"
                                  value={d.qty_received}
                                  onChange={(e) =>
                                    updateLine(idx, {
                                      qty_received_direct: e.target.value,
                                    })
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="number"
                                  step="1"
                                  className="input min-w-[140px]"
                                  value={d.qty_accepted}
                                  onChange={(e) =>
                                    updateLine(idx, {
                                      qty_accepted: e.target.value,
                                    })
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="number"
                                  step="1"
                                  min="0"
                                  className="input min-w-[120px]"
                                  value={d.qty_rejected ?? 0}
                                  onChange={(e) =>
                                    updateLine(idx, {
                                      qty_rejected: e.target.value,
                                    })
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="number"
                                  step="1"
                                  className="input min-w-[140px]"
                                  value={d.unit_price}
                                  onChange={(e) =>
                                    updateLine(idx, {
                                      unit_price: e.target.value,
                                    })
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="number"
                                  step="1"
                                  className="input min-w-[160px]"
                                  value={d.amount}
                                  onChange={(e) =>
                                    updateLine(idx, { amount: e.target.value })
                                  }
                                  readOnly
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="input min-w-[160px]"
                                  value={d.batch_serial}
                                  onChange={(e) =>
                                    updateLine(idx, {
                                      batch_serial: e.target.value,
                                    })
                                  }
                                />
                              </td>
                              <td>
                                <AntDateTimeInput
                                  type="date"
                                  className="input min-w-[160px]"
                                  value={d.mfg_date}
                                  onChange={(e) =>
                                    updateLine(idx, {
                                      mfg_date: e.target.value,
                                    })
                                  }
                                
                                  disabled={!isNew && !hasExceptional("DOCUMENT.EDIT_DATE")}
                                />
                              </td>
                              <td>
                                <AntDateTimeInput
                                  type="date"
                                  className="input min-w-[160px]"
                                  value={d.expiry_date}
                                  onChange={(e) =>
                                    updateLine(idx, {
                                      expiry_date: e.target.value,
                                    })
                                  }
                                
                                  disabled={!isNew && !hasExceptional("DOCUMENT.EDIT_DATE")}
                                />
                              </td>
                              <td>
                                <select
                                  className="input min-w-[140px]"
                                  value={d.inspection_status || "PENDING"}
                                  onChange={(e) =>
                                    updateLine(idx, {
                                      inspection_status: e.target.value,
                                    })
                                  }
                                >
                                  <option value="PENDING">Pending</option>
                                  <option value="PASSED">Passed</option>
                                  <option value="FAILED">Failed</option>
                                </select>
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="input w=full"
                                  value={d.line_remarks}
                                  onChange={(e) =>
                                    updateLine(idx, {
                                      line_remarks: e.target.value,
                                    })
                                  }
                                />
                              </td>
                              <td className="text-right">
                                <button
                                  type="button"
                                  className="btn btn-sm btn-danger btn-table-action"
                                  onClick={() => removeLine(idx)}
                                >
                                  Remove
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </fieldset>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm px-6 py-4 flex flex-wrap justify-end items-center gap-3">
              <button
                type="button"
                onClick={() => window.history.back()}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              {!isView ? (
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Saving..." : "Save GRN"}
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-outline"
                onClick={openForwardModal}
                disabled={
                  saving ||
                  isNew ||
                  String(formData.status || "").toUpperCase() === "APPROVED" ||
                  String(formData.status || "").toUpperCase() ===
                    "PENDING_APPROVAL"
                }
              >
                {String(formData.status || "").toUpperCase() === "APPROVED" ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-xs font-medium">
                    Approved
                  </span>
                ) : String(formData.status || "").toUpperCase() ===
                  "PENDING_APPROVAL" ? (
                  <span className="px-2 py-0.5 rounded bg-amber-500 text-white text-xs font-medium">
                    Pending Approval
                  </span>
                ) : (
                  "Forward for Approval"
                )}
              </button>
            </div>
          </form>
      {showForwardModal ? (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex justify-center items-start p-4 sm:p-6 md:p-10 z-50 animate-fadeIn">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden my-auto sm:my-8 transition-all">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-900">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-900/30 text-brand-900 dark:text-brand-400 flex items-center justify-center font-bold flex-shrink-0 border border-brand-200/50 dark:border-brand-800/50">
                    <Send size={20} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Forward GRN for Approval
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Submit Goods Receipt Note into the approval workflow
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <LucideX size={18} />
                </button>
              </div>
            <div className="p-4 space-y-3">
              <div className="text-sm text-slate-700">
                Document No:{" "}
                <span className="font-semibold">{formData.grn_no}</span>
              </div>
              <div className="text-sm text-slate-700">
                Workflow:{" "}
                <span className="font-semibold">
                  {candidateWorkflow
                    ? `${candidateWorkflow.workflow_name} (${candidateWorkflow.workflow_code})`
                    : "None (inactive)"}
                </span>
              </div>
              <div>
                {wfLoading ? (
                  <div className="text-sm">Loading workflow...</div>
                ) : null}
              </div>
              <div>
                {wfError ? (
                  <div className="text-sm text-red-600">{wfError}</div>
                ) : null}
              </div>
              <div className="text-sm">
                <div className="font-medium">Target Approver</div>
                {(() => {
                  const hasSteps =
                    Array.isArray(workflowSteps) && workflowSteps.length > 0;
                  const first = hasSteps ? workflowSteps[0] : null;
                  const opts = first
                    ? Array.isArray(first.approvers) && first.approvers.length
                      ? first.approvers.map((u) => ({
                          id: u.id,
                          name: u.username,
                        }))
                      : first.approver_user_id
                        ? [
                            {
                              id: first.approver_user_id,
                              name:
                                first.approver_name ||
                                String(first.approver_user_id),
                            },
                          ]
                        : []
                    : [];
                  return opts.length > 0 ? (
                    <div className="mt-1">
                      <select
                        className="input w-full"
                        value={targetApproverId || ""}
                        onChange={(e) =>
                          setTargetApproverId(
                            e.target.value ? Number(e.target.value) : null,
                          )
                        }
                      >
                        <option value="">Select target approver</option>
                        {opts.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                      <div className="text-xs text-slate-600 mt-1">
                        {firstApprover
                          ? `Step ${firstApprover.stepOrder} • ${
                              firstApprover.stepName
                            }${
                              firstApprover.approvalLimit != null
                                ? ` • Limit: ${Number(
                                    firstApprover.approvalLimit,
                                  ).toLocaleString()}`
                                : ""
                            }`
                          : ""}
                      </div>
                    </div>
                  ) : (
                    <div className="text-slate-600">
                      {candidateWorkflow
                        ? "No approver found in workflow definition"
                        : "No active workflow; default behavior will apply"}
                    </div>
                  );
                })()}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3 bg-white dark:bg-slate-900">
              <button
                type="button"
                className="btn btn-secondary px-4 py-2 text-sm font-medium"
                onClick={() => {
                  setShowForwardModal(false);
                  setCandidateWorkflow(null);
                  setFirstApprover(null);
                  setWfError("");
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary px-5 py-2 text-sm font-medium inline-flex items-center gap-2"
                onClick={forwardForApproval}
                disabled={submittingForward || isNew}
              >
                {submittingForward ? "Forwarding..." : "Forward"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <UnitConversionModal
        open={convModal.open}
        onClose={() =>
          setConvModal({
            open: false,
            itemId: null,
            defaultUom: "",
            currentUom: "",
            lineIdx: null,
          })
        }
        itemId={convModal.itemId ? Number(convModal.itemId) : null}
        defaultUom={String(convModal.defaultUom || "")}
        currentUom={String(convModal.currentUom || "")}
        conversions={unitConversions}
        onApply={({ converted_qty }) => {
          const idx = convModal.lineIdx;
          if (idx != null) {
            updateLine(idx, { qty_received_direct: converted_qty });
          }
        }}
      />
    </div>
  );
}
