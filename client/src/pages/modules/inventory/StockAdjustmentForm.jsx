/**
 * @fileoverview StockAdjustmentForm component.
 * Provides functionality for StockAdjustmentForm.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";

import { api } from "api/client";

import { useUoms } from "@/hooks/useUoms";
import UnitConversionModal from "@/components/UnitConversionModal";
import { filterByPrefix } from "@/utils/searchUtils.js";
import {
  ArrowLeft,
  SlidersHorizontal,
  ClipboardList,
  TrendingUp,
  TrendingDown,
  Settings2,
  Package,
  Plus,
  Trash2,
  Calculator,
  Save,
} from "lucide-react";
import { usePermission } from "@/auth/PermissionContext.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function StockAdjustmentForm() {
  const { hasExceptional } = usePermission();
  const { uoms, loading: uomsLoading } = useUoms();
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = !id || id === "new";
  const [searchParams] = useSearchParams();
  const mode = (searchParams.get("mode") || "").toLowerCase();
  const isView = !isNew && mode === "view";

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [availableItems, setAvailableItems] = useState([]);
  const [warehouses, setWarehouses] = useState([]);

  const [formData, setFormData] = useState({
    adjustmentNo: "",
    adjustmentDate: new Date().toISOString().split("T")[0],
    warehouseId: "",
    adjustmentType: "PHYSICAL_COUNT",
    referenceDoc: "",
    reason: "",
    status: "DRAFT",
  });

  const [items, setItems] = useState([]);
  const [itemQueries, setItemQueries] = useState({});
  const [unitConversions, setUnitConversions] = useState([]);
  const [convModal, setConvModal] = useState({
    open: false,
    itemId: null,
    defaultUom: "",
    currentUom: "",
    rowId: null,
  });
  const defaultUomCode = useMemo(() => {
    const list = Array.isArray(uoms) ? uoms : [];
    const pcs =
      list.find((u) => String(u.uom_code || "").toUpperCase() === "PCS") ||
      list[0];
    if (pcs && pcs.uom_code) return pcs.uom_code;
    return "PCS";
  }, [uoms]);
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
  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get("/inventory/items"),
      api.get("/inventory/warehouses"),
      api.get("/inventory/unit-conversions"),
    ])
      .then(([itemsRes, whRes, convRes]) => {
        if (!mounted) return;
        setAvailableItems(
          Array.isArray(itemsRes.data?.items) ? itemsRes.data.items : [],
        );
        setWarehouses(Array.isArray(whRes.data?.items) ? whRes.data.items : []);
        setUnitConversions(
          Array.isArray(convRes.data?.items) ? convRes.data.items : [],
        );
      })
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
      .get("/inventory/stock-adjustments/next-no")
      .then((res) => {
        if (res.data?.next_no) {
          setFormData((prev) => ({
            ...prev,
            adjustmentNo: res.data.next_no,
          }));
        }
      })
      .catch(() => {
        // ignore; server will still auto-generate on save
      });
  }, [isNew]);

  const skipStockRefresh = useRef(false);

  useEffect(() => {
    if (isNew) {
      const id = Date.now();
      setItems([
        {
          id,
          item_id: "",
          itemCode: "",
          itemName: "",
          currentStock: 0,
          adjustedStock: 0,
          uom: "",
          unitCost: 0,
          remarks: "",
        },
      ]);
      setItemQueries({ [id]: "" });
      return;
    }

    let mounted = true;
    setLoading(true);
    setError("");

    api
      .get(`/inventory/stock-adjustments/${id}`)
      .then((res) => {
        if (!mounted) return;
        skipStockRefresh.current = true;
        const a = res.data?.item;
        const details = Array.isArray(res.data?.details)
          ? res.data.details
          : [];
        if (!a) return;

        setFormData({
          adjustmentNo: a.adjustment_no || "",
          adjustmentDate: a.adjustment_date
            ? new Date(a.adjustment_date).toISOString().split("T")[0]
            : new Date().toISOString().split("T")[0],
          warehouseId: a.warehouse_id ? String(a.warehouse_id) : "",
          adjustmentType: a.adjustment_type || "PHYSICAL_COUNT",
          referenceDoc: a.reference_doc || "",
          reason: a.reason || "",
          status: a.status || "DRAFT",
        });

        const mappedItems = details.length
          ? details.map((d) => ({
              id: d.id || Date.now() + Math.random(),
              item_id: d.item_id ? String(d.item_id) : "",
              itemCode: d.item_code || "",
              itemName: d.item_name || "",
              currentStock: Number(d.current_stock) || 0,
              adjustedStock: Number(d.adjusted_stock) || 0,
              uom: d.uom || "PCS",
              unitCost: Number(d.unit_cost) || 0,
              remarks: d.remarks || "",
            }))
          : [];
        setItems(mappedItems);
        const initQueries = {};
        mappedItems.forEach((i) => {
          initQueries[i.id] = i.itemName || i.itemCode || "";
        });
        setItemQueries(initQueries);
      })
      .catch((e) => {
        if (!mounted) return;
        setError(
          e?.response?.data?.message || "Failed to load stock adjustment",
        );
      })
      .finally(() => {
        if (!mounted) return;
        setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [id, isNew]);

  const normalizedDetails = useMemo(() => {
    return items
      .filter((r) => r.item_id)
      .map((r) => ({
        item_id: Number(r.item_id),
        current_stock: Number(r.currentStock) || 0,
        adjusted_stock: Number(r.adjustedStock) || 0,
        qty: Number(r.adjustedStock) - Number(r.currentStock), // Difference
        unit_cost: Number(r.unitCost) || 0,
        remarks: r.remarks,
      }));
  }, [items]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    try {
      const payload = {
        adjustment_no: formData.adjustmentNo || undefined,
        adjustment_date: formData.adjustmentDate,
        warehouse_id: formData.warehouseId
          ? Number(formData.warehouseId)
          : null,
        adjustment_type: formData.adjustmentType,
        reference_doc: formData.referenceDoc,
        reason: formData.reason,
        status: formData.status,
        details: normalizedDetails,
      };

      if (isNew) {
        await api.post("/inventory/stock-adjustments", payload);
      } else {
        await api.put(`/inventory/stock-adjustments/${id}`, payload);
      }

      navigate("/inventory/stock-adjustments", { state: { refresh: true } });
    } catch (e2) {
      setError(
        e2?.response?.data?.message || "Failed to save stock adjustment",
      );
    } finally {
      setSaving(false);
    }
  };

  const addItem = () => {
    const newId = Date.now();
    setItems([
      ...items,
      {
        id: newId,
        item_id: "",
        itemCode: "",
        itemName: "",
        currentStock: 0,
        adjustedStock: 0,
        uom: "",
        unitCost: 0,
        remarks: "",
      },
    ]);
    setItemQueries((prev) => ({ ...prev, [newId]: "" }));
  };

  const removeItem = (id) => {
    setItems(items.filter((item) => item.id !== id));
  };

  const fetchCurrentStock = async (itemId, warehouseId) => {
    if (!itemId || !warehouseId) return 0;
    try {
      const res = await api.get("/inventory/stock/balance", {
        params: {
          item_id: itemId,
          warehouse_id: warehouseId,
        },
      });
      return Number(res.data?.qty || 0);
    } catch {
      return 0;
    }
  };

  const updateItem = async (id, field, value) => {
    // We update state first
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const updated = { ...item, [field]: value };
          if (field === "item_id") {
            const selected = availableItems.find(
              (ai) => String(ai.id) === String(value),
            );
            updated.itemCode = selected?.item_code || "";
            updated.itemName = selected?.item_name || "";
            updated.unitCost = selected?.cost_price || 0;
            updated.uom = selected?.uom || defaultUomCode;
          }
          return updated;
        }
        return item;
      }),
    );

    // If item_id changed, fetch its stock
    if (field === "item_id" && value && formData.warehouseId) {
      const wid = formData.warehouseId;
      const stock = await fetchCurrentStock(value, wid);
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, currentStock: stock } : item,
        ),
      );
    }
  };

  // Refresh all stocks when warehouseId changes
  useEffect(() => {
    if (skipStockRefresh.current) {
      skipStockRefresh.current = false;
      return;
    }
    if (!formData.warehouseId || !items.length) return;

    const refreshAllStocks = async () => {
      const wid = formData.warehouseId;
      const updatedItems = await Promise.all(
        items.map(async (item) => {
          if (!item.item_id) return item;
          const stock = await fetchCurrentStock(item.item_id, wid);
          return { ...item, currentStock: stock };
        }),
      );
      setItems(updatedItems);
    };

    refreshAllStocks();
  }, [formData.warehouseId]);

  const selectReason = (reason) => {
    setFormData((prev) => ({ ...prev, reason: reason }));
  };

  const getTypeCardClass = (type) => {
    const base =
      "border-2 rounded-xl p-4 cursor-pointer transition-all text-center hover:shadow-sm";
    const active =
      formData.adjustmentType === type
        ? "ring-2 ring-brand-500 bg-brand-50/70 dark:bg-brand-950/40 border-brand-500 dark:border-brand-400"
        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700";

    if (type === "INCREASE")
      return `${base} ${
        formData.adjustmentType === type
          ? "border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30"
          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-300 dark:hover:border-emerald-700"
      }`;
    if (type === "DECREASE")
      return `${base} ${
        formData.adjustmentType === type
          ? "border-rose-500 dark:border-rose-400 ring-2 ring-rose-500/40 bg-rose-50/70 dark:bg-rose-950/30"
          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-rose-300 dark:hover:border-rose-700"
      }`;
    return `${base} ${active}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
              <SlidersHorizontal className="w-6 h-6 text-brand-900 dark:text-brand-400" />
              {isNew
                ? "New Stock Adjustment"
                : isView
                  ? "View Stock Adjustment"
                  : "Edit Stock Adjustment"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Adjust stock quantities for corrections
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`badge ${
              formData.status === "DRAFT"
                ? "badge-neutral"
                : "badge-success"
            }`}
          >
            {formData.status}
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {loading && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3 text-sm text-slate-500 dark:text-slate-400">
            Loading...
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-5 py-3 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <fieldset disabled={isView} className="space-y-6">
          {/* Adjustment Type Selection */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Select Adjustment Type
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Choose the reason category for this stock adjustment
                </p>
              </div>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div
                  className={getTypeCardClass("PHYSICAL_COUNT")}
                  onClick={() =>
                    !isView &&
                    setFormData({
                      ...formData,
                      adjustmentType: "PHYSICAL_COUNT",
                    })
                  }
                >
                  <div className="w-10 h-10 mx-auto mb-2.5 rounded-xl bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center">
                    <ClipboardList className="w-5 h-5" />
                  </div>
                  <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    Physical Count
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Based on actual inventory count
                  </div>
                </div>
                <div
                  className={getTypeCardClass("INCREASE")}
                  onClick={() =>
                    !isView &&
                    setFormData({ ...formData, adjustmentType: "INCREASE" })
                  }
                >
                  <div className="w-10 h-10 mx-auto mb-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    Stock Increase
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Add stock (found, corrections)
                  </div>
                </div>
                <div
                  className={getTypeCardClass("DECREASE")}
                  onClick={() =>
                    !isView &&
                    setFormData({ ...formData, adjustmentType: "DECREASE" })
                  }
                >
                  <div className="w-10 h-10 mx-auto mb-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 flex items-center justify-center">
                    <TrendingDown className="w-5 h-5" />
                  </div>
                  <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    Stock Decrease
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Reduce stock (damage, theft)
                  </div>
                </div>
                <div
                  className={getTypeCardClass("OTHER")}
                  onClick={() =>
                    !isView &&
                    setFormData({ ...formData, adjustmentType: "OTHER" })
                  }
                >
                  <div className="w-10 h-10 mx-auto mb-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
                    <Settings2 className="w-5 h-5" />
                  </div>
                  <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    Other Adjustment
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Miscellaneous adjustments
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Adjustment Information */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
                <ClipboardList className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Adjustment Information
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Document details, warehouse selection, and adjustment reason
                </p>
              </div>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div>
                  <label className="label">Adjustment No</label>
                  <input
                    type="text"
                    className="input w-full bg-slate-50 dark:bg-slate-800/60"
                    value={formData.adjustmentNo}
                    disabled
                  />
                </div>
                <div>
                  <label className="label">
                    Adjustment Date <span className="text-rose-500">*</span>
                  </label>
                  <AntDateTimeInput
                    type="date"
                    className="input w-full"
                    value={formData.adjustmentDate}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        adjustmentDate: e.target.value,
                      })
                    }
                    required
                    disabled={!isNew && !hasExceptional("DOCUMENT.EDIT_DATE")}
                  />
                </div>
                <div>
                  <label className="label">
                    Warehouse <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    className="input w-full"
                    value={formData.warehouseId}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        warehouseId: e.target.value,
                      })
                    }
                  >
                    <option value="">-- Select Warehouse --</option>
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.warehouse_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Adjustment Type</label>
                  <input
                    type="text"
                    className="input w-full bg-slate-50 dark:bg-slate-800/60"
                    value={formData.adjustmentType}
                    disabled
                  />
                </div>
                <div>
                  <label className="label">Reference Document</label>
                  <input
                    type="text"
                    className="input w-full"
                    placeholder="e.g., PC-2024-001"
                    value={formData.referenceDoc}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        referenceDoc: e.target.value,
                      })
                    }
                  />
                </div>
                <div>
                  <label className="label">Status</label>
                  <div className="mt-2">
                    <span
                      className={`badge ${
                        formData.status === "DRAFT"
                          ? "badge-neutral"
                          : "badge-success"
                      }`}
                    >
                      {formData.status}
                    </span>
                  </div>
                </div>
              </div>

              {/* Reason */}
              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800">
                <label className="label">
                  Adjustment Reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  className="input w-full"
                  rows="3"
                  placeholder="Provide detailed reason for this adjustment..."
                  value={formData.reason}
                  onChange={(e) =>
                    setFormData({ ...formData, reason: e.target.value })
                  }
                  required
                ></textarea>
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {[
                    "Physical count variance",
                    "Damaged goods",
                    "Expired items",
                    "Theft/Loss",
                    "Found items",
                    "System error correction",
                    "Other",
                  ].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => selectReason(r)}
                      className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                        formData.reason === r
                          ? "bg-brand-600 text-white border-brand-600"
                          : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Items Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-wrap justify-between items-center gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Adjustment Items
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Specify current and adjusted stock quantities per item
                  </p>
                </div>
              </div>
              {!isView && (
                <button
                  type="button"
                  onClick={addItem}
                  className="btn btn-primary text-sm inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Add Item
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="table w-full text-sm text-left">
                <thead>
                  <tr>
                    <th className="w-1/2 min-w-[280px]">Item</th>
                    <th className="w-24 min-w-[100px]">Item Code</th>
                    <th className="w-16 min-w-[60px]">Current Stock</th>
                    <th className="w-32 min-w-[130px]">Adjusted Stock</th>
                    <th className="w-20 min-w-[80px]">Diff</th>
                    <th className="w-20 min-w-[80px]">UOM</th>
                    <th className="w-24 min-w-[90px]">Unit Cost</th>
                    <th className="w-28 min-w-[100px]">Impact</th>
                    <th className="w-48 min-w-[200px]">Remarks</th>
                    <th className="w-16"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {items.map((item) => {
                    const diff =
                      Number(item.adjustedStock) -
                      Number(item.currentStock);
                    const impact = diff * Number(item.unitCost);
                    const itemQuery = itemQueries[item.id] || "";
                    const searchResults = itemQuery.trim()
                      ? filterByPrefix(availableItems, {
                          query: itemQuery,
                          searchFields: [
                            "item_code",
                            "item_name",
                            "barcode",
                          ],
                        })
                      : [];

                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="p-2">
                          <div className="relative">
                            <input
                              id={`sa-item-search-${item.id}`}
                              autoComplete="off"
                              className="input text-sm py-1.5 w-full"
                              placeholder="Scan barcode or type item name"
                              value={itemQueries[item.id] || ""}
                              onChange={(e) => {
                                const val = e.target.value;
                                setItemQueries((prev) => ({
                                  ...prev,
                                  [item.id]: val,
                                }));
                                if (item.item_id) {
                                  updateItem(item.id, "item_id", "");
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  const query = (
                                    itemQueries[item.id] || ""
                                  ).trim();
                                  if (!query || !searchResults.length)
                                    return;
                                  updateItem(
                                    item.id,
                                    "item_id",
                                    String(searchResults[0].id),
                                  );
                                  setItemQueries((prev) => ({
                                    ...prev,
                                    [item.id]: searchResults[0].item_name,
                                  }));
                                }
                              }}
                            />
                            {searchResults.length && !item.item_id
                              ? (() => {
                                  const el = document.getElementById(
                                    `sa-item-search-${item.id}`,
                                  );
                                  const r = el
                                    ? el.getBoundingClientRect()
                                    : { bottom: 0, left: 0, width: 0 };
                                  return (
                                    <div
                                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-48 overflow-auto"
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
                                          className="block w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs"
                                          onClick={() => {
                                            updateItem(
                                              item.id,
                                              "item_id",
                                              String(o.id),
                                            );
                                            setItemQueries((prev) => ({
                                              ...prev,
                                              [item.id]: o.item_name,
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
                        <td className="p-2">
                          <input
                            type="text"
                            className="input text-sm py-1.5 bg-slate-50 dark:bg-slate-800/60 w-24"
                            value={item.itemCode || ""}
                            readOnly
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            className="input text-sm py-1.5 bg-slate-50 dark:bg-slate-800/60 w-16"
                            value={item.currentStock}
                            readOnly
                          />
                        </td>
                        <td className="p-2">
                          <div className="flex items-center gap-3">
                            <input
                              type="number"
                              className="input text-sm py-1.5 font-semibold w-36"
                              value={item.adjustedStock}
                              onChange={(e) =>
                                updateItem(
                                  item.id,
                                  "adjustedStock",
                                  e.target.value,
                                )
                              }
                            />
                            {(() => {
                              const it = availableItems.find(
                                (ai) =>
                                  String(ai.id) === String(item.item_id),
                              );
                              const defaultUom =
                                (it?.uom && String(it.uom)) ||
                                (item.uom && String(item.uom)) ||
                                (defaultUomCode
                                  ? String(defaultUomCode)
                                  : "");
                              const nonDefaults = (
                                Array.isArray(unitConversions)
                                  ? unitConversions
                                  : []
                              )
                                .filter(
                                  (c) =>
                                    Number(c.is_active) &&
                                    Number(c.item_id) ===
                                      Number(item.item_id) &&
                                    String(c.to_uom) === defaultUom,
                                )
                                .map((c) => String(c.from_uom));
                              const preferredUom =
                                item.uom && String(item.uom) !== defaultUom
                                  ? String(item.uom)
                                  : nonDefaults[0] || "";
                              const hasConv =
                                nonDefaults.length > 0 &&
                                preferredUom &&
                                preferredUom !== defaultUom;
                              return hasConv ? (
                                <button
                                  type="button"
                                  className="px-2 py-1 text-xs border border-brand-600 text-brand-700 dark:text-brand-300 dark:border-brand-500 rounded-md hover:bg-brand-600 hover:text-white transition-colors"
                                  onClick={() =>
                                    setConvModal({
                                      open: true,
                                      itemId: item.item_id,
                                      defaultUom: defaultUom,
                                      currentUom: preferredUom,
                                      rowId: item.id,
                                    })
                                  }
                                >
                                  {`number of ${preferredUom}`}
                                </button>
                              ) : null;
                            })()}
                          </div>
                        </td>
                        <td className="p-2 font-bold">
                          <span
                            className={
                              diff > 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : diff < 0
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-slate-400"
                            }
                          >
                            {diff > 0 ? "+" : ""}
                            {diff}
                          </span>
                        </td>
                        <td className="p-2">
                          <select
                            className="input text-sm py-1.5"
                            value={item.uom}
                            onChange={(e) =>
                              updateItem(item.id, "uom", e.target.value)
                            }
                          >
                            {uomsLoading ? (
                              <option>Loading...</option>
                            ) : (
                              uoms.map((u) => (
                                <option key={u.id} value={u.uom_code}>
                                  {u.uom_code}
                                </option>
                              ))
                            )}
                          </select>
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            className="input text-sm py-1.5"
                            value={item.unitCost}
                            onChange={(e) =>
                              updateItem(
                                item.id,
                                "unitCost",
                                e.target.value,
                              )
                            }
                          />
                        </td>
                        <td className="p-2 font-medium text-slate-800 dark:text-slate-200">
                          {impact.toFixed(2)}
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            className="input text-sm py-1.5"
                            placeholder="Optional"
                            value={item.remarks}
                            onChange={(e) =>
                              updateItem(item.id, "remarks", e.target.value)
                            }
                          />
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                            title="Remove item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {items.length === 0 && (
                    <tr>
                      <td
                        colSpan="10"
                        className="p-8 text-center text-slate-500 dark:text-slate-400"
                      >
                        No items added. Click "Add Item" to begin.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Summary */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
                <Calculator className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Adjustment Impact Summary
              </h2>
            </div>
            <div className="p-6 flex flex-wrap gap-8 text-sm">
              <div>
                <span className="text-xs uppercase font-semibold text-slate-500 dark:text-slate-400 block">
                  Total Items Adjusted
                </span>
                <span className="font-bold text-lg text-slate-900 dark:text-slate-100 font-mono">
                  {items.length}
                </span>
              </div>
              <div>
                <span className="text-xs uppercase font-semibold text-slate-500 dark:text-slate-400 block">
                  Net Qty Change
                </span>
                <span className="font-bold text-lg text-brand-700 dark:text-brand-400 font-mono">
                  {items.reduce(
                    (acc, i) =>
                      acc +
                      (Number(i.adjustedStock) - Number(i.currentStock)),
                    0,
                  )}
                </span>
              </div>
              <div>
                <span className="text-xs uppercase font-semibold text-slate-500 dark:text-slate-400 block">
                  Total Value Impact
                </span>
                <span className="font-bold text-lg text-brand-700 dark:text-brand-400 font-mono">
                  {items
                    .reduce(
                      (acc, i) =>
                        acc +
                        (Number(i.adjustedStock) - Number(i.currentStock)) *
                          Number(i.unitCost),
                      0,
                    )
                    .toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </fieldset>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="btn btn-secondary"
          >
            Cancel
          </button>
          {!isView ? (
            <button
              type="submit"
              disabled={saving}
              className="btn btn-success inline-flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Adjustment"}
            </button>
          ) : null}
        </div>
      </form>
      <UnitConversionModal
        open={convModal.open}
        onClose={() =>
          setConvModal({
            open: false,
            itemId: null,
            defaultUom: "",
            currentUom: "",
            rowId: null,
          })
        }
        itemId={convModal.itemId ? Number(convModal.itemId) : null}
        defaultUom={String(convModal.defaultUom || "")}
        currentUom={String(convModal.currentUom || "")}
        conversions={unitConversions}
        onApply={({ converted_qty }) => {
          const rowId = convModal.rowId;
          if (rowId != null) {
            updateItem(rowId, "adjustedStock", converted_qty);
          }
        }}
      />
    </div>
  );
}
