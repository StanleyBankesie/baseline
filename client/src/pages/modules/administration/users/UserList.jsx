/**
 * @fileoverview UserList component.
 * Provides functionality for UserList.
 */

import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Users,
  UserCheck,
  UserX,
  Plus,
  Pencil,
} from "lucide-react";
import { filterAndSort } from "@/utils/searchUtils.js";
import api from "@/api/client.js";
import { useViewMode } from "@/hooks/useViewMode";
import ViewToggle from "@/components/ViewToggle";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";
import useSort from "@/hooks/useSort.js";
import SortableHeader from "@/components/SortableHeader.jsx";

/**
 * UserList component
 *
 * @returns {JSX.Element} The rendered component
 */
export default function UserList() {
  const [viewMode, setViewMode] = useViewMode();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  // Stats
  const stats = {
    total: users.length,
    active: users.filter((u) => u.is_active).length,
    inactive: users.filter((u) => !u.is_active).length,
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await api.get("/admin/users");
      const d = response?.data;
      let items = [];
      if (Array.isArray(d)) items = d;
      else if (Array.isArray(d?.items)) items = d.items;
      else if (Array.isArray(d?.data?.items)) items = d.data.items;
      else if (Array.isArray(d?.data)) items = d.data;

      setUsers(items.filter((u) => Number(u?.id) !== 1));
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          `API Error: ${err.message} (${err.code})` ||
          "Error fetching users",
      );
      console.error("Error fetching users:", err);
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = (() => {
    const base = users.filter((user) => {
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && user.is_active) ||
        (statusFilter === "inactive" && !user.is_active);
      const matchesType =
        typeFilter === "all" ||
        (user.user_type &&
          user.user_type.toLowerCase() === typeFilter.toLowerCase());
      return matchesStatus && matchesType;
    });
    if (!searchTerm.trim()) return base;
    return filterAndSort(base, {
      query: searchTerm,
      getKeys: (u) => [
        u.full_name,
        u.username,
        u.email,
        u.company_name,
        u.branch_name,
      ],
    });
  })();

  const {
    sorted: sortedUsers,
    sortKey,
    sortDir,
    toggle,
  } = useSort(filteredUsers, "created_at", "desc");

  return (
    <div className="space-y-4">
      {/* Canonical List Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            to="/administration?section=Audit%20%26%20Logs"
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={16} /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Users
                size={24}
                className="text-brand-900 dark:text-brand-400"
              />{" "}
              User Management System
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              Manage user accounts and details
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/administration/users/new"
            className="btn btn-primary inline-flex items-center gap-2"
          >
            <Plus size={16} /> New User
          </Link>
        </div>
      </div>

      {/* Approved Page Stat Cards */}
      <MobileMovingCarousel
        data-page-carousel
        gridColsClass="md:grid-cols-3"
        gapClass="gap-4"
      >
        {[
          {
            label: "Total Users",
            val: stats.total,
            icon: <Users size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700 text-white",
          },
          {
            label: "Active Users",
            val: stats.active,
            icon: <UserCheck size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
          },
          {
            label: "Inactive Users",
            val: stats.inactive,
            icon: <UserX size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500 text-white",
          },
        ].map((stat, i) => (
          <div
            key={i}
            className="card p-6 min-h-[160px] flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {stat.label}
              </p>
              <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
                {stat.val}
              </p>
            </div>
            <div
              className={`p-3 rounded-full text-white ${stat.color} shadow-sm`}
            >
              {stat.icon}
            </div>
          </div>
        ))}
      </MobileMovingCarousel>

      {/* Main List Card */}
      <div className="card">
        <div className="card-body">
          <div className="flex flex-col md:flex-row gap-4 mb-6">
            <div className="flex-1">
              <input
                type="text"
                placeholder="Search by name, username, email, company, or branch..."
                className="input"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="w-full md:w-44">
              <select
                className="input"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="w-full md:w-44">
              <select
                className="input"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="all">All Types</option>
                <option value="Internal">Internal</option>
                <option value="External">External</option>
                <option value="Vendor">Vendor</option>
                <option value="Customer">Customer</option>
                <option value="Contractor">Contractor</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-brand"></div>
              <p className="mt-2 text-slate-500 dark:text-slate-400">
                Loading users...
              </p>
            </div>
          ) : error ? (
            <div className="text-center py-8 text-red-500">{error}</div>
          ) : sortedUsers.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-slate-600 dark:text-slate-400">
                No users found.
              </p>
            </div>
          ) : (
            <>
              <div className="flex justify-end mb-4">
                <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
              </div>
              <div className="overflow-x-auto">
                <table
                  className={
                    "table " + (viewMode === "grid" ? "table-grid-mode" : "")
                  }
                >
                  <thead>
                    <tr>
                      <SortableHeader
                        label="User"
                        sortKey="full_name"
                        currentKey={sortKey}
                        direction={sortDir}
                        onToggle={toggle}
                      />
                      <SortableHeader
                        label="Username"
                        sortKey="username"
                        currentKey={sortKey}
                        direction={sortDir}
                        onToggle={toggle}
                      />
                      <SortableHeader
                        label="Email"
                        sortKey="email"
                        currentKey={sortKey}
                        direction={sortDir}
                        onToggle={toggle}
                      />
                      <SortableHeader
                        label="Company"
                        sortKey="company_name"
                        currentKey={sortKey}
                        direction={sortDir}
                        onToggle={toggle}
                      />
                      <SortableHeader
                        label="Branch"
                        sortKey="branch_name"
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
                      <SortableHeader
                        label="Created Date"
                        sortKey="created_at"
                        currentKey={sortKey}
                        direction={sortDir}
                        onToggle={toggle}
                      />
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedUsers.map((user) => {
                      const initials = (user.full_name || user.username || "?")
                        .substring(0, 2)
                        .toUpperCase();
                      return (
                        <tr key={user.id}>
                          <td>
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center font-bold text-xs text-slate-700 dark:text-slate-300 overflow-hidden shrink-0">
                                {user.profile_picture_url ? (
                                  <img
                                    src={user.profile_picture_url}
                                    alt={user.username}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  initials
                                )}
                              </div>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {user.full_name || "N/A"}
                              </span>
                            </div>
                          </td>
                          <td>{user.username}</td>
                          <td>{user.email}</td>
                          <td>{user.company_name || "N/A"}</td>
                          <td>{user.branch_name || "N/A"}</td>
                          <td>
                            <span
                              className={`badge ${
                                user.is_active ? "badge-success" : "badge-error"
                              }`}
                            >
                              {user.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td>
                            {user.created_at
                              ? new Date(user.created_at).toLocaleDateString()
                              : "N/A"}
                          </td>
                          <td className="text-right">
                            <Link
                              to={`/administration/users/${user.id}`}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                            >
                              <Pencil size={14} /> Edit
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
