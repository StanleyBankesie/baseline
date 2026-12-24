/**
 * @fileoverview CampaignForm component.
 * Provides functionality for CampaignForm.
 */

import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Tag } from "lucide-react";
import { api } from "../../../../api/client";
import { toast } from "react-toastify";
import "./DiscountSchemeList.css";
import { usePermission } from "@/auth/PermissionContext.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

const initialFormState = {
  scheme_code: "",
  scheme_name: "",
  discount_type: "",
  discount_value: "",
  effective_from: "",
  effective_to: "",
  min_quantity: "",
  max_quantity: "",
  description: "",
  status: "ACTIVE",
  itemIds: [],
};

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function CampaignForm() {
  const { hasExceptional } = usePermission();
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState(initialFormState);
  const [items, setItems] = useState([]);
  const [itemGroups, setItemGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [itemSearch, setItemSearch] = useState("");
  const [selectAll, setSelectAll] = useState(false);

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    try {
      setLoading(true);
      const [itemsRes, groupsRes] = await Promise.all([
        api.get("/inventory/items"),
        api.get("/inventory/item-groups"),
      ]);
      setItems(itemsRes.data.items || []);
      setItemGroups(groupsRes.data?.items || []);

      if (isEdit) {
        const res = await api.get(`/sales/discount-schemes/${id}`);
        const data = res.data;
        setFormData({
          scheme_code: data.scheme_code,
          scheme_name: data.scheme_name,
          discount_type: data.discount_type,
          discount_value: data.discount_value,
          effective_from: data.effective_from
            ? data.effective_from.split("T")[0]
            : "",
          effective_to: data.effective_to
            ? data.effective_to.split("T")[0]
            : "",
          min_quantity: data.min_quantity || "",
          max_quantity: data.max_quantity || "",
          description: data.description || "",
          status: data.is_active ? "ACTIVE" : "INACTIVE",
          itemIds: data.items ? data.items.map((i) => i.id) : [],
        });
      } else {
        const autoCode = "DSC-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).substring(2, 5).toUpperCase();
        setFormData((p) => ({ ...p, scheme_code: autoCode }));
      }
    } catch (err) {
      toast.error("Failed to load data");
      if (isEdit) navigate("/sales/discount-schemes/discount");
    } finally {
      setLoading(false);
    }
  }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((p) => ({ ...p, [name]: value }));
  };

  const toggleItem = (itemId) => {
    setFormData((p) => {
      const current = p.itemIds || [];
      if (current.includes(itemId)) {
        return { ...p, itemIds: current.filter((id) => id !== itemId) };
      } else {
        return { ...p, itemIds: [...current, itemId] };
      }
    });
  };

  const filteredItems = useMemo(() => {
    const groupId = Number(selectedGroupId);
    const groupFiltered = groupId
      ? items.filter((p) => Number(p.item_group_id) === groupId)
      : [];
    if (!itemSearch) return groupFiltered;
    const lower = itemSearch.toLowerCase();
    return groupFiltered.filter(
      (i) =>
        i.item_code.toLowerCase().includes(lower) ||
        i.item_name.toLowerCase().includes(lower),
    );
  }, [items, itemSearch, selectedGroupId]);

  useEffect(() => {
    if (selectAll && filteredItems.length) {
      setFormData((p) => ({
        ...p,
        itemIds: Array.from(new Set([...p.itemIds, ...filteredItems.map((i) => i.id)])),
      }));
    } else if (!selectAll) {
      setFormData((p) => ({
        ...p,
        itemIds: p.itemIds.filter((id) => !filteredItems.some((i) => i.id === id)),
      }));
    }
  }, [selectAll, filteredItems]);

  useEffect(() => {
    setSelectAll(false);
  }, [selectedGroupId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = {
        ...formData,
        is_active: formData.status === "ACTIVE" ? 1 : 0,
      };

      if (isEdit) {
        await api.put(`/sales/discount-schemes/${id}`, payload);
        toast.success("Campaign updated");
      } else {
        await api.post("/sales/discount-schemes/discount", payload);
        toast.success("Campaign created");
      }
      navigate("/sales/discount-schemes/discount");
    } catch (err) {
      toast.error(err.response?.data?.message || "Operation failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 text-center">Loading...</div>;

  return (
    <div className="space-y-4 w-full">
      {/* Canonical Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate("/sales/discount-schemes/discount")}
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Tag size={24} className="text-brand-900 dark:text-brand-400" />
              {isEdit ? "Edit Campaign" : "New Campaign"}
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              {isEdit ? "Update campaign details" : "Create a new promotional discount campaign"}
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="card">
          <div className="card-body space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="label">Campaign Name *</label>
                <input
                  className="input w-full"
                  name="scheme_name"
                  value={formData.scheme_name}
                  onChange={handleChange}
                  required
                />
              </div>
              <div>
                <label className="label">Status *</label>
                <select
                  className="select w-full"
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                  required
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="label">Discount Type *</label>
                <select
                  className="select w-full"
                  name="discount_type"
                  value={formData.discount_type}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select Type</option>
                  <option value="PERCENTAGE">Percentage</option>
                  <option value="FIXED">Fixed Amount</option>
                </select>
              </div>
              <div>
                <label className="label">Discount Value *</label>
                <input
                  className="input w-full"
                  type="number"
                  name="discount_value"
                  value={formData.discount_value}
                  onChange={handleChange}
                  step="0.01"
                  min="0"
                  required
                />
              </div>
              <div>
                <label className="label">Valid From *</label>
                <AntDateTimeInput
                  type="date"
                  className="input w-full"
                  name="effective_from"
                  value={formData.effective_from}
                  onChange={handleChange}
                  required
                  disabled={isEdit && !hasExceptional("DOCUMENT.EDIT_DATE")}
                />
              </div>
              <div>
                <label className="label">Valid To</label>
                <AntDateTimeInput
                  type="date"
                  className="input w-full"
                  name="effective_to"
                  value={formData.effective_to}
                  onChange={handleChange}
                  disabled={isEdit && !hasExceptional("DOCUMENT.EDIT_DATE")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label">Min Quantity</label>
                <input
                  className="input w-full"
                  type="number"
                  name="min_quantity"
                  value={formData.min_quantity}
                  onChange={handleChange}
                  step="0.01"
                  min="0"
                />
              </div>
              <div>
                <label className="label">Max Quantity</label>
                <input
                  className="input w-full"
                  type="number"
                  name="max_quantity"
                  value={formData.max_quantity}
                  onChange={handleChange}
                  step="0.01"
                  min="0"
                />
              </div>
              <div>
                <label className="label">Item Group</label>
                <select
                  className="select w-full"
                  value={selectedGroupId}
                  onChange={(e) => {
                    setSelectedGroupId(e.target.value);
                    setItemSearch("");
                  }}
                >
                  <option value="">Select Group</option>
                  {itemGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.group_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="label">Description</label>
              <textarea
                className="input w-full min-h-[84px] py-2"
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows="3"
              />
            </div>

            <div>
              <label className="label">Linked Items</label>
              {selectedGroupId ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    className="input w-full"
                    placeholder="Search items..."
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                  />
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-[#0E3646]"
                      checked={selectAll}
                      onChange={(e) => setSelectAll(e.target.checked)}
                    />
                    Select All ({filteredItems.length} items)
                  </label>
                  <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredItems.length === 0 ? (
                      <div className="p-3 text-xs text-slate-500 italic">No items in this group</div>
                    ) : (
                      filteredItems.slice(0, 100).map((item) => (
                        <label
                          key={item.id}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            className="w-4 h-4 accent-[#0E3646]"
                            checked={formData.itemIds.includes(item.id)}
                            onChange={() => {
                              toggleItem(item.id);
                              setSelectAll(false);
                            }}
                          />
                          <span>
                            {item.item_code} - {item.item_name}
                          </span>
                        </label>
                      ))
                    )}
                    {filteredItems.length > 100 && (
                      <div className="p-2.5 text-xs text-slate-500 italic">
                        Showing first 100 matches...
                      </div>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">
                    Selected: <strong>{formData.itemIds.length}</strong> items
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-500 italic">
                  Select an Item Group above to view and select items
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => navigate("/sales/discount-schemes/discount")}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving..." : "Save Campaign"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
