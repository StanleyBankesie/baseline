/**
 * @fileoverview ProcurementPipelineForm component.
 * Create, edit, view, submit, print, export, and track revision history
 * and import shipments for annual/periodic Procurement Pipelines.
 */

import React, { useEffect, useMemo, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { toast } from "react-toastify";
import {
  Save,
  Send,
  Plus,
  Trash2,
  Printer,
  Download,
  Paperclip,
  Calendar,
  History,
  Ship,
  XCircle,
  Lock,
  Ruler,
  X,
} from "lucide-react";
import { api } from "api/client";
import { useUoms } from "@/hooks/useUoms";
import UnitConversionModal from "@/components/UnitConversionModal.jsx";
import {
  promptUnitConversionIfApplicable,
  invalidateUnitConversionsCache,
} from "@/utils/unitConversionPrompt.js";
import DocumentAttachmentsModal from "@/components/attachments/DocumentAttachmentsModal.jsx";
import { printDocument, downloadDocumentPdf } from "@/utils/pdfUtils.js";
import { filterByPrefix } from "@/utils/searchUtils.js";
import { useExchangeRate } from "@/hooks/useExchangeRate";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const QUARTERS = ["Q1", "Q2", "Q3", "Q4"];

function toISODate(v) {
  if (!v) return "";
  try {
    return new Date(v).toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

export default function ProcurementPipelineForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isNew = !id || id === "new";
  const isView =
    !isNew && (searchParams.get("mode") || "").toLowerCase() === "view";

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [suppliers, setSuppliers] = useState([]);
  const [itemsMaster, setItemsMaster] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const { uoms } = useUoms();
  const { getExchangeRate } = useExchangeRate();

  const [formData, setFormData] = useState({
    pipeline_no: "",
    title: "",
    financial_year: String(new Date().getFullYear()),
    supplier_id: "",
    pipeline_date: toISODate(new Date()),
    supply_period_type: "",
    supply_period_from: "",
    supply_period_to: "",
    expected_supply_period: "",
    currency_id: "",
    exchange_rate: 1,
    status: "DRAFT",
    revision_no: 1,
    remarks: "",
  });

  const [lines, setLines] = useState([]);
  const [itemQueries, setItemQueries] = useState({});
  const [shipments, setShipments] = useState([]);
  const [revisions, setRevisions] = useState([]);
  const [activeTab, setActiveTab] = useState("items"); // items | shipments | revisions
  const [showAttach, setShowAttach] = useState(false);
  const [allocModal, setAllocModal] = useState({ open: false, lineIdx: null });
  const [unitConversions, setUnitConversions] = useState([]);
  const [convModal, setConvModal] = useState({
    open: false,
    itemId: null,
    defaultUom: "",
    currentUom: "",
    rowIdx: null,
  });
  const [setupConvModal, setSetupConvModal] = useState({
    open: false,
    id: null,
    item_id: "",
    from_uom: "",
    to_uom: "PCS",
    conversion_factor: "",
    is_active: true,
    saving: false,
  });

  const isLocked =
    isView ||
    ["CLOSED", "CANCELLED"].includes(String(formData.status).toUpperCase());

  useEffect(() => {
    let mounted = true;
    async function loadMasters() {
      try {
        const [supRes, itemRes, curRes, convRes] = await Promise.all([
          api.get("/purchase/suppliers"),
          api.get("/inventory/items"),
          api.get("/finance/currencies").catch(() => ({ data: { items: [] } })),
          api.get("/inventory/unit-conversions").catch(() => ({ data: { items: [] } })),
        ]);
        if (!mounted) return;
        setSuppliers(
          Array.isArray(supRes.data?.items) ? supRes.data.items : [],
        );
        setItemsMaster(
          Array.isArray(itemRes.data?.items) ? itemRes.data.items : [],
        );
        setUnitConversions(
          Array.isArray(convRes.data?.items) ? convRes.data.items : [],
        );
        const curList = Array.isArray(curRes.data?.items)
          ? curRes.data.items
          : [];
        setCurrencies(curList);
        if (isNew && curList.length) {
          const base =
            curList.find(
              (c) => Number(c.is_base) === 1 || c.is_base === true,
            ) || curList[0];
          if (base) {
            setFormData((prev) => ({
              ...prev,
              currency_id: prev.currency_id || String(base.id),
            }));
          }
        }
      } catch {
        // non-fatal
      }
    }
    loadMasters();
    return () => {
      mounted = false;
    };
  }, [isNew]);

  useEffect(() => {
    let mounted = true;
    if (isNew) {
      api
        .get("/purchase/pipelines/next-no")
        .then((res) => {
          if (mounted && res.data?.next_no) {
            setFormData((prev) => ({ ...prev, pipeline_no: res.data.next_no }));
          }
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }

    setLoading(true);
    api
      .get(`/purchase/pipelines/${id}`)
      .then((res) => {
        if (!mounted) return;
        const p = res.data?.item;
        if (!p) return;
        const periodStr = String(p.expected_supply_period || "");
        const periodMatch = periodStr.match(
          /(\d{4}-\d{2}-\d{2})\s*(?:to|-)\s*(\d{4}-\d{2}-\d{2})/i,
        );
        setFormData({
          pipeline_no: p.pipeline_no || "",
          title: p.title || "",
          financial_year: p.financial_year || "",
          supplier_id: p.supplier_id ? String(p.supplier_id) : "",
          pipeline_date: toISODate(p.pipeline_date),
          supply_period_type: p.supply_period_type || "IRREGULAR",
          supply_period_from: periodMatch ? periodMatch[1] : "",
          supply_period_to: periodMatch ? periodMatch[2] : "",
          expected_supply_period: p.expected_supply_period || "",
          currency_id: p.currency_id ? String(p.currency_id) : "",
          exchange_rate: Number(p.exchange_rate || 1),
          status: p.status || "DRAFT",
          revision_no: Number(p.revision_no || 1),
          remarks: p.remarks || "",
        });
        const loadedLines = (Array.isArray(p.items) ? p.items : []).map(
          (it, idx) => ({
            _uid: it.id ? `row-${it.id}` : `row-${Date.now()}-${idx}`,
            id: it.id,
            item_id: String(it.item_id || ""),
            item_code: it.item_code || "",
            item_name: it.item_name || "",
            item_description: it.item_description || "",
            projected_qty: Number(it.projected_qty || 0),
            uom: it.uom || "PCS",
            estimated_unit_price: Number(it.estimated_unit_price || 0),
            estimated_total_amount: Number(it.estimated_total_amount || 0),
            supply_period_label: it.supply_period_label || "",
            period_allocations: it.period_allocations || {},
            remarks: it.remarks || "",
            shipped_qty: Number(it.shipped_qty || 0),
            outstanding_qty: Number(it.outstanding_qty || 0),
            received_qty: Number(it.received_qty || 0),
            accepted_qty: Number(it.accepted_qty || 0),
            rejected_qty: Number(it.rejected_qty || 0),
          }),
        );
        setLines(loadedLines);
        const initQueries = {};
        loadedLines.forEach((ln) => {
          initQueries[ln._uid] = ln.item_code || "";
        });
        setItemQueries(initQueries);
        setShipments(Array.isArray(p.shipments) ? p.shipments : []);
        setRevisions(Array.isArray(p.revisions) ? p.revisions : []);
      })
      .catch((err) => {
        toast.error(err?.response?.data?.message || "Failed to load pipeline");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id, isNew]);

  // Auto-fetch live exchange rate whenever selected currency changes
  useEffect(() => {
    if (!formData.currency_id || currencies.length === 0) return;
    const selected = currencies.find(
      (c) => String(c.id) === String(formData.currency_id),
    );
    const base =
      currencies.find((c) => Number(c.is_base) === 1 || c.is_base === true) ||
      currencies[0];
    if (!selected || !base) return;
    if (String(selected.code).toUpperCase() === String(base.code).toUpperCase()) {
      setFormData((prev) =>
        Number(prev.exchange_rate) === 1 ? prev : { ...prev, exchange_rate: 1 },
      );
      return;
    }
    let active = true;
    getExchangeRate(selected.code, base.code).then((rate) => {
      if (active && rate != null && Number.isFinite(Number(rate))) {
        setFormData((prev) => ({ ...prev, exchange_rate: Number(rate) }));
      }
    });
    return () => {
      active = false;
    };
  }, [formData.currency_id, currencies, getExchangeRate]);

  const totals = useMemo(() => {
    const qty = lines.reduce((acc, r) => acc + Number(r.projected_qty || 0), 0);
    const amount = lines.reduce(
      (acc, r) =>
        acc +
        Number(r.projected_qty || 0) * Number(r.estimated_unit_price || 0),
      0,
    );
    const shipped = lines.reduce(
      (acc, r) => acc + Number(r.shipped_qty || 0),
      0,
    );
    return { qty, amount, shipped, outstanding: Math.max(0, qty - shipped) };
  }, [lines]);

  const defaultUomCode = useMemo(() => {
    const list = Array.isArray(uoms) ? uoms : [];
    const pcs =
      list.find((u) => String(u.uom_code || "").toUpperCase() === "PCS") ||
      list[0];
    return pcs?.uom_code || "PCS";
  }, [uoms]);

  const uomCodes = useMemo(() => {
    const set = new Set(["PCS"]);
    for (const u of uoms || []) {
      const code = String(u?.uom_code || u?.code || "").trim();
      if (code) set.add(code);
    }
    return Array.from(set);
  }, [uoms]);

  const openSetupConvModal = () => {
    const firstItemRow = lines.find((l) => l.item_id);
    const defaultItemId = firstItemRow ? String(firstItemRow.item_id) : "";
    const defaultToUom = firstItemRow?.uom || defaultUomCode || "PCS";
    setSetupConvModal({
      open: true,
      id: null,
      item_id: defaultItemId,
      from_uom: "",
      to_uom: defaultToUom,
      conversion_factor: "",
      is_active: true,
      saving: false,
    });
  };

  const handleSaveSetupConverter = async (e) => {
    e.preventDefault();
    const itemId = Number(setupConvModal.item_id);
    const fromUom = String(setupConvModal.from_uom || "").trim();
    const toUom = String(setupConvModal.to_uom || "").trim();
    const factor = Number(setupConvModal.conversion_factor);
    if (!itemId) {
      toast.error("Please select an item");
      return;
    }
    if (!fromUom || !toUom) {
      toast.error("From Unit and To Unit are required");
      return;
    }
    if (fromUom.toUpperCase() === toUom.toUpperCase()) {
      toast.error("From Unit and To Unit must be different");
      return;
    }
    if (!Number.isFinite(factor) || factor <= 0) {
      toast.error("Conversion factor must be greater than 0");
      return;
    }
    setSetupConvModal((prev) => ({ ...prev, saving: true }));
    try {
      const existing = (unitConversions || []).find(
        (c) =>
          Number(c.item_id) === itemId &&
          String(c.from_uom || "").toUpperCase() === fromUom.toUpperCase() &&
          String(c.to_uom || "").toUpperCase() === toUom.toUpperCase(),
      );
      const payload = {
        item_id: itemId,
        from_uom: fromUom,
        to_uom: toUom,
        conversion_factor: factor,
        is_active: setupConvModal.is_active ? 1 : 0,
      };
      if (existing?.id) {
        await api.put(`/inventory/unit-conversions/${existing.id}`, payload);
        toast.success("Unit conversion updated");
      } else {
        await api.post("/inventory/unit-conversions", payload);
        toast.success("Unit conversion saved");
      }
      const convRes = await api
        .get("/inventory/unit-conversions")
        .catch(() => ({ data: { items: [] } }));
      setUnitConversions(
        Array.isArray(convRes.data?.items) ? convRes.data.items : [],
      );
      invalidateUnitConversionsCache();
      setSetupConvModal((prev) => ({ ...prev, open: false, saving: false }));
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save unit conversion");
      setSetupConvModal((prev) => ({ ...prev, saving: false }));
    }
  };

  const addLine = () => {
    const newUid = `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setLines((prev) => [
      ...prev,
      {
        _uid: newUid,
        item_id: "",
        item_description: "",
        projected_qty: 0,
        uom: "PCS",
        estimated_unit_price: 0,
        estimated_total_amount: 0,
        supply_period_label: "",
        period_allocations: {},
        remarks: "",
      },
    ]);
    setItemQueries((prev) => ({ ...prev, [newUid]: "" }));
  };

  const updateLine = (idx, patch) => {
    setLines((prev) => {
      const next = [...prev];
      const cur = { ...next[idx], ...patch };
      if (patch.item_id !== undefined) {
        const found = itemsMaster.find(
          (i) => String(i.id) === String(patch.item_id),
        );
        if (found) {
          cur.item_code = found.item_code;
          cur.item_name = found.item_name;
          cur.item_description =
            cur.item_description || found.description || found.item_name;
          cur.uom = found.uom || "PCS";
          cur.estimated_unit_price = Number(found.cost_price || 0);
        }
      }
      cur.estimated_total_amount =
        Math.round(
          Number(cur.projected_qty || 0) *
            Number(cur.estimated_unit_price || 0) *
            100,
        ) / 100;
      next[idx] = cur;
      return next;
    });
  };

  const handleSelectItemForLine = async (idx, rowKey, itemObj) => {
    if (!itemObj) return;
    updateLine(idx, { item_id: String(itemObj.id) });
    setItemQueries((prev) => ({
      ...prev,
      [rowKey]: itemObj.item_code || "",
    }));
    const conv = await promptUnitConversionIfApplicable({
      itemId: itemObj.id,
      item: itemObj,
      defaultUom: itemObj.uom || defaultUomCode || "PCS",
      conversions: unitConversions,
    });
    if (conv) {
      updateLine(idx, {
        projected_qty: conv.convertedQty,
        uom: conv.targetUom,
      });
    }
  };

  const removeLine = (idx) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e, submitAfterSave = false) => {
    if (e) e.preventDefault();
    if (
      !formData.title ||
      !formData.supplier_id ||
      !formData.pipeline_date
    ) {
      toast.error("Pipeline Title, Supplier, and Pipeline Date are required");
      return;
    }
    if (
      !lines.length ||
      lines.some((l) => !l.item_id || !(Number(l.projected_qty) > 0))
    ) {
      toast.error("Add at least one valid product with projected quantity > 0");
      return;
    }
    if (
      formData.supply_period_from &&
      formData.supply_period_to &&
      formData.supply_period_to < formData.supply_period_from
    ) {
      toast.error("Expected Supply Period 'To' date cannot be earlier than 'From' date");
      return;
    }
    setSaving(true);
    try {
      const formattedPeriod =
        formData.supply_period_from && formData.supply_period_to
          ? `${formData.supply_period_from} to ${formData.supply_period_to}`
          : formData.supply_period_from || formData.supply_period_to || "";
      const derivedFy =
        formData.financial_year ||
        (formData.pipeline_date
          ? String(formData.pipeline_date).slice(0, 4)
          : String(new Date().getFullYear()));
      const payload = {
        ...formData,
        financial_year: derivedFy,
        supply_period_type: formData.supply_period_type || "IRREGULAR",
        expected_supply_period: formattedPeriod,
        supplier_id: Number(formData.supplier_id),
        currency_id: formData.currency_id ? Number(formData.currency_id) : null,
        exchange_rate: Number(formData.exchange_rate || 1),
        status: isNew ? undefined : formData.status,
        items: lines.map((l) => ({
          id: l.id || undefined,
          item_id: Number(l.item_id),
          item_description: l.item_description || null,
          projected_qty: Number(l.projected_qty || 0),
          uom: l.uom || "PCS",
          estimated_unit_price: Number(l.estimated_unit_price || 0),
          supply_period_label: l.supply_period_label || null,
          period_allocations: l.period_allocations || {},
          remarks: l.remarks || null,
        })),
      };

      if (isNew) {
        const res = await api.post("/purchase/pipelines", payload);
        const savedStatus = String(res.data?.status || "").toUpperCase();
        toast.success(
          savedStatus === "APPROVED"
            ? "Procurement pipeline saved and approved"
            : "Procurement pipeline saved as draft (pending workflow approval)",
        );
        navigate("/purchase/procurement-pipelines");
      } else {
        await api.put(`/purchase/pipelines/${id}`, payload);
        toast.success("Procurement pipeline updated");
        navigate("/purchase/procurement-pipelines");
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Failed to save procurement pipeline",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    const reason = window.prompt(
      `Enter reason for marking pipeline ${newStatus}:`,
      "",
    );
    if (reason === null) return;
    try {
      await api.post(`/purchase/pipelines/${id}/status`, {
        status: newStatus,
        reason,
      });
      toast.success(`Pipeline marked ${newStatus}`);
      setFormData((prev) => ({ ...prev, status: newStatus }));
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          `Failed to update status to ${newStatus}`,
      );
    }
  };

  const buildPrintPayload = () => {
    const sup = suppliers.find(
      (s) => String(s.id) === String(formData.supplier_id),
    );
    const cur = currencies.find(
      (c) => String(c.id) === String(formData.currency_id),
    );
    return {
      title: "PROCUREMENT PIPELINE",
      documentNo: formData.pipeline_no,
      documentDate: formData.pipeline_date,
      status: formData.status,
      partyLabel: "Manufacturer / Supplier",
      partyName: sup?.supplier_name || "-",
      meta: [
        { label: "Title", value: formData.title },
        { label: "Financial Year", value: formData.financial_year },
        {
          label: "Supply Period",
          value: `${formData.supply_period_type} (${formData.expected_supply_period || "-"})`,
        },
        { label: "Currency", value: cur?.code || "-" },
        { label: "Revision", value: `Rev ${formData.revision_no}` },
      ],
      columns: [
        "Item Code",
        "Product",
        "Projected Qty",
        "UOM",
        "Est. Unit Price",
        "Est. Total",
        "Period",
      ],
      rows: lines.map((l) => [
        l.item_code || "-",
        l.item_name || l.item_description || "-",
        Number(l.projected_qty || 0).toLocaleString(),
        l.uom || "PCS",
        Number(l.estimated_unit_price || 0).toFixed(2),
        Number(l.estimated_total_amount || 0).toFixed(2),
        l.supply_period_label || "-",
      ]),
      totals: [
        { label: "Total Projected Qty", value: totals.qty.toLocaleString() },
        {
          label: "Total Estimated Amount",
          value: `${cur?.code || ""} ${totals.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
        },
      ],
      remarks: formData.remarks || "",
    };
  };

  const periodKeys =
    formData.supply_period_type === "QUARTERLY" ? QUARTERS : MONTHS;
  const activeAllocLine =
    allocModal.lineIdx != null ? lines[allocModal.lineIdx] : null;

  return (
    <div className="w-full">
      <div className="card p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {isNew
                ? "New Procurement Pipeline"
                : `Pipeline ${formData.pipeline_no}`}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/purchase/procurement-pipelines"
              className="btn btn-secondary"
            >
              Back to List
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-slate-500">
            Loading pipeline details...
          </div>
        ) : (
          <form onSubmit={(e) => handleSave(e, false)} className="space-y-6">
            {/* Header Fields */}
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
                Pipeline Information
              </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="label">Pipeline Title *</label>
                <input
                  type="text"
                  className="input"
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                  placeholder="e.g. FY2026 Annual Pharmaceutical Supply Plan"
                  disabled={isLocked}
                  required
                />
              </div>
              <div>
                <label className="label">Pipeline Date *</label>
                <input
                  type="date"
                  className="input"
                  value={formData.pipeline_date}
                  onChange={(e) =>
                    setFormData({ ...formData, pipeline_date: e.target.value })
                  }
                  disabled={isLocked}
                  required
                />
              </div>
              <div>
                <label className="label">Supplier / Manufacturer *</label>
                <select
                  className="select"
                  value={formData.supplier_id}
                  onChange={(e) => {
                    const sid = e.target.value;
                    const sup = suppliers.find((s) => String(s.id) === sid);
                    setFormData((prev) => ({
                      ...prev,
                      supplier_id: sid,
                      currency_id: sup?.currency_id
                        ? String(sup.currency_id)
                        : prev.currency_id,
                    }));
                  }}
                  disabled={isLocked}
                  required
                >
                  <option value="">Select Manufacturer / Supplier</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.supplier_name}{" "}
                      {s.supplier_code ? `(${s.supplier_code})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Supply Period Schedule</label>
                <select
                  className="select"
                  value={formData.supply_period_type}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      supply_period_type: e.target.value,
                    })
                  }
                  disabled={isLocked}
                >
                  <option value="">Select schedule...</option>
                  <option value="IRREGULAR">Irregular / Custom Schedule</option>
                  <option value="MONTHLY">Monthly Allocation</option>
                  <option value="QUARTERLY">Quarterly Allocation</option>
                  <option value="ANNUAL">Annual</option>
                </select>
              </div>
              <div>
                <label className="label">Expected Supply Period (From)</label>
                <input
                  type="date"
                  className="input"
                  value={formData.supply_period_from}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      supply_period_from: e.target.value,
                    })
                  }
                  disabled={isLocked}
                />
              </div>
              <div>
                <label className="label">Expected Supply Period (To)</label>
                <input
                  type="date"
                  className="input"
                  min={formData.supply_period_from || undefined}
                  value={formData.supply_period_to}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      supply_period_to: e.target.value,
                    })
                  }
                  disabled={isLocked}
                />
              </div>
              <div>
                <label className="label">Currency</label>
                <select
                  className="select"
                  value={formData.currency_id}
                  onChange={(e) =>
                    setFormData({ ...formData, currency_id: e.target.value })
                  }
                  disabled={isLocked}
                >
                  <option value="">Select Currency</option>
                  {currencies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Exchange Rate</label>
                <input
                  type="number"
                  step="0.0001"
                  className="input"
                  value={formData.exchange_rate}
                  onChange={(e) =>
                    setFormData({ ...formData, exchange_rate: e.target.value })
                  }
                  disabled={isLocked}
                />
              </div>
              <div className="md:col-span-3">
                <label className="label">Remarks</label>
                <textarea
                  rows={3}
                  style={{ minHeight: "86px" }}
                  className="input"
                  value={formData.remarks}
                  onChange={(e) =>
                    setFormData({ ...formData, remarks: e.target.value })
                  }
                  disabled={isLocked}
                />
              </div>
            </div>
          </div>

          {/* Tabs when viewing/editing existing */}
          {!isNew && (
            <div className="flex gap-2 border-t border-b border-slate-200 dark:border-slate-700 py-3">
              <button
                type="button"
                className={`btn btn-sm ${activeTab === "items" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setActiveTab("items")}
              >
                Pipeline Items ({lines.length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${activeTab === "revisions" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setActiveTab("revisions")}
              >
                <History size={14} className="mr-1" />
                Revision History ({revisions.length})
              </button>
            </div>
          )}

          {/* Items Tab */}
          {activeTab === "items" && (
            <div className={`${isNew ? "pt-6 border-t border-slate-200 dark:border-slate-700" : ""} space-y-4`}>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
                  Projected Product Requirements
                </h2>
                {!isLocked && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary inline-flex items-center gap-1"
                      onClick={openSetupConvModal}
                    >
                      <Ruler size={14} />
                      Unit Converter
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={addLine}
                    >
                      <Plus size={14} className="mr-1" />
                      Add Product
                    </button>
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                If a unit conversion exists for the selected item and UOM, use the &ldquo;number of UOM&rdquo; button below the UOM to convert quantity to the item&apos;s default unit.
              </p>

              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Product / Item</th>
                      <th>Description</th>
                      <th>Projected Qty</th>
                      <th>UOM</th>
                      <th>Est. Unit Price</th>
                      <th>Est. Total</th>
                      {!isNew && <th>Shipped</th>}
                      {!isNew && <th>Outstanding</th>}
                      {!isLocked && <th></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {lines.length === 0 ? (
                      <tr>
                        <td
                          colSpan={isNew ? 7 : 9}
                          className="text-center py-6 text-slate-500"
                        >
                          No products added yet. Click &ldquo;Add Product&rdquo;
                          to begin.
                        </td>
                      </tr>
                    ) : (
                      lines.map((row, idx) => {
                        const rowKey = row._uid || `idx-${idx}`;
                        const itemQuery = itemQueries[rowKey] ?? row.item_code ?? "";
                        const searchResults = itemQuery.trim()
                          ? filterByPrefix(itemsMaster, {
                              query: itemQuery,
                              searchFields: [
                                "item_code",
                                "item_name",
                                "barcode",
                              ],
                            })
                          : [];

                        return (
                        <tr key={rowKey}>
                          <td className="min-w-[240px]">
                            <div className="relative">
                              <input
                                id={`pp-item-search-${rowKey}`}
                                autoComplete="off"
                                className="input text-sm py-1 w-full"
                                placeholder="Scan barcode or type item name"
                                value={itemQuery}
                                disabled={isLocked}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setItemQueries((prev) => ({
                                    ...prev,
                                    [rowKey]: val,
                                  }));
                                  if (row.item_id) {
                                    updateLine(idx, {
                                      item_id: "",
                                      item_code: "",
                                      item_name: "",
                                    });
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    const q = String(itemQuery || "").trim();
                                    if (!q || !searchResults.length) return;
                                    const first = searchResults[0];
                                    handleSelectItemForLine(idx, rowKey, first);
                                  }
                                }}
                              />
                              {!isLocked && searchResults.length > 0 && !row.item_id ? (
                                <div className="mt-1 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm max-h-48 overflow-auto divide-y divide-slate-100 dark:divide-slate-800">
                                  {searchResults.map((o) => (
                                    <button
                                      type="button"
                                      key={o.id}
                                      className="block w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs"
                                      onClick={() => {
                                        handleSelectItemForLine(idx, rowKey, o);
                                      }}
                                    >
                                      {o.item_code} - {o.item_name}
                                    </button>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          </td>
                          <td className="min-w-[160px]">
                            <input
                              type="text"
                              className="input"
                              value={row.item_description}
                              onChange={(e) =>
                                updateLine(idx, {
                                  item_description: e.target.value,
                                })
                              }
                              disabled={isLocked}
                            />
                          </td>
                          <td className="w-32">
                            <input
                              type="number"
                              step="1"
                              min="0"
                              className="input text-right"
                              value={row.projected_qty}
                              onChange={(e) =>
                                updateLine(idx, {
                                  projected_qty: e.target.value,
                                })
                              }
                              disabled={isLocked}
                            />
                          </td>
                          <td className="w-36">
                            <div className="flex flex-col items-center gap-1.5">
                              <select
                                className="select w-full"
                                value={row.uom}
                                onChange={(e) =>
                                  updateLine(idx, { uom: e.target.value })
                                }
                                disabled={isLocked}
                              >
                                <option value="PCS">PCS</option>
                                {(uoms || [])
                                  .filter(
                                    (u) =>
                                      String(
                                        u.uom_code || u.code || "",
                                      ).toUpperCase() !== "PCS",
                                  )
                                  .map((u) => (
                                    <option
                                      key={u.id || u.uom_code}
                                      value={u.uom_code || u.code}
                                    >
                                      {u.uom_code || u.code}
                                    </option>
                                  ))}
                              </select>
                              {(() => {
                                if (isLocked || !row.item_id) return null;
                                const it = itemsMaster.find(
                                  (ai) =>
                                    String(ai.id) === String(row.item_id),
                                );
                                const defaultUom =
                                  (it?.uom && String(it.uom)) ||
                                  defaultUomCode ||
                                  "PCS";
                                const currentUom = String(row.uom || "");
                                const hasConversion =
                                  Array.isArray(unitConversions) &&
                                  unitConversions.some(
                                    (c) =>
                                      Number(c.is_active) &&
                                      Number(c.item_id) ===
                                        Number(row.item_id) &&
                                      String(c.from_uom) === currentUom &&
                                      String(c.to_uom) === defaultUom,
                                  );
                                const showBtn =
                                  currentUom &&
                                  defaultUom &&
                                  currentUom !== defaultUom &&
                                  hasConversion;
                                return showBtn ? (
                                  <button
                                    type="button"
                                    className="px-2 py-1 text-xs border border-brand text-brand rounded hover:bg-brand hover:text-white transition-colors whitespace-nowrap"
                                    onClick={() =>
                                      setConvModal({
                                        open: true,
                                        itemId: row.item_id,
                                        defaultUom,
                                        currentUom,
                                        rowIdx: idx,
                                      })
                                    }
                                  >
                                    {`number of ${currentUom}`}
                                  </button>
                                ) : null;
                              })()}
                            </div>
                          </td>
                          <td className="w-32">
                            <input
                              type="number"
                              step="1"
                              min="0"
                              className="input text-right"
                              value={row.estimated_unit_price}
                              onChange={(e) =>
                                updateLine(idx, {
                                  estimated_unit_price: e.target.value,
                                })
                              }
                              disabled={isLocked}
                            />
                          </td>
                          <td className="text-right font-semibold">
                            {Number(
                              row.estimated_total_amount || 0,
                            ).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                          {!isNew && (
                            <td className="text-right text-sky-700 font-medium">
                              {Number(row.shipped_qty || 0).toLocaleString()}
                            </td>
                          )}
                          {!isNew && (
                            <td className="text-right text-amber-700 font-semibold">
                              {Number(
                                row.outstanding_qty || 0,
                              ).toLocaleString()}
                            </td>
                          )}
                          {!isLocked && (
                            <td>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger btn-table-action"
                                onClick={() => removeLine(idx)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          )}
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Revisions Tab */}
          {activeTab === "revisions" && !isNew && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Revision History</h2>
              <table className="table">
                <thead>
                  <tr>
                    <th>Revision</th>
                    <th>Status</th>
                    <th>Change Summary</th>
                    <th>Revised By</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {revisions.map((r) => (
                    <tr key={r.id}>
                      <td className="font-semibold">Rev {r.revision_no}</td>
                      <td>{r.status}</td>
                      <td>{r.change_summary || "-"}</td>
                      <td>{r.revised_by_name || "-"}</td>
                      <td>{new Date(r.revised_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Footer Actions */}
          {!isLocked && (
            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                <Save size={16} className="mr-1.5" />
                {saving ? "Saving..." : "Save Pipeline"}
              </button>
            </div>
          )}
        </form>
      )}
      </div>

      {/* Period Allocation Modal */}
      {allocModal.open && activeAllocLine && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl max-w-2xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {formData.supply_period_type} Allocation &mdash;{" "}
                {activeAllocLine.item_name || "Item"}
              </h3>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setAllocModal({ open: false, lineIdx: null })}
              >
                Close
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Projected Qty:{" "}
              <strong>
                {Number(activeAllocLine.projected_qty || 0).toLocaleString()}
              </strong>{" "}
              {activeAllocLine.uom}
              {" | "}
              Allocated:{" "}
              <strong>
                {(!formData.supply_period_type || formData.supply_period_type === "IRREGULAR"
                  ? Object.values(activeAllocLine.period_allocations || {}).reduce(
                      (s, v) => s + Number(v || 0),
                      0,
                    )
                  : periodKeys.reduce(
                      (s, k) =>
                        s + Number(activeAllocLine.period_allocations?.[k] || 0),
                      0,
                    )
                ).toLocaleString()}
              </strong>
            </p>
            {!formData.supply_period_type || formData.supply_period_type === "IRREGULAR" ? (
              <div className="space-y-3">
                {Object.entries(activeAllocLine.period_allocations || {}).length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No custom supply batches scheduled yet. Add batches/dates below as needed.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {Object.entries(activeAllocLine.period_allocations || {}).map(
                      ([slotKey, slotQty], slotIdx) => (
                        <div key={slotIdx} className="flex items-center gap-2">
                          <input
                            type="text"
                            className="input flex-1"
                            placeholder="e.g. Batch 1 - Mar 2026 or 2026-04-15"
                            disabled={isLocked}
                            value={slotKey}
                            onChange={(e) => {
                              const entries = Object.entries(
                                activeAllocLine.period_allocations || {},
                              );
                              entries[slotIdx] = [e.target.value, slotQty];
                              updateLine(allocModal.lineIdx, {
                                period_allocations: Object.fromEntries(entries),
                              });
                            }}
                          />
                          <input
                            type="number"
                            min="0"
                            step="1"
                            className="input w-36 text-right"
                            placeholder="Qty"
                            disabled={isLocked}
                            value={slotQty ?? ""}
                            onChange={(e) => {
                              const nextAlloc = {
                                ...(activeAllocLine.period_allocations || {}),
                                [slotKey]:
                                  e.target.value === "" ? 0 : Number(e.target.value),
                              };
                              updateLine(allocModal.lineIdx, {
                                period_allocations: nextAlloc,
                              });
                            }}
                          />
                          {!isLocked && (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger btn-table-action"
                              onClick={() => {
                                const entries = Object.entries(
                                  activeAllocLine.period_allocations || {},
                                ).filter((_, idx) => idx !== slotIdx);
                                updateLine(allocModal.lineIdx, {
                                  period_allocations: Object.fromEntries(entries),
                                });
                              }}
                              title="Remove batch"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ),
                    )}
                  </div>
                )}
                {!isLocked && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      const existing = activeAllocLine.period_allocations || {};
                      const nextIdx = Object.keys(existing).length + 1;
                      let label = `Batch ${nextIdx}`;
                      while (Object.prototype.hasOwnProperty.call(existing, label)) {
                        label = `${label} (${Date.now().toString().slice(-3)})`;
                      }
                      updateLine(allocModal.lineIdx, {
                        period_allocations: { ...existing, [label]: 0 },
                      });
                    }}
                  >
                    <Plus size={14} className="mr-1" />
                    Add Supply Batch / Date
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {periodKeys.map((pk) => (
                  <div key={pk}>
                    <label className="label text-xs">{pk}</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      className="input"
                      disabled={isLocked}
                      value={activeAllocLine.period_allocations?.[pk] ?? ""}
                      onChange={(e) => {
                        const nextAlloc = {
                          ...(activeAllocLine.period_allocations || {}),
                          [pk]:
                            e.target.value === "" ? 0 : Number(e.target.value),
                        };
                        updateLine(allocModal.lineIdx, {
                          period_allocations: nextAlloc,
                        });
                      }}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <UnitConversionModal
        open={convModal.open}
        itemId={convModal.itemId}
        defaultUom={convModal.defaultUom}
        currentUom={convModal.currentUom}
        conversions={unitConversions}
        onClose={() =>
          setConvModal({
            open: false,
            itemId: null,
            defaultUom: "",
            currentUom: "",
            rowIdx: null,
          })
        }
        onApply={(payload) => {
          const { converted_qty } = payload || {};
          const idx = convModal.rowIdx;
          if (idx == null) return;
          updateLine(idx, {
            projected_qty: Number(converted_qty || 0),
            uom: convModal.defaultUom || "PCS",
          });
        }}
      />

      {/* Unit Converter Setup Modal */}
      {setupConvModal.open && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setSetupConvModal((prev) => ({ ...prev, open: false }))}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-lg border border-slate-200 dark:border-slate-700 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/60">
              <div className="flex items-center gap-2">
                <Ruler size={18} className="text-[#0E3646] dark:text-sky-400" />
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                    Unit Converter
                  </h3>
                  <p className="text-xs text-slate-500">
                    Set unit-to-unit conversion factor per item
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSetupConvModal((prev) => ({ ...prev, open: false }))
                }
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveSetupConverter} className="p-5 space-y-4">
              <div>
                <label className="label">Product / Item *</label>
                <select
                  className="select w-full"
                  value={setupConvModal.item_id}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const item = itemsMaster.find(
                      (i) => String(i.id) === String(nextId),
                    );
                    setSetupConvModal((prev) => ({
                      ...prev,
                      item_id: nextId,
                      to_uom: item?.uom || prev.to_uom || "PCS",
                    }));
                  }}
                  required
                >
                  <option value="">Select item...</option>
                  {itemsMaster.map((it) => (
                    <option key={it.id} value={String(it.id)}>
                      {it.item_code} - {it.item_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">From Unit *</label>
                  <select
                    className="select w-full"
                    value={setupConvModal.from_uom}
                    onChange={(e) => {
                      const nextFrom = e.target.value;
                      const existing = (unitConversions || []).find(
                        (c) =>
                          Number(c.item_id) === Number(setupConvModal.item_id) &&
                          String(c.from_uom || "").toUpperCase() ===
                            nextFrom.toUpperCase() &&
                          String(c.to_uom || "").toUpperCase() ===
                            String(setupConvModal.to_uom || "").toUpperCase(),
                      );
                      setSetupConvModal((prev) => ({
                        ...prev,
                        from_uom: nextFrom,
                        conversion_factor: existing?.conversion_factor
                          ? String(existing.conversion_factor)
                          : prev.conversion_factor,
                      }));
                    }}
                    required
                  >
                    <option value="">Select From UOM...</option>
                    {uomCodes.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">To Unit *</label>
                  <select
                    className="select w-full"
                    value={setupConvModal.to_uom}
                    onChange={(e) => {
                      const nextTo = e.target.value;
                      const existing = (unitConversions || []).find(
                        (c) =>
                          Number(c.item_id) === Number(setupConvModal.item_id) &&
                          String(c.from_uom || "").toUpperCase() ===
                            String(setupConvModal.from_uom || "").toUpperCase() &&
                          String(c.to_uom || "").toUpperCase() ===
                            nextTo.toUpperCase(),
                      );
                      setSetupConvModal((prev) => ({
                        ...prev,
                        to_uom: nextTo,
                        conversion_factor: existing?.conversion_factor
                          ? String(existing.conversion_factor)
                          : prev.conversion_factor,
                      }));
                    }}
                    required
                  >
                    <option value="">Select To UOM...</option>
                    {uomCodes.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="label">Conversion Factor *</label>
                <input
                  type="number"
                  step="any"
                  min="0.000001"
                  className="input w-full"
                  placeholder="e.g. 2500"
                  value={setupConvModal.conversion_factor}
                  onChange={(e) =>
                    setSetupConvModal((prev) => ({
                      ...prev,
                      conversion_factor: e.target.value,
                    }))
                  }
                  required
                />
                {setupConvModal.from_uom &&
                  setupConvModal.to_uom &&
                  Number(setupConvModal.conversion_factor) > 0 && (
                    <p className="text-xs text-teal-700 dark:text-teal-400 mt-1.5 font-medium">
                      1 {setupConvModal.from_uom} ={" "}
                      {Number(setupConvModal.conversion_factor).toLocaleString()}{" "}
                      {setupConvModal.to_uom}
                    </p>
                  )}
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={Boolean(setupConvModal.is_active)}
                  onChange={(e) =>
                    setSetupConvModal((prev) => ({
                      ...prev,
                      is_active: e.target.checked,
                    }))
                  }
                />
                <span className="text-sm font-medium">Active</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() =>
                    setSetupConvModal((prev) => ({ ...prev, open: false }))
                  }
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={setupConvModal.saving}
                >
                  {setupConvModal.saving ? "Saving..." : "Save Conversion"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAttach && !isNew && (
        <DocumentAttachmentsModal
          open={showAttach}
          onClose={() => setShowAttach(false)}
          docType="procurement-pipeline"
          docId={id}
        />
      )}
    </div>
  );
}
