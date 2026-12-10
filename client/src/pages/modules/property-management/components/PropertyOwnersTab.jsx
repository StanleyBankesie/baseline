import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  DollarSign,
  Edit2,
  Eye,
  Landmark,
  Link2,
  Plus,
  Receipt,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";

const fmtNum = (n) =>
  Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function PropertyOwnersTab({
  properties = [],
  hideRegisterButton = false,
  registerTrigger = 0,
  onOwnerSaved,
}) {
  const [subTab, setSubTab] = useState("owners");
  const [owners, setOwners] = useState([]);
  const [ownerships, setOwnerships] = useState([]);
  const [distributions, setDistributions] = useState([]);
  const [allBills, setAllBills] = useState([]);
  const [loading, setLoading] = useState(false);

  // Selected owner for Bills & Finance Ledger tab
  const [selectedOwnerId, setSelectedOwnerId] = useState("");
  const [ownerLedger, setOwnerLedger] = useState(null);
  const [linkBillId, setLinkBillId] = useState("");

  // Register / Edit / View Owner Modal
  const [showOwnerModal, setShowOwnerModal] = useState(false);
  const [editingOwner, setEditingOwner] = useState(null);
  const [viewingOwner, setViewingOwner] = useState(null);
  const [ownerForm, setOwnerForm] = useState({
    owner_type: "INDIVIDUAL",
    owner_name: "",
    email: "",
    phone: "",
    id_or_reg_no: "",
    tax_id: "",
    address: "",
    bank_name: "",
    bank_account_no: "",
    portal_enabled: false,
    notes: "",
    property_id: "",
    ownership_pct: "100",
    management_fee_type: "PERCENTAGE",
    management_fee_value: "10",
  });

  // Property <-> Owner Link form
  const [linkForm, setLinkForm] = useState({
    property_id: "",
    owner_id: "",
    ownership_pct: "100",
    management_fee_type: "PERCENTAGE",
    management_fee_value: "10",
    agreement_ref: "",
  });

  // Distribution calculation form
  const [distForm, setDistForm] = useState({
    property_id: "",
    period_month: new Date().toISOString().slice(0, 7),
  });
  const [calculating, setCalculating] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [oRes, ownRes, dRes, bRes] = await Promise.all([
        api.get("/facilities/pm/owners").catch(() => ({ data: { data: [] } })),
        api.get("/facilities/pm/ownerships").catch(() => ({ data: { data: [] } })),
        api.get("/facilities/pm/owner-distributions").catch(() => ({ data: { data: [] } })),
        api.get("/facilities/service-bills").catch(() => ({ data: { items: [] } })),
      ]);
      const oList = oRes.data?.data || [];
      setOwners(oList);
      setOwnerships(ownRes.data?.data || []);
      setDistributions(dRes.data?.data || []);
      setAllBills(Array.isArray(bRes.data?.items) ? bRes.data.items : bRes.data?.data || []);
      if (!selectedOwnerId && oList.length > 0) {
        setSelectedOwnerId(String(oList[0].id));
      }
    } finally {
      setLoading(false);
    }
  }, [selectedOwnerId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (registerTrigger > 0) {
      setEditingOwner(null);
      setOwnerForm({
        owner_type: "INDIVIDUAL",
        owner_name: "",
        email: "",
        phone: "",
        id_or_reg_no: "",
        tax_id: "",
        address: "",
        bank_name: "",
        bank_account_no: "",
        portal_enabled: false,
        notes: "",
        property_id: "",
        ownership_pct: "100",
        management_fee_type: "PERCENTAGE",
        management_fee_value: "10",
      });
      setShowOwnerModal(true);
    }
  }, [registerTrigger]);

  const fetchOwnerLedger = useCallback(async (oid) => {
    if (!oid) {
      setOwnerLedger(null);
      return;
    }
    try {
      const res = await api.get(`/facilities/pm/owners/${oid}/ledger`);
      setOwnerLedger(res.data?.data || null);
    } catch {
      setOwnerLedger(null);
    }
  }, []);

  useEffect(() => {
    if (subTab === "ledger" && selectedOwnerId) {
      fetchOwnerLedger(selectedOwnerId);
    }
  }, [subTab, selectedOwnerId, fetchOwnerLedger]);

  const handleSaveOwner = async (e) => {
    e.preventDefault();
    if (!ownerForm.owner_name.trim()) {
      toast.warn("Owner name is required");
      return;
    }
    try {
      if (editingOwner) {
        await api.put(`/facilities/pm/owners/${editingOwner.id}`, ownerForm);
        toast.success("Property owner updated");
      } else {
        const res = await api.post("/facilities/pm/owners", ownerForm);
        const finCode = res.data?.fin_account_code;
        toast.success(
          finCode
            ? `Owner registered & Finance GL Account ${finCode} created`
            : "Property owner registered"
        );
      }
      setShowOwnerModal(false);
      setEditingOwner(null);
      setOwnerForm({
        owner_type: "INDIVIDUAL",
        owner_name: "",
        email: "",
        phone: "",
        id_or_reg_no: "",
        tax_id: "",
        address: "",
        bank_name: "",
        bank_account_no: "",
        portal_enabled: false,
        notes: "",
        property_id: "",
        ownership_pct: "100",
        management_fee_type: "PERCENTAGE",
        management_fee_value: "10",
      });
      fetchAll();
      onOwnerSaved?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save owner");
    }
  };

  const handleOpenEditOwner = (owner) => {
    setEditingOwner(owner);
    setOwnerForm({
      owner_type: owner.owner_type || "INDIVIDUAL",
      owner_name: owner.owner_name || "",
      email: owner.email || "",
      phone: owner.phone || "",
      id_or_reg_no: owner.id_or_reg_no || "",
      tax_id: owner.tax_id || "",
      address: owner.address || "",
      bank_name: owner.bank_name || "",
      bank_account_no: owner.bank_account_no || "",
      portal_enabled: Boolean(owner.portal_enabled),
      notes: owner.notes || "",
      property_id: "",
      ownership_pct: "100",
      management_fee_type: "PERCENTAGE",
      management_fee_value: "10",
    });
    setShowOwnerModal(true);
  };

  const handleLinkProperty = async (e) => {
    e.preventDefault();
    if (!linkForm.property_id || !linkForm.owner_id) {
      toast.warn("Select both Property and Owner");
      return;
    }
    try {
      await api.post(`/facilities/pm/properties/${linkForm.property_id}/ownerships`, linkForm);
      toast.success("Owner linked to property");
      setLinkForm((f) => ({ ...f, agreement_ref: "" }));
      fetchAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to link owner to property");
    }
  };

  const handleUnlinkProperty = async (id) => {
    try {
      await api.delete(`/facilities/pm/ownerships/${id}`);
      toast.success("Property ownership link removed");
      fetchAll();
    } catch {
      toast.error("Failed to remove link");
    }
  };

  const handleLinkBill = async (e) => {
    e.preventDefault();
    if (!selectedOwnerId || !linkBillId) return;
    try {
      await api.post(`/facilities/pm/owners/${selectedOwnerId}/link-bill`, { bill_id: linkBillId });
      toast.success("Bill linked to owner");
      setLinkBillId("");
      fetchOwnerLedger(selectedOwnerId);
      fetchAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to link bill");
    }
  };

  const handleCalculateDistribution = async (e) => {
    e.preventDefault();
    if (!distForm.property_id) {
      toast.warn("Select a property to calculate owner distribution");
      return;
    }
    setCalculating(true);
    try {
      await api.post("/facilities/pm/owner-distributions/calculate", distForm);
      toast.success("Owner distribution calculated");
      fetchAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to calculate distribution");
    } finally {
      setCalculating(false);
    }
  };

  const handlePostToFinance = async (id) => {
    try {
      const res = await api.post(`/facilities/pm/owner-distributions/${id}/post-finance`, {});
      toast.success(`Posted to Finance (${res.data?.fin_voucher_no || "GL"})`);
      fetchAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to post distribution to Finance");
    }
  };

  const handleMarkPaid = async (id) => {
    try {
      await api.put(`/facilities/pm/owner-distributions/${id}/pay`, {
        paid_date: new Date().toISOString().slice(0, 10),
      });
      toast.success("Distribution marked as paid");
      fetchAll();
    } catch {
      toast.error("Failed to update distribution");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
          {[
            { key: "owners", label: `Owners & GL Accounts (${owners.length})`, icon: Users },
            { key: "links", label: `Property ↔ Owner Links (${ownerships.length})`, icon: Link2 },
            { key: "ledger", label: "Owner Bills & Finance Ledger", icon: Receipt },
            { key: "distributions", label: `Distributions & Finance Posting (${distributions.length})`, icon: DollarSign },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setSubTab(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap ${
                  subTab === t.key
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                <Icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>

        {!hideRegisterButton && (
          <button
            type="button"
            onClick={() => {
              setEditingOwner(null);
              setShowOwnerModal(true);
            }}
            className="btn btn-primary btn-sm gap-1.5"
          >
            <Plus size={14} /> Register Owner
          </button>
        )}
      </div>

      {/* TAB 1: OWNERS & AUTO-CREATED FINANCE GL ACCOUNTS */}
      {subTab === "owners" && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Owner Name</th>
                  <th className="px-4 py-3">Finance GL Account</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Properties</th>
                  <th className="px-4 py-3">Bills</th>
                  <th className="px-4 py-3">Portal</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {owners.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-8 text-slate-400 text-xs">
                      {loading ? "Loading owners..." : "No property owners registered yet."}
                    </td>
                  </tr>
                ) : (
                  owners.map((o) => {
                    const glCode = o.resolved_fin_account_code || o.fin_account_code;
                    return (
                      <tr key={o.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono text-xs">{o.owner_code || `OWN-${o.id}`}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{o.owner_name}</td>
                        <td className="px-4 py-3 text-xs">
                          {glCode ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 font-mono font-bold">
                              <Landmark size={11} /> {glCode}
                            </span>
                          ) : (
                            <span className="text-slate-400">Pending Sync</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {o.owner_type}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          <div>{o.email || "—"}</div>
                          <div>{o.phone || "—"}</div>
                        </td>
                        <td className="px-4 py-3 text-xs font-bold">{o.property_count || 0}</td>
                        <td className="px-4 py-3 text-xs font-bold">{o.bills_count || 0}</td>
                        <td className="px-4 py-3 text-xs">
                          {o.portal_enabled ? (
                            <span className="text-emerald-600 font-semibold inline-flex items-center gap-1">
                              <UserCheck size={12} /> Enabled
                            </span>
                          ) : (
                            <span className="text-slate-400">Disabled</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingOwner(o)}
                              className="btn btn-xs btn-outline gap-1"
                              title="View Owner Details"
                            >
                              <Eye size={12} /> View
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditOwner(o)}
                              className="btn btn-xs btn-secondary gap-1"
                              title="Edit Owner"
                            >
                              <Edit2 size={12} /> Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PROPERTY <-> OWNER LINKS */}
      {subTab === "links" && (
        <div className="space-y-4">
          <form
            onSubmit={handleLinkProperty}
            className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-500 mb-1">Property *</label>
              <select
                required
                className="select select-bordered select-sm w-full"
                value={linkForm.property_id}
                onChange={(e) => setLinkForm((f) => ({ ...f, property_id: e.target.value }))}
              >
                <option value="">Select Property...</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>{p.property_name}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-500 mb-1">Owner *</label>
              <select
                required
                className="select select-bordered select-sm w-full"
                value={linkForm.owner_id}
                onChange={(e) => setLinkForm((f) => ({ ...f, owner_id: e.target.value }))}
              >
                <option value="">Select Owner...</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>{o.owner_name} ({o.owner_code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Share %</label>
              <input
                type="number"
                min="1"
                max="100"
                step="0.01"
                className="input input-bordered input-sm w-full"
                value={linkForm.ownership_pct}
                onChange={(e) => setLinkForm((f) => ({ ...f, ownership_pct: e.target.value }))}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm gap-1">
              <Link2 size={13} /> Link Property
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Property</th>
                    <th className="px-4 py-3">Owner</th>
                    <th className="px-4 py-3">Owner GL</th>
                    <th className="px-4 py-3 text-right">Share %</th>
                    <th className="px-4 py-3 text-right">Mgmt Fee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {ownerships.length === 0 ? (
                    <tr><td colSpan={5} className="text-center py-8 text-xs text-slate-400">No property-owner links created yet.</td></tr>
                  ) : (
                    ownerships.map((po) => (
                      <tr key={po.id}>
                        <td className="px-4 py-3 font-semibold">{po.property_name}</td>
                        <td className="px-4 py-3">{po.owner_name}</td>
                        <td className="px-4 py-3 font-mono text-xs">{po.fin_account_code || po.owner_code || "—"}</td>
                        <td className="px-4 py-3 text-right font-mono">{po.ownership_pct}%</td>
                        <td className="px-4 py-3 text-right font-mono">{po.management_fee_value}% ({po.management_fee_type})</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: OWNER BILLS & FINANCE LEDGER */}
      {subTab === "ledger" && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-[260px] flex-1">
              <label className="block text-xs font-semibold text-slate-500 mb-1">Select Property Owner</label>
              <select
                className="select select-bordered select-sm w-full"
                value={selectedOwnerId}
                onChange={(e) => setSelectedOwnerId(e.target.value)}
              >
                <option value="">Choose an owner...</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.owner_name} ({o.resolved_fin_account_code || o.owner_code})
                  </option>
                ))}
              </select>
            </div>

            {selectedOwnerId && (
              <form onSubmit={handleLinkBill} className="flex items-end gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Link Service/Rent Bill to Owner</label>
                  <select
                    className="select select-bordered select-sm"
                    value={linkBillId}
                    onChange={(e) => setLinkBillId(e.target.value)}
                  >
                    <option value="">Select Bill...</option>
                    {allBills.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bill_no} — {b.client_name || b.property_name || "Bill"} ({fmtNum(b.total_amount)})
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="btn btn-primary btn-sm">Link Bill</button>
              </form>
            )}
          </div>

          {ownerLedger && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] font-bold uppercase text-slate-400">Finance GL Account</div>
                  <div className="text-sm font-bold font-mono text-emerald-600 mt-1">
                    {ownerLedger.owner?.fin_account_code || "Auto-Created"}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] font-bold uppercase text-slate-400">Total Billed (Properties)</div>
                  <div className="text-sm font-bold mt-1">{fmtNum(ownerLedger.summary?.totalBilled)}</div>
                </div>
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] font-bold uppercase text-slate-400">Total Collected</div>
                  <div className="text-sm font-bold text-emerald-600 mt-1">{fmtNum(ownerLedger.summary?.totalCollected)}</div>
                </div>
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] font-bold uppercase text-slate-400">Net Distributed</div>
                  <div className="text-sm font-bold text-cyan-600 mt-1">{fmtNum(ownerLedger.summary?.totalDistributed)}</div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 font-bold text-xs uppercase text-slate-500">
                  Bills Linked to Owner &amp; Owned Properties ({(ownerLedger.bills || []).length})
                </div>
                <div className="overflow-x-auto">
                  <table className="table table-xs w-full">
                    <thead>
                      <tr><th>Bill No</th><th>Date</th><th>Property</th><th>Category</th><th className="text-right">Total</th><th className="text-right">Paid</th><th className="text-right">Balance</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {(ownerLedger.bills || []).length === 0 ? (
                        <tr><td colSpan={8} className="text-center py-6 text-slate-400">No bills linked to this owner or their properties yet.</td></tr>
                      ) : (
                        ownerLedger.bills.map((b) => (
                          <tr key={b.id}>
                            <td className="font-mono font-bold">{b.bill_no}</td>
                            <td className="font-mono">{b.bill_date ? String(b.bill_date).slice(0, 10) : "—"}</td>
                            <td>{b.property_name || "—"}</td>
                            <td><span className="badge badge-xs">{b.bill_category || "SERVICE"}</span></td>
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
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: DISTRIBUTIONS & FINANCE POSTING */}
      {subTab === "distributions" && (
        <div className="space-y-4">
          <form
            onSubmit={handleCalculateDistribution}
            className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-end gap-3"
          >
            <div className="min-w-[220px] flex-1">
              <label className="block text-xs font-semibold text-slate-500 mb-1">Property</label>
              <select
                className="select select-bordered select-sm w-full"
                value={distForm.property_id}
                onChange={(e) => setDistForm((f) => ({ ...f, property_id: e.target.value }))}
              >
                <option value="">Select Property...</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.property_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Period Month</label>
              <input
                type="month"
                className="input input-bordered input-sm"
                value={distForm.period_month}
                onChange={(e) => setDistForm((f) => ({ ...f, period_month: e.target.value }))}
              />
            </div>
            <button type="submit" disabled={calculating} className="btn btn-primary btn-sm">
              {calculating ? "Calculating..." : "Calculate Owner Distribution"}
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3">Owner</th>
                    <th className="px-4 py-3">Property</th>
                    <th className="px-4 py-3 text-right">Share %</th>
                    <th className="px-4 py-3 text-right">Gross Income</th>
                    <th className="px-4 py-3 text-right">Expenses</th>
                    <th className="px-4 py-3 text-right">Mgmt Fee</th>
                    <th className="px-4 py-3 text-right">Net Distribution</th>
                    <th className="px-4 py-3">Finance GL</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {distributions.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="text-center py-8 text-slate-400 text-xs">
                        No owner distributions calculated yet. Link owners to a property first.
                      </td>
                    </tr>
                  ) : (
                    distributions.map((d) => (
                      <tr key={d.id}>
                        <td className="px-4 py-3 font-mono text-xs">{d.period_month}</td>
                        <td className="px-4 py-3 font-semibold">{d.owner_name}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">{d.property_name}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs">{d.ownership_pct}%</td>
                        <td className="px-4 py-3 text-right font-mono text-xs">{fmtNum(d.gross_income)}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-rose-600">{fmtNum(d.total_expenses)}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-amber-600">{fmtNum(d.management_fee)}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-600">{fmtNum(d.net_distribution)}</td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {d.gl_posted ? (
                            <span className="badge badge-success badge-xs">{d.fin_voucher_no || "Posted"}</span>
                          ) : (
                            <span className="text-slate-400">Unposted</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              d.status === "PAID"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {d.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {!d.gl_posted && (
                              <button
                                type="button"
                                onClick={() => handlePostToFinance(d.id)}
                                className="btn btn-xs btn-primary gap-1"
                              >
                                <Landmark size={11} /> Post to Finance
                              </button>
                            )}
                            {d.status !== "PAID" && (
                              <button
                                type="button"
                                onClick={() => handleMarkPaid(d.id)}
                                className="btn btn-xs btn-outline gap-1"
                              >
                                <CheckCircle2 size={11} /> Mark Paid
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW OWNER MODAL */}
      {viewingOwner && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-700 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{viewingOwner.owner_name}</h3>
                <p className="text-xs text-slate-500 font-mono">{viewingOwner.owner_code} • {viewingOwner.owner_type}</p>
              </div>
              <button type="button" onClick={() => setViewingOwner(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><strong className="text-slate-500 block">Finance GL Account</strong><span className="font-mono font-bold text-emerald-600">{viewingOwner.resolved_fin_account_code || viewingOwner.fin_account_code || "Pending Sync"}</span></div>
              <div><strong className="text-slate-500 block">Portal Access</strong>{viewingOwner.portal_enabled ? "Enabled" : "Disabled"}</div>
              <div><strong className="text-slate-500 block">Email</strong>{viewingOwner.email || "—"}</div>
              <div><strong className="text-slate-500 block">Phone</strong>{viewingOwner.phone || "—"}</div>
              <div><strong className="text-slate-500 block">Bank Name</strong>{viewingOwner.bank_name || "—"}</div>
              <div><strong className="text-slate-500 block">Bank Account No</strong>{viewingOwner.bank_account_no || "—"}</div>
              <div><strong className="text-slate-500 block">Linked Properties</strong>{viewingOwner.property_count || 0}</div>
              <div><strong className="text-slate-500 block">Linked Bills</strong>{viewingOwner.bills_count || 0}</div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const o = viewingOwner;
                  setViewingOwner(null);
                  setSelectedOwnerId(String(o.id));
                  setSubTab("ledger");
                }}
                className="btn btn-outline btn-xs"
              >
                Open Bills &amp; Finance Ledger
              </button>
              <button
                type="button"
                onClick={() => {
                  const o = viewingOwner;
                  setViewingOwner(null);
                  handleOpenEditOwner(o);
                }}
                className="btn btn-primary btn-xs"
              >
                Edit Owner
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REGISTER / EDIT OWNER MODAL (Auto-creates Finance Account + Optional Property Link) */}
      {showOwnerModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full border border-slate-200 dark:border-slate-700 p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingOwner ? `Edit Property Owner: ${editingOwner.owner_name}` : "Register Property Owner"}
              </h3>
              <p className="text-xs text-slate-500">
                {editingOwner
                  ? "Update owner contact, bank payout, and portal access settings."
                  : "Automatically creates a dedicated Finance GL Account for the owner and optionally links them to a property."}
              </p>
            </div>
            <form onSubmit={handleSaveOwner} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Owner Type</label>
                  <select
                    className="select select-bordered select-sm w-full"
                    value={ownerForm.owner_type}
                    onChange={(e) => setOwnerForm((f) => ({ ...f, owner_type: e.target.value }))}
                  >
                    <option value="INDIVIDUAL">Individual</option>
                    <option value="CORPORATE">Corporate / Institutional</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Owner Name *</label>
                  <input
                    required
                    className="input input-bordered input-sm w-full"
                    value={ownerForm.owner_name}
                    onChange={(e) => setOwnerForm((f) => ({ ...f, owner_name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    className="input input-bordered input-sm w-full"
                    value={ownerForm.email}
                    onChange={(e) => setOwnerForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Phone</label>
                  <input
                    className="input input-bordered input-sm w-full"
                    value={ownerForm.phone}
                    onChange={(e) => setOwnerForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Bank Name</label>
                  <input
                    className="input input-bordered input-sm w-full"
                    value={ownerForm.bank_name}
                    onChange={(e) => setOwnerForm((f) => ({ ...f, bank_name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Bank Account No</label>
                  <input
                    className="input input-bordered input-sm w-full"
                    value={ownerForm.bank_account_no}
                    onChange={(e) => setOwnerForm((f) => ({ ...f, bank_account_no: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Link to Property (Optional)</label>
                  <select
                    className="select select-bordered select-sm w-full"
                    value={ownerForm.property_id}
                    onChange={(e) => setOwnerForm((f) => ({ ...f, property_id: e.target.value }))}
                  >
                    <option value="">None (Link Later)</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>{p.property_name}</option>
                    ))}
                  </select>
                </div>
                {ownerForm.property_id && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">Ownership %</label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      className="input input-bordered input-sm w-full"
                      value={ownerForm.ownership_pct}
                      onChange={(e) => setOwnerForm((f) => ({ ...f, ownership_pct: e.target.value }))}
                    />
                  </div>
                )}
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  className="checkbox checkbox-xs"
                  checked={ownerForm.portal_enabled}
                  onChange={(e) => setOwnerForm((f) => ({ ...f, portal_enabled: e.target.checked }))}
                />
                Enable Owner Self-Service Portal Access
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowOwnerModal(false)} className="btn btn-ghost btn-sm">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Save Owner &amp; Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
