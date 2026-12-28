import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ClipboardList,
  FileText,
  Package,
  Plus,
  Save,
} from "lucide-react";

import { api } from "api/client";
import { useUoms } from "@/hooks/useUoms";
import { filterByPrefix } from "@/utils/searchUtils.js";
import "./MaterialRequisitionForm.css";
import { usePermission } from "@/auth/PermissionContext.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

function normalizeDate(v) {
  if (!v) return new Date().toISOString().split("T")[0];
  const s = String(v);
  return s.includes("T") ? s.split("T")[0] : s;
}

export default function MaterialRequisitionForm() {
  const { hasExceptional } = usePermission();
  const { uoms, loading: uomsLoading } = useUoms();
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = id === "new";

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [availableItems, setAvailableItems] = useState([]);
  const [users, setUsers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [itemQueries, setItemQueries] = useState({});

  const [formData, setFormData] = useState({
    requisitionNo: isNew ? "Auto-generated" : "",
    requisitionDate: new Date().toISOString().split("T")[0],
    warehouseId: "",
    departmentId: "",
    requisitionType: "INTERNAL",
    priority: "MEDIUM",
    requestedBy: "",
    remarks: "",
    status: "DRAFT",
  });

  const [items, setItems] = useState([
    {
      id: 1,
      item_id: "",
      itemCode: "",
      itemName: "",
      qtyRequested: "",
      qtyIssued: 0,
      uom: "PCS",
      batchNo: "",
      serialNo: "",
    },
  ]);

  useEffect(() => {
    let mounted = true;

    // Fetch users
    api
      .get("/admin/users", { params: { active: 1 } })
      .then((res) => {
        if (!mounted) return;
        const items =
          (res?.data &&
            res.data.data &&
            Array.isArray(res.data.data.items) &&
            res.data.data.items) ||
          (Array.isArray(res?.data?.items) && res.data.items) ||
          [];
        setUsers(items);
      })
      .catch(() => {});

    // Fetch warehouses
    api
      .get("/inventory/warehouses")
      .then((res) => {
        if (!mounted) return;
        setWarehouses(Array.isArray(res.data?.items) ? res.data.items : []);
      })
      .catch((err) => console.error("Failed to load warehouses", err));

    // Fetch departments
    api
      .get("/admin/departments")
      .then((res) => {
        if (!mounted) return;
        setDepartments(Array.isArray(res.data?.items) ? res.data.items : []);
      })
      .catch((err) => console.error("Failed to load departments", err));

    api
      .get("/inventory/items")
      .then((res) => {
        if (!mounted) return;
        setAvailableItems(Array.isArray(res.data?.items) ? res.data.items : []);
      })
      .catch((e) => {
        if (!mounted) return;
        setError(e?.response?.data?.message || "Failed to load items");
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isNew) return;
    let cancelled = false;
    async function prefillNextNo() {
      try {
        const res = await api.get("/inventory/material-requisitions");
        const items = Array.isArray(res.data?.items) ? res.data.items : [];
        let max = 0;
        for (const it of items) {
          const no = String(it.requisition_no || "");
          if (/^MRS-\d{6}$/.test(no)) {
            const n = parseInt(no.slice(4), 10);
            if (Number.isFinite(n) && n > max) max = n;
          }
        }
        const next = `MRS-${String(max + 1).padStart(6, "0")}`;
        if (!cancelled) {
          setFormData((prev) => ({
            ...prev,
            requisitionNo: next,
          }));
        }
      } catch {}
    }
    prefillNextNo();
    return () => {
      cancelled = true;
    };
  }, [isNew]);

  useEffect(() => {
    if (isNew) return;
    let mounted = true;
    setLoading(true);
    setError("");

    api
      .get(`/inventory/material-requisitions/${id}`)
      .then((res) => {
        if (!mounted) return;
        const r = res.data?.item;
        const details = Array.isArray(res.data?.details)
          ? res.data.details
          : [];
        if (!r) return;

        setFormData({
          requisitionNo: r.requisition_no || "",
          requisitionDate: normalizeDate(r.requisition_date),
          warehouseId: r.warehouse_id || "",
          departmentId: r.department_id || "",
          requisitionType: r.requisition_type || "INTERNAL",
          priority: r.priority || "MEDIUM",
          requestedBy: r.requested_by || "",
          remarks: r.remarks || "",
          status: r.status || "DRAFT",
        });

        setItems(
          details.length
            ? details.map((d) => ({
                id: d.id || Date.now() + Math.random(),
                item_id: d.item_id ? String(d.item_id) : "",
                itemCode: d.item_code || "",
                itemName: d.item_name || "",
                qtyRequested: Number(d.qty_requested) || 0,
                qtyIssued: Number(d.qty_issued) || 0,
                uom: d.uom || "PCS",
                batchNo: d.batch_no || "",
                serialNo: d.serial_no || "",
              }))
            : [
                {
                  id: 1,
                  item_id: "",
                  itemCode: "",
                  itemName: "",
                  qtyRequested: "",
                  qtyIssued: 0,
                  uom: "PCS",
                },
              ],
        );
        const initQueries = {};
        (details.length ? details : [{ id: 1 }]).forEach((d) => {
          initQueries[d.id || 1] = d.item_name || "";
        });
        setItemQueries(initQueries);
      })
      .catch((e) => {
        if (!mounted) return;
        setError(
          e?.response?.data?.message || "Failed to load material requisition",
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
        qty_requested: Math.max(0, parseInt(r.qtyRequested, 10) || 0),
        batch_no: r.batchNo || null,
        serial_no: r.serialNo || null,
      }));
  }, [items]);

  const itemSelectOptions = useMemo(
    () =>
      Array.isArray(availableItems)
        ? availableItems.map((ai) => ({
            value: String(ai.id),
            label: `${ai.item_code || ""} - ${ai.item_name || ""}`,
          }))
        : [],
    [availableItems],
  );

  const statusColors = {
    DRAFT:
      "badge bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    PENDING:
      "badge bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    PENDING_APPROVAL:
      "badge bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    SUBMITTED:
      "badge bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    APPROVED:
      "badge bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    ISSUED:
      "badge bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
    REJECTED:
      "badge bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  };

  const handleSubmit = async (e, statusOverride) => {
    if (e) e.preventDefault();
    setSaving(true);
    setError("");

    try {
      const payload = {
        requisition_no: isNew ? undefined : formData.requisitionNo,
        requisition_date: normalizeDate(formData.requisitionDate),
        warehouse_id: formData.warehouseId || null,
        department_id: formData.departmentId || null,
        requisition_type: formData.requisitionType,
        priority: formData.priority,
        requested_by: formData.requestedBy || null,
        remarks: formData.remarks || null,
        status: statusOverride || formData.status,
        details: normalizedDetails,
      };

      if (isNew) {
        await api.post("/inventory/material-requisitions", payload);
      } else {
        await api.put(`/inventory/material-requisitions/${id}`, payload);
      }

      navigate("/inventory/material-requisitions", {
        state: { refresh: true },
      });
    } catch (e2) {
      setError(
        e2?.response?.data?.message || "Failed to save material requisition",
      );
    } finally {
      setSaving(false);
    }
  };

  const forwardForApproval = async () => {
    setSaving(true);
    setError("");
    try {
      const payload = {
        requisition_no: isNew ? undefined : formData.requisitionNo,
        requisition_date: normalizeDate(formData.requisitionDate),
        warehouse_id: formData.warehouseId || null,
        department_id: formData.departmentId || null,
        requisition_type: formData.requisitionType,
        priority: formData.priority,
        requested_by: formData.requestedBy || null,
        remarks: formData.remarks || null,
        status: formData.status || "DRAFT",
        details: normalizedDetails,
      };
      let newId = id;
      if (isNew) {
        const res = await api.post("/inventory/material-requisitions", payload);
        newId = res?.data?.id ? String(res.data.id) : null;
        if (!newId) throw new Error("Failed to create requisition");
      } else {
        await api.put(`/inventory/material-requisitions/${id}`, payload);
      }
      const targetId = newId || id;
      const submitRes = await api.post(
        `/inventory/material-requisitions/${targetId}/submit`,
        { amount: null },
      );
      const instanceId = submitRes?.data?.instanceId;
      setFormData((prev) => ({
        ...prev,
        status: submitRes?.data?.status || "PENDING_APPROVAL",
      }));
      if (instanceId) {
        navigate(`/administration/workflows/approvals/${instanceId}`);
      } else {
        navigate("/inventory/material-requisitions", {
          state: { refresh: true },
        });
      }
    } catch (e2) {
      setError(
        e2?.response?.data?.message ||
          e2?.message ||
          "Failed to forward for approval",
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
        qtyRequested: "",
        qtyIssued: 0,
        uom: "PCS",
        batchNo: "",
        serialNo: "",
      },
    ]);
    setItemQueries((prev) => ({ ...prev, [newId]: "" }));
  };

  const handleSelectItem = (rowId, item) => {
    setItems(
      items.map((i) =>
        i.id === rowId
          ? {
              ...i,
              item_id: String(item.id),
              itemCode: item.item_code || "",
              itemName: item.item_name || "",
              uom: item.uom || "PCS",
            }
          : i,
      ),
    );
    setItemQueries((prev) => ({ ...prev, [rowId]: item.item_name || "" }));
  };

  const removeItem = (id) => {
    setItems(items.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Canonical Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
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
              <ClipboardList className="w-6 h-6 text-brand-900 dark:text-brand-400" />
              <span>
                {isNew
                  ? "New Material Requisition"
                  : "Edit Material Requisition"}
              </span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Request materials from warehouse inventory
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={
              statusColors[formData.status] ||
              "badge bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }
          >
            {formData.status}
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {loading ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3 text-sm text-slate-500 dark:text-slate-400">
            Loading...
          </div>
        ) : null}
        {error ? (
          <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-5 py-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        ) : null}

        {/* Section 1: Requisition Details */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Requisition Details
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Header references, warehouse, department, and requester
                information
              </p>
            </div>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="label">Requisition No</label>
                <input
                  type="text"
                  className="input w-full bg-slate-50 dark:bg-slate-800/60"
                  value={formData.requisitionNo}
                  disabled
                />
              </div>
              <div>
                <label className="label">Requisition Date *</label>
                <AntDateTimeInput
                  type="date"
                  className="input w-full"
                  value={formData.requisitionDate}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      requisitionDate: e.target.value,
                    })
                  }
                  required
                  disabled={!isNew && !hasExceptional("DOCUMENT.EDIT_DATE")}
                />
              </div>
              <div>
                <label className="label">Priority</label>
                <select
                  className="input w-full"
                  value={formData.priority}
                  onChange={(e) =>
                    setFormData({ ...formData, priority: e.target.value })
                  }
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="CRITICAL">Critical</option>
                </select>
              </div>
              <div>
                <label className="label">Status</label>
                <div className="pt-2">
                  <span
                    className={
                      statusColors[formData.status] ||
                      "badge bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }
                  >
                    {formData.status}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="label">Source Warehouse</label>
                <select
                  className="input w-full"
                  value={formData.warehouseId}
                  onChange={(e) =>
                    setFormData({ ...formData, warehouseId: e.target.value })
                  }
                >
                  <option value="">Select Warehouse</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.warehouse_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Destination Department</label>
                <select
                  className="input w-full"
                  value={formData.departmentId}
                  onChange={(e) =>
                    setFormData({ ...formData, departmentId: e.target.value })
                  }
                >
                  <option value="">Select Department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Requisition Type</label>
                <select
                  className="input w-full"
                  value={formData.requisitionType}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      requisitionType: e.target.value,
                    })
                  }
                >
                  <option value="INTERNAL">Internal Use</option>
                  <option value="PROJECT">Project</option>
                  <option value="PROMOTIONS">Promotions</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="SALES">Sales Campaign</option>
                  <option value="PRODUCTION">Production</option>
                </select>
              </div>
              <div>
                <label className="label">Requested By *</label>
                <select
                  className="input w-full"
                  value={formData.requestedBy}
                  onChange={(e) =>
                    setFormData({ ...formData, requestedBy: e.target.value })
                  }
                  required
                >
                  <option value="">Select User</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.username}>
                      {u.username}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="label">Remarks</label>
              <textarea
                className="input w-full"
                rows="3"
                value={formData.remarks}
                onChange={(e) =>
                  setFormData({ ...formData, remarks: e.target.value })
                }
                placeholder="Enter any additional notes..."
              ></textarea>
            </div>
          </div>
        </div>

        {/* Section 2: Items */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
                <Package className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Items
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add items, requested quantities, and optional batch or serial
                  details
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={addItem}
              className="btn btn-sm btn-primary inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Item
            </button>
          </div>

          <div className="p-6">
            <div className="overflow-x-auto">
              <table className="table w-full">
                <thead>
                  <tr>
                    <th className="w-1/2 min-w-[300px]">Item Name</th>
                    <th className="w-32 min-w-[110px]">Qty Requested</th>
                    <th className="w-24 min-w-[80px]">UOM</th>
                    <th className="w-40 min-w-[160px]">Batch No</th>
                    <th className="w-40 min-w-[160px]">Serial No</th>
                    <th className="w-20">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const itemQuery = itemQueries[item.id] || "";
                    const searchResults = itemQuery.trim()
                      ? filterByPrefix(availableItems, {
                          query: itemQuery,
                          searchFields: ["item_code", "item_name", "barcode"],
                        })
                      : [];
                    return (
                      <tr key={item.id}>
                        <td>
                          <div className="relative">
                            <input
                              id={`mr-item-search-${item.id}`}
                              autoComplete="off"
                              className="input w-full"
                              placeholder="Type to search items"
                              value={itemQueries[item.id] || ""}
                              onChange={(e) => {
                                const val = e.target.value;
                                setItemQueries((prev) => ({
                                  ...prev,
                                  [item.id]: val,
                                }));
                                if (!val && item.item_id) {
                                  setItems(
                                    items.map((i) =>
                                      i.id === item.id
                                        ? {
                                            ...i,
                                            item_id: "",
                                            itemCode: "",
                                            itemName: "",
                                          }
                                        : i,
                                    ),
                                  );
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  const query = (
                                    itemQueries[item.id] || ""
                                  ).trim();
                                  if (!query || !searchResults.length) return;
                                  handleSelectItem(item.id, searchResults[0]);
                                }
                              }}
                            />
                            {searchResults.length
                              ? (() => {
                                  const el = document.getElementById(
                                    `mr-item-search-${item.id}`,
                                  );
                                  const r = el
                                    ? el.getBoundingClientRect()
                                    : { bottom: 0, left: 0, width: 0 };
                                  return (
                                    <div
                                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg max-h-48 overflow-auto"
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
                                          className="block w-full text-left px-3 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs"
                                          onClick={() => {
                                            handleSelectItem(item.id, o);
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
                            className="input w-full"
                            value={item.qtyRequested}
                            onChange={(e) => {
                              const updated = items.map((i) =>
                                i.id === item.id
                                  ? {
                                      ...i,
                                      qtyRequested: Math.max(
                                        0,
                                        parseInt(e.target.value, 10) || 0,
                                      ),
                                    }
                                  : i,
                              );
                              setItems(updated);
                            }}
                            min="0"
                            step="1"
                            inputMode="numeric"
                            pattern="[0-9]*"
                          />
                        </td>
                        <td>
                          <select
                            className="input w-full"
                            value={item.uom || ""}
                            onChange={(e) => {
                              const updated = items.map((i) =>
                                i.id === item.id
                                  ? { ...i, uom: e.target.value }
                                  : i,
                              );
                              setItems(updated);
                            }}
                          >
                            <option value="">UOM</option>
                            {(Array.isArray(uoms) && uoms.length
                              ? uoms.map((u) => ({
                                  code: u.uom_code || u.code || "",
                                  name: u.uom_name || u.name || "",
                                }))
                              : [
                                  { code: "EA", name: "EA" },
                                  { code: "PCS", name: "PCS" },
                                  { code: "KG", name: "KG" },
                                  { code: "LTR", name: "LTR" },
                                  { code: "MTR", name: "MTR" },
                                ]
                            ).map((u) => (
                              <option key={u.code} value={u.code}>
                                {u.code}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            type="text"
                            className="input w-full"
                            placeholder="Batch No"
                            value={item.batchNo || ""}
                            onChange={(e) => {
                              const updated = items.map((i) =>
                                i.id === item.id
                                  ? { ...i, batchNo: e.target.value }
                                  : i,
                              );
                              setItems(updated);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            className="input w-full"
                            placeholder="Serial No"
                            value={item.serialNo || ""}
                            onChange={(e) => {
                              const updated = items.map((i) =>
                                i.id === item.id
                                  ? { ...i, serialNo: e.target.value }
                                  : i,
                              );
                              setItems(updated);
                            }}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            className="text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300 text-sm font-medium"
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

        {/* Footer Actions */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="btn btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={(e) => handleSubmit(e, "DRAFT")}
            className="btn btn-primary inline-flex items-center gap-1.5"
            disabled={saving}
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
