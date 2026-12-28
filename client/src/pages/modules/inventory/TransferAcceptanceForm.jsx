/**
 * @fileoverview TransferAcceptanceForm component.
 * Provides functionality for TransferAcceptanceForm.
 */

import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowLeftRight, CheckCircle2 } from "lucide-react";

import { api } from "api/client";
import { toast } from "react-toastify";

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function TransferAcceptanceForm() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [transfer, setTransfer] = useState(null);
  const [details, setDetails] = useState([]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError("");

    api
      .get(`/inventory/transfer-acceptance/${id}`)
      .then((res) => {
        if (!mounted) return;
        setTransfer(res.data?.item || null);
        const fetchedDetails = Array.isArray(res.data?.details)
          ? res.data.details
          : [];

        setDetails(
          fetchedDetails.map((d) => {
            const transferable = Number(d.remaining_qty ?? d.qty);
            return {
              ...d,
              received_qty: transferable,
              rejected_now: 0,
              variance: 0,
              remarks: "",
            };
          }),
        );
      })
      .catch((e) => {
        if (!mounted) return;
        setError(e?.response?.data?.message || "Failed to load transfer");
      })
      .finally(() => {
        if (!mounted) return;
        setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [id]);

  const handleReceivedQtyChange = (detailId, value) => {
    const received = parseFloat(value);
    setDetails((prev) =>
      prev.map((d) => {
        if (d.id === detailId) {
          const transferable = Number(d.remaining_qty ?? d.qty);
          const rejected = Math.max(0, transferable - received);
          return {
            ...d,
            received_qty: received,
            rejected_now: rejected,
            variance: 0,
          };
        }
        return d;
      }),
    );
  };

  const handleRejectedQtyChange = (detailId, value) => {
    const rejected = parseFloat(value);
    setDetails((prev) =>
      prev.map((d) => {
        if (d.id === detailId) {
          const transferable = Number(d.remaining_qty ?? d.qty);
          const received = Math.max(0, transferable - rejected);
          return {
            ...d,
            rejected_now: rejected,
            received_qty: received,
            variance: 0,
          };
        }
        return d;
      }),
    );
  };

  const handleRemarksChange = (detailId, value) => {
    setDetails((prev) =>
      prev.map((d) => (d.id === detailId ? { ...d, remarks: value } : d)),
    );
  };

  const confirmTransfer = async () => {
    setSaving(true);
    setError("");

    try {
      const payload = {
        details: details.map((d) => {
          const accepted = Math.max(0, Number(d.received_qty || 0));
          const rejected = Math.max(0, Number(d.rejected_now || 0));

          return {
            id: d.id,
            item_id: d.item_id,
            qty: Number(d.qty),
            received_qty: Number(d.qty),
            accepted_qty: accepted,
            rejected_qty: rejected,
            acceptance_remarks: d.remarks,
          };
        }),
      };

      await api.put(`/inventory/transfer-acceptance/${id}`, payload);
      toast.success("Transfer confirmed successfully!");
      navigate("/inventory/transfer-acceptance");
    } catch (e) {
      setError(e?.response?.data?.message || "Failed to confirm transfer");
    } finally {
      setSaving(false);
    }
  };

  const getStatusBadge = (status) => {
    const map = {
      DRAFT: "badge-info",
      IN_TRANSIT: "badge-warning",
      "IN TRANSIT": "badge-warning",
      PARTIALLY_RECEIVED: "badge-warning",
      TRANSFERRED: "badge-success",
      RECEIVED: "badge-success",
      CANCELLED: "badge-error",
    };
    return map[status] || "badge-info";
  };

  const isConfirmed = transfer?.status === "TRANSFERRED" || transfer?.status === "RECEIVED";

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
              <ArrowLeftRight className="w-6 h-6 text-brand-900 dark:text-brand-400" />
              <span>Transfer Acceptance</span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Review items and confirm inbound transfer
            </p>
          </div>
        </div>
        {transfer && (
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={`badge ${getStatusBadge(transfer.status)}`}>
              {transfer.status}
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

      {transfer ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Transfer Summary
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Inbound transfer document details and warehouse route
            </p>
          </div>
          <div className="p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Transfer No
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                  {transfer.transfer_no}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Date
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                  {transfer.transfer_date
                    ? String(transfer.transfer_date).slice(0, 10)
                    : "-"}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  From Warehouse
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                  {transfer.from_warehouse_name ||
                    transfer.from_warehouse_id ||
                    "-"}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  To Warehouse
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                  {transfer.to_warehouse_name ||
                    transfer.to_warehouse_id ||
                    "-"}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Status
                </div>
                <div className="mt-1">
                  <span className={`badge ${getStatusBadge(transfer.status)}`}>
                    {transfer.status}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Items Verification
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Verify received and rejected quantities and record any variance remarks
          </p>
        </div>
        <div className="p-6">
          <div className="overflow-x-auto">
            <table className="table w-full">
              <thead>
                <tr>
                  <th>Item Code</th>
                  <th>Item Name</th>
                  <th className="w-24">Transferred</th>
                  <th className="w-24">Remaining</th>
                  <th className="w-28">Receive Now</th>
                  <th className="w-28">Reject Now</th>
                  <th className="w-24">Variance</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {!details.length ? (
                  <tr>
                    <td
                      colSpan="8"
                      className="text-center py-6 text-slate-500 dark:text-slate-400"
                    >
                      No items
                    </td>
                  </tr>
                ) : null}
                {details.map((d) => (
                  <tr key={d.id}>
                    <td className="font-medium text-brand-700 dark:text-brand-300">
                      {d.item_code}
                    </td>
                    <td className="text-slate-800 dark:text-slate-200">
                      {d.item_name}
                    </td>
                    <td>{d.qty}</td>
                    <td>{Number(d.remaining_qty ?? d.qty)}</td>
                    <td>
                      <input
                        type="number"
                        className="input h-8 w-full"
                        value={d.received_qty}
                        onChange={(e) =>
                          handleReceivedQtyChange(d.id, e.target.value)
                        }
                        min=""
                        step="1"
                        max={Number(d.remaining_qty ?? d.qty)}
                        disabled={isConfirmed}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        className="input h-8 w-full"
                        value={d.rejected_now}
                        onChange={(e) =>
                          handleRejectedQtyChange(d.id, e.target.value)
                        }
                        min=""
                        step="1"
                        max={Number(d.remaining_qty ?? d.qty)}
                        disabled={isConfirmed}
                      />
                    </td>
                    <td>
                      <span
                        className={`font-semibold ${
                          d.variance < 0
                            ? "text-red-600 dark:text-red-400"
                            : d.variance > 0
                              ? "text-blue-600 dark:text-blue-400"
                              : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {d.variance > 0 ? "+" : ""}
                        {d.variance}
                      </span>
                    </td>
                    <td>
                      <input
                        type="text"
                        className="input h-8 w-full"
                        value={d.remarks}
                        onChange={(e) =>
                          handleRemarksChange(d.id, e.target.value)
                        }
                        placeholder="Variance reason..."
                        disabled={isConfirmed}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 pt-5 flex flex-wrap justify-end items-center gap-3">
        <Link to="/inventory/transfer-acceptance" className="btn btn-secondary">
          Close
        </Link>
        {!isConfirmed ? (
          <button
            type="button"
            className="btn-success"
            onClick={confirmTransfer}
            disabled={saving || !transfer}
          >
            {saving ? "Confirming..." : "Confirm Transfer"}
          </button>
        ) : (
          <span className="badge badge-success inline-flex items-center gap-1.5 px-3 py-1.5 text-sm">
            <CheckCircle2 className="w-4 h-4" />
            Transfer Confirmed
          </span>
        )}
      </div>
    </div>
  );
}
