/**
 * @fileoverview ReturnToStoresForm component.
 * Provides functionality for ReturnToStoresForm.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  RotateCcw,
  Tag,
  FileText,
  Package,
  Plus,
  Save,
} from "lucide-react";
import { api } from "api/client";
import { usePermission } from "@/auth/PermissionContext.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function ReturnToStoresForm() {
  const { hasExceptional } = usePermission();
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = !id || id === "new";

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [availableItems, setAvailableItems] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [issues, setIssues] = useState([]);

  const [formData, setFormData] = useState({
    rtsNo: isNew ? "Auto-generated" : "RT-000000",
    rtsDate: new Date().toISOString().split("T")[0],
    warehouseId: "",
    departmentId: "",
    returnType: "EXCESS", // Default
    requisitionId: "",
    status: "DRAFT",
    remarks: "",
  });

  const [lines, setLines] = useState([
    {
      id: 1,
      item_id: "",
      itemCode: "",
      itemName: "",
      uom: "",
      qtyReturned: 0,
      reason: "",
      condition: "GOOD", // Default
      batchSerial: "",
      location: "",
      remarks: "",
    },
  ]);

  const [selectedRequisition, setSelectedRequisition] = useState(null);

  useEffect(() => {
    let mounted = true;

    const fetchData = async () => {
      try {
        const [itemsRes, whRes, deptRes, nextNoRes, issuesRes] =
          await Promise.all([
            api.get("/inventory/items"),
            api.get("/inventory/warehouses"),
            api.get("/admin/departments"),
            isNew
              ? api.get("/inventory/return-to-stores/next-no")
              : Promise.resolve({ data: null }),
            api.get("/inventory/issue-to-requirement"),
          ]);

        if (mounted) {
          setAvailableItems(
            Array.isArray(itemsRes.data?.items) ? itemsRes.data.items : [],
          );
          setWarehouses(
            Array.isArray(whRes.data?.items) ? whRes.data.items : [],
          );
          setDepartments(
            Array.isArray(deptRes.data?.items) ? deptRes.data.items : [],
          );
          if (isNew && nextNoRes?.data?.next_no) {
            setFormData((prev) => ({ ...prev, rtsNo: nextNoRes.data.next_no }));
          }
          const allIssues = Array.isArray(issuesRes?.data?.items)
            ? issuesRes.data.items
            : [];
          setIssues(
            allIssues.filter((x) => {
              const s = String(x.status || "").toUpperCase();
              return s === "POSTED" || s === "ISSUED";
            }),
          );
        }
      } catch (e) {
        if (mounted) {
          setError(e?.response?.data?.message || "Failed to load initial data");
        }
      }
    };

    fetchData();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (isNew) return;
    let mounted = true;
    setLoading(true);
    setError("");

    api
      .get(`/inventory/return-to-stores/${id}`)
      .then((res) => {
        if (!mounted) return;
        const h = res.data?.item;
        const details = Array.isArray(res.data?.details)
          ? res.data.details
          : [];
        if (!h) return;

        setFormData({
          rtsNo: h.rts_no || "",
          rtsDate: h.rts_date || new Date().toISOString().split("T")[0],
          warehouseId: h.warehouse_id ? String(h.warehouse_id) : "",
          departmentId: h.department_id ? String(h.department_id) : "",
          returnType: h.return_type || "EXCESS",
          requisitionId: h.requisition_id ? String(h.requisition_id) : "",
          status: h.status || "DRAFT",
          remarks: h.remarks || "",
        });

        // If there is a requisitionId, fetch it to show details
        if (h.requisition_id) {
          api
            .get(`/inventory/material-requisitions/${h.requisition_id}`)
            .then((reqRes) => {
              if (mounted && reqRes.data?.item) {
                setSelectedRequisition(reqRes.data.item);
              }
            })
            .catch(() => {});
        }

        setLines(
          details.length
            ? details.map((d) => ({
                id: d.id || Date.now() + Math.random(),
                item_id: d.item_id ? String(d.item_id) : "",
                itemCode: d.item_code || "",
                itemName: d.item_name || "",
                uom: d.uom || "PCS", // Should come from item lookup if not in details
                qtyReturned: Number(d.qty_returned) || 0,
                reason: d.reason || "",
                condition: d.condition || "GOOD",
                batchSerial: d.batch_serial || "",
                location: d.location || "",
                remarks: d.remarks || "",
              }))
            : [],
        );

        if (details.length === 0) addLine();
      })
      .catch((e) => {
        if (!mounted) return;
        setError(
          e?.response?.data?.message || "Failed to load return to stores",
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
    return lines
      .filter((l) => l.item_id)
      .map((l) => ({
        item_id: Number(l.item_id),
        qty: Number(l.qtyReturned) || 0,
        qty_returned: Number(l.qtyReturned) || 0,
        qty_issued: Number(l.qtyIssued) || 0,
        remaining_qty: Number(l.remainingQty) || 0,
        reason: l.reason || null,
        condition: l.condition || null,
        batch_serial: l.batchSerial || null,
        location: l.location || null,
        remarks: l.remarks || null,
      }));
  }, [lines]);

  const stats = useMemo(() => {
    const totalItems = lines.filter((l) => l.item_id).length;
    const totalQty = lines.reduce(
      (sum, l) => sum + (Number(l.qtyReturned) || 0),
      0,
    );
    const goodCondition = lines
      .filter((l) => l.condition === "GOOD")
      .reduce((sum, l) => sum + (Number(l.qtyReturned) || 0), 0);
    const damagedQty = lines
      .filter((l) => l.condition === "DAMAGED")
      .reduce((sum, l) => sum + (Number(l.qtyReturned) || 0), 0);
    return { totalItems, totalQty, goodCondition, damagedQty };
  }, [lines]);

  const addLine = () => {
    setLines([
      ...lines,
      {
        id: Date.now(),
        item_id: "",
        itemCode: "",
        itemName: "",
        uom: "",
        qtyReturned: 0,
        reason: "",
        condition: "GOOD",
        batchSerial: "",
        location: "",
        remarks: "",
      },
    ]);
  };

  const removeLine = (lineId) => {
    setLines(lines.filter((l) => l.id !== lineId));
  };

  const handleItemChange = (lineId, itemId) => {
    const item = availableItems.find((i) => String(i.id) === String(itemId));
    setLines(
      lines.map((l) => {
        if (l.id !== lineId) return l;
        return {
          ...l,
          item_id: itemId,
          itemCode: item?.item_code || "",
          itemName: item?.item_name || "",
          uom: item?.uom || "PCS",
        };
      }),
    );
  };

  const updateLine = (lineId, field, value) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== lineId) return l;
        const updated = { ...l, [field]: value };
        if (field === "qtyReturned" || field === "qtyIssued") {
          updated.remainingQty = (Number(updated.qtyIssued) || 0) - (Number(updated.qtyReturned) || 0);
        }
        return updated;
      }),
    );
  };

  const handleIssueSelect = (issueId) => {
    setFormData({ ...formData, issueId });
    const issue = issues.find((r) => String(r.id) === String(issueId));
    setSelectedRequisition(issue || null);
    if (!issueId) return;
    api
      .get(`/inventory/issue-to-requirement/${issueId}`)
      .then((res) => {
        const hdr = res.data?.item || {};
        const details = Array.isArray(res.data?.details)
          ? res.data.details
          : [];
        if (hdr) {
          setFormData((prev) => ({
            ...prev,
            issueId: String(issueId),
            returnType: prev.returnType || "EXCESS",
            warehouseId: hdr.warehouse_id ? String(hdr.warehouse_id) : prev.warehouseId,
            departmentId: hdr.department_id ? String(hdr.department_id) : prev.departmentId,
            requisitionId: hdr.requisition_id ? String(hdr.requisition_id) : prev.requisitionId || "",
            remarks: hdr.remarks || prev.remarks || "",
          }));
        }
        if (details.length) {
          const populatedLines = details
            .filter((d) => d.item_id)
            .map((d) => {
              const ai = availableItems.find(
                (i) => String(i.id) === String(d.item_id),
              );
              return {
                id: d.id || Date.now() + Math.random(),
                item_id: d.item_id ? String(d.item_id) : "",
                itemCode: d.item_code || "",
                itemName: d.item_name || "",
                uom: d.uom || d.item_uom || ai?.uom || "PCS",
                qtyIssued: Number(d.qty_issued || 0) || 0,
                qtyReturned: Number(d.qty_issued || 0) || 0,
                remainingQty: 0, // Since qtyReturned defaults to qtyIssued
                reason: "UNUSED",
                condition: "GOOD",
                batchSerial: "",
                location: "",
                remarks: "",
              };
            });
          setLines(populatedLines.length ? populatedLines : lines);
        }
      })
      .catch(() => {
        // swallow
      });
  };

  const clearRequisition = () => {
    setFormData({ ...formData, requisitionId: "" });
    setSelectedRequisition(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    try {
      const payload = {
        rts_no: isNew ? undefined : formData.rtsNo,
        rts_date: formData.rtsDate,
        warehouse_id: formData.warehouseId
          ? Number(formData.warehouseId)
          : null,
        department_id: formData.departmentId
          ? Number(formData.departmentId)
          : null,
        issue_id: formData.issueId
          ? Number(formData.issueId)
          : null,
        return_type: formData.returnType,
        requisition_id: formData.requisitionId
          ? Number(formData.requisitionId)
          : null,
        status: formData.status,
        remarks: formData.remarks || null,
        details: normalizedDetails,
      };

      if (isNew) {
        await api.post("/inventory/return-to-stores", payload);
      } else {
        await api.put(`/inventory/return-to-stores/${id}`, payload);
      }

      navigate("/inventory/return-to-stores", { state: { refresh: true } });
    } catch (e2) {
      setError(
        e2?.response?.data?.message || "Failed to save return to stores",
      );
    } finally {
      setSaving(false);
    }
  };

  const returnReasons = [
    { id: "EXCESS", icon: "📦", title: "Excess Material" },
    { id: "UNUSED", icon: "✨", title: "Unused" },
    { id: "DAMAGED", icon: "💥", title: "Damaged" },
    { id: "WRONG_ITEM", icon: "❌", title: "Wrong Item" },
    { id: "QUALITY_ISSUE", icon: "⚠️", title: "Quality Issue" },
  ];

  const statusBadgeClass =
    formData.status === "DRAFT"
      ? "badge bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
      : formData.status === "PENDING"
        ? "badge bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
        : formData.status === "APPROVED"
          ? "badge bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
          : "badge bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300";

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
              <RotateCcw className="w-6 h-6 text-brand-900 dark:text-brand-400" />
              <span>
                {isNew
                  ? "New Return to Stores Advice"
                  : "Edit Return to Stores Advice"}
              </span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Record materials being returned to stores
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={statusBadgeClass}>{formData.status}</span>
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

        {/* Section 1: Return Reason */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Return Reason
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select the primary reason materials are being returned
              </p>
            </div>
          </div>

          <div className="p-6">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {returnReasons.map((reason) => (
                <div
                  key={reason.id}
                  onClick={() =>
                    setFormData({ ...formData, returnType: reason.id })
                  }
                  className={`cursor-pointer border rounded-xl p-4 text-center transition-all ${
                    formData.returnType === reason.id
                      ? "bg-brand-50/80 dark:bg-brand-950/50 border-brand-500 dark:border-brand-400 ring-2 ring-brand-200 dark:ring-brand-800/60 text-brand-900 dark:text-brand-200"
                      : "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  <div className="text-2xl mb-2">{reason.icon}</div>
                  <div className="text-sm font-medium">{reason.title}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Section 2: Return Details */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Return Details
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Return number, date, department, warehouse, and issue reference
              </p>
            </div>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label className="label">Return Number</label>
                <input
                  type="text"
                  className="input w-full bg-slate-50 dark:bg-slate-800/60"
                  value={formData.rtsNo}
                  disabled
                />
              </div>
              <div>
                <label className="label">Return Date *</label>
                <AntDateTimeInput
                  type="date"
                  className="input w-full"
                  value={formData.rtsDate}
                  onChange={(e) =>
                    setFormData({ ...formData, rtsDate: e.target.value })
                  }
                  required
                  disabled={!isNew && !hasExceptional("DOCUMENT.EDIT_DATE")}
                />
              </div>
              <div>
                <label className="label">Status</label>
                <div className="mt-2">
                  <span className={statusBadgeClass}>{formData.status}</span>
                </div>
              </div>
              <div>
                <label className="label">Department</label>
                <select
                  className="input w-full"
                  value={formData.departmentId}
                  onChange={(e) =>
                    setFormData({ ...formData, departmentId: e.target.value })
                  }
                >
                  <option value="">-- Select Department --</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.dept_name || d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Warehouse</label>
                <select
                  className="input w-full"
                  value={formData.warehouseId}
                  onChange={(e) =>
                    setFormData({ ...formData, warehouseId: e.target.value })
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
                <label className="label">Stock issued number</label>
                <select
                  className="input w-full"
                  value={formData.issueId || ""}
                  onChange={(e) => handleIssueSelect(e.target.value)}
                >
                  <option value="">-- Select Issue --</option>
                  {issues.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.issue_no} - {r.department_name || "-"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Issue Reference Block */}
            {selectedRequisition && (
              <div className="bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 rounded-xl p-4">
                <div className="flex justify-between items-start mb-3">
                  <h3 className="text-sky-700 dark:text-sky-300 text-sm font-semibold flex items-center gap-1.5">
                    Issue Reference
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRequisition(null);
                      setFormData({ ...formData, issueId: "" });
                    }}
                    className="btn btn-sm btn-secondary"
                  >
                    Clear
                  </button>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Issue No
                    </div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {selectedRequisition.issue_no}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Department
                    </div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {selectedRequisition.department_name || "--"}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Issue Date
                    </div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {selectedRequisition.issue_date}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Issue Type
                    </div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {selectedRequisition.issue_type}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="label">General Remarks</label>
              <textarea
                className="input w-full h-24"
                value={formData.remarks}
                onChange={(e) =>
                  setFormData({ ...formData, remarks: e.target.value })
                }
                placeholder="Enter any additional notes about this return..."
              ></textarea>
            </div>
          </div>
        </div>

        {/* Section 3: Return Items */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
                <Package className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Return Items
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Specify returned quantities, condition, and storage location
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={addLine}
              className="btn btn-sm btn-primary inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Item
            </button>
          </div>

          <div className="p-6 space-y-6">
            <div className="overflow-x-auto">
              <table className="table w-full">
                <thead>
                  <tr>
                    <th className="w-10">#</th>
                    <th className="w-64 min-w-[220px]">Item</th>
                    <th className="w-28 text-right">Qty Issued</th>
                    <th className="w-28 text-right">Remaining</th>
                    <th className="w-32">Return Qty</th>
                    <th className="w-24">UOM</th>
                    <th className="w-32">Condition</th>
                    <th className="w-32">Batch/Serial</th>
                    <th className="w-32">Location</th>
                    <th>Remarks</th>
                    <th className="w-16"></th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((row, index) => (
                    <tr key={row.id}>
                      <td className="text-center text-slate-500 dark:text-slate-400">
                        {index + 1}
                      </td>
                      <td>
                        <select
                          className="input w-full text-sm py-1"
                          value={row.item_id}
                          onChange={(e) =>
                            handleItemChange(row.id, e.target.value)
                          }
                        >
                          <option value="">Select Item</option>
                          {availableItems.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.item_code} - {item.item_name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="text-right text-slate-700 dark:text-slate-200">
                        {Number(row.qtyIssued || 0).toLocaleString()}
                      </td>
                      <td className="text-right text-slate-700 dark:text-slate-200">
                        {Number(row.remainingQty || 0).toLocaleString()}
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input w-full text-sm py-1"
                          value={row.qtyReturned}
                          onChange={(e) =>
                            updateLine(row.id, "qtyReturned", e.target.value)
                          }
                          min="0"
                        />
                      </td>
                      <td className="text-slate-500 dark:text-slate-400">
                        {row.uom}
                      </td>
                      <td>
                        <select
                          className="input w-full text-sm py-1"
                          value={row.condition}
                          onChange={(e) =>
                            updateLine(row.id, "condition", e.target.value)
                          }
                        >
                          <option value="GOOD">Good</option>
                          <option value="DAMAGED">Damaged</option>
                        </select>
                      </td>
                      <td>
                        <input
                          type="text"
                          className="input w-full text-sm py-1"
                          value={row.batchSerial}
                          onChange={(e) =>
                            updateLine(row.id, "batchSerial", e.target.value)
                          }
                          placeholder="Optional"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="input w-full text-sm py-1"
                          value={row.location}
                          onChange={(e) =>
                            updateLine(row.id, "location", e.target.value)
                          }
                          placeholder="Optional"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="input w-full text-sm py-1"
                          value={row.remarks}
                          onChange={(e) =>
                            updateLine(row.id, "remarks", e.target.value)
                          }
                          placeholder="Optional"
                        />
                      </td>
                      <td className="text-center">
                        <button
                          type="button"
                          onClick={() => removeLine(row.id)}
                          className="text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300 text-sm font-medium"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Summary Strip */}
            <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 rounded-xl p-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase mb-1">
                    Total Items
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {stats.totalItems}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase mb-1">
                    Total Quantity
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {stats.totalQty}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase mb-1">
                    Good Condition
                  </div>
                  <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                    {stats.goodCondition}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase mb-1">
                    Damaged
                  </div>
                  <div className="text-2xl font-bold text-rose-600 dark:text-rose-400">
                    {stats.damagedQty}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate("/inventory/return-to-stores")}
            className="btn btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setFormData({ ...formData, status: "DRAFT" });
              handleSubmit({ preventDefault: () => {} });
            }}
            disabled={saving}
            className="btn btn-primary inline-flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
