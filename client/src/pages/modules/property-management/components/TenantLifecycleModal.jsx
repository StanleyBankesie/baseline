import React, { useCallback, useEffect, useMemo, useState } from "react";
import { DoorOpen, FileClock, FileText, MessageSquare, Plus, Printer, Shield, X } from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";

const fmtNum = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function TenantLifecycleModal({ tenant, onClose, onRefresh }) {
  const [tab, setTab] = useState("deposits");
  const [deposits, setDeposits] = useState([]);
  const [amendments, setAmendments] = useState([]);
  const [comms, setComms] = useState([]);
  const [statement, setStatement] = useState(null);

  const [depForm, setDepForm] = useState({
    txn_type: "RECEIVED",
    amount: "",
    reason: "",
    txn_date: new Date().toISOString().slice(0, 10),
  });

  const [commForm, setCommForm] = useState({
    comm_type: "NOTICE",
    subject: "",
    message: "",
  });

  const [exitForm, setExitForm] = useState({
    termination_date: new Date().toISOString().slice(0, 10),
    termination_reason: "",
    deduction_amount: "0",
    deduction_reason: "",
    refund_amount: "0",
  });

  const loadData = useCallback(async () => {
    if (!tenant?.id) return;
    const [dRes, aRes, cRes, sRes] = await Promise.all([
      api.get(`/property-management/pm/security-deposits?tenant_id=${tenant.id}`).catch(() => ({ data: { data: [] } })),
      api.get(`/property-management/pm/lease-amendments?tenant_id=${tenant.id}`).catch(() => ({ data: { data: [] } })),
      api.get(`/property-management/pm/communications?tenant_id=${tenant.id}`).catch(() => ({ data: { data: [] } })),
      api.get(`/property-management/pm/tenants/${tenant.id}/statement`).catch(() => ({ data: { data: null } })),
    ]);
    setDeposits(dRes.data?.data || []);
    setAmendments(aRes.data?.data || []);
    setComms(cRes.data?.data || []);
    setStatement(sRes.data?.data || null);
  }, [tenant?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const depositBalance = useMemo(() => {
    return deposits.reduce((acc, d) => {
      const amt = Number(d.amount || 0);
      return d.txn_type === "RECEIVED" ? acc + amt : acc - amt;
    }, 0);
  }, [deposits]);

  if (!tenant) return null;

  const handleRecordDeposit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/property-management/pm/security-deposits", {
        ...depForm,
        property_id: tenant.property_id,
        tenant_id: tenant.id,
        space_id: tenant.space_id || null,
      });
      toast.success("Security deposit transaction recorded");
      setDepForm({ txn_type: "RECEIVED", amount: "", reason: "", txn_date: new Date().toISOString().slice(0, 10) });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to record deposit");
    }
  };

  const handleAddComm = async (e) => {
    e.preventDefault();
    try {
      await api.post("/property-management/pm/communications", {
        ...commForm,
        tenant_id: tenant.id,
        property_id: tenant.property_id,
      });
      toast.success("Communication logged");
      setCommForm({ comm_type: "NOTICE", subject: "", message: "" });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to log communication");
    }
  };

  const handleExitSubmit = async (e) => {
    e.preventDefault();
    if (!window.confirm(`Confirm tenancy exit and close lease for ${tenant.tenant_name}?`)) return;
    try {
      await api.post(`/property-management/pm/tenants/${tenant.id}/close-lease`, exitForm);
      toast.success("Tenancy closed, deposit settled, and unit released");
      onRefresh?.();
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to close tenancy");
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex justify-center items-start p-4 sm:p-8">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              Tenant Lifecycle: {tenant.tenant_name}
            </h3>
            <p className="text-xs text-slate-500 font-mono">
              {tenant.lease_ref || `TEN-${tenant.id}`} • {tenant.property_name || "—"} • Deposit Liability: {fmtNum(depositBalance)}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 pt-3 border-b border-slate-200 dark:border-slate-800 flex gap-2 overflow-x-auto">
          {[
            { key: "deposits", label: `Security Deposits (${fmtNum(depositBalance)})`, icon: Shield },
            { key: "statement", label: "Account Statement", icon: FileText },
            { key: "amendments", label: `Lease Amendments (${amendments.length})`, icon: FileClock },
            { key: "comms", label: `Notices & Complaints (${comms.length})`, icon: MessageSquare },
            { key: "exit", label: "Exit & Lease Closure", icon: DoorOpen },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3 py-2 text-xs font-bold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap ${
                  tab === t.key ? "border-cyan-600 text-cyan-600" : "border-transparent text-slate-500"
                }`}
              >
                <Icon size={13} /> {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-6 max-h-[68vh] overflow-y-auto space-y-4 text-sm">
          {tab === "deposits" && (
            <div className="space-y-4">
              <form onSubmit={handleRecordDeposit} className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 items-end">
                <div>
                  <label className="block text-[11px] font-bold mb-1">Type</label>
                  <select
                    className="select select-bordered select-xs w-full"
                    value={depForm.txn_type}
                    onChange={(e) => setDepForm((f) => ({ ...f, txn_type: e.target.value }))}
                  >
                    <option value="RECEIVED">Received (Liability +)</option>
                    <option value="DEDUCTION">Deduction (-)</option>
                    <option value="REFUND">Refund (-)</option>
                    <option value="TRANSFER">Transfer (-)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Amount *</label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    className="input input-bordered input-xs w-full"
                    value={depForm.amount}
                    onChange={(e) => setDepForm((f) => ({ ...f, amount: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Date</label>
                  <input
                    type="date"
                    className="input input-bordered input-xs w-full"
                    value={depForm.txn_date}
                    onChange={(e) => setDepForm((f) => ({ ...f, txn_date: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Reason / Notes</label>
                  <input
                    className="input input-bordered input-xs w-full"
                    value={depForm.reason}
                    onChange={(e) => setDepForm((f) => ({ ...f, reason: e.target.value }))}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-xs gap-1">
                  <Plus size={12} /> Record
                </button>
              </form>

              <table className="table table-xs w-full">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Reason</th>
                    <th>Ref</th>
                    <th className="text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {deposits.length === 0 ? (
                    <tr><td colSpan={5} className="text-center py-4 text-slate-400">No security deposit transactions recorded.</td></tr>
                  ) : (
                    deposits.map((d) => (
                      <tr key={d.id}>
                        <td className="font-mono">{String(d.txn_date).slice(0, 10)}</td>
                        <td><span className="badge badge-xs">{d.txn_type}</span></td>
                        <td>{d.reason || "—"}</td>
                        <td className="font-mono">{d.reference_no || "—"}</td>
                        <td className={`text-right font-mono font-bold ${d.txn_type === "RECEIVED" ? "text-emerald-600" : "text-rose-600"}`}>
                          {d.txn_type === "RECEIVED" ? "+" : "-"}{fmtNum(d.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === "statement" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="grid grid-cols-3 gap-3 flex-1 mr-4">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Total Billed</div>
                    <div className="text-sm font-bold">{fmtNum(statement?.summary?.totalBilled)}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Total Paid</div>
                    <div className="text-sm font-bold text-emerald-600">{fmtNum(statement?.summary?.totalPaid)}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Outstanding</div>
                    <div className="text-sm font-bold text-rose-600">{fmtNum(statement?.summary?.outstandingBalance)}</div>
                  </div>
                </div>
                <button type="button" onClick={() => window.print()} className="btn btn-outline btn-xs gap-1">
                  <Printer size={12} /> Print
                </button>
              </div>
              <table className="table table-xs w-full">
                <thead>
                  <tr><th>Bill No</th><th>Date</th><th>Category</th><th className="text-right">Total</th><th className="text-right">Paid</th><th className="text-right">Balance</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {(!statement?.bills || statement.bills.length === 0) ? (
                    <tr><td colSpan={7} className="text-center py-4 text-slate-400">No invoices billed to this tenant yet.</td></tr>
                  ) : (
                    statement.bills.map((b) => (
                      <tr key={b.id}>
                        <td className="font-mono">{b.bill_no}</td>
                        <td className="font-mono">{b.bill_date ? String(b.bill_date).slice(0, 10) : "—"}</td>
                        <td>{b.bill_category || "RENT"}</td>
                        <td className="text-right font-mono">{fmtNum(b.total_amount)}</td>
                        <td className="text-right font-mono text-emerald-600">{fmtNum(b.paid_amount)}</td>
                        <td className="text-right font-mono text-rose-600">{fmtNum(b.balance_due)}</td>
                        <td><span className="badge badge-xs">{b.payment_status}</span></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === "amendments" && (
            <table className="table table-xs w-full">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Previous End</th>
                  <th>New End</th>
                  <th className="text-right">Previous Rent</th>
                  <th className="text-right">New Rent</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {amendments.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-6 text-slate-400">No lease amendments or renewals recorded.</td></tr>
                ) : (
                  amendments.map((a) => (
                    <tr key={a.id}>
                      <td className="font-mono">{String(a.created_at).slice(0, 10)}</td>
                      <td><span className="badge badge-xs">{a.amendment_type}</span></td>
                      <td className="font-mono">{a.previous_end_date ? String(a.previous_end_date).slice(0, 10) : "—"}</td>
                      <td className="font-mono">{a.new_end_date ? String(a.new_end_date).slice(0, 10) : "—"}</td>
                      <td className="text-right font-mono">{fmtNum(a.previous_rent)}</td>
                      <td className="text-right font-mono font-bold">{fmtNum(a.new_rent)}</td>
                      <td>{a.notes || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "comms" && (
            <div className="space-y-4">
              <form onSubmit={handleAddComm} className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 items-end">
                <div>
                  <label className="block text-[11px] font-bold mb-1">Type</label>
                  <select
                    className="select select-bordered select-xs w-full"
                    value={commForm.comm_type}
                    onChange={(e) => setCommForm((f) => ({ ...f, comm_type: e.target.value }))}
                  >
                    <option value="NOTICE">Notice</option>
                    <option value="COMPLAINT">Complaint</option>
                    <option value="DISPUTE">Dispute</option>
                    <option value="REMINDER">Reminder</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Subject *</label>
                  <input
                    required
                    className="input input-bordered input-xs w-full"
                    value={commForm.subject}
                    onChange={(e) => setCommForm((f) => ({ ...f, subject: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Message</label>
                  <input
                    className="input input-bordered input-xs w-full"
                    value={commForm.message}
                    onChange={(e) => setCommForm((f) => ({ ...f, message: e.target.value }))}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-xs">Log Entry</button>
              </form>

              <div className="space-y-2">
                {comms.length === 0 ? (
                  <p className="text-center py-4 text-slate-400 text-xs">No notices or complaints logged.</p>
                ) : (
                  comms.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs">{c.subject}</span>
                        <span className="badge badge-xs">{c.comm_type}</span>
                      </div>
                      {c.message && <p className="text-xs text-slate-500 mt-1">{c.message}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === "exit" && (
            <form onSubmit={handleExitSubmit} className="space-y-3 p-4 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/10">
              <div className="text-xs font-bold text-rose-700 dark:text-rose-400 uppercase">
                Tenant Exit &amp; Lease Closure (Preserves History &amp; Releases Unit)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Termination / Exit Date *</label>
                  <input
                    type="date"
                    required
                    className="input input-bordered input-sm w-full"
                    value={exitForm.termination_date}
                    onChange={(e) => setExitForm((f) => ({ ...f, termination_date: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Termination Reason</label>
                  <input
                    className="input input-bordered input-sm w-full"
                    placeholder="e.g., Lease end, Mutual exit..."
                    value={exitForm.termination_reason}
                    onChange={(e) => setExitForm((f) => ({ ...f, termination_reason: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Deposit Deduction (Damages / Arrears)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="input input-bordered input-sm w-full"
                    value={exitForm.deduction_amount}
                    onChange={(e) => setExitForm((f) => ({ ...f, deduction_amount: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Deposit Refund Amount</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="input input-bordered input-sm w-full"
                    value={exitForm.refund_amount}
                    onChange={(e) => setExitForm((f) => ({ ...f, refund_amount: e.target.value }))}
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-error btn-sm text-white">
                Complete Tenancy Closure &amp; Release Unit
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
