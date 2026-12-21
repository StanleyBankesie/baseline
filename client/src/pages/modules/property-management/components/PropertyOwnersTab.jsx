import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Edit2,
  Eye,
  Plus,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import CloudinaryDocumentUploader from "../../project-management/components/CloudinaryDocumentUploader.jsx";

const emptyCoOwner = () => ({
  owner_type: "INDIVIDUAL",
  owner_name: "",
  email: "",
  phone: "",
  bank_name: "",
  bank_account_no: "",
  ownership_pct: "",
  portal_enabled: false,
});

const emptyOwnerForm = () => ({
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
  self_owned: false,
  management_fee_type: "PERCENTAGE",
  management_fee_value: "10",
  wht_pct: "0",
  agreement_ref: "",
  is_primary: true,
  co_owners: [],
  attachments: [],
});

export default function PropertyOwnersTab({
  properties = [],
  hideRegisterButton = false,
  registerTrigger = 0,
  onOwnerSaved,
}) {
  const [owners, setOwners] = useState([]);
  const [ownerships, setOwnerships] = useState([]);
  const [loading, setLoading] = useState(false);

  // Register / Edit / View Owner Modal
  const [showOwnerModal, setShowOwnerModal] = useState(false);
  const [editingOwner, setEditingOwner] = useState(null);
  const [viewingOwner, setViewingOwner] = useState(null);
  const [ownerForm, setOwnerForm] = useState(emptyOwnerForm);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [oRes, ownRes] = await Promise.all([
        api.get("/property-management/pm/owners").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/pm/ownerships").catch(() => ({ data: { data: [] } })),
      ]);
      setOwners(oRes.data?.data || []);
      setOwnerships(ownRes.data?.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (registerTrigger > 0) {
      setEditingOwner(null);
      setOwnerForm(emptyOwnerForm());
      setShowOwnerModal(true);
    }
  }, [registerTrigger]);

  // Existing ownership split for the currently selected property in the modal
  const selectedPropertyOwnerships = useMemo(() => {
    if (!ownerForm.property_id) return [];
    return ownerships.filter(
      (po) =>
        String(po.property_id) === String(ownerForm.property_id) &&
        String(po.status || "ACTIVE").toUpperCase() === "ACTIVE"
    );
  }, [ownerships, ownerForm.property_id]);

  const existingAllocatedPct = useMemo(
    () =>
      selectedPropertyOwnerships.reduce(
        (sum, po) => sum + Number(po.ownership_pct || 0),
        0
      ),
    [selectedPropertyOwnerships]
  );

  const remainingPct = Math.max(0, Number((100 - existingAllocatedPct).toFixed(2)));

  const incomingPartnersPct = useMemo(
    () =>
      (ownerForm.co_owners || []).reduce(
        (sum, p) => sum + Number(p.ownership_pct || 0),
        0
      ),
    [ownerForm.co_owners]
  );

  const isPartnership = !editingOwner && ownerForm.owner_type === "PARTNERSHIP";

  const incomingPrimaryPct = isPartnership ? 0 : Number(ownerForm.ownership_pct || 0);
  const projectedTotalPct = Number(
    (existingAllocatedPct + incomingPrimaryPct + incomingPartnersPct).toFixed(2)
  );

  const handleOwnerTypeChange = (nextType) => {
    setOwnerForm((f) => {
      const needsDefaultPartners =
        !editingOwner &&
        nextType === "PARTNERSHIP" &&
        (f.co_owners || []).length === 0;
      return {
        ...f,
        owner_type: nextType,
        co_owners: needsDefaultPartners
          ? [emptyCoOwner(), emptyCoOwner()]
          : f.co_owners,
      };
    });
  };

  const handleSelectModalProperty = (propertyId) => {
    const existingForProp = ownerships
      .filter(
        (po) =>
          String(po.property_id) === String(propertyId) &&
          String(po.status || "ACTIVE").toUpperCase() === "ACTIVE"
      )
      .reduce((sum, po) => sum + Number(po.ownership_pct || 0), 0);
    const left = Math.max(0, Number((100 - existingForProp).toFixed(2)));
    setOwnerForm((f) => ({
      ...f,
      property_id: propertyId,
      ownership_pct: left > 0 ? String(left) : "0",
      is_primary: existingForProp === 0,
    }));
  };

  const handleAddCoOwner = () => {
    setOwnerForm((f) => ({
      ...f,
      co_owners: [...(f.co_owners || []), emptyCoOwner()],
    }));
  };

  const handleUpdateCoOwner = (idx, field, value) => {
    setOwnerForm((f) => ({
      ...f,
      co_owners: (f.co_owners || []).map((p, i) =>
        i === idx ? { ...p, [field]: value } : p
      ),
    }));
  };

  const handleRemoveCoOwner = (idx) => {
    setOwnerForm((f) => ({
      ...f,
      co_owners: (f.co_owners || []).filter((_, i) => i !== idx),
    }));
  };

  const handleSplitEqually = () => {
    const partners = ownerForm.co_owners || [];
    const count = isPartnership ? partners.length : 1 + partners.length;
    if (count === 0 || remainingPct <= 0) return;
    const each = Math.floor((remainingPct / count) * 100) / 100;
    const remainder = Number((remainingPct - each * count).toFixed(2));
    if (isPartnership) {
      setOwnerForm((f) => ({
        ...f,
        co_owners: (f.co_owners || []).map((p, i) => ({
          ...p,
          ownership_pct: String(i === 0 ? Number((each + remainder).toFixed(2)) : each),
        })),
      }));
    } else {
      setOwnerForm((f) => ({
        ...f,
        ownership_pct: String(Number((each + remainder).toFixed(2))),
        co_owners: (f.co_owners || []).map((p) => ({
          ...p,
          ownership_pct: String(each),
        })),
      }));
    }
  };

  const handleSaveOwner = async (e) => {
    e.preventDefault();
    if (!ownerForm.owner_name.trim()) {
      toast.warn("Owner name is required");
      return;
    }

    if (!editingOwner) {
      if (!ownerForm.property_id) {
        toast.warn("Please select a property to link this owner");
        return;
      }
      if (!isPartnership && (incomingPrimaryPct <= 0 || incomingPrimaryPct > 100)) {
        toast.warn("Owner share % must be between 0.01 and 100");
        return;
      }
      const partners = ownerForm.co_owners || [];
      if (isPartnership && partners.length === 0) {
        toast.warn("Add at least one partner for a partnership.");
        return;
      }
      for (let i = 0; i < partners.length; i++) {
        const p = partners[i];
        if (!String(p.owner_name || "").trim()) {
          toast.warn(`Partner #${i + 1} name is required`);
          return;
        }
        const pct = Number(p.ownership_pct || 0);
        if (pct <= 0 || pct > 100) {
          toast.warn(`Partner "${p.owner_name}" share % must be between 0.01 and 100`);
          return;
        }
      }
      if (projectedTotalPct > 100.01) {
        toast.warn(
          `Total ownership share (${projectedTotalPct}%) exceeds 100%. Adjust shares before saving.`
        );
        return;
      }
    }

    try {
      let savedOwnerId = editingOwner?.id || null;
      if (editingOwner) {
        await api.put(`/property-management/pm/owners/${editingOwner.id}`, ownerForm);
        toast.success("Property owner updated");
      } else {
        const res = await api.post("/property-management/pm/owners", ownerForm);
        savedOwnerId = res.data?.id || null;
        const finCode = res.data?.fin_account_code;
        const partnerCount = (res.data?.co_owners || []).length;
        toast.success(
          partnerCount > 0
            ? `Owner + ${partnerCount} co-owner(s) registered and linked to property${finCode ? ` (${finCode})` : ""}`
            : finCode
            ? `Owner registered, linked to property & GL Account ${finCode} created`
            : "Property owner registered and linked"
        );
      }

      if (savedOwnerId && (ownerForm.attachments || []).length > 0) {
        for (const file of ownerForm.attachments) {
          if (!file?.url) continue;
          await api
            .post("/property-management/pm/documents", {
              entity_type: "OWNER",
              entity_id: savedOwnerId,
              category: "GENERAL",
              title: file.filename || `Owner Document (${ownerForm.owner_name})`,
              file_url: file.url,
              notes: "Uploaded from Register Property Owner form",
            })
            .catch(() => {});
        }
      }
      setShowOwnerModal(false);
      setEditingOwner(null);
      setOwnerForm(emptyOwnerForm());
      fetchAll();
      onOwnerSaved?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save owner");
    }
  };

  const handleOpenEditOwner = (owner) => {
    setEditingOwner(owner);
    setOwnerForm({
      ...emptyOwnerForm(),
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
    });
    setShowOwnerModal(true);
  };

  return (
    <div className="space-y-5">
      {!hideRegisterButton && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              setEditingOwner(null);
              setOwnerForm(emptyOwnerForm());
              setShowOwnerModal(true);
            }}
            className="btn btn-primary btn-sm gap-1.5"
          >
            <Plus size={14} /> Register Owner
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Owner Name</th>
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
                    <td colSpan={8} className="text-center py-8 text-slate-400 text-xs">
                      {loading ? "Loading owners..." : "No property owners registered yet."}
                    </td>
                  </tr>
                ) : (
                  owners.map((o) => {
                    return (
                      <tr key={o.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono text-xs">{o.owner_code || `OWN-${o.id}`}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{o.owner_name}</td>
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
              <div>
                <strong className="text-slate-500 block">Finance GL Account</strong>
                <span className="font-mono font-bold text-emerald-600">
                  {viewingOwner.resolved_fin_account_code || viewingOwner.fin_account_code || "Pending Sync"}
                </span>
              </div>
              <div>
                <strong className="text-slate-500 block">Portal Access</strong>
                {viewingOwner.portal_enabled ? "Enabled" : "Disabled"}
              </div>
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
                onClick={() => setViewingOwner(null)}
                className="btn btn-outline btn-xs"
              >
                Close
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

      {/* REGISTER / EDIT OWNER MODAL (Required Property Link + Co-Ownership Shares) */}
      {showOwnerModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl lg:max-w-5xl w-full border border-slate-200 dark:border-slate-700 p-6 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingOwner ? `Edit Property Owner: ${editingOwner.owner_name}` : "Register Property Owner"}
                </h3>
                <p className="text-xs text-slate-500">
                  {editingOwner
                    ? "Update owner contact, bank payout, and portal access settings."
                    : "Creates a dedicated Finance GL Account, links the owner (and any co-owners/partners with shares) directly to a property."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOwnerModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveOwner} className="space-y-4 text-sm">
              {/* Primary Owner Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Owner Type</label>
                  <select
                    className="select select-bordered select-sm w-full"
                    value={ownerForm.owner_type}
                    onChange={(e) => handleOwnerTypeChange(e.target.value)}
                  >
                    <option value="INDIVIDUAL">Individual</option>
                    <option value="CORPORATE">Corporate / Institutional</option>
                    <option value="PARTNERSHIP">Partnership / Joint Venture</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    {isPartnership ? "Partnership / Group Name *" : "Owner Name *"}
                  </label>
                  <input
                    required
                    className="input input-bordered input-sm w-full"
                    placeholder={isPartnership ? "e.g. Acme Holdings Partners" : ""}
                    value={ownerForm.owner_name}
                    onChange={(e) => setOwnerForm((f) => ({ ...f, owner_name: e.target.value }))}
                  />
                </div>
                {!isPartnership && (
                  <>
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
                  </>
                )}
              </div>

              {/* Property Link (REQUIRED) + Ownership Terms */}
              {!editingOwner && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Property &amp; Ownership Share *
                    </span>
                    {ownerForm.property_id && (
                      <span
                        className={`text-[11px] font-mono font-bold ${
                          projectedTotalPct > 100.01
                            ? "text-rose-600"
                            : projectedTotalPct === 100
                            ? "text-emerald-600"
                            : "text-slate-500"
                        }`}
                      >
                        Total Allocated: {projectedTotalPct}% / 100%
                        {existingAllocatedPct > 0 ? ` (${existingAllocatedPct}% existing)` : ""}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Link to Property *</label>
                      <select
                        required
                        className="select select-bordered select-sm w-full"
                        value={ownerForm.property_id}
                        onChange={(e) => handleSelectModalProperty(e.target.value)}
                      >
                        <option value="">Select Property...</option>
                        {properties.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.property_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-xs"
                      checked={Boolean(ownerForm.self_owned)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setOwnerForm((f) => ({
                          ...f,
                          self_owned: checked,
                          ...(checked
                            ? {
                                is_primary: true,
                                management_fee_type: "PERCENTAGE",
                                management_fee_value: "0",
                                wht_pct: "0",
                                agreement_ref: "",
                              }
                            : {
                                management_fee_value:
                                  f.management_fee_value === "0" ? "10" : f.management_fee_value,
                              }),
                        }));
                      }}
                    />
                    Self-Owned / No Management Fee
                  </label>

                  {!ownerForm.self_owned && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1">Mgmt Fee Type</label>
                        <select
                          className="select select-bordered select-sm w-full"
                          value={ownerForm.management_fee_type}
                          onChange={(e) =>
                            setOwnerForm((f) => ({ ...f, management_fee_type: e.target.value }))
                          }
                        >
                          <option value="PERCENTAGE">Percentage (%)</option>
                          <option value="FIXED">Fixed Amount</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Mgmt Fee Value</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="input input-bordered input-sm w-full"
                          value={ownerForm.management_fee_value}
                          onChange={(e) =>
                            setOwnerForm((f) => ({ ...f, management_fee_value: e.target.value }))
                          }
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">WHT %</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          className="input input-bordered input-sm w-full"
                          value={ownerForm.wht_pct}
                          onChange={(e) =>
                            setOwnerForm((f) => ({ ...f, wht_pct: e.target.value }))
                          }
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Agreement Ref</label>
                        <input
                          className="input input-bordered input-sm w-full"
                          placeholder="e.g. JVA-001"
                          value={ownerForm.agreement_ref}
                          onChange={(e) =>
                            setOwnerForm((f) => ({ ...f, agreement_ref: e.target.value }))
                          }
                        />
                      </div>
                    </div>
                  )}

                  {/* Existing owners on selected property */}
                  {selectedPropertyOwnerships.length > 0 && (
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                      <div className="font-semibold text-slate-600 dark:text-slate-300">
                        Existing Owners on This Property ({existingAllocatedPct}% allocated, {remainingPct}% available)
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-500">
                        {selectedPropertyOwnerships.map((po) => (
                          <span key={po.id} className="font-mono">
                            {po.owner_name}: <strong>{po.ownership_pct}%</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Co-Owners / Partners Section — shown only when Partnership is selected */}
                  {isPartnership && (
                    <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                            Co-Owners / Partners ({(ownerForm.co_owners || []).length})
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Add joint owners or partners who share ownership of this property.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {(ownerForm.co_owners || []).length > 0 && ownerForm.property_id && (
                            <button
                              type="button"
                              onClick={handleSplitEqually}
                              className="btn btn-xs btn-outline"
                            >
                              Split Equally
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleAddCoOwner}
                            className="btn btn-xs btn-secondary gap-1"
                          >
                            <Plus size={12} /> Add Co-Owner / Partner
                          </button>
                        </div>
                      </div>

                      {(ownerForm.co_owners || []).map((partner, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Partner #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveCoOwner(idx)}
                              className="p-1 text-slate-400 hover:text-rose-600"
                              title="Remove Partner"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                            <div className="sm:col-span-2">
                              <input
                                required
                                className="input input-bordered input-xs w-full"
                                placeholder="Partner Full Name *"
                                value={partner.owner_name}
                                onChange={(e) =>
                                  handleUpdateCoOwner(idx, "owner_name", e.target.value)
                                }
                              />
                            </div>
                            <div>
                              <select
                                className="select select-bordered select-xs w-full"
                                value={partner.owner_type}
                                onChange={(e) =>
                                  handleUpdateCoOwner(idx, "owner_type", e.target.value)
                                }
                              >
                                <option value="INDIVIDUAL">Individual</option>
                                <option value="CORPORATE">Corporate</option>
                              </select>
                            </div>
                            <div>
                              <input
                                type="number"
                                required
                                min="0.01"
                                max="100"
                                step="0.01"
                                className="input input-bordered input-xs w-full"
                                placeholder="Share % *"
                                value={partner.ownership_pct}
                                onChange={(e) =>
                                  handleUpdateCoOwner(idx, "ownership_pct", e.target.value)
                                }
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <input
                                type="email"
                                className="input input-bordered input-xs w-full"
                                placeholder="Email (for Owner Portal)"
                                value={partner.email}
                                onChange={(e) =>
                                  handleUpdateCoOwner(idx, "email", e.target.value)
                                }
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <input
                                className="input input-bordered input-xs w-full"
                                placeholder="Phone"
                                value={partner.phone}
                                onChange={(e) =>
                                  handleUpdateCoOwner(idx, "phone", e.target.value)
                                }
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <input
                                className="input input-bordered input-xs w-full"
                                placeholder="Bank / Account Name"
                                value={partner.bank_name}
                                onChange={(e) =>
                                  handleUpdateCoOwner(idx, "bank_name", e.target.value)
                                }
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <input
                                className="input input-bordered input-xs w-full"
                                placeholder="Account Number"
                                value={partner.bank_account_no}
                                onChange={(e) =>
                                  handleUpdateCoOwner(idx, "bank_account_no", e.target.value)
                                }
                              />
                            </div>
                          </div>
                          <label className="flex items-center gap-2 text-[11px] font-medium cursor-pointer text-slate-600 dark:text-slate-300">
                            <input
                              type="checkbox"
                              className="checkbox checkbox-xs"
                              checked={Boolean(partner.portal_enabled)}
                              onChange={(e) =>
                                handleUpdateCoOwner(idx, "portal_enabled", e.target.checked)
                              }
                            />
                            Enable Owner Portal Access for Partner #{idx + 1}
                          </label>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!isPartnership && (
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    className="checkbox checkbox-xs"
                    checked={ownerForm.portal_enabled}
                    onChange={(e) =>
                      setOwnerForm((f) => ({ ...f, portal_enabled: e.target.checked }))
                    }
                  />
                  Enable Owner Self-Service Portal Access
                </label>
              )}

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <CloudinaryDocumentUploader
                  folder="omnisuite/property-owners"
                  label="Owner Documents (ID, Deed, Agreements)"
                  description="Upload PDF, DOC, DOCX, XLS, XLSX, PNG, JPG"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                  value={ownerForm.attachments || []}
                  onChange={(files) =>
                    setOwnerForm((f) => ({ ...f, attachments: files }))
                  }
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowOwnerModal(false)}
                  className="btn btn-ghost btn-sm"
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  {editingOwner ? "Save Changes" : "Save Owner & Link Property"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
