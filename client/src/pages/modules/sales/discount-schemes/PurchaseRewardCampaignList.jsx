/**
 * @fileoverview PurchaseRewardCampaignList component.
 * Lists purchase reward campaigns using OmniSuite standard UI design.
 */

import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Gift, Plus } from "lucide-react";
import { api } from "../../../../api/client";
import { toast } from "react-toastify";
import useSort from "@/hooks/useSort.js";
import SortableHeader from "@/components/SortableHeader.jsx";
import { useViewMode } from "@/hooks/useViewMode";
import ViewToggle from "@/components/ViewToggle";

export default function PurchaseRewardCampaignList() {
  const [viewMode, setViewMode] = useViewMode();
  const navigate = useNavigate();
  const location = useLocation();
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    fetchCampaigns();
  }, [location.pathname]);

  async function fetchCampaigns() {
    try {
      setLoading(true);
      const res = await api.get("/sales/purchase-reward-campaigns");
      setCampaigns(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (err) {
      toast.error("Failed to load purchase reward campaigns");
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    if (!searchTerm) return campaigns;
    const q = searchTerm.toLowerCase();
    return campaigns.filter((c) => c.campaign_name?.toLowerCase().includes(q));
  }, [campaigns, searchTerm]);

  const { sorted, sortKey, sortDir, toggle } = useSort(
    filtered,
    "created_at",
    "desc",
  );

  if (loading && !campaigns.length) {
    return (
      <div className="text-center py-12">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
        <p className="mt-2 text-slate-500">Loading purchase reward campaigns...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Canonical List Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate("/sales/discount-schemes")}
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Gift size={24} className="text-brand-900 dark:text-brand-400" />
              Purchase Reward Campaigns
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              Buy X items and get the same or another item free
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn btn-primary inline-flex items-center gap-2"
            onClick={() =>
              navigate("/sales/discount-schemes/purchase-reward/new")
            }
          >
            <Plus size={16} /> New Purchase Reward Campaign
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-body space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <input
              type="text"
              className="input flex-1 max-w-md"
              placeholder="Search campaigns..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
          </div>

          <div className="overflow-x-auto">
            <table
              className={
                "table w-full " + (viewMode === "grid" ? "table-grid-mode" : "")
              }
            >
              <thead>
                <tr>
                  <SortableHeader
                    label="Name"
                    sortKey="campaign_name"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Total Qty"
                    sortKey="campaign_qty"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Used Qty"
                    sortKey="used_qty"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Remaining"
                    sortKey="remaining_qty"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Valid From"
                    sortKey="effective_from"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Valid To"
                    sortKey="effective_to"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Status"
                    sortKey="is_active"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <th>Action</th>
                  <SortableHeader
                    label="Created By"
                    sortKey="created_by_name"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Created Date"
                    sortKey="created_at"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                </tr>
              </thead>
              <tbody>
                {sorted.length === 0 ? (
                  <tr>
                    <td
                      colSpan="10"
                      className="text-center py-10 text-slate-500 dark:text-slate-400"
                    >
                      No purchase reward campaigns found
                    </td>
                  </tr>
                ) : (
                  sorted.map((c) => {
                    const remaining =
                      Number(c.campaign_qty || 0) - Number(c.used_qty || 0);
                    const isExpired =
                      c.effective_to && new Date(c.effective_to) < new Date();
                    const isExhausted = remaining <= 0;
                    const active = c.is_active && !isExpired && !isExhausted;
                    return (
                      <tr
                        key={c.id}
                        onClick={() =>
                          navigate(
                            `/sales/discount-schemes/purchase-reward/${c.id}`,
                          )
                        }
                        className="cursor-pointer"
                      >
                        <td className="font-semibold">{c.campaign_name}</td>
                        <td className="tabular-nums">
                          {Number(c.campaign_qty).toFixed(0)}
                        </td>
                        <td className="tabular-nums">
                          {Number(c.used_qty || 0).toFixed(0)}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              remaining > 0 ? "badge-success" : "badge-secondary"
                            }`}
                          >
                            {remaining > 0 ? remaining.toFixed(0) : "Exhausted"}
                          </span>
                        </td>
                        <td>
                          {new Date(c.effective_from).toLocaleDateString()}
                        </td>
                        <td>
                          {c.effective_to
                            ? new Date(c.effective_to).toLocaleDateString()
                            : "No expiry"}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              active ? "badge-success" : "badge-secondary"
                            }`}
                          >
                            {active
                              ? "ACTIVE"
                              : isExpired
                                ? "EXPIRED"
                                : isExhausted
                                  ? "EXHAUSTED"
                                  : "INACTIVE"}
                          </span>
                        </td>
                        <td>
                          <Link
                            to={`/sales/discount-schemes/purchase-reward/${c.id}`}
                            className="btn btn-secondary btn-sm"
                            onClick={(e) => e.stopPropagation()}
                          >
                            Edit
                          </Link>
                        </td>
                        <td>{c.created_by_name || "-"}</td>
                        <td>
                          {c.created_at
                            ? new Date(c.created_at).toLocaleDateString()
                            : "-"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
