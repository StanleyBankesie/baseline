import MobileMovingCarousel from "@/components/MobileMovingCarousel";

/**

 * @fileoverview SpacesDirectoryPage

 * Standalone page for Space & Unit Directory in Facilities Management.

 */



import React, { useState, useEffect, useCallback, useMemo } from "react";

import { useNavigate, Link } from "react-router-dom";

import { Building2, Plus, ArrowLeft, Users, Calendar, Filter, Search, RefreshCw, Eye, Edit, Trash2, CheckCircle2, MapPin, Activity, Clock, Building } from "lucide-react";

import { api } from "../../../api/client.js";

import { toast } from "react-toastify";



const occupancyBadge = (status) => {

  const map = {

    OCCUPIED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",

    VACANT:   "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",

    RESERVED: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",

    MAINTENANCE: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",

  };

  return map[status] || "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";

};

const getSpaceOccupancyStatus = (s) => {
  if (!s) return "VACANT";
  const occ = String(s.occupancy_status || "").trim().toUpperCase();
  if (occ) return occ;
  const st = String(s.status || "").trim().toUpperCase();
  if (["OCCUPIED", "VACANT", "RESERVED", "MAINTENANCE"].includes(st)) return st;
  if (s.occupant_tenant_name && String(s.occupant_tenant_name).trim()) return "OCCUPIED";
  return "VACANT";
};



const SPACE_TYPES = [

  "MEETING_ROOM",

  "CONFERENCE_HALL",

  "PRIVATE_OFFICE",

  "OPEN_WORKSTATIONS",

  "EXECUTIVE_SUITE",

  "SERVER_ROOM",

  "LABORATORY",

  "CAFETERIA_BREAKROOM",

  "STORAGE_ARCHIVE",

  "RESTROOM_FACILITY",

];



const getInitialSpaceForm = () => ({

  property_id: "",

  space_name: "",

  floor_zone: "",

  space_type: "",

  capacity: "",

  area_sqm: "",

  occupancy_status: "",

  notes: "",

});



