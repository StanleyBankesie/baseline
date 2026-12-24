/**
 * @fileoverview CustomerCreditForm component.
 * Provides functionality for CustomerCreditForm.
 */

import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CreditCard } from "lucide-react";
import { api } from "../../../../api/client";

/**
 * CustomerCreditForm component
 *
 * @returns {JSX.Element} The rendered component
 */
export default function CustomerCreditForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    customer: "",
    creditLimit: 0,
    currency: "GHS",
  });

  useEffect(() => {
    if (!isEdit) return;
    fetchCustomerCredit();
  }, [id]);

  async function fetchCustomerCredit() {
    try {
      setLoading(true);
      setError("");
      const response = await api.get(`/sales/customer-credit/${id}`);
      if (response.data?.item) {
        setForm(response.data.item);
      }
    } catch (err) {
      setError(
        err?.response?.data?.message || "Error fetching customer credit",
      );
    } finally {
      setLoading(false);
    }
  }

  function update(name, value) {
    setForm((p) => ({ ...p, [name]: value }));
  }

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      if (isEdit) {
        await api.put(`/sales/customer-credit/${id}`, form);
      } else {
        await api.post("/sales/customer-credit", form);
      }
      navigate("/sales/customer-credit");
    } catch (err) {
      setError(err?.response?.data?.message || "Error saving customer credit");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 w-full">
      {/* Canonical Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <CreditCard
                size={24}
                className="text-brand-900 dark:text-brand-400"
              />
              {isEdit ? "Edit Credit Limit" : "New Credit Limit"}
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              Configure customer credit limit and billing currency
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={submit}>
        <div className="card">
          <div className="card-body space-y-5">
            {error && <div className="alert alert-error">{error}</div>}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label">Customer *</label>
                <input
                  className="input w-full"
                  value={form.customer}
                  onChange={(e) => update("customer", e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label">Credit Limit</label>
                <input
                  className="input w-full"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.creditLimit}
                  onChange={(e) =>
                    update("creditLimit", Number(e.target.value))
                  }
                />
              </div>
              <div>
                <label className="label">Currency</label>
                <input
                  className="input w-full"
                  value={form.currency}
                  onChange={(e) => update("currency", e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => window.history.back()}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading}
              >
                {loading ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
