/**
 * @fileoverview PdcPostingForm component.
 * Follows OmniSuite canonical form page header, card, and control standards.
 */

import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { ArrowLeft, FileText, Save, Search } from "lucide-react";
import { api } from "api/client";
import { usePermission } from "@/auth/PermissionContext.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

function StatusBadge({ status }) {
  const s = String(status || "").trim().toUpperCase();
  const cls =
    s === "POSTED"
      ? "badge badge-success"
      : s === "CANCELLED"
        ? "badge badge-error"
        : "badge badge-warning";

  return <span className={cls}>{s || "HELD"}</span>;
}

export default function PdcPostingForm() {
  const { hasExceptional } = usePermission();
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [item, setItem] = useState(null);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [draft, setDraft] = useState({});
  const [vouchers, setVouchers] = useState([]);
  const [voucherSearch, setVoucherSearch] = useState("");

  async function load() {
    try {
      setLoading(true);
      const [pRes, baRes] = await Promise.all([
        api.get("/finance/pdc-postings"),
        api.get("/finance/bank-accounts"),
      ]);
      const found = (pRes.data?.items || []).find(
        (x) => Number(x.id) === Number(id),
      );
      setItem(found || null);
      setDraft({});
      setBankAccounts(baRes.data?.items || []);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to load PDC");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get("/finance/vouchers");
        setVouchers(res.data?.items || []);
      } catch {
        // ignore
      }
    })();
  }, []);

  async function save(e) {
    if (e) e.preventDefault();
    if (
      (draft.instrument_date !== undefined &&
        !String(draft.instrument_date).trim()) ||
      (!item?.instrument_date && draft.instrument_date === undefined)
    ) {
      toast.error("Cheque Date is required");
      return;
    }
    const effVoucherId =
      draft.voucher_id === undefined || draft.voucher_id === ""
        ? item?.voucher_id
        : Number(draft.voucher_id);
    const effInstrumentDate =
      draft.instrument_date === undefined ||
      !String(draft.instrument_date).trim()
        ? item?.instrument_date
        : draft.instrument_date;
    if (effVoucherId && effInstrumentDate) {
      const v = vouchers.find((x) => Number(x.id) === Number(effVoucherId));
      if (v) {
        const iDate = new Date(effInstrumentDate);
        const vDate = new Date(v.voucher_date);
        if (iDate < vDate) {
          toast.error("Cheque Date must be on or after voucher date");
          return;
        }
      }
    }
    try {
      setSaving(true);
      await api.put(`/finance/pdc-postings/${id}`, {
        voucherId:
          draft.voucher_id === undefined ? undefined : Number(draft.voucher_id),
        instrumentNo: draft.instrument_no || undefined,
        instrumentDate: draft.instrument_date || undefined,
        bankAccountId:
          draft.bank_account_id === undefined
            ? undefined
            : draft.bank_account_id
              ? Number(draft.bank_account_id)
              : null,
        status: draft.status || undefined,
      });
      toast.success("PDC updated");
      load();
    } catch (e2) {
      toast.error(e2?.response?.data?.message || "Failed to update PDC");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 w-full">
        <div className="card">
          <div className="card-body text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
            <div className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Loading PDC posting...
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="space-y-4 w-full">
        <div className="flex items-center gap-4">
          <Link
            to="/finance/pdc-postings"
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={16} /> Back
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            PDC Posting Not Found
          </h1>
        </div>
        <div className="card">
          <div className="card-body text-center py-12 space-y-4">
            <p className="text-slate-600 dark:text-slate-400">
              PDC Posting not found or has been deleted.
            </p>
            <Link to="/finance/pdc-postings" className="btn btn-primary">
              Back to PDC Registry
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 w-full">
      {/* Canonical Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            to="/finance/pdc-postings"
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={16} /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FileText
                size={24}
                className="text-brand-900 dark:text-brand-400"
              />
              Edit PDC Posting
            </h1>
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              <span>Instrument: {item.instrument_no}</span>
              <span>•</span>
              <StatusBadge status={item.status} />
            </div>
          </div>
        </div>
      </div>

      {/* Posting Details Card */}
      <div className="card">
        <div className="card-header flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Posting Details
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            ID: {item.id}
          </span>
        </div>
        <form onSubmit={save} className="card-body space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="label">Voucher Search</label>
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  className="input pl-9 w-full"
                  placeholder="Search voucher no..."
                  value={voucherSearch}
                  onChange={(e) => setVoucherSearch(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="label">
                Voucher <span className="text-rose-500">*</span>
              </label>
              <select
                className="select w-full"
                value={
                  draft.voucher_id === undefined
                    ? (item.voucher_id ?? "")
                    : draft.voucher_id
                }
                onChange={(e) =>
                  setDraft((p) => ({ ...p, voucher_id: e.target.value }))
                }
              >
                <option value="">-- Select Voucher --</option>
                {(voucherSearch
                  ? vouchers.filter((v) =>
                      String(v.voucher_no || "")
                        .toLowerCase()
                        .includes(voucherSearch.toLowerCase()),
                    )
                  : vouchers
                )
                  .slice(0, 50)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.voucher_no} ({v.voucher_type_code})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="label">
                Cheque No <span className="text-rose-500">*</span>
              </label>
              <input
                className="input w-full"
                value={
                  draft.instrument_no === undefined
                    ? (item.instrument_no ?? "")
                    : draft.instrument_no
                }
                onChange={(e) =>
                  setDraft((p) => ({ ...p, instrument_no: e.target.value }))
                }
                placeholder="Cheque / Reference No."
              />
            </div>

            <div>
              <label className="label">
                Cheque Date <span className="text-rose-500">*</span>
              </label>
              <AntDateTimeInput
                className="input w-full"
                type="date"
                value={
                  draft.instrument_date === undefined
                    ? item.instrument_date?.slice(0, 10)
                    : draft.instrument_date
                }
                onChange={(e) =>
                  setDraft((p) => ({ ...p, instrument_date: e.target.value }))
                }
                disabled={!!id && !hasExceptional("DOCUMENT.EDIT_DATE")}
              />
            </div>

            <div>
              <label className="label">Bank Account</label>
              <select
                className="select w-full"
                value={
                  draft.bank_account_id === undefined
                    ? (item.bank_account_id ?? "")
                    : draft.bank_account_id
                }
                onChange={(e) =>
                  setDraft((p) => ({ ...p, bank_account_id: e.target.value }))
                }
              >
                <option value="">-- Select Bank --</option>
                {bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.account_number || "No Acc"})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Status</label>
              <select
                className="select w-full"
                value={
                  draft.status === undefined ? item.status : draft.status
                }
                onChange={(e) =>
                  setDraft((p) => ({ ...p, status: e.target.value }))
                }
              >
                <option value="HELD">Held</option>
                <option value="POSTED">Posted</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => navigate("/finance/pdc-postings")}
              className="btn btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary inline-flex items-center gap-2"
            >
              <Save size={16} />
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
