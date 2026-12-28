/**
 * @fileoverview Form component for creating or editing a warehouse.
 */

import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Warehouse } from "lucide-react";

import { api } from "api/client";
import { useAuth } from "../../../auth/AuthContext.jsx";

/**
 * WarehouseForm component
 * Manages the data entry and submission for warehouse records.
 * 
 * @returns {JSX.Element} The warehouse form view.
 */
export default function WarehouseForm() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isView = searchParams.get("mode") === "view";
  const navigate = useNavigate();
  const isNew = id === "new";
  const { scope, user } = useAuth();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [formData, setFormData] = useState({
    warehouse_code: "",
    warehouse_name: "",
    location: "",
    is_active: true,
    created_by_name: "",
    created_at: "",
  });
  const [branches, setBranches] = useState([]);
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [originalBranchId, setOriginalBranchId] = useState("");

  useEffect(() => {
    let mounted = true;
    setError("");
    api
      .get("/admin/branches")
      .then((res) => {
        if (!mounted) return;
        const items = Array.isArray(res.data?.items) ? res.data.items : [];
        setBranches(items);
        const initial =
          String(scope?.branchId || "") ||
          (items.length ? String(items[0].id) : "");
        setSelectedBranchId(initial);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      mounted = false;
    };
  }, [scope?.branchId]);

  useEffect(() => {
    if (isNew) return;

    let mounted = true;
    setLoading(true);
    setError("");

    api
      .get(`/inventory/warehouses/${id}`)
      .then((res) => {
        if (!mounted) return;
        const w = res.data?.item;
        if (!w) return;
        setFormData({
          warehouse_code: w.warehouse_code || "",
          warehouse_name: w.warehouse_name || "",
          location: w.location || "",
          is_active: Boolean(w.is_active),
          created_by_name: w.created_by_name || "",
          created_at: w.created_at || "",
        });
        if (w.branch_id) {
          setSelectedBranchId(String(w.branch_id));
          setOriginalBranchId(String(w.branch_id));
        }
      })
      .catch((e) => {
        if (!mounted) return;
        setError(e?.response?.data?.message || "Failed to load warehouse");
      })
      .finally(() => {
        if (!mounted) return;
        setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [id, isNew]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isView) return;
    setSaving(true);
    setError("");

    try {
      if (!selectedBranchId) {
        throw new Error("Select a branch for this warehouse");
      }
      const chosenBranch = branches.find(
        (b) => String(b.id) === String(selectedBranchId)
      );
      const chosenCompanyId = chosenBranch
        ? Number(chosenBranch.company_id)
        : undefined;

      const payload = {
        warehouse_code: formData.warehouse_code,
        warehouse_name: formData.warehouse_name,
        location: formData.location || null,
        is_active: Boolean(formData.is_active),
        branch_id: Number(selectedBranchId),
        created_by: user?.id || user?.sub || 1,
      };

      if (isNew) {
        await api.post("/inventory/warehouses", payload, {
          headers: {
            "x-branch-id": String(selectedBranchId),
            ...(chosenCompanyId
              ? { "x-company-id": String(chosenCompanyId) }
              : {}),
          },
        });
      } else {
        if (
          originalBranchId &&
          String(originalBranchId) !== String(selectedBranchId)
        ) {
          await api.put(
            `/inventory/warehouses/${id}/link-branch`,
            { branch_id: Number(selectedBranchId) },
            {
              headers: {
                ...(chosenCompanyId
                  ? { "x-company-id": String(chosenCompanyId) }
                  : {}),
              },
            }
          );
        }
        await api.put(`/inventory/warehouses/${id}`, payload, {
          headers: {
            "x-branch-id": String(selectedBranchId),
            ...(chosenCompanyId
              ? { "x-company-id": String(chosenCompanyId) }
              : {}),
          },
        });
      }

      navigate("/inventory/warehouses");
    } catch (e2) {
      setError(e2?.response?.data?.message || "Failed to save warehouse");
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
            onClick={() => navigate("/inventory/warehouses")}
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
              <Warehouse className="w-6 h-6 text-brand-900 dark:text-brand-400" />
              <span>
                {isView
                  ? "Warehouse Details"
                  : isNew
                    ? "New Warehouse"
                    : "Edit Warehouse"}
              </span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Maintain warehouse master data
            </p>
          </div>
        </div>
        {!isNew && (
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`badge ${
                formData.is_active ? "badge-success" : "badge-error"
              }`}
            >
              {formData.is_active ? "ACTIVE" : "INACTIVE"}
            </span>
          </div>
        )}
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
              Warehouse Information
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Branch assignment, warehouse identifiers, location, and status
            </p>
          </div>

          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="label">Branch *</label>
                <select
                  className="input w-full"
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  disabled={isView}
                  required
                >
                  <option value="">Select a branch</option>
                  {branches.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name} ({b.company_name || `Company #${b.company_id}`})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Warehouse Code *</label>
                <input
                  type="text"
                  className="input w-full"
                  value={formData.warehouse_code}
                  onChange={(e) =>
                    setFormData({ ...formData, warehouse_code: e.target.value })
                  }
                  disabled={isView}
                  required
                />
              </div>
              <div>
                <label className="label">Warehouse Name *</label>
                <input
                  type="text"
                  className="input w-full"
                  value={formData.warehouse_name}
                  onChange={(e) =>
                    setFormData({ ...formData, warehouse_name: e.target.value })
                  }
                  disabled={isView}
                  required
                />
              </div>
              <div>
                <label className="label">Location</label>
                <input
                  type="text"
                  className="input w-full"
                  value={formData.location}
                  onChange={(e) =>
                    setFormData({ ...formData, location: e.target.value })
                  }
                  disabled={isView}
                />
              </div>
              <div>
                <label className="label">Status</label>
                <select
                  className="input w-full"
                  value={formData.is_active ? "ACTIVE" : "INACTIVE"}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      is_active: e.target.value === "ACTIVE",
                    })
                  }
                  disabled={isView}
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
            </div>

            {!isNew && (formData.created_by_name || formData.created_at) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
                <div>
                  <label className="label text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Created By
                  </label>
                  <div className="font-medium text-slate-800 dark:text-slate-200">
                    {formData.created_by_name || "Admin"}
                  </div>
                </div>
                <div>
                  <label className="label text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Created Date
                  </label>
                  <div className="font-medium text-slate-800 dark:text-slate-200">
                    {formData.created_at
                      ? new Date(formData.created_at).toLocaleString()
                      : "-"}
                  </div>
                </div>
              </div>
            )}

            <div className="border-t border-slate-200 dark:border-slate-800 pt-5 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => navigate("/inventory/warehouses")}
                className="btn btn-secondary"
              >
                {isView ? "Close" : "Cancel"}
              </button>
              {isView ? (
                <Link
                  to={`/inventory/warehouses/${id}?mode=edit`}
                  className="btn btn-primary"
                >
                  Edit Warehouse
                </Link>
              ) : (
                <button type="submit" className="btn-success" disabled={saving}>
                  {saving ? "Saving..." : "Save Warehouse"}
                </button>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
