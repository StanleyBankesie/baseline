/**
 * @fileoverview DiscountSchemeList component.
 * Lists discount campaigns using OmniSuite standard UI design.
 */

import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Percent, Plus } from "lucide-react";
import { api } from "../../../../api/client";
import { toast } from "react-toastify";
import useSort from "@/hooks/useSort.js";
import SortableHeader from "@/components/SortableHeader.jsx";
import { useViewMode } from "@/hooks/useViewMode";
import ViewToggle from "@/components/ViewToggle";

export default function DiscountSchemeList() {
  const [viewMode, setViewMode] = useViewMode();
  const navigate = useNavigate();
  const location = useLocation();
  const [schemes, setSchemes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    fetchSchemes();
  }, [location.pathname]);

  async function fetchSchemes() {
    try {
      setLoading(true);
      const schemesRes = await api.get("/sales/discount-schemes");
      setSchemes(
        Array.isArray(schemesRes.data?.items) ? schemesRes.data.items : [],
      );
    } catch (err) {
      toast.error("Failed to load data");
    } finally {
      setLoading(false);
    }
  }

  const filteredSchemes = useMemo(() => {
    return schemes.filter((s) => {
      const matchesStatus = filterStatus
        ? filterStatus === "ACTIVE"
          ? s.is_active
          : !s.is_active
        : true;
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        !searchTerm ||
        s.scheme_code?.toLowerCase().includes(q) ||
        s.scheme_name?.toLowerCase().includes(q) ||
        (s.description || "").toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [schemes, filterStatus, searchTerm]);

  const {
    sorted: sortedSchemes,
    sortKey,
    sortDir,
    toggle,
  } = useSort(filteredSchemes, "created_at", "desc");

  if (loading && !schemes.length) {
    return (
      <div className="text-center py-12">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
        <p className="mt-2 text-slate-500">Loading discount campaigns...</p>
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
              <Percent size={24} className="text-brand-900 dark:text-brand-400" />
              Discount Campaigns
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              Percentage and fixed-amount discount campaigns
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn btn-primary inline-flex items-center gap-2"
            onClick={() => navigate("/sales/discount-schemes/discount/new")}
          >
            <Plus size={16} /> New Discount Campaign
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-body space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <input
                type="text"
                className="input flex-1 min-w-[240px]"
                placeholder="Search by code, name, or description..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              <select
                className="select w-44"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="">All Status</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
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
                    label="Code"
                    sortKey="scheme_code"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Campaign Name"
                    sortKey="scheme_name"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Type"
                    sortKey="discount_type"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Value"
                    sortKey="discount_value"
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
                {sortedSchemes.length === 0 ? (
                  <tr>
                    <td
                      colSpan="10"
                      className="text-center py-10 text-slate-500 dark:text-slate-400"
                    >
                      No discount campaigns found
                    </td>
                  </tr>
                ) : (
                  sortedSchemes.map((scheme) => (
                    <tr
                      key={scheme.id}
                      onClick={() =>
                        navigate(`/sales/discount-schemes/discount/${scheme.id}`)
                      }
                      className="cursor-pointer"
                    >
                      <td className="font-semibold">{scheme.scheme_code}</td>
                      <td>{scheme.scheme_name}</td>
                      <td>
                        <span
                          className={`badge ${
                            scheme.discount_type === "PERCENTAGE"
                              ? "badge-info"
                              : "badge-warning"
                          }`}
                        >
                          {scheme.discount_type}
                        </span>
                      </td>
                      <td className="font-semibold tabular-nums">
                        {scheme.discount_type === "PERCENTAGE"
                          ? Number(scheme.discount_value) + "%"
                          : Number(scheme.discount_value).toFixed(2)}
                      </td>
                      <td>
                        {new Date(scheme.effective_from).toLocaleDateString()}
                      </td>
                      <td>
                        {scheme.effective_to
                          ? new Date(scheme.effective_to).toLocaleDateString()
                          : "No expiry"}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            scheme.is_active ? "badge-success" : "badge-secondary"
                          }`}
                        >
                          {scheme.is_active ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </td>
                      <td>
                        <Link
                          to={`/sales/discount-schemes/discount/${scheme.id}`}
                          className="btn btn-secondary btn-sm"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Edit
                        </Link>
                      </td>
                      <td>{scheme.created_by_name || "-"}</td>
                      <td>
                        {scheme.created_at
                          ? new Date(scheme.created_at).toLocaleDateString()
                          : "-"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