export default function SpacesDirectoryPage() {

  const navigate = useNavigate();

  const [spaces, setSpaces] = useState([]);

  const [properties, setProperties] = useState([]);

  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState("table");

  const [submitting, setSubmitting] = useState(false);



  // Filters

  const [filters, setFilters] = useState({ propertyId: "", spaceType: "", status: "", search: "" });



  // Modals

  const [showModal, setShowModal] = useState(false);

  const [viewingSpace, setViewingSpace] = useState(null);

  const [form, setForm] = useState(getInitialSpaceForm());



  const fetchProperties = useCallback(async () => {

    try {

      const res = await api.get("/property-management/properties");

      const list = Array.isArray(res.data?.data) ? res.data.data : Array.isArray(res.data) ? res.data : [];

      setProperties(list);

    } catch (e) {

      console.warn("fetchProperties error:", e);

    }

  }, []);



  const fetchSpaces = useCallback(async () => {

    setLoading(true);

    try {

      const res = await api.get("/property-management/spaces");

      const list = Array.isArray(res.data?.data) ? res.data.data : Array.isArray(res.data) ? res.data : [];

      setSpaces(list);

    } catch (err) {

      console.error("fetchSpaces error:", err);

      toast.error(err?.response?.data?.message || "Failed to load spaces directory");

    } finally {

      setLoading(false);

    }

  }, []);



  useEffect(() => {

    fetchProperties();

    fetchSpaces();

  }, [fetchProperties, fetchSpaces]);



  const handleCreateSpace = async (e) => {

    e.preventDefault();

    if (!form.property_id || !form.space_name.trim()) {

      toast.warn("Please enter space name and select a property.");

      return;

    }

    setSubmitting(true);

    try {

      await api.post("/property-management/spaces", { ...form, status: form.occupancy_status });

      toast.success("Space / Unit added successfully!");

      setShowModal(false);

      setForm(getInitialSpaceForm());

      fetchSpaces();

    } catch (err) {

      toast.error(err.response?.data?.message || "Failed to add space");

    } finally {

      setSubmitting(false);

    }

  };



  const handleDeleteSpace = async (id) => {

    if (!window.confirm("Are you sure you want to delete this space?")) return;

    try {

      await api.delete(`/property-management/spaces/${id}`);

      toast.success("Space deleted");

      fetchSpaces();

    } catch (err) {

      toast.error(err.response?.data?.message || "Failed to delete space");

    }

  };



  const filteredSpaces = useMemo(() => {

    return spaces.filter((s) => {

      if (filters.propertyId && String(s.property_id) !== String(filters.propertyId)) return false;

      if (filters.spaceType && String(s.space_type) !== String(filters.spaceType)) return false;

      if (filters.status && getSpaceOccupancyStatus(s) !== String(filters.status)) return false;

      if (filters.search) {

        const q = filters.search.toLowerCase();

        const match =

          (s.space_name && s.space_name.toLowerCase().includes(q)) ||

          (s.floor_zone && s.floor_zone.toLowerCase().includes(q)) ||

          (s.space_type && s.space_type.toLowerCase().includes(q));

        if (!match) return false;

      }

      return true;

    });

  }, [spaces, filters]);



  // Aggregate stats

  const totalSpaces = spaces.length;

  const totalArea = spaces.reduce((sum, s) => sum + (parseFloat(s.area_sqm) || 0), 0);

  const totalCapacity = spaces.reduce((sum, s) => sum + (parseInt(s.capacity) || 0), 0);

  const occupiedCount = spaces.filter((s) => getSpaceOccupancyStatus(s) === "OCCUPIED").length;



  return (

    <div className="space-y-6 pb-12">

      {/* Header */}

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">

        <div className="flex items-center gap-3">

          <button

            type="button"

            onClick={() => navigate("/property-management")}

            className="btn btn-secondary inline-flex items-center gap-2 px-3 py-1.5 text-xs rounded-xl"

            title="Go Back"

          >

            <ArrowLeft size={14} /> Back

          </button>

          <div>

            <h1 className="text-2xl font-bold font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">

              <Building2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />

              Space &amp; Unit Directory

            </h1>

            <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">

              Floor zones, meeting rooms, executive suites, office units, area dimensions, and capacity tracking.

            </p>

          </div>

        </div>



        <div className="flex items-center gap-2">

          <Link

            to="/property-management/space-occupancy/bookings"

            className="btn btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"

          >

            <Calendar size={14} /> Room Bookings

          </Link>

          <Link

            to="/property-management/space-occupancy/tenants"

            className="btn btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"

          >

            <Users size={14} /> Tenant Register

          </Link>

          <button

            type="button"

            onClick={() => setShowModal(true)}

            className="btn btn-primary inline-flex items-center gap-1.5 text-xs py-2 px-3.5 shadow-sm active:scale-95"

          >

            <Plus size={15} /> Add Space / Unit

          </button>

        </div>

      </div>



      {/* Metric Stats Cards */}

      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">

        {[

          {

            label: "Active Building Spaces",

            val: (spaces || []).filter((x) => x.status === "ACTIVE" || x.status === "IN_PROGRESS" || x.status === "OPEN").length,

            icon: <Activity size={20} className="stroke-[2.5]" />,

            color: "bg-sky-600 dark:bg-sky-500 text-white",

          },

          {

            label: "Total Building Spaces",

            val: (spaces || []).length,

            icon: <Building size={20} className="stroke-[2.5]" />,

            color: "bg-brand-900 dark:bg-brand-700 text-white",

          },

          {

            label: "Total Capacity",

            val: `${totalCapacity} Seats`,

            icon: <Users size={20} className="stroke-[2.5]" />,

            color: "bg-amber-500 text-white",

          },

          {

            label: "Occupancy Rate",

            val: `${totalSpaces > 0 ? Math.round((occupiedCount / totalSpaces) * 100) : 0}%`,

            icon: <CheckCircle2 size={20} className="stroke-[2.5]" />,

            color: "bg-emerald-600 text-white",

          },

        ].map((stat, i) => {

          const colors = [

            "bg-sky-600 dark:bg-sky-500 text-white",

            "bg-brand-900 dark:bg-brand-700 text-white",

            "bg-amber-500 text-white",

            "bg-emerald-600 text-white",

          ];

          const colorClass = stat.color || colors[i % 4];



          return (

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

              <div className={`p-3 rounded-full text-white ${colorClass} shadow-sm`}>

                {stat.icon}

              </div>

            </div>

          );

        })}</MobileMovingCarousel>



      {/* Filters */}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">

        <div className="flex flex-wrap gap-3 items-end">

          <div className="flex items-center gap-1.5 text-slate-400">

            <Filter size={13} />

            <span className="text-xs font-semibold text-slate-500">Filters</span>

          </div>

          <select

            value={filters.propertyId}

            onChange={(e) => setFilters((f) => ({ ...f, propertyId: e.target.value }))}

            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs"

          >

            <option value="">All Properties</option>

            {properties.map((p) => (

              <option key={p.id} value={p.id}>{p.property_name}</option>

            ))}

          </select>

          <select

            value={filters.spaceType}

            onChange={(e) => setFilters((f) => ({ ...f, spaceType: e.target.value }))}

            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs"

          >

            <option value="">All Space Types</option>

            {SPACE_TYPES.map((t) => (

              <option key={t} value={t}>{t.replace(/_/g, " ")}</option>

            ))}

          </select>

          <select

            value={filters.status}

            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}

            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs"

          >

            <option value="">All Occupancy</option>

            <option value="VACANT">Vacant</option>

            <option value="OCCUPIED">Occupied</option>

            <option value="RESERVED">Reserved</option>

          </select>

          <div className="flex-1 min-w-[200px] relative">

            <Search size={12} className="absolute left-2.5 top-2.5 text-slate-400" />

            <input

              type="text"

              placeholder="Search space name, zone, or floor..."

              value={filters.search}

              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}

              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-7 pr-3 py-1.5 text-xs"

            />

          </div>

          <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 ml-auto">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`px-3 py-1 rounded-lg text-xs font-bold ${viewMode === "table" ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs" : "text-slate-500"}`}
            >
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode("stacking")}
              className={`px-3 py-1 rounded-lg text-xs font-bold ${viewMode === "stacking" ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs" : "text-slate-500"}`}
            >
              Stacking Plan
            </button>
          </div>

        </div>

      </div>

      {viewMode === "stacking" && (
        <div className="space-y-4">
          {Object.entries(
            filteredSpaces.reduce((acc, sp) => {
              const propKey = sp.property_name || `Property #${sp.property_id}`;
              const floorKey = sp.floor_number || sp.floor_zone || "Unassigned Floor";
              acc[propKey] = acc[propKey] || {};
              acc[propKey][floorKey] = acc[propKey][floorKey] || [];
              acc[propKey][floorKey].push(sp);
              return acc;
            }, {})
          ).map(([propName, floors]) => (
            <div key={propName} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">{propName}</h3>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Vacant</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Occupied</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Maintenance/Reserved</span>
                </div>
              </div>
              {Object.entries(floors).map(([floorName, units]) => (
                <div key={floorName} className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                  <div className="w-36 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-500">{floorName}</div>
                  <div className="flex flex-wrap gap-2 flex-1">
                    {units.map((u) => {
                      const st = String(u.occupancy_status || u.status || "VACANT").toUpperCase();
                      const tileCls =
                        st === "OCCUPIED"
                          ? "bg-sky-50 border-sky-300 text-sky-900 dark:bg-sky-950/40 dark:border-sky-800 dark:text-sky-200"
                          : st === "VACANT" || st === "AVAILABLE"
                          ? "bg-emerald-50 border-emerald-300 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200"
                          : "bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200";
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setViewingSpace(u)}
                          className={`px-3 py-2 rounded-xl border text-left transition-all hover:shadow-sm min-w-[130px] ${tileCls}`}
                        >
                          <div className="text-xs font-bold truncate">{u.space_name}</div>
                          <div className="text-[10px] opacity-80">{u.area_sqm ? `${u.area_sqm} m²` : u.space_type || "Unit"} • {st}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}



      {/* Spaces Table */}

      {viewMode === "table" && <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">

      <div className="overflow-x-auto">

          <table className="w-full text-left text-sm">

            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300">

              <tr>

                <th className="px-4 py-3">Property</th>

                <th className="px-3 py-3">Space / Unit Name</th>

                <th className="px-3 py-3">Floor / Zone</th>

                <th className="px-3 py-3">Space Type</th>

                <th className="px-3 py-3 text-center">Capacity</th>

                <th className="px-3 py-3 text-center">Area (m²)</th>

                <th className="px-3 py-3">Occupancy Status</th>

                <th className="px-4 py-3 text-right">Actions</th>

              </tr>

            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">

              {loading ? (

                <tr>

                  <td colSpan="8" className="text-center py-10 text-slate-400">Loading space directory…</td>

                </tr>

              ) : filteredSpaces.length === 0 ? (

                <tr>

                  <td colSpan="8" className="text-center py-10 text-slate-400 italic">No spaces registered.</td>

                </tr>

              ) : (

                filteredSpaces.map((s) => (

                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">

                    <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">{s.property_name || "—"}</td>

                    <td className="px-3 py-3 font-bold text-slate-900 dark:text-white">{s.space_name}</td>

                    <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{s.floor_zone || "—"}</td>

                    <td className="px-3 py-3">

                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">

                        {s.space_type?.replace(/_/g, " ")}

                      </span>

                    </td>

                    <td className="px-3 py-3 font-mono text-center">{s.capacity || "—"} seats</td>

                    <td className="px-3 py-3 font-mono text-center">{s.area_sqm || "—"} m²</td>

                    <td className="px-3 py-3">

                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${occupancyBadge(getSpaceOccupancyStatus(s))}`}>

                        {getSpaceOccupancyStatus(s)}

                      </span>

                    </td>

                    <td className="px-4 py-3 text-right">

                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">

                        <button

                          type="button"

                          onClick={() => setViewingSpace(s)}

                          className="btn btn-secondary text-xs px-2.5 py-1 inline-flex items-center gap-1"

                          title="View Details"

                        >

                          <Eye size={12} /> View

                        </button>

                        <button

                          type="button"

                          onClick={() => handleDeleteSpace(s.id)}

                          className="p-1 text-slate-400 hover:text-rose-600 rounded"

                          title="Delete Space"

                        >

                          <Trash2 size={13} />

                        </button>

                      </div>

                    </td>

                  </tr>

                ))

              )}

            </tbody>

          </table>

        </div>

      </div>}



      {/* Modal: Add Space */}

      {showModal && (

        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex justify-center items-start p-4 sm:p-6 md:p-10 animate-fadeIn">

          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden my-auto sm:my-8 transition-all">

            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-850/95 backdrop-blur-md">

              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">

                <Building2 size={18} className="text-emerald-600" />

                Add New Space / Room Unit

              </h3>

              <button

                type="button"

                onClick={() => setShowModal(false)}

                className="text-slate-400 hover:text-slate-600 p-1"

              >

                ✕

              </button>

            </div>

            <form onSubmit={handleCreateSpace} className="p-6 space-y-4 text-xs">

              <div className="grid grid-cols-2 gap-4">

                <div>

                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Property *</label>

                  <select

                    value={form.property_id}

                    onChange={(e) => setForm((f) => ({ ...f, property_id: e.target.value }))}

                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5 text-xs"

                    required

                  >

                    <option value="">Select Property...</option>

                    {properties.map((p) => (

                      <option key={p.id} value={p.id}>{p.property_name}</option>

                    ))}

                  </select>

                </div>

                <div>

                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Space / Room Name *</label>

                  <input

                    type="text"

                    placeholder="e.g. Conference Room 3B, Server Vault"

                    value={form.space_name}

                    onChange={(e) => setForm((f) => ({ ...f, space_name: e.target.value }))}

                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5 text-xs"

                    required

                  />

                </div>

              </div>



              <div className="grid grid-cols-2 gap-4">

                <div>

                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Floor / Zone</label>

                  <input

                    type="text"

                    placeholder="e.g. Level 3 - East Wing"

                    value={form.floor_zone}

                    onChange={(e) => setForm((f) => ({ ...f, floor_zone: e.target.value }))}

                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5 text-xs"

                  />

                </div>

                <div>

                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Space Type</label>

                  <select

                    value={form.space_type}

                    onChange={(e) => setForm((f) => ({ ...f, space_type: e.target.value }))}

                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5 text-xs"

                  >

                    <option value="">Select Space Type...</option>

                    {SPACE_TYPES.map((t) => (

                      <option key={t} value={t}>{t.replace(/_/g, " ")}</option>

                    ))}

                  </select>

                </div>

              </div>



              <div className="grid grid-cols-3 gap-3">

                <div>

                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Capacity (Seats)</label>

                  <input

                    type="number"

                    min="1"

                    value={form.capacity}

                    onChange={(e) => setForm((f) => ({ ...f, capacity: parseInt(e.target.value) || 0 }))}

                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5 text-xs font-mono"

                  />

                </div>

                <div>

                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Area (m²)</label>

                  <input

                    type="number"

                    min="1"

                    step="0.1"

                    value={form.area_sqm}

                    onChange={(e) => setForm((f) => ({ ...f, area_sqm: parseFloat(e.target.value) || 0 }))}

                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5 text-xs font-mono"

                  />

                </div>

                <div>

                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Occupancy Status</label>

                  <select

                    value={form.occupancy_status}

                    onChange={(e) => setForm((f) => ({ ...f, occupancy_status: e.target.value }))}

                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5 text-xs"

                  >

                    <option value="">Select Status...</option>

                    <option value="VACANT">Vacant</option>

                    <option value="OCCUPIED">Occupied</option>

                    <option value="RESERVED">Reserved</option>

                  </select>

                </div>

              </div>



              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">

                <button

                  type="button"

                  onClick={() => setShowModal(false)}

                  className="px-4 py-2 border rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100"

                >

                  Cancel

                </button>

                <button

                  type="submit"

                  disabled={submitting}

                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-semibold shadow-sm transition-all"

                >

                  {submitting ? "Saving…" : "Save Space"}

                </button>

              </div>

            </form>

          </div>

        </div>

      )}



      {/* Details View Modal */}

      {viewingSpace && (

        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex justify-center items-start p-4 sm:p-6 md:p-10 animate-fadeIn">

          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden my-auto sm:my-8 transition-all">

            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-850/95 backdrop-blur-md">

              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">

                <Building2 size={18} className="text-emerald-600" />

                Space Unit Details

              </h3>

              <button

                type="button"

                onClick={() => setViewingSpace(null)}

                className="text-slate-400 hover:text-slate-600 p-1"

              >

                ✕

              </button>

            </div>

            <div className="p-6 space-y-3 text-xs">

              <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-xl space-y-2">

                <div>

                  <span className="text-slate-400 block text-[11px]">Space Name</span>

                  <span className="font-bold text-slate-800 dark:text-white text-sm">{viewingSpace.space_name}</span>

                </div>

                <div>

                  <span className="text-slate-400 block text-[11px]">Property</span>

                  <span className="font-semibold text-slate-700 dark:text-slate-200">{viewingSpace.property_name || "—"}</span>

                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">

                  <div>

                    <span className="text-slate-400 block text-[11px]">Floor / Zone</span>

                    <span className="font-medium text-slate-800 dark:text-slate-200">{viewingSpace.floor_zone || "—"}</span>

                  </div>

                  <div>

                    <span className="text-slate-400 block text-[11px]">Space Type</span>

                    <span className="font-medium text-emerald-600 dark:text-emerald-400">{viewingSpace.space_type?.replace(/_/g, " ")}</span>

                  </div>

                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">

                  <div>

                    <span className="text-slate-400 block text-[11px]">Capacity</span>

                    <span className="font-bold text-slate-800 dark:text-white">{viewingSpace.capacity} seats</span>

                  </div>

                  <div>

                    <span className="text-slate-400 block text-[11px]">Area Dimension</span>

                    <span className="font-mono font-bold text-slate-800 dark:text-white">{viewingSpace.area_sqm} m²</span>

                  </div>

                </div>

                <div className="pt-1 border-t border-slate-200 dark:border-slate-800">

                  <span className="text-slate-400 block text-[11px]">Occupancy</span>

                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold inline-block mt-0.5 ${occupancyBadge(getSpaceOccupancyStatus(viewingSpace))}`}>

                    {getSpaceOccupancyStatus(viewingSpace)}

                  </span>

                </div>

              </div>



              <div className="flex justify-end pt-2">

                <button

                  type="button"

                  onClick={() => setViewingSpace(null)}

                  className="px-4 py-2 border rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100"

                >

                  Close

                </button>

              </div>

            </div>

          </div>

        </div>

      )}

    </div>

  );

}

