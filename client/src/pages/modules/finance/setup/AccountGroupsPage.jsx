import MobileMovingCarousel from "@/components/MobileMovingCarousel";
/**
 * @fileoverview AccountGroupsPage component.
 * Hierarchical Chart of Accounts Groups & Sub-Groups Setup (Class -> Main Group -> Sub-Group).
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { api } from "api/client";
import { filterAndSort } from "@/utils/searchUtils.js";
import {
  FolderTree,
  ArrowLeft,
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  Edit3,
  Save,
  X,
  Layers,
  Trash2,
  Folder,
  FolderPlus,
  CornerDownRight,
} from "lucide-react";

const GROUP_TYPE_META = {
  CLASS: {
    label: "Class",
    badge: "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 border-slate-700",
  },
  GROUP: {
    label: "Main Group",
    badge: "bg-sky-50 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300 border-sky-200 dark:border-sky-800",
  },
  SUB_GROUP: {
    label: "Sub-Group",
    badge: "bg-teal-50 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300 border-teal-200 dark:border-teal-800",
  },
};

export default function AccountGroupsPage({
  hideBanner = false,
  triggerCreate = false,
  onResetTriggerCreate,
  onGroupCreated,
  onCountChange,
}) {
  const [items, setItems] = useState([]);
  const [allGroups, setAllGroups] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState("");
  const [natureFilter, setNatureFilter] = useState("");
  const [groupTypeFilter, setGroupTypeFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [nature, setNature] = useState("");
  const [parentId, setParentId] = useState("");

  const [editId, setEditId] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [editNature, setEditNature] = useState("");
  const [editParentId, setEditParentId] = useState("");

  async function load() {
    try {
      setLoading(true);
      const [filteredRes, allRes] = await Promise.all([
        api.get("/finance/account-groups", {
          params: {
            search: searchTerm || null,
            nature: natureFilter || null,
            groupType: groupTypeFilter || null,
            active: activeFilter || null,
            includeTotals: "1",
          },
        }),
        api.get("/finance/account-groups", {
          params: { includeTotals: "1" },
        }),
      ]);
      const loadedItems = filteredRes.data?.items || [];
      setItems(loadedItems);
      setAllGroups(allRes.data?.items || loadedItems);
      if (onCountChange) onCountChange(loadedItems.length);
    } catch (e) {
      toast.error(
        e?.response?.data?.message || "Failed to load account groups",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, natureFilter, groupTypeFilter, activeFilter]);

  useEffect(() => {
    if (triggerCreate) {
      openCreateModal();
      if (onResetTriggerCreate) onResetTriggerCreate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerCreate]);

  const openCreateModal = (presetParent = null) => {
    setCode("");
    setName("");
    if (presetParent) {
      setParentId(String(presetParent.id));
      setNature(presetParent.nature || "");
    } else {
      setParentId("");
      setNature("");
    }
    setShowCreateModal(true);
  };

  const handleNameOrNatureChange = (newName, newNature, newParentId) => {
    const n = newName !== undefined ? newName : name;
    let nat = newNature !== undefined ? newNature : nature;
    const pId = newParentId !== undefined ? newParentId : parentId;

    const parent = pId ? allGroups.find((g) => String(g.id) === String(pId)) : null;
    if (parent && parent.nature && newParentId !== undefined) {
      nat = parent.nature;
    }

    if (newName !== undefined) setName(newName);
    if (newNature !== undefined || (parent && newParentId !== undefined)) setNature(nat);
    if (newParentId !== undefined) setParentId(newParentId);

    if (nat) {
      const makeToken = (s) =>
        String(s || "")
          .replace(/[^A-Za-z0-9]/g, "")
          .toUpperCase()
          .slice(0, 8);
      const part = makeToken(n) || "GRP";
      if (parent && parent.code) {
        setCode(`${parent.code}.${part}`);
      } else {
        const base =
          nat === "ASSET"
            ? "AST"
            : nat === "LIABILITY"
              ? "LIA"
              : nat === "EQUITY"
                ? "EQU"
                : nat === "INCOME"
                  ? "INC"
                  : "EXP";
        setCode(`${base}_${part}`);
      }
    }
  };

  const derivedCreateType = useMemo(() => {
    if (!parentId) return "CLASS";
    const p = allGroups.find((g) => String(g.id) === String(parentId));
    if (!p) return "GROUP";
    const lvl = Number(p.level || 0) + 1;
    return lvl === 1 ? "GROUP" : "SUB_GROUP";
  }, [parentId, allGroups]);

  async function create(e) {
    e.preventDefault();
    try {
      if (!name.trim()) {
        toast.error("Group Name is required");
        return;
      }
      if (!nature) {
        toast.error("Nature is required");
        return;
      }

      await api.post("/finance/account-groups", {
        code: code ? code.trim().toUpperCase() : null,
        name: name.trim(),
        nature,
        parentId: parentId ? Number(parentId) : null,
        isActive: 1,
      });

      toast.success(
        derivedCreateType === "SUB_GROUP"
          ? "Sub-group created successfully"
          : "Account group created successfully",
      );
      setCode("");
      setName("");
      setNature("");
      setParentId("");
      setShowCreateModal(false);
      await load();
      if (onGroupCreated) onGroupCreated();
    } catch (e2) {
      toast.error(e2?.response?.data?.message || "Failed to create group");
    }
  }

  async function handleDeleteGroup(id, groupName) {
    if (
      !window.confirm(
        `Are you sure you want to permanently delete "${groupName}"?`,
      )
    ) {
      return;
    }
    try {
      setLoading(true);
      await api.delete(`/finance/account-groups/${id}`);
      toast.success("Account group deleted successfully");
      await load();
    } catch (e) {
      toast.error(
        e?.response?.data?.message || "Failed to delete account group",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleActive(id, isActive) {
    try {
      setLoading(true);
      await api.put(`/finance/account-groups/${id}/active`, {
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

  function startEdit(g) {
    setEditId(String(g.id));
    setEditCode(g.code || "");
    setEditName(g.name || "");
    setEditNature(g.nature || "");
    setEditParentId(g.parent_id ? String(g.parent_id) : "");
  }

  function cancelEdit() {
    setEditId("");
    setEditCode("");
    setEditName("");
    setEditNature("");
    setEditParentId("");
  }

  async function saveEdit() {
    try {
      setLoading(true);
      const payload = {
        code: editCode,
        name: editName,
        nature: editNature,
        parentId: editParentId ? Number(editParentId) : null,
      };
      await api.put(`/finance/account-groups/${editId}`, payload);
      toast.success("Group updated successfully");
      cancelEdit();
      await load();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to update group");
    } finally {
      setLoading(false);
    }
  }

  // Build hierarchical ordered list (Class -> Main Group -> Sub-Group) when not searching
  const orderedItems = useMemo(() => {
    const q = String(searchTerm || "").trim();
    if (q || groupTypeFilter) {
      return q
        ? filterAndSort(items, {
            query: q,
            getKeys: (g) => [g.code, g.name, g.parent_name],
          })
        : items.slice();
    }

    const byParent = new Map();
    const byId = new Map(items.map((g) => [g.id, g]));
    items.forEach((g) => {
      const pKey = g.parent_id && byId.has(g.parent_id) ? g.parent_id : 0;
      if (!byParent.has(pKey)) byParent.set(pKey, []);
      byParent.get(pKey).push(g);
    });

    const result = [];
    const visited = new Set();
    const visit = (parentKey, depth) => {
      const children = byParent.get(parentKey) || [];
      children.forEach((child) => {
        if (visited.has(child.id)) return;
        visited.add(child.id);
        result.push({ ...child, _depth: depth });
        visit(child.id, depth + 1);
      });
    };
    visit(0, 0);
    // Append any orphans just in case
    items.forEach((g) => {
      if (!visited.has(g.id)) result.push({ ...g, _depth: Number(g.level || 0) });
    });
    return result;
  }, [items, searchTerm, groupTypeFilter]);

  const parentOptions = useMemo(() => {
    const byId = new Map(allGroups.map((g) => [g.id, g]));
    return allGroups
      .filter((g) => !nature || g.nature === nature)
      .map((g) => {
        const parent = g.parent_id ? byId.get(g.parent_id) : null;
        const prefix = parent ? `${parent.name} → ` : "";
        return {
          ...g,
          displayLabel: `${prefix}${g.name} (${g.code}) [${GROUP_TYPE_META[g.group_type]?.label || "Group"}]`,
        };
      });
  }, [allGroups, nature]);

  const stats = useMemo(() => {
    const total = allGroups.length;
    const mainGroups = allGroups.filter((x) => x.group_type === "GROUP").length;
    const subGroups = allGroups.filter((x) => x.group_type === "SUB_GROUP").length;
    const active = allGroups.filter((x) => Number(x.is_active) === 1).length;
    return { total, mainGroups, subGroups, active };
  }, [allGroups]);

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
                <FolderTree size={24} className="text-brand-900 dark:text-brand-400" /> Account Groups &amp; Sub-Groups
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Maintain 3-tier Chart of Accounts hierarchy: Class → Main Group → Sub-Group
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-rbac-exempt="true"
              className="btn btn-primary inline-flex items-center gap-1.5"
              onClick={() => openCreateModal()}
            >
              <Plus size={16} /> Create Group / Sub-Group
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">
        {[
          {
            label: "Total Hierarchy Nodes",
            val: stats.total,
            icon: <FolderTree size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700 text-white",
          },
          {
            label: "Main Groups",
            val: stats.mainGroups,
            icon: <Folder size={20} className="stroke-[2.5]" />,
            color: "bg-sky-600 dark:bg-sky-500 text-white",
          },
          {
            label: "Sub-Groups",
            val: stats.subGroups,
            icon: <Layers size={20} className="stroke-[2.5]" />,
            color: "bg-teal-600 text-white",
          },
          {
            label: "Active Groups",
            val: stats.active,
            icon: <CheckCircle2 size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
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

      {/* Filter & Search Bar */}
      <div className="card p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                className="input w-full pl-9 text-sm"
                placeholder="Search code, group or parent..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <select
              className="input w-full text-sm"
              value={natureFilter}
              onChange={(e) => setNatureFilter(e.target.value)}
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
              value={groupTypeFilter}
              onChange={(e) => setGroupTypeFilter(e.target.value)}
            >
              <option value="">All Hierarchy Levels</option>
              <option value="CLASS">Classes (Level 0)</option>
              <option value="GROUP">Main Groups (Level 1)</option>
              <option value="SUB_GROUP">Sub-Groups (Level 2+)</option>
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
            data-group-create-filter-btn="true"
            className="btn btn-primary text-xs px-3.5 py-2 flex items-center justify-center gap-1.5 font-bold cursor-pointer shrink-0"
            onClick={() => openCreateModal()}
          >
            <Plus size={15} /> Create Group / Sub-Group
          </button>
        </div>
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-xl w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FolderPlus className="w-5 h-5 text-brand" />
                Create {GROUP_TYPE_META[derivedCreateType]?.label || "Account Group"}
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
                    Account Nature *
                  </label>
                  <select
                    className="input w-full text-sm"
                    value={nature}
                    onChange={(e) =>
                      handleNameOrNatureChange(undefined, e.target.value, "")
                    }
                    required
                  >
                    <option value="">Select Nature</option>
                    <option value="ASSET">ASSET</option>
                    <option value="LIABILITY">LIABILITY</option>
                    <option value="EQUITY">EQUITY</option>
                    <option value="INCOME">INCOME</option>
                    <option value="EXPENSE">EXPENSE</option>
                  </select>
                </div>

                <div>
                  <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
                    Detected Level
                  </label>
                  <div className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-bold border ${
                        GROUP_TYPE_META[derivedCreateType]?.badge || ""
                      }`}
                    >
                      {GROUP_TYPE_META[derivedCreateType]?.label}
                    </span>
                    <span className="text-xs text-slate-500">
                      {derivedCreateType === "SUB_GROUP"
                        ? "Under selected Main Group"
                        : derivedCreateType === "GROUP"
                          ? "Under selected Class"
                          : "Root Class"}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
                  Parent Group (Select a Main Group to create a Sub-Group)
                </label>
                <select
                  className="input w-full text-sm"
                  value={parentId}
                  onChange={(e) =>
                    handleNameOrNatureChange(undefined, undefined, e.target.value)
                  }
                >
                  <option value="">None (Root Class)</option>
                  {parentOptions.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.displayLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
                    {derivedCreateType === "SUB_GROUP" ? "Sub-Group Name *" : "Group Name *"}
                  </label>
                  <input
                    className="input w-full text-sm"
                    placeholder={
                      derivedCreateType === "SUB_GROUP"
                        ? "e.g. Petty Cash & Imprest"
                        : "e.g. Current Assets"
                    }
                    value={name}
                    onChange={(e) =>
                      handleNameOrNatureChange(e.target.value, undefined, undefined)
                    }
                    required
                  />
                </div>

                <div>
                  <label className="label font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1 block">
                    Code
                  </label>
                  <input
                    className="input w-full text-sm font-mono uppercase"
                    placeholder="Auto-generated if empty"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                  />
                </div>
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
                  <Plus size={14} /> Save {GROUP_TYPE_META[derivedCreateType]?.label}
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
                <th className="py-3 px-4 text-left w-36">Code</th>
                <th className="py-3 px-4 text-left">Group / Sub-Group Name</th>
                <th className="py-3 px-4 text-left w-28">Level</th>
                <th className="py-3 px-4 text-left w-28">Nature</th>
                <th className="py-3 px-4 text-left w-48">Parent Group</th>
                <th className="py-3 px-4 text-right w-24">Sub-Groups</th>
                <th className="py-3 px-4 text-right w-24">Accounts</th>
                <th className="py-3 px-4 text-right w-60">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan="8" className="text-center py-10 text-slate-400">
                    <RefreshCw className="animate-spin w-6 h-6 mx-auto mb-2" />
                    Loading account groups...
                  </td>
                </tr>
              ) : orderedItems.length > 0 ? (
                orderedItems.map((g) => {
                  const depth = Number(g._depth ?? g.level ?? 0);
                  const typeMeta = GROUP_TYPE_META[g.group_type] || GROUP_TYPE_META.GROUP;
                  const isClass = g.group_type === "CLASS";
                  const isSubGroup = g.group_type === "SUB_GROUP";
                  return (
                    <tr
                      key={g.id}
                      className={`transition-colors ${
                        isClass
                          ? "bg-slate-50/80 dark:bg-slate-800/40 font-semibold"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }`}
                    >
                      {String(editId) === String(g.id) ? (
                        <>
                          <td className="py-2 px-3">
                            <input
                              className="input w-full text-xs font-mono"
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
                          <td className="py-2 px-3 text-xs">
                            <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${typeMeta.badge}`}>
                              {typeMeta.label}
                            </span>
                          </td>
                          <td className="py-2 px-3">
                            <select
                              className="input w-full text-xs"
                              value={editNature}
                              onChange={(e) => setEditNature(e.target.value)}
                            >
                              <option value="ASSET">ASSET</option>
                              <option value="LIABILITY">LIABILITY</option>
                              <option value="EQUITY">EQUITY</option>
                              <option value="INCOME">INCOME</option>
                              <option value="EXPENSE">EXPENSE</option>
                            </select>
                          </td>
                          <td className="py-2 px-3">
                            <select
                              className="input w-full text-xs"
                              value={editParentId}
                              onChange={(e) => setEditParentId(e.target.value)}
                            >
                              <option value="">None (Root Class)</option>
                              {allGroups
                                .filter((pg) => String(pg.id) !== String(g.id))
                                .map((pg) => (
                                  <option key={`p-${pg.id}`} value={pg.id}>
                                    {pg.name} ({pg.code})
                                  </option>
                                ))}
                            </select>
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-xs">
                            {Number(g.sub_group_count || 0)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-xs">
                            {Number(g.account_count || 0)}
                          </td>
                          <td className="py-2 px-3 text-right">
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
                          <td className="py-3 px-4 font-mono font-bold text-brand dark:text-brand-300 whitespace-nowrap">
                            {g.code}
                          </td>
                          <td className="py-3 px-4 text-slate-900 dark:text-slate-100">
                            <div
                              className="flex items-center gap-1.5"
                              style={{ paddingLeft: `${Math.min(depth, 3) * 20}px` }}
                            >
                              {depth > 0 && (
                                <CornerDownRight
                                  size={14}
                                  className={
                                    isSubGroup
                                      ? "text-teal-500 shrink-0"
                                      : "text-sky-500 shrink-0"
                                  }
                                />
                              )}
                              <span
                                className={
                                  isClass
                                    ? "font-bold text-slate-900 dark:text-white"
                                    : isSubGroup
                                      ? "font-medium text-slate-700 dark:text-slate-200"
                                      : "font-semibold text-slate-800 dark:text-slate-100"
                                }
                              >
                                {g.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold border ${typeMeta.badge}`}
                            >
                              {typeMeta.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                            <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded border border-slate-200 dark:border-slate-700">
                              {g.nature}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400 text-xs">
                            {g.parent_name ? (
                              <span>
                                {g.parent_name}{" "}
                                <span className="font-mono text-[10px] text-slate-400">
                                  ({g.parent_code})
                                </span>
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 dark:text-slate-400">
                            {Number(g.sub_group_count || 0)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                            {Number(g.account_count || 0)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex justify-end items-center gap-1.5">
                              {!isSubGroup && (
                                <button
                                  type="button"
                                  data-rbac-exempt="true"
                                  className="px-2 py-1 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors flex items-center gap-1 cursor-pointer"
                                  title={`Add ${isClass ? "Main Group" : "Sub-Group"} under ${g.name}`}
                                  onClick={() => openCreateModal(g)}
                                  disabled={loading}
                                >
                                  <FolderPlus size={12} />{" "}
                                  {isClass ? "+ Group" : "+ Sub-Group"}
                                </button>
                              )}
                              <button
                                type="button"
                                data-rbac-exempt="true"
                                className="px-2 py-1 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors flex items-center gap-1 cursor-pointer"
                                onClick={() => startEdit(g)}
                                disabled={loading}
                              >
                                <Edit3 size={12} /> Edit
                              </button>
                              {Number(g.account_count || 0) === 0 &&
                                Number(g.sub_group_count || 0) === 0 &&
                                !isClass && (
                                  <button
                                    type="button"
                                    data-rbac-exempt="true"
                                    className="px-2 py-1 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors cursor-pointer"
                                    onClick={() => handleDeleteGroup(g.id, g.name)}
                                    disabled={loading}
                                    title="Delete empty group"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                )}
                              {g.is_active ? (
                                <button
                                  type="button"
                                  data-rbac-exempt="true"
                                  className="px-2 py-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors disabled:opacity-40 cursor-pointer"
                                  disabled={
                                    loading ||
                                    Number(g.active_account_count || 0) > 0
                                  }
                                  onClick={() => {
                                    if (window.confirm("Deactivate this account group?")) {
                                      handleToggleActive(g.id, 0);
                                    }
                                  }}
                                >
                                  Deactivate
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  data-rbac-exempt="true"
                                  className="px-2 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors cursor-pointer"
                                  disabled={loading}
                                  onClick={() => handleToggleActive(g.id, 1)}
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
                      <span>No account groups found.</span>
                      <button
                        type="button"
                        data-rbac-exempt="true"
                        className="btn btn-primary text-xs px-3 py-1.5 flex items-center gap-1 cursor-pointer font-semibold"
                        onClick={() => openCreateModal()}
                      >
                        <Plus size={14} /> Create First Group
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
