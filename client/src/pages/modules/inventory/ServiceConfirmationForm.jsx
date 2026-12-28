/**
 * @fileoverview ServiceConfirmationForm component.
 * Provides functionality for ServiceConfirmationForm.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ClipboardCheck, Plus, Trash2 } from "lucide-react";

import { api } from "api/client";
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
export default function ServiceConfirmationForm() {
  const { hasExceptional } = usePermission();
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = id === "new";

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [suppliers, setSuppliers] = useState([]);

  const [formData, setFormData] = useState({
    sc_no: "",
    sc_date: toISODate(new Date()),
    supplier_id: "",
    status: "DRAFT",
    remarks: "",
    details: [],
  });

  useEffect(() => {
    let mounted = true;
    api
      .get("/purchase/suppliers")
      .then((res) => {
        if (!mounted) return;
        setSuppliers(Array.isArray(res.data?.items) ? res.data.items : []);
      })
      .catch((e) => {
        if (!mounted) return;
        setError(e?.response?.data?.message || "Failed to load suppliers");
      });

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
      .get(`/inventory/service-confirmations/${id}`)
      .then((res) => {
        if (!mounted) return;
        const c = res.data?.item;
        const details = Array.isArray(res.data?.details)
          ? res.data.details
          : [];
        if (!c) return;

        setFormData({
          sc_no: c.sc_no || "",
          sc_date: toISODate(c.sc_date),
          supplier_id: c.supplier_id ? String(c.supplier_id) : "",
          status: c.status || "DRAFT",
          remarks: c.remarks || "",
          details: details.map((d) => ({
            description: d.description || "",
            qty: d.qty ?? "",
            unit_price: d.unit_price ?? "",
          })),
        });
      })
      .catch((e) => {
        if (!mounted) return;
        setError(
          e?.response?.data?.message || "Failed to load service confirmation"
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

  const computedTotal = useMemo(() => {
    const lines = formData.details || [];
    let total = 0;
    for (const d of lines) {
      const qty = Number(d.qty);
      const unitPrice = Number(d.unit_price);
      if (!Number.isFinite(qty) || !Number.isFinite(unitPrice)) continue;
      total += qty * unitPrice;
    }
    return total;
  }, [formData.details]);

  const addLine = () => {
    setFormData((prev) => ({
      ...prev,
      details: [...prev.details, { description: "", qty: "", unit_price: "" }],
    }));
  };

  const removeLine = (idx) => {
    setFormData((prev) => ({
      ...prev,
      details: prev.details.filter((_, i) => i !== idx),
    }));
  };

  const updateLine = (idx, patch) => {
    setFormData((prev) => ({
      ...prev,
      details: prev.details.map((d, i) => (i === idx ? { ...d, ...patch } : d)),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    try {
      const payload = {
        sc_no: formData.sc_no || null,
        sc_date: formData.sc_date,
        supplier_id: formData.supplier_id ? Number(formData.supplier_id) : null,
        status: formData.status || "DRAFT",
        remarks: formData.remarks || null,
        details: (formData.details || []).map((d) => ({
          description: String(d.description || "").trim(),
          qty: d.qty === "" ? null : Number(d.qty),
          unit_price: d.unit_price === "" ? null : Number(d.unit_price),
        })),
      };

      if (!payload.sc_date || !payload.supplier_id) {
        throw new Error("Date and supplier are required");
      }

      if (isNew) {
        await api.post("/inventory/service-confirmations", payload);
      } else {
        await api.put(`/inventory/service-confirmations/${id}`, payload);
      }

      navigate("/purchase/service-confirmation");
    } catch (e2) {
      setError(
        e2?.response?.data?.message ||
          e2?.message ||
          "Failed to save service confirmation"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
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
              <ClipboardCheck className="w-6 h-6 text-brand-900 dark:text-brand-400" />
              <span>
                {isNew
                  ? "New Service Confirmation"
                  : "Edit Service Confirmation"}
              </span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Confirm service receipts
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`badge ${
              formData.status === "CONFIRMED"
                ? "badge-success"
                : formData.status === "CANCELLED"
                  ? "badge-error"
                  : "badge-info"
            }`}
          >
            {formData.status}
          </span>
        </div>
      </div>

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

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Service Confirmation Details
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Document reference, supplier, status, and remarks
            </p>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label className="label">No</label>
                <input
                  type="text"
                  className="input w-full"
                  value={formData.sc_no}
                  onChange={(e) =>
                    setFormData({ ...formData, sc_no: e.target.value })
                  }
                  placeholder="Auto-generated if blank"
                />
              </div>
              <div>
                <label className="label">Date *</label>
                <AntDateTimeInput
                  type="date"
                  className="input w-full"
                  value={formData.sc_date}
                  onChange={(e) =>
                    setFormData({ ...formData, sc_date: e.target.value })
                  }
                  required
                  disabled={!isNew && !hasExceptional("DOCUMENT.EDIT_DATE")}
                />
              </div>
              <div>
                <label className="label">Status</label>
                <select
                  className="input w-full"
                  value={formData.status}
                  onChange={(e) =>
                    setFormData({ ...formData, status: e.target.value })
                  }
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="CONFIRMED">CONFIRMED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="label">Supplier *</label>
                <select
                  className="input w-full"
                  value={formData.supplier_id}
                  onChange={(e) =>
                    setFormData({ ...formData, supplier_id: e.target.value })
                  }
                  required
                >
                  <option value="">Select supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {(s.supplier_code ? `${s.supplier_code} - ` : "") +
                        s.supplier_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Total Amount</label>
                <input
                  type="text"
                  className="input w-full"
                  value={computedTotal.toFixed(2)}
                  readOnly
                />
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
              />
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-wrap justify-between items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Lines
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Specify confirmed service descriptions, quantities, and unit prices
              </p>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary inline-flex items-center gap-1.5"
              onClick={addLine}
            >
              <Plus className="w-4 h-4" />
              Add Line
            </button>
          </div>
          <div className="p-6">
            <div className="overflow-x-auto">
              <table className="table w-full">
                <thead>
                  <tr>
                    <th>Description</th>
                    <th>Qty</th>
                    <th>Unit Price</th>
                    <th>Line Total</th>
                    <th className="text-right" />
                  </tr>
                </thead>
                <tbody>
                  {!formData.details.length ? (
                    <tr>
                      <td
                        colSpan="5"
                        className="text-center py-6 text-slate-500 dark:text-slate-400"
                      >
                        No lines. Click "Add Line" to begin.
                      </td>
                    </tr>
                  ) : null}

                  {formData.details.map((d, idx) => {
                    const qty = Number(d.qty);
                    const unitPrice = Number(d.unit_price);
                    const lineTotal =
                      Number.isFinite(qty) && Number.isFinite(unitPrice)
                        ? qty * unitPrice
                        : 0;

                    return (
                      <tr key={idx}>
                        <td>
                          <input
                            type="text"
                            className="input w-full"
                            value={d.description}
                            onChange={(e) =>
                              updateLine(idx, {
                                description: e.target.value,
                              })
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            step="0.001"
                            className="input w-full"
                            value={d.qty}
                            onChange={(e) =>
                              updateLine(idx, { qty: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            step="0.01"
                            className="input w-full"
                            value={d.unit_price}
                            onChange={(e) =>
                              updateLine(idx, {
                                unit_price: e.target.value,
                              })
                            }
                          />
                        </td>
                        <td className="font-medium text-slate-900 dark:text-slate-100">
                          {lineTotal.toFixed(2)}
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary text-rose-600 dark:text-rose-400 inline-flex items-center gap-1"
                            onClick={() => removeLine(idx)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

        <div className="border-t border-slate-200 dark:border-slate-800 pt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="btn btn-secondary"
          >
            Cancel
          </button>
          <button type="submit" className="btn-success" disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}







