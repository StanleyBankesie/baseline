import MobileMovingCarousel from "@/components/MobileMovingCarousel";
/**
 * @fileoverview AccountsPage component.
 * Chart of Accounts Setup with full Group -> Sub-Group -> Account hierarchy support.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { api } from "api/client";
import { filterAndSort } from "@/utils/searchUtils.js";
import useSort from "@/hooks/useSort.js";
import SortableHeader from "@/components/SortableHeader.jsx";
import {
  BookOpen,
  ArrowLeft,
  Plus,
  Search,
  RefreshCw,
  Edit3,
  Save,
  X,
  Layers,
  CheckCircle2,
  Activity,
} from "lucide-react";

export default function AccountsPage({
  hideBanner = false,
  triggerCreate = false,
  onResetTriggerCreate,
  onAccountCreated,
  onCountChange,
}) {
  const [items, setItems] = useState([]);
  const [groups, setGroups] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState("");
  const [filterGroupId, setFilterGroupId] = useState("");
  const [filterSubGroupId, setFilterSubGroupId] = useState("");
  const [natureFilter, setNatureFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Create form state
  const [groupId, setGroupId] = useState("");
  const [subGroupId, setSubGroupId] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [currencyId, setCurrencyId] = useState("");
  const [baseCurrencyId, setBaseCurrencyId] = useState("");

  // Inline edit state
  const [editId, setEditId] = useState("");
  const [editGroupId, setEditGroupId] = useState("");
  const [editSubGroupId, setEditSubGroupId] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [editCurrencyId, setEditCurrencyId] = useState("");

  const mainGroups = useMemo(
    () => groups.filter((g) => g.group_type === "GROUP"),
    [groups],
  );
  const subGroups = useMemo(
    () => groups.filter((g) => g.group_type === "SUB_GROUP"),
    [groups],
  );

  // Cascading sub-group options for filter bar
  const filterSubGroupOptions = useMemo(() => {
    return subGroups.filter((sg) => {
      if (filterGroupId && String(sg.parent_id) !== String(filterGroupId)) return false;
      if (natureFilter && sg.nature !== natureFilter) return false;
      return true;
    });
  }, [subGroups, filterGroupId, natureFilter]);

  const filterMainGroupOptions = useMemo(() => {
    return mainGroups.filter((g) => !natureFilter || g.nature === natureFilter);
  }, [mainGroups, natureFilter]);

  // Cascading sub-group options for create modal
  const createSubGroupOptions = useMemo(() => {
    if (!groupId) return [];
    return subGroups.filter((sg) => String(sg.parent_id) === String(groupId));
  }, [subGroups, groupId]);

  // Cascading sub-group options for inline edit
  const editSubGroupOptions = useMemo(() => {
    if (!editGroupId) return [];
    return subGroups.filter((sg) => String(sg.parent_id) === String(editGroupId));
  }, [subGroups, editGroupId]);

  async function load() {
    try {
      setLoading(true);
      const [accRes, grpRes, curRes] = await Promise.all([
        api.get("/finance/accounts", {
          params: {
            search: searchTerm || null,
            groupId: filterGroupId || null,
            subGroupId: filterSubGroupId || null,
            nature: natureFilter || null,
            active: activeFilter || null,
          },
        }),
        api.get("/finance/account-groups"),
        api.get("/finance/currencies"),
      ]);
      const loadedItems = accRes.data?.items || [];
      setItems(loadedItems);
      if (onCountChange) onCountChange(loadedItems.length);
      setGroups(grpRes.data?.items || []);
      const c = curRes.data?.items || [];
      setCurrencies(c);
      const base = c.find((cur) => Number(cur.is_base) === 1 || cur.is_base === true);
      if (base) {
        setBaseCurrencyId(base.id);
        if (!currencyId) setCurrencyId(base.id);
      }
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to load accounts");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, filterGroupId, filterSubGroupId, natureFilter, activeFilter]);

  useEffect(() => {
    if (triggerCreate) {
      setShowCreateModal(true);
      if (onResetTriggerCreate) onResetTriggerCreate();
    }
  }, [triggerCreate, onResetTriggerCreate]);

  const handleGroupSelect = (selGrpId) => {
    setGroupId(selGrpId);
    setSubGroupId("");
    if (!selGrpId) {
      setCode("");
      return;
    }
    const grp = groups.find((g) => String(g.id) === String(selGrpId));
    if (grp) {
      const natureMap = { ASSET: 1, LIABILITY: 2, EQUITY: 3, INCOME: 4, EXPENSE: 5 };
      const naturePrefix = (natureMap[grp.nature] || 9).toString();
      const existingInNature = items.filter((a) => a.nature === grp.nature);
      let nextSeq = existingInNature.length + 1;
      let gen = `${naturePrefix}${String(nextSeq).padStart(3, "0")}`;
      while (items.some((a) => a.code === gen)) {
        nextSeq++;
        gen = `${naturePrefix}${String(nextSeq).padStart(3, "0")}`;
      }
      setCode(gen);
    }
  };

  async function create(e) {
    e.preventDefault();
    try {
      if (!groupId) {
        toast.error("Main Account Group is required");
        return;
      }
      if (!name.trim()) {
        toast.error("Account Name is required");
        return;
      }

      await api.post("/finance/accounts", {
        groupId: Number(groupId),
        subGroupId: subGroupId ? Number(subGroupId) : null,
        code: code ? code.trim() : null,
        name: name.trim(),
        currencyId: currencyId ? Number(currencyId) : null,
        isPostable: 1,
        isActive: 1,
      });

      toast.success("Account created successfully");
      setGroupId("");
      setSubGroupId("");
      setCode("");
      setName("");
      setCurrencyId(baseCurrencyId);
      setShowCreateModal(false);
      await load();
      if (onAccountCreated) onAccountCreated();
    } catch (e2) {
      toast.error(e2?.response?.data?.message || "Failed to create account");
    }
  }

  async function handleToggleActive(id, isActive) {
    try {
      setLoading(true);
      await api.put(`/finance/accounts/${id}/active`, {
        isActive: Number(Boolean(isActive)),
      });
      toast.success("Status updated");
      await load();
    } catch (e) {
      toast.error(
        e?.response?.data?.message || "Failed to update active status",
      );
    } finally {
      setLoading(false);
    }
  }

  function startEdit(a) {
    setEditId(String(a.id));
    setEditGroupId(a.group_id ? String(a.group_id) : "");
    setEditSubGroupId(a.sub_group_id ? String(a.sub_group_id) : "");
    setEditCode(a.code || "");
    setEditName(a.name || "");
    setEditCurrencyId(a.currency_id ? String(a.currency_id) : "");
  }

  function cancelEdit() {
    setEditId("");
    setEditGroupId("");
    setEditSubGroupId("");
    setEditCode("");
    setEditName("");
    setEditCurrencyId("");
  }

  async function saveEdit() {
    try {
      setLoading(true);
      await api.put(`/finance/accounts/${editId}`, {
        groupId: editGroupId ? Number(editGroupId) : null,
        subGroupId: editSubGroupId ? Number(editSubGroupId) : null,
        code: editCode,
        name: editName,
        currencyId: editCurrencyId ? Number(editCurrencyId) : null,
        isPostable: 1,
      });
      const selGroup = groups.find((g) => String(g.id) === String(editGroupId));
      const selSubGroup = groups.find((g) => String(g.id) === String(editSubGroupId));
      const selCur = currencies.find((c) => String(c.id) === String(editCurrencyId));
      setItems((prev) =>
        prev.map((a) =>
          String(a.id) === String(editId)
            ? {
                ...a,
                code: editCode,
                name: editName,
                group_id: editGroupId ? Number(editGroupId) : a.group_id,
                group_name: selGroup?.name || a.group_name,
                group_code: selGroup?.code || a.group_code,
                sub_group_id: editSubGroupId ? Number(editSubGroupId) : null,
                sub_group_name: selSubGroup?.name || null,
                sub_group_code: selSubGroup?.code || null,
                nature: selGroup?.nature || a.nature,
                currency_id: editCurrencyId ? Number(editCurrencyId) : null,
                currency_code: selCur?.code || a.currency_code,
              }
            : a,
        ),
      );
      toast.success("Account updated successfully");
      cancelEdit();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to update account");
    } finally {
      setLoading(false);
    }
  }

  const rankedItems = useMemo(() => {
    const q = String(searchTerm || "").trim();
    if (!q) return items.slice();
    return filterAndSort(items, {
      query: q,
      getKeys: (a) => [a.code, a.name, a.group_name, a.sub_group_name],
    });
  }, [items, searchTerm]);

  const {
    sorted: sortedItems,
    sortKey,
    sortDir,
    toggle,
  } = useSort(rankedItems, "code", "asc");

  const stats = useMemo(() => {
    const total = items.length;
    const active = items.filter((x) => Number(x.is_active) === 1).length;
    const postable = items.filter((x) => Number(x.is_postable) === 1).length;
    const distinctSubGroups = new Set(items.map((x) => x.sub_group_id).filter(Boolean)).size;
    return { total, active, postable, distinctSubGroups };
  }, [items]);

  return (
    <div className="space-y-4 w-full">
      {/* Header Banner */}
      {!hideBanner && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              to="/finance?section=Accounting%20Setup"
              className="btn btn-secondary inline-flex items-center gap-1.5"
            >
              <ArrowLeft size={16} /> Back
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <BookOpen size={24} className="text-brand-900 dark:text-brand-400" /> Chart of Accounts
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Create and manage ledger accounts across Groups, Sub-Groups &amp; currencies
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-rbac-exempt="true"
              className="btn btn-primary inline-flex items-center gap-1.5"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus size={16} /> Create Account
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">
        {[
          {
            label: "Total Ledger Accounts",
            val: stats.total,
            icon: <BookOpen size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700 text-white",
          },
          {
            label: "Active Accounts",
            val: stats.active,
            icon: <Activity size={20} className="stroke-[2.5]" />,
            color: "bg-sky-600 dark:bg-sky-500 text-white",
          },
          {
            label: "Postable Accounts",
            val: stats.postable,
            icon: <CheckCircle2 size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
          },
          {
            label: "Sub-Groups Used",
            val: stats.distinctSubGroups,
            icon: <Layers size={20} className="stroke-[2.5]" />,
            color: "bg-teal-600 text-white",
          },
        ].map((stat, i) => (
          <div
            key={i}
            className="card p-6 min-h-[140px] flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {stat.label}
              </p>
              <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
                {stat.val}
              </p>
            </div>
            <div className={`p-3 rounded-full text-white ${stat.color} shadow-sm`}>
              {stat.icon}
            </div>
          </div>
        ))}
      </MobileMovingCarousel>

      {/* Filter Toolbar */}
      <div className="card p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 flex-1">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                className="input w-full pl-9 text-sm"
                placeholder="Search code, name, group..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <select
              className="input w-full text-sm"
              value={natureFilter}
              onChange={(e) => {
                setNatureFilter(e.target.value);
                setFilterGroupId("");
                setFilterSubGroupId("");
              }}
            >
              <option value="">All Natures</option>
              <option value="ASSET">ASSET</option>
              <option value="LIABILITY">LIABILITY</option>
              <option value="EQUITY">EQUITY</option>
              <option value="INCOME">INCOME</option>
              <option value="EXPENSE">EXPENSE</option>
            </select>

            <select
              className="input w-full text-sm"
              value={filterGroupId}
              onChange={(e) => {
                setFilterGroupId(e.target.value);
                setFilterSubGroupId("");
              }}
            >
              <option value="">All Main Groups</option>
              {filterMainGroupOptions.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.code})
                </option>
              ))}
            </select>

            <select
              className="input w-full text-sm"
              value={filterSubGroupId}
              onChange={(e) => setFilterSubGroupId(e.target.value)}
            >
              <option value="">All Sub-Groups</option>
              {filterSubGroupOptions.map((sg) => (
                <option key={sg.id} value={sg.id}>
                  {sg.name} ({sg.code})
                </option>
              ))}
            </select>

            <select
              className="input w-full text-sm"
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="1">Active Only</option>
              <option value="0">Inactive Only</option>
            </select>
          </div>

          <button
            type="button"
            data-account-create-filter-btn="true"
            data-rbac-exempt="true"
            className="btn btn-primary text-xs px-3.5 py-2 flex items-center justify-center gap-1.5 font-bold cursor-pointer shrink-0"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus size={15} /> Create Account
          </button>
        </div>
      </div>

      {/* Create Account Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-xl w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Plus className="w-5 h-5 text-brand" /> Create New Ledger Account
              </h2>
              <button
                type="button"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-bold cursor-pointer"
                onClick={() => setShowCreateModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={create} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
                    Main Account Group *
                  </label>
                  <select
                    className="input w-full text-sm"
                    value={groupId}
                    onChange={(e) => handleGroupSelect(e.target.value)}
                    required
                  >
                    <option value="">Select Main Group</option>
                    {mainGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.nature})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
                    Sub-Group *
                  </label>
                  <select
                    className="input w-full text-sm"
                    value={subGroupId}
                    onChange={(e) => setSubGroupId(e.target.value)}
                    disabled={!groupId}
                    required={createSubGroupOptions.length > 0}
                  >
                    <option value="">
                      {groupId
                        ? createSubGroupOptions.length > 0
                          ? "Select Sub-Group"
                          : "No Sub-Groups under this Group"
                        : "Select Main Group first"}
                    </option>
                    {createSubGroupOptions.map((sg) => (
                      <option key={sg.id} value={sg.id}>
                        {sg.name} ({sg.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
                    Account Code
                  </label>
                  <input
                    className="input w-full text-sm font-mono"
                    placeholder="Auto-generated if empty"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </div>

                <div>
                  <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
                    Currency
                  </label>
                  <select
                    className="input w-full text-sm"
                    value={currencyId}
                    onChange={(e) => setCurrencyId(e.target.value)}
                  >
                    <option value="">Default (Base Currency)</option>
                    {currencies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} - {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
                  Account Name *
                </label>
                <input
                  className="input w-full text-sm"
                  placeholder="e.g. Stanbic Bank Account"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  data-rbac-exempt="true"
                  className="btn btn-secondary text-xs px-4 py-2 cursor-pointer"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-rbac-exempt="true"
                  className="btn btn-primary text-xs px-4 py-2 flex items-center gap-1 font-bold cursor-pointer"
                >
                  <Plus size={14} /> Save Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Main Table */}
      <div className="card shadow-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs uppercase tracking-wider">
                <SortableHeader label="Code" sortKey="code" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Account Name" sortKey="name" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Group" sortKey="group_name" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Sub-Group" sortKey="sub_group_name" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Nature" sortKey="nature" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Currency" sortKey="currency_code" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                <SortableHeader label="Current Balance" sortKey="current_balance" currentKey={sortKey} direction={sortDir} onToggle={toggle} className="text-right" />
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan="8" className="text-center py-10 text-slate-400">
                    <RefreshCw className="animate-spin w-6 h-6 mx-auto mb-2" />
                    Loading accounts...
                  </td>
                </tr>
              ) : sortedItems.length > 0 ? (
                sortedItems.map((a) => {
                  const isEditing = String(editId) === String(a.id);
                  return (
                    <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      {isEditing ? (
                        <>
                          <td className="py-2 px-3">
                            <input
                              className="input w-28 text-xs font-mono"
                              value={editCode}
                              onChange={(e) => setEditCode(e.target.value)}
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              className="input w-full text-xs"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                            />
                          </td>
                          <td className="py-2 px-3">
                            <select
                              className="input w-full text-xs"
                              value={editGroupId}
                              onChange={(e) => {
                                setEditGroupId(e.target.value);
                                setEditSubGroupId("");
                              }}
                            >
                              {mainGroups.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-3">
                            <select
                              className="input w-full text-xs"
                              value={editSubGroupId}
                              onChange={(e) => setEditSubGroupId(e.target.value)}
                            >
                              <option value="">None</option>
                              {editSubGroupOptions.map((sg) => (
                                <option key={sg.id} value={sg.id}>
                                  {sg.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-3 text-xs font-semibold">
                            {a.nature}
                          </td>
                          <td className="py-2 px-3">
                            <select
                              className="input w-24 text-xs"
                              value={editCurrencyId}
                              onChange={(e) => setEditCurrencyId(e.target.value)}
                            >
                              <option value="">Base</option>
                              {currencies.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.code}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-xs">
                            {Number(a.current_balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            <div className="flex justify-end gap-1.5">
                              <button
                                data-rbac-exempt="true"
                                className="btn btn-primary text-xs px-2.5 py-1 flex items-center gap-1 cursor-pointer"
                                disabled={loading}
                                onClick={saveEdit}
                              >
                                <Save size={12} /> Save
                              </button>
                              <button
                                data-rbac-exempt="true"
                                className="btn btn-secondary text-xs px-2.5 py-1 cursor-pointer"
                                disabled={loading}
                                onClick={cancelEdit}
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-3 px-4 font-mono font-bold text-brand dark:text-brand-300 whitespace-nowrap" title={a.code}>
                            {a.code}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100" title={a.name}>
                            {a.name}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400 text-xs whitespace-nowrap" title={a.group_name || "—"}>
                            {a.group_name || "—"}
                          </td>
                          <td className="py-3 px-4 text-xs whitespace-nowrap" title={a.sub_group_name || "—"}>
                            {a.sub_group_name ? (
                              <span className="px-2 py-0.5 bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 rounded border border-teal-200 dark:border-teal-800 font-medium">
                                {a.sub_group_name}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                            <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded border border-slate-200 dark:border-slate-700">
                              {a.nature || "—"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs font-mono font-semibold whitespace-nowrap">
                            {a.currency_code || "Base"}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {Number(a.current_balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })} {a.current_balance_type || ""}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex justify-end items-center gap-1.5">
                              <button
                                type="button"
                                data-rbac-exempt="true"
                                className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors flex items-center gap-1 cursor-pointer"
                                onClick={() => startEdit(a)}
                                disabled={loading}
                              >
                                <Edit3 size={12} /> Edit
                              </button>
                              {a.is_active ? (
                                <button
                                  type="button"
                                  data-rbac-exempt="true"
                                  className="px-2.5 py-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors cursor-pointer"
                                  disabled={loading}
                                  onClick={() => {
                                    if (window.confirm("Deactivate this account?")) {
                                      handleToggleActive(a.id, 0);
                                    }
                                  }}
                                >
                                  Deactivate
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  data-rbac-exempt="true"
                                  className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors cursor-pointer"
                                  disabled={loading}
                                  onClick={() => handleToggleActive(a.id, 1)}
                                >
                                  Activate
                                </button>
                              )}
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="8" className="text-center py-12 text-slate-500">
                    <div className="flex flex-col items-center gap-3">
                      <span>No accounts found matching filters.</span>
                      <button
                        type="button"
                        data-rbac-exempt="true"
                        className="btn btn-primary text-xs px-3 py-1.5 flex items-center gap-1 cursor-pointer font-semibold"
                        onClick={() => setShowCreateModal(true)}
                      >
                        <Plus size={14} /> Create First Account
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
