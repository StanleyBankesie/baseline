import React, { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Search,
  Plus,
  Edit,
  Trash2,
  FolderTree,
  Package,
  Ruler,
  Layers,
  X,
} from "lucide-react";
import { api } from "api/client";
import { toast } from "react-toastify";
import Modal from "@/components/common/Modal.jsx";
import { useUoms } from "@/hooks/useUoms";
import { useItemCategories } from "@/hooks/useItemCategories";
import { useItemTypes } from "@/hooks/useItemTypes";
import { filterAndSort } from "@/utils/searchUtils.js";

const ItemGroupForm = () => {
  const [searchParams] = useSearchParams();
  const queryTab = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState(
    ["groups", "categories", "types", "uom"].includes(queryTab) ? queryTab : "groups"
  );

  useEffect(() => {
    if (queryTab && ["groups", "categories", "types", "uom"].includes(queryTab)) {
      setActiveTab(queryTab);
    }
  }, [queryTab]);
  const [itemGroups, setItemGroups] = useState([]);

  // Use hooks for UOMs and Categories
  const { uoms: uomList, refresh: fetchUoms } = useUoms();
  const { categories: itemCategories, refresh: fetchCategories } =
    useItemCategories();
  const { itemTypes, refresh: fetchItemTypes } = useItemTypes();

  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState("create");
  const [modalType, setModalType] = useState("group");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    code: "",
    name: "",
    type: "COUNT",
    parent: "",
    active: "Y",
    item_type_id: "",
    item_group_id: "",
  });

  const uomTypes = [
    { value: "COUNT", label: "Count" },
    { value: "WEIGHT", label: "Weight" },
    { value: "VOLUME", label: "Volume" },
    { value: "LENGTH", label: "Length" },
  ];

  const categoryList = (
    Array.isArray(itemCategories) ? itemCategories : []
  ).map((c) => ({
    ...c,
    category_id: c.category_id ?? c.id,
    item_group_id: c.item_group_id,
    item_group_code: c.item_group_code,
    item_group_name: c.item_group_name,
    item_type_id: c.item_type_id,
    item_type_code: c.item_type_code,
    item_type_name: c.item_type_name,
    is_active:
      c.is_active === 1 || c.is_active === true || c.is_active === "Y"
        ? "Y"
        : "N",
  }));

  const itemTypeList = (Array.isArray(itemTypes) ? itemTypes : []).map((t) => ({
    ...t,
    type_id: t.type_id ?? t.id,
    is_active:
      t.is_active === 1 || t.is_active === true || t.is_active === "Y"
        ? "Y"
        : "N",
  }));

  useEffect(() => {
    fetchGroups();
  }, []);

  async function requestWithFallback(method, paths, data = undefined) {
    let lastErr = null;
    for (const path of paths) {
      try {
        if (method === "get") return await api.get(path);
        if (method === "post") return await api.post(path, data);
        if (method === "put") return await api.put(path, data);
        if (method === "delete") return await api.delete(path);
      } catch (e) {
        lastErr = e;
        const status = e?.response?.status;
        if (status !== 404) throw e;
      }
    }
    if (lastErr) throw lastErr;
    return null;
  }

  const fetchGroups = async () => {
    try {
      setLoading(true);
      const res = await requestWithFallback("get", [
        "/inventory/item-groups",
        "/inventory/item-group",
        "/inventory/groups",
      ]);
      const groups = Array.isArray(res.data?.items) ? res.data.items : [];
      // Map API data to UI format
      const mappedGroups = groups.map((g) => ({
        group_id: g.id,
        group_code: g.group_code,
        group_name: g.group_name,
        item_type_id: g.item_type_id,
        item_type_code: g.item_type_code,
        item_type_name: g.item_type_name,
        is_active: g.is_active ? "Y" : "N",
      }));
      setItemGroups(mappedGroups);
    } catch (err) {
      console.error("Failed to fetch item groups", err);
    } finally {
      setLoading(false);
    }
  };

  const generateCode = (prefix, list) => {
    const maxNum = list.reduce((max, item) => {
      const code =
        item.group_code ||
        item.category_code ||
        item.uom_code ||
        item.type_code;
      const num = parseInt(code.replace(/\D/g, "")) || 0;
      return Math.max(max, num);
    }, 0);
    return `${prefix}${(maxNum + 1).toString().padStart(3, "0")}`;
  };

  const handleOpenModal = (type, mode, item = null) => {
    setModalType(type);
    setModalMode(mode);

    if (mode === "create") {
      const prefix =
        type === "group"
          ? "GRP"
          : type === "category"
            ? "CAT"
            : type === "type"
              ? "TYP"
              : "";
      const list =
        type === "group"
          ? itemGroups
          : type === "category"
            ? categoryList
            : type === "type"
              ? itemTypeList
              : uomList;
      setFormData({
        code: prefix ? generateCode(prefix, list) : "",
        name: "",
        type: "COUNT",
        parent: "",
        active: "Y",
        item_type_id: "",
        item_group_id: "",
      });
    } else if (mode === "edit" && item) {
      setFormData({
        code:
          item.group_code ||
          item.category_code ||
          item.uom_code ||
          item.type_code,
        name:
          item.group_name ||
          item.category_name ||
          item.uom_name ||
          item.type_name,
        type: item.uom_type || "COUNT",
        parent: item.parent_category_id || "",
        active: item.is_active === 1 || item.is_active === "Y" ? "Y" : "N",
        item_type_id: item.item_type_id ? String(item.item_type_id) : "",
        item_group_id: item.item_group_id ? String(item.item_group_id) : "",
      });
      setSelectedItem(item);
    }
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!formData.name?.trim() || !formData.code?.trim()) {
      toast.error("Please fill in all required fields (Code and Name)");
      return;
    }

    try {
      if (modalType === "group") {
        const isDuplicate = itemGroups.some((g) => {
          if (modalMode === "edit" && (g.group_id === selectedItem?.group_id || g.id === selectedItem?.id)) return false;
          return (
            g.group_code?.toString().toUpperCase() === formData.code.trim().toUpperCase() ||
            g.group_name?.toString().toUpperCase() === formData.name.trim().toUpperCase()
          );
        });

        if (isDuplicate) {
          toast.error("An item group with this code or name already exists.");
          setLoading(false);
          return;
        }

        if (!formData.item_type_id) {
          toast.error("Please select an Item Type that this item group falls under.");
          return;
        }

        const payload = {
          group_code: formData.code.trim(),
          group_name: formData.name.trim(),
          item_type_id: Number(formData.item_type_id),
          is_active: formData.active === "Y" ? 1 : 0,
        };

        if (modalMode === "create") {
          await requestWithFallback("post", [
            "/inventory/item-groups",
            "/inventory/item-group",
            "/inventory/groups",
          ], payload);
          toast.success("Item group created successfully");
        } else {
          const groupId = selectedItem?.group_id || selectedItem?.id;
          await requestWithFallback("put", [
            `/inventory/item-groups/${groupId}`,
            `/inventory/item-group/${groupId}`,
            `/inventory/groups/${groupId}`,
          ], payload);
          toast.success("Item group updated successfully");
        }
        await fetchGroups();
      } else if (modalType === "category") {
        const isDuplicate = categoryList.some((c) => {
          const catId = c.id || c.category_id;
          const selectedCatId = selectedItem?.id || selectedItem?.category_id;
          if (modalMode === "edit" && catId === selectedCatId) return false;
          return (
            c.category_code?.toString().toUpperCase() === formData.code.trim().toUpperCase() ||
            c.category_name?.toString().toUpperCase() === formData.name.trim().toUpperCase()
          );
        });

        if (isDuplicate) {
          toast.error("A category with this code or name already exists.");
          setLoading(false);
          return;
        }

        if (!formData.item_group_id) {
          toast.error("Please select an Item Group that this item category falls under.");
          return;
        }

        const payload = {
          category_code: formData.code.trim(),
          category_name: formData.name.trim(),
          item_group_id: Number(formData.item_group_id),
          parent_category_id: formData.parent || null,
          is_active: formData.active === "Y" ? 1 : 0,
        };

        if (modalMode === "create") {
          await requestWithFallback("post", [
            "/inventory/item-categories",
            "/inventory/item-category",
            "/inventory/categories",
          ], payload);
          toast.success("Category created successfully");
        } else {
          const categoryId = selectedItem?.id || selectedItem?.category_id;
          await requestWithFallback("put", [
            `/inventory/item-categories/${categoryId}`,
            `/inventory/item-category/${categoryId}`,
            `/inventory/categories/${categoryId}`,
          ], payload);
          toast.success("Category updated successfully");
        }
        await fetchCategories();
      } else if (modalType === "uom") {
        const isDuplicate = uomList.some((u) => {
          if (modalMode === "edit" && u.id === selectedItem?.id) return false;
          return (
            u.uom_code?.toString().toUpperCase() === formData.code.trim().toUpperCase() ||
            u.uom_name?.toString().toUpperCase() === formData.name.trim().toUpperCase()
          );
        });

        if (isDuplicate) {
          toast.error("A unit of measure with this code or name already exists.");
          setLoading(false);
          return;
        }

        const payload = {
          uom_code: formData.code.trim(),
          uom_name: formData.name.trim(),
          uom_type: formData.type,
          is_active: formData.active === "Y" ? 1 : 0,
        };

        if (modalMode === "create") {
          await api.post("/inventory/uoms", payload);
          toast.success("Unit of measure created successfully");
        } else {
          await api.put(`/inventory/uoms/${selectedItem.id}`, payload);
          toast.success("Unit of measure updated successfully");
        }
        await fetchUoms();
      } else if (modalType === "type") {
        const isDuplicate = itemTypeList.some((t) => {
          const typeId = t.id || t.type_id;
          const selectedTypeId = selectedItem?.id || selectedItem?.type_id;
          if (modalMode === "edit" && typeId === selectedTypeId) return false;
          return (
            t.type_code?.toString().toUpperCase() === formData.code.trim().toUpperCase() ||
            t.type_name?.toString().toUpperCase() === formData.name.trim().toUpperCase()
          );
        });

        if (isDuplicate) {
          toast.error("An item type with this code or name already exists.");
          setLoading(false);
          return;
        }

        const payload = {
          type_code: formData.code.trim(),
          type_name: formData.name.trim(),
          is_active: formData.active === "Y" ? 1 : 0,
        };

        if (modalMode === "create") {
          await api.post("/inventory/item-types", payload);
          toast.success("Item type created successfully");
        } else {
          await api.put(
            `/inventory/item-types/${selectedItem.type_id || selectedItem.id}`,
            payload,
          );
          toast.success("Item type updated successfully");
        }
        await fetchItemTypes();
      }
      setShowModal(false);
      setSelectedItem(null);
    } catch (err) {
      toast.error(
        "Failed to save item: " + (err.response?.data?.message || err.message),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (type, id) => {
    if (!window.confirm("Are you sure you want to delete this item?")) return;

    if (type === "group") {
      alert("Delete is not currently supported for Item Groups.");
    } else if (type === "category") {
      try {
        await api.delete(`/inventory/item-categories/${id}`);
        await fetchCategories();
      } catch (err) {
        alert(
          "Failed to delete category: " +
            (err.response?.data?.message || err.message),
        );
      }
    } else if (type === "uom") {
      try {
        await api.delete(`/inventory/uoms/${id}`);
        await fetchUoms();
      } catch (err) {
        alert(
          "Failed to delete UOM: " +
            (err.response?.data?.message || err.message),
        );
      }
    } else if (type === "type") {
      try {
        await api.delete(`/inventory/item-types/${id}`);
        await fetchItemTypes();
      } catch (err) {
        alert(
          "Failed to delete item type: " +
            (err.response?.data?.message || err.message),
        );
      }
    }
  };

  const getCategoryParentName = (parentId) => {
    if (!parentId) return "Root";
    const parent = categoryList.find((c) => c.category_id === parentId);
    return parent ? parent.category_name : "Root";
  };

  const getUomTypeName = (type) => {
    return uomTypes.find((t) => t.value === type)?.label || type;
  };

  const filterData = (data, term, getKeys) => {
    const q = String(term || "").trim();
    if (!q) return data.slice();
    return filterAndSort(data, { query: q, getKeys });
  };

  const filteredGroups = filterData(itemGroups, searchTerm, (it) => [
    it.group_code,
    it.group_name,
  ]);
  const filteredCategories = filterData(itemCategories, searchTerm, (it) => [
    it.category_code,
    it.category_name,
  ]);
  const filteredUoms = filterData(uomList, searchTerm, (it) => [
    it.uom_code,
    it.uom_name,
  ]);
  const filteredTypes = filterData(itemTypes, searchTerm, (it) => [
    it.type_code,
    it.type_name,
  ]);

  return (
    <div className="space-y-6 no-overview" data-no-overview="true">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="btn btn-secondary inline-flex items-center gap-1.5"
            data-rbac-exempt="true"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
              <Layers className="w-6 h-6 text-brand-900 dark:text-brand-400" />
              <span>Item Classification Management</span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Manage item groups, categories, item types, and units of measure
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              handleOpenModal(
                activeTab === "groups"
                  ? "group"
                  : activeTab === "categories"
                    ? "category"
                    : activeTab === "types"
                      ? "type"
                      : "uom",
                "create",
              )
            }
            className="btn-success inline-flex items-center gap-2 px-4 py-2 text-sm font-medium"
            data-rbac-exempt="true"
          >
            <Plus className="w-4 h-4" />
            Add New
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Item Groups
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                {itemGroups.length}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Categories
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                {categoryList.length}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <FolderTree className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Item Types
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                {itemTypeList.length}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Units of Measure
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                {uomList.length}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Ruler className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 overflow-x-auto">
          <nav className="flex -mb-px px-2">
            <button
              type="button"
              onClick={() => setActiveTab("groups")}
              className={`py-3.5 px-5 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${
                activeTab === "groups"
                  ? "border-brand-700 dark:border-brand-400 text-brand-900 dark:text-brand-300"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4" />
                Item Groups
              </div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("categories")}
              className={`py-3.5 px-5 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${
                activeTab === "categories"
                  ? "border-brand-700 dark:border-brand-400 text-brand-900 dark:text-brand-300"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <div className="flex items-center gap-2">
                <FolderTree className="w-4 h-4" />
                Categories
              </div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("types")}
              className={`py-3.5 px-5 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${
                activeTab === "types"
                  ? "border-brand-700 dark:border-brand-400 text-brand-900 dark:text-brand-300"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4" />
                Item Types
              </div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("uom")}
              className={`py-3.5 px-5 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${
                activeTab === "uom"
                  ? "border-brand-700 dark:border-brand-400 text-brand-900 dark:text-brand-300"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <div className="flex items-center gap-2">
                <Ruler className="w-4 h-4" />
                Units of Measure
              </div>
            </button>
          </nav>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="flex-1 w-full md:max-w-md">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search..."
                  className="input w-full pl-9"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            {activeTab === "groups" && (
              <table className="table w-full">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Group Name</th>
                    <th>Item Type</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr>
                      <td
                        colSpan="5"
                        className="text-center py-6 text-slate-500 dark:text-slate-400"
                      >
                        Loading...
                      </td>
                    </tr>
                  )}
                  {!loading &&
                    filteredGroups.map((group) => (
                      <tr key={group.group_id}>
                        <td className="font-medium text-slate-900 dark:text-slate-100">
                          {group.group_code}
                        </td>
                        <td className="text-slate-800 dark:text-slate-200">
                          {group.group_name}
                        </td>
                        <td>
                          <span className="badge badge-info">
                            {group.item_type_name || group.item_type_code || "-"}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              group.is_active === "Y"
                                ? "badge-success"
                                : "badge-error"
                            }`}
                          >
                            {group.is_active === "Y" ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenModal("group", "edit", group)
                              }
                              className="p-1.5 rounded-lg text-brand-700 dark:text-brand-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="Edit"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}

            {activeTab === "categories" && (
              <table className="table w-full">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Category Name</th>
                    <th>Item Group</th>
                    <th>Parent</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCategories.map((category) => (
                    <tr key={category.id}>
                      <td className="font-medium text-slate-900 dark:text-slate-100">
                        {category.category_code}
                      </td>
                      <td className="text-slate-800 dark:text-slate-200">
                        {category.category_name}
                      </td>
                      <td>
                        <span className="badge badge-info">
                          {category.item_group_name ||
                            category.item_group_code ||
                            "-"}
                        </span>
                      </td>
                      <td className="text-slate-600 dark:text-slate-400">
                        {getCategoryParentName(category.parent_category_id)}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            category.is_active === "Y" ||
                            category.is_active === 1 ||
                            category.is_active === true
                              ? "badge-success"
                              : "badge-error"
                          }`}
                        >
                          {category.is_active === "Y" ||
                          category.is_active === 1 ||
                          category.is_active === true
                            ? "Active"
                            : "Inactive"}
                        </span>
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenModal("category", "edit", category)
                            }
                            className="p-1.5 rounded-lg text-brand-700 dark:text-brand-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Edit"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "types" && (
              <table className="table w-full">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Type Name</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTypes.map((t) => (
                    <tr key={t.id}>
                      <td className="font-medium text-slate-900 dark:text-slate-100">
                        {t.type_code}
                      </td>
                      <td className="text-slate-800 dark:text-slate-200">
                        {t.type_name}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            t.is_active === "Y" ||
                            t.is_active === 1 ||
                            t.is_active === true
                              ? "badge-success"
                              : "badge-error"
                          }`}
                        >
                          {t.is_active === "Y" ||
                          t.is_active === 1 ||
                          t.is_active === true
                            ? "Active"
                            : "Inactive"}
                        </span>
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenModal("type", "edit", t)}
                            className="p-1.5 rounded-lg text-brand-700 dark:text-brand-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Edit"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete("type", t.id)}
                            className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "uom" && (
              <table className="table w-full">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>UOM Name</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUoms.map((uom) => (
                    <tr key={uom.id}>
                      <td className="font-medium text-slate-900 dark:text-slate-100">
                        {uom.uom_code}
                      </td>
                      <td className="text-slate-800 dark:text-slate-200">
                        {uom.uom_name}
                      </td>
                      <td className="text-slate-600 dark:text-slate-400">
                        {getUomTypeName(uom.uom_type)}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            uom.is_active === "Y" ||
                            uom.is_active === 1 ||
                            uom.is_active === true
                              ? "badge-success"
                              : "badge-error"
                          }`}
                        >
                          {uom.is_active === "Y" ||
                          uom.is_active === 1 ||
                          uom.is_active === true
                            ? "Active"
                            : "Inactive"}
                        </span>
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenModal("uom", "edit", uom)}
                            className="p-1.5 rounded-lg text-brand-700 dark:text-brand-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Edit"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete("uom", uom.id)}
                            className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={`${modalMode === "create" ? "Add" : "Edit"} ${
          modalType === "group"
            ? "Group"
            : modalType === "category"
              ? "Category"
              : modalType === "type"
                ? "Item Type"
                : "UOM"
        }`}
        subtitle="Configure item classification attributes"
        icon={
          modalType === "group"
            ? FolderTree
            : modalType === "category"
              ? Package
              : modalType === "type"
                ? Layers
                : Ruler
        }
        maxWidth="max-w-lg"
        footer={
          <div className="flex justify-end gap-3 w-full">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="btn btn-secondary px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading}
              className={
                modalMode === "create"
                  ? "btn-success px-5 py-2 font-medium"
                  : "btn btn-primary px-5 py-2 text-sm font-medium"
              }
              data-rbac-exempt="true"
            >
              {loading ? "Saving..." : modalMode === "create" ? "Add" : "Save Changes"}
            </button>
          </div>
        }
      >
        <div className="space-y-4 text-sm">
          <div>
            <label className="label">Code *</label>
            <input
              type="text"
              value={formData.code}
              onChange={(e) =>
                setFormData({ ...formData, code: e.target.value })
              }
              className="input w-full"
              readOnly={
                modalType !== "uom" &&
                modalType !== "type" &&
                modalMode === "create"
              }
              placeholder={
                modalType === "type" ? "e.g. RAW_MATERIAL, PROD_01" : ""
              }
            />
          </div>

          <div>
            <label className="label">Name *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className="input w-full"
              placeholder="Enter name"
            />
          </div>

          {modalType === "group" && (
            <div>
              <label className="label">Item Type *</label>
              <select
                value={formData.item_type_id}
                onChange={(e) =>
                  setFormData({ ...formData, item_type_id: e.target.value })
                }
                className="input w-full"
                required
              >
                <option value="">-- Select Item Type --</option>
                {itemTypeList.map((t) => (
                  <option key={t.type_id || t.id} value={t.type_id || t.id}>
                    {t.type_name || t.type_code}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Item groups must fall under an item type.
              </p>
            </div>
          )}

          {modalType === "category" && (
            <div>
              <label className="label">Item Group *</label>
              <select
                value={formData.item_group_id}
                onChange={(e) =>
                  setFormData({ ...formData, item_group_id: e.target.value })
                }
                className="input w-full"
                required
              >
                <option value="">-- Select Item Group --</option>
                {itemGroups.map((g) => (
                  <option key={g.group_id || g.id} value={g.group_id || g.id}>
                    {g.group_name}{" "}
                    {g.item_type_name ? `(${g.item_type_name})` : ""}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Item categories must fall under an item group.
              </p>
            </div>
          )}

          {modalType === "category" && (
            <div>
              <label className="label">Parent Category</label>
              <select
                value={formData.parent}
                onChange={(e) =>
                  setFormData({ ...formData, parent: e.target.value })
                }
                className="input w-full"
              >
                <option value="">Root (No Parent)</option>
                {categoryList
                  .filter((c) => c.category_id !== selectedItem?.category_id)
                  .map((c) => (
                    <option key={c.category_id} value={c.category_id}>
                      {c.category_name}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {modalType === "uom" && (
            <div>
              <label className="label">Type</label>
              <select
                value={formData.type}
                onChange={(e) =>
                  setFormData({ ...formData, type: e.target.value })
                }
                className="input w-full"
              >
                {uomTypes.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="label">Status</label>
            <select
              value={formData.active}
              onChange={(e) =>
                setFormData({ ...formData, active: e.target.value })
              }
              className="input w-full"
            >
              <option value="Y">Active</option>
              <option value="N">Inactive</option>
            </select>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default ItemGroupForm;