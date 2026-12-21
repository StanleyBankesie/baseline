import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  Plus,
  Search,
  Filter,
  Layers,
  MapPin,
  User,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  X,
  Eye,
  ArrowLeft,
  Edit,
} from "lucide-react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";
import ViewToggle from "../../../components/ViewToggle.jsx";
import PropertyProfileModal from "./components/PropertyProfileModal.jsx";
import PropertyHierarchyBuilder from "./components/PropertyHierarchyBuilder.jsx";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";
import CloudinaryDocumentUploader from "../project-management/components/CloudinaryDocumentUploader.jsx";

function HierarchySpaceNode({ space }) {
  return (
    <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 p-2 rounded">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
          <MapPin size={11} className="text-slate-400" />
          {space.name}{" "}
          {space.occupant ? `(Tenant: ${space.occupant})` : ""}
        </span>
        <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
          {space.space_type}
        </span>
      </div>

      {/* Child spaces (e.g. spaces/rooms under a unit) */}
      {space.spaces?.length > 0 && (
        <div className="pl-3 mt-2 space-y-1.5 border-l-2 border-dashed border-slate-200 dark:border-slate-700 ml-1">
          {space.spaces.map((child) => (
            <HierarchySpaceNode key={child.id} space={child} />
          ))}
        </div>
      )}

      {/* Assets in this space */}
      {space.assets?.length > 0 && (
        <div className="mt-1.5 pt-1.5 border-t border-slate-200/50 dark:border-slate-800 flex flex-wrap gap-1.5">
          {space.assets.map((ast) => (
            <span
              key={ast.id}
              className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
            >
              Asset: {ast.name} ({ast.code})
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function HierarchyZoneNode({ zone }) {
  return (
    <div className="bg-white dark:bg-slate-800 p-2.5 rounded border border-slate-200/80 dark:border-slate-700/80">
      <div className="text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center justify-between">
        <span>
          Floor {zone.floor}: {zone.name}
        </span>
        <span className="text-[11px] text-slate-400 font-mono">
          {zone.code}
        </span>
      </div>

      {/* Units / Spaces */}
      {zone.spaces?.length > 0 && (
        <div className="pl-3 mt-2 space-y-1.5 border-l-2 border-dashed border-slate-200 dark:border-slate-700 ml-1">
          {zone.spaces.map((sp) => (
            <HierarchySpaceNode key={sp.id} space={sp} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function PropertiesList() {
  const navigate = useNavigate();
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [viewMode, setViewMode] = useState("table");

  // Properties Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingProperty, setEditingProperty] = useState(null);
  const [selectedHierarchyProperty, setSelectedHierarchyProperty] =
    useState(null);
  const [profileProperty, setProfileProperty] = useState(null);
  const [hierarchyNodes, setHierarchyNodes] = useState({
    buildings: [],
    floors: [],
    units: [],
  });
  const [propertyAttachments, setPropertyAttachments] = useState([]);
  const [defaultCurrency, setDefaultCurrency] = useState("");
  const [hierarchyData, setHierarchyData] = useState(null);
  const [hierarchyLoading, setHierarchyLoading] = useState(false);

  // Form State - clean initial state (no prefilled values)
  const getInitialFormData = () => ({
    property_name: "",
    property_type: "",
    address: "",
    city: "",
    state: "",
    total_area_sqm: "",
    contact_person_name: "",
    contact_person_phone: "",
    contact_person_email: "",
    property_manager_name: "",
    notes: "",
    ownership_mode: "OWNER_MANAGED",
    portfolio_group: "",
    has_hierarchy: true,
    acquisition_cost: "",
    market_valuation: "",
    insurance_provider: "",
    insurance_policy_no: "",
    insurance_expiry: "",
  });

  const [formData, setFormData] = useState(getInitialFormData());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchProperties();
    api
      .get("/finance/currencies")
      .then((res) => {
        const list = res.data?.items || res.data?.data || [];
        const base =
          list.find((c) => Number(c.is_base) === 1 || c.is_base === true) ||
          list[0];
        if (base) {
          setDefaultCurrency(base.code || base.symbol || "");
        }
      })
      .catch(() => {});
  }, [typeFilter, statusFilter]);

  const fetchProperties = async () => {
    try {
      setLoading(true);
      const params = {};
      if (typeFilter) params.propertyType = typeFilter;
      if (statusFilter) params.status = statusFilter;
      if (searchTerm) params.search = searchTerm;

      const res = await api.get("/property-management/properties", { params });
      setProperties(res.data?.data || []);
    } catch (err) {
      console.error("Failed to load properties:", err);
      toast.error(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          err?.message ||
          "Failed to load properties",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchProperties();
  };

  const handleOpenHierarchy = async (property) => {
    setSelectedHierarchyProperty(property);
    try {
      setHierarchyLoading(true);
      const res = await api.get(
        `/property-management/properties/${property.id}/hierarchy`,
      );
      setHierarchyData(res.data?.data || null);
    } catch (err) {
      toast.error("Failed to load property hierarchy tree");
    } finally {
      setHierarchyLoading(false);
    }
  };

  const handleEditProperty = (prop) => {
    setEditingProperty(prop);
    setFormData({
      property_name: prop.property_name || "",
      property_type: prop.property_type || "",
      client_id: prop.client_id || "",
      address: prop.address || "",
      city: prop.city || "",
      state: prop.state || "",
      total_area_sqm: prop.total_area_sqm || "",
      contact_person_name: prop.contact_person_name || "",
      contact_person_phone: prop.contact_person_phone || "",
      contact_person_email: prop.contact_person_email || "",
      property_manager_name: prop.property_manager_name || "",
      notes: prop.notes || "",
      ownership_mode: prop.ownership_mode || "OWNER_MANAGED",
      portfolio_group: prop.portfolio_group || "",
      has_hierarchy: prop.has_hierarchy !== 0,
      acquisition_cost: prop.acquisition_cost || "",
      market_valuation: prop.market_valuation || "",
      insurance_provider: prop.insurance_provider || "",
      insurance_policy_no: prop.insurance_policy_no || "",
      insurance_expiry: prop.insurance_expiry
        ? String(prop.insurance_expiry).slice(0, 10)
        : "",
    });
    setShowCreateModal(true);
  };

  const handleCreateProperty = async (e) => {
    e.preventDefault();
    if (!formData.property_name.trim()) {
      toast.warn("Property name is required");
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...formData,
        client_id:
          formData.ownership_mode === "THIRD_PARTY_MANAGED"
            ? formData.client_id || null
            : null,
      };
      let savedPropertyId = editingProperty?.id || null;
      if (editingProperty) {
        await api.put(
          `/property-management/properties/${editingProperty.id}`,
          payload,
        );
        toast.success("Property updated successfully");
      } else {
        const res = await api.post("/property-management/properties", payload);
        savedPropertyId = res.data?.propertyId || res.data?.id || null;
        toast.success("Property created successfully");
      }

      if (
        savedPropertyId &&
        (formData.has_hierarchy || hierarchyNodes?.floors?.length)
      ) {
        const buildings = formData.has_hierarchy
          ? hierarchyNodes?.buildings || []
          : [];
        const directFloors = formData.has_hierarchy
          ? []
          : hierarchyNodes?.floors || [];

        for (const bld of buildings) {
          const bRes = await api.post("/property-management/buildings", {
            property_id: savedPropertyId,
            building_name: bld.building_name,
            total_floors: Math.max(1, (bld.floors || []).length),
          });
          const buildingId = bRes.data?.buildingId;
          for (const flr of bld.floors || []) {
            const zRes = await api.post("/property-management/zones", {
              property_id: savedPropertyId,
              building_id: buildingId,
              zone_name: flr.zone_name,
              floor_number: flr.floor_number || 1,
              zone_type: "FLOOR",
            });
            const zoneId = zRes.data?.zoneId;
            for (const unit of flr.units || []) {
              const unitRes = await api.post("/property-management/spaces", {
                property_id: savedPropertyId,
                building_id: buildingId,
                zone_id: zoneId,
                space_name: unit.space_name,
                floor_zone: flr.zone_name,
                floor_number: String(flr.floor_number || 1),
                status: "VACANT",
              });
              const unitId = unitRes.data?.spaceId;
              for (const space of unit.spaces || []) {
                await api.post("/property-management/spaces", {
                  property_id: savedPropertyId,
                  building_id: buildingId,
                  zone_id: zoneId,
                  parent_space_id: unitId,
                  space_name: space.space_name,
                  floor_zone: flr.zone_name,
                  floor_number: String(flr.floor_number || 1),
                  status: "VACANT",
                });
              }
            }
          }
        }

        for (const flr of directFloors) {
          const zRes = await api.post("/property-management/zones", {
            property_id: savedPropertyId,
            building_id: null,
            zone_name: flr.zone_name,
            floor_number: flr.floor_number || 1,
            zone_type: "FLOOR",
          });
          const zoneId = zRes.data?.zoneId;
          for (const unit of flr.units || []) {
            const unitRes = await api.post("/property-management/spaces", {
              property_id: savedPropertyId,
              building_id: null,
              zone_id: zoneId,
              space_name: unit.space_name,
              floor_zone: flr.zone_name,
              floor_number: String(flr.floor_number || 1),
              status: "VACANT",
            });
            const unitId = unitRes.data?.spaceId;
            for (const space of unit.spaces || []) {
              await api.post("/property-management/spaces", {
                property_id: savedPropertyId,
                building_id: null,
                zone_id: zoneId,
                parent_space_id: unitId,
                space_name: space.space_name,
                floor_zone: flr.zone_name,
                floor_number: String(flr.floor_number || 1),
                status: "VACANT",
              });
            }
          }
        }

        if (buildings.length || directFloors.length) {
          toast.success(
            formData.has_hierarchy
              ? "Property hierarchy (Buildings, Floors & Units) linked"
              : "Standalone floor, unit & space hierarchy linked",
          );
        }
      }

      if (savedPropertyId && propertyAttachments.length > 0) {
        for (const file of propertyAttachments) {
          if (!file?.url) continue;
          await api
            .post("/property-management/pm/documents", {
              entity_type: "PROPERTY",
              entity_id: savedPropertyId,
              category: "GENERAL",
              title: file.filename || `Property Document (${formData.property_name})`,
              file_url: file.url,
              notes: "Uploaded from Property & Estate Register form",
            })
            .catch(() => {});
        }
      }

      setShowCreateModal(false);
      setEditingProperty(null);
      setHierarchyNodes({ buildings: [], floors: [], units: [] });
      setPropertyAttachments([]);
      setFormData(getInitialFormData());
      fetchProperties();
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          (editingProperty
            ? "Failed to update property"
            : "Failed to create property"),
      );
    } finally {
      setSaving(false);
    }
  };

  const propertyTypes = [
    { value: "COMMERCIAL_OFFICE", label: "Commercial Office" },
    { value: "RESIDENTIAL_ESTATE", label: "Residential Estate" },
    { value: "SHOPPING_MALL", label: "Shopping Mall / Retail" },
    { value: "HEALTHCARE_HOSPITAL", label: "Healthcare / Hospital" },
    { value: "INDUSTRIAL_WAREHOUSE", label: "Industrial / Warehouse" },
    { value: "EDUCATIONAL_CAMPUS", label: "Educational Campus" },
    { value: "MIXED_USE", label: "Mixed-Use Complex" },
    { value: "HOTEL_HOSPITALITY", label: "Hotel / Hospitality" },
    { value: "GOVERNMENT_PUBLIC", label: "Government / Public Building" },
    { value: "OTHER", label: "Other" },
  ];

  const portfolioGroups = [
    "Prime Commercial",
    "Residential Estates",
    "Retail & Shopping Centres",
    "Industrial & Logistics",
    "Hospitality & Leisure",
    "Institutional & Public Sector",
    "Third-Party Managed",
    "Other",
  ];

  const propertyStats = [
    {
      label: "Properties Shown",
      value: properties.length,
      icon: <Building2 size={20} className="stroke-[2.5]" />,
      color: "bg-sky-600 dark:bg-sky-500 text-white",
    },
    {
      label: "Active Properties",
      value: properties.filter(
        (property) => String(property.status || "").toUpperCase() === "ACTIVE",
      ).length,
      icon: <CheckCircle2 size={20} className="stroke-[2.5]" />,
      color: "bg-emerald-600 text-white",
    },
    {
      label: "Under Maintenance",
      value: properties.filter(
        (property) =>
          String(property.status || "").toUpperCase() === "UNDER_MAINTENANCE",
      ).length,
      icon: <AlertTriangle size={20} className="stroke-[2.5]" />,
      color: "bg-amber-500 text-white",
    },
    {
      label: "Portfolio Area",
      value: `${properties.reduce((total, property) => total + (Number(property.total_area_sqm) || 0), 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} m²`,
      icon: <Layers size={20} className="stroke-[2.5]" />,
      color: "bg-brand-900 dark:bg-brand-700 text-white",
    },
  ];

  const portfolioGroupOptions = Array.from(
    new Set([
      ...portfolioGroups,
      ...properties
        .map((property) => String(property.portfolio_group || "").trim())
        .filter(Boolean),
      ...(formData.portfolio_group
        ? [String(formData.portfolio_group).trim()]
        : []),
    ]),
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/property-management")}
            className="btn btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-sm"
            title="Go Back"
          >
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Building2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              Properties & Estates Register
            </h1>
            <p className="text-slate-500 text-sm mt-0.5">
              Manage property portfolios, multi-tier building hierarchies,
              valuations, and profiles.
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            setEditingProperty(null);
            setHierarchyNodes({ buildings: [], floors: [], units: [] });
            setFormData(getInitialFormData());
            setShowCreateModal(true);
          }}
          className="btn btn-primary inline-flex items-center gap-2"
        >
          <Plus size={16} /> Register Property
        </button>
      </div>

      <MobileMovingCarousel
        data-page-carousel
        gridColsClass="md:grid-cols-4"
        gapClass="gap-4"
      >
        {propertyStats.map((stat) => (
          <div
            key={stat.label}
            className="card p-6 min-h-[160px] flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {stat.label}
              </p>
              <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
                {loading ? "—" : stat.value}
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

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-x-auto">
        <div className="flex min-w-[700px] items-center gap-3">
          <form
            onSubmit={handleSearchSubmit}
            className="relative flex-1 min-w-[260px]"
          >
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              className="input w-full pl-9 text-sm"
              placeholder="Search by property name, code, address, city..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </form>
          <select
            className="input text-sm py-1.5 w-[210px] shrink-0"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">All Property Types</option>
            {propertyTypes.map((pt) => (
              <option key={pt.value} value={pt.value}>
                {pt.label}
              </option>
            ))}
          </select>

          <select
            className="input text-sm py-1.5 w-[180px] shrink-0"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="UNDER_MAINTENANCE">Under Maintenance</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </div>

      {/* Property Cards / Table */}
      {loading ? (
        <div className="flex items-center justify-center p-12 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
          <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : properties.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
          <Building2 className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-medium text-slate-900 dark:text-white">
            No properties found
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Get started by registering a client facility or site.
          </p>
          <button
            onClick={() => {
              setHierarchyNodes({ buildings: [], floors: [], units: [] });
              setFormData(getInitialFormData());
              setShowCreateModal(true);
            }}
            className="btn btn-primary mt-4 text-xs px-3 py-1.5 inline-flex items-center gap-1.5"
          >
            <Plus size={14} /> Add Property
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="table w-full">
              <thead className="bg-slate-50 dark:bg-slate-900/50 text-slate-500 text-xs border-b border-slate-200 dark:border-slate-700 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Property Name</th>
                  <th className="py-3 px-4">Property Type</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Address / City</th>
                  <th className="py-3 px-4">Area</th>
                  <th className="py-3 px-4 text-center">Structures</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300 text-sm">
                {properties.map((prop) => (
                  <tr
                    key={prop.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-750 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-xs text-brand-600 dark:text-brand-400">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600">
                        {prop.property_code}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                      {prop.property_name}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="px-2 py-0.5 rounded-full font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        {prop.property_type?.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {prop.client_name || "—"}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {prop.address ? `${prop.address}, ` : ""}
                      {prop.city || "Accra"}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-600 dark:text-slate-300">
                      {prop.total_area_sqm
                        ? `${Number(prop.total_area_sqm).toLocaleString()} m²`
                        : "—"}
                    </td>
                    <td className="py-3 px-4 text-center text-xs">
                      <span className="font-mono text-slate-600 dark:text-slate-300">
                        {prop.building_count || 0} bld • {prop.space_count || 0}{" "}
                        spc • {prop.asset_count || 0} ast
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          prop.status === "ACTIVE"
                            ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                            : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                        }`}
                      >
                        {prop.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setProfileProperty(prop)}
                          className="btn-outline text-xs px-2.5 py-1 inline-flex items-center gap-1"
                          title="Property Profile, Owners, Valuations & Documents"
                        >
                          <Eye size={13} /> Profile
                        </button>
                        <button
                          onClick={() => handleOpenHierarchy(prop)}
                          className="btn-secondary text-xs px-2.5 py-1 inline-flex items-center gap-1"
                          title="View Hierarchy & Structure"
                        >
                          <Eye size={13} />
                          <span>View</span>
                        </button>
                        <button
                          onClick={() => handleEditProperty(prop)}
                          className="btn-secondary text-xs px-2.5 py-1 inline-flex items-center gap-1"
                          title="Edit Facility Details"
                        >
                          <Edit size={13} />
                          <span>Edit</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================= MODALS ======================= */}
      {profileProperty && (
        <PropertyProfileModal
          property={profileProperty}
          onClose={() => setProfileProperty(null)}
          onRefresh={fetchProperties}
        />
      )}

      {/* Visual Hierarchy Tree Modal */}
      {selectedHierarchyProperty && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex justify-center items-start p-4 sm:p-6 md:p-10 animate-fadeIn">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden my-auto sm:my-8">
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-850">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    Facility Space Hierarchy:{" "}
                    {selectedHierarchyProperty.property_name}
                  </h3>
                  <span className="text-xs text-slate-500 font-mono">
                    {selectedHierarchyProperty.property_code}
                  </span>
                </div>
              </div>
              <button
                onClick={() => {
                  setSelectedHierarchyProperty(null);
                  setHierarchyData(null);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 max-h-[70vh] overflow-y-auto">
              {hierarchyLoading ? (
                <div className="py-12 flex justify-center">
                  <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : !hierarchyData ||
                ((hierarchyData.buildings?.length || 0) === 0 &&
                  (hierarchyData.directZones?.length || 0) === 0) ? (
                <div className="text-center py-8 text-slate-400">
                  <Building2 size={40} className="mx-auto mb-2 opacity-40" />
                  <p className="text-sm">
                    No buildings or floors configured under this property yet.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {hierarchyData.buildings?.map((bld) => (
                    <div
                      key={bld.id}
                      className="border border-slate-200 dark:border-slate-700 rounded-lg p-3 bg-slate-50/50 dark:bg-slate-900/30"
                    >
                      <div className="flex items-center justify-between font-semibold text-sm text-slate-900 dark:text-white pb-2 border-b border-slate-200/60 dark:border-slate-700/60">
                        <span className="flex items-center gap-2">
                          <Building2 size={16} className="text-emerald-600" />
                          {bld.name}{" "}
                          <span className="text-xs font-mono text-slate-400">
                            ({bld.code})
                          </span>
                        </span>
                        <span className="text-xs font-normal text-slate-500">
                          {bld.zones?.length || 0} Floors / Zones
                        </span>
                      </div>

                      {/* Zones */}
                      <div className="pl-4 mt-2 space-y-2 border-l-2 border-emerald-500/20 ml-2">
                        {bld.zones?.map((zone) => (
                          <HierarchyZoneNode key={zone.id} zone={zone} />
                        ))}
                      </div>
                    </div>
                  ))}

                  {/* Standalone Floors (zones without a building) */}
                  {hierarchyData.directZones?.length > 0 && (
                    <div className="border border-slate-200 dark:border-slate-700 rounded-lg p-3 bg-slate-50/50 dark:bg-slate-900/30">
                      <div className="flex items-center justify-between font-semibold text-sm text-slate-900 dark:text-white pb-2 border-b border-slate-200/60 dark:border-slate-700/60">
                        <span className="flex items-center gap-2">
                          <Layers size={16} className="text-sky-600" />
                          {selectedHierarchyProperty.property_name}
                          <span className="text-xs font-mono text-slate-400">
                            (Standalone Floors)
                          </span>
                        </span>
                        <span className="text-xs font-normal text-slate-500">
                          {hierarchyData.directZones.length} Floors / Zones
                        </span>
                      </div>
                      <div className="pl-4 mt-2 space-y-2 border-l-2 border-sky-500/20 ml-2">
                        {hierarchyData.directZones.map((zone) => (
                          <HierarchyZoneNode key={zone.id} zone={zone} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-700 flex justify-end bg-slate-50 dark:bg-slate-850">
              <button
                onClick={() => {
                  setSelectedHierarchyProperty(null);
                  setHierarchyData(null);
                }}
                className="btn-secondary text-xs px-4 py-2"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Register Property Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex justify-center items-start p-4 sm:p-6 md:p-10 animate-fadeIn">
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-4xl lg:max-w-5xl w-full shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden my-auto sm:my-8 transition-all">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-850/95 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl">
                  <Building2 size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    {editingProperty
                      ? `Edit Facility: ${editingProperty.property_name}`
                      : "Register New Facility / Property & Estate"}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {editingProperty
                      ? "Update facility boundaries, manager details, and contact person."
                      : "Define property hierarchy master site, location boundaries, and operational contacts."}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-750"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleCreateProperty}
              className="p-6 sm:p-8 space-y-6 text-xs"
            >
              {/* Section 1: Identification & Classification */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
                  <Building2 size={14} className="text-emerald-500" /> Site
                  Identification & Category
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Property / Site Name{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      className="input w-full text-xs"
                      placeholder="e.g. World Trade Center Tower A, Apex Technology Park, Ridge Estate"
                      value={formData.property_name}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          property_name: e.target.value,
                        })
                      }
                      required
                    />
                  </div>

                  <div>
                    <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Property Type
                    </label>
                    <select
                      className="input w-full text-xs font-medium"
                      value={formData.property_type}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          property_type: e.target.value,
                        })
                      }
                    >
                      <option value="">-- Choose Property Type --</option>
                      {propertyTypes.map((pt) => (
                        <option key={pt.value} value={pt.value}>
                          {pt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Ownership Mode
                    </label>
                    <select
                      className="input w-full text-xs font-medium"
                      value={formData.ownership_mode}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          ownership_mode: e.target.value,
                          client_id:
                            e.target.value === "OWNER_MANAGED"
                              ? ""
                              : formData.client_id,
                        })
                      }
                    >
                      <option value="OWNER_MANAGED">Owner-Managed</option>
                      <option value="THIRD_PARTY_MANAGED">
                        Third-Party Managed
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Portfolio Group
                    </label>
                    <select
                      className="input w-full text-xs font-medium"
                      value={formData.portfolio_group}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          portfolio_group: e.target.value,
                        })
                      }
                    >
                      <option value="">-- Choose Portfolio Group --</option>
                      {portfolioGroupOptions.map((group) => (
                        <option key={group} value={group}>
                          {group}
                        </option>
                      ))}
                    </select>
                  </div>

                  {formData.ownership_mode === "THIRD_PARTY_MANAGED" && (
                    <div>
                      <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Client / Landlord Organization
                      </label>
                      <select
                        className="input w-full text-xs"
                        value={formData.client_id || ""}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            client_id: e.target.value,
                          })
                        }
                      >
                        <option value="">
                          Select Client / Landlord Organization...
                        </option>
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.customer_name || c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 2: Location & Physical Dimensions */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
                  <MapPin size={14} className="text-blue-500" /> Location &
                  Physical Dimensions
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Physical Address / Street / Zone
                    </label>
                    <input
                      type="text"
                      className="input w-full text-xs"
                      placeholder="Street, District, Plot number, Major Landmark"
                      value={formData.address}
                      onChange={(e) =>
                        setFormData({ ...formData, address: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      City / Metropolis
                    </label>
                    <input
                      type="text"
                      className="input w-full text-xs"
                      placeholder="e.g. Accra, Kumasi, Tema"
                      value={formData.city}
                      onChange={(e) =>
                        setFormData({ ...formData, city: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      State / Region
                    </label>
                    <input
                      type="text"
                      className="input w-full text-xs"
                      placeholder="e.g. Greater Accra, Ashanti"
                      value={formData.state || ""}
                      onChange={(e) =>
                        setFormData({ ...formData, state: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Total Floor Area (m²)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      className="input w-full text-xs font-mono"
                      placeholder="e.g. 15000"
                      value={formData.total_area_sqm}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          total_area_sqm: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Property Administration & Contact Person */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
                  <User size={14} className="text-purple-500" /> Property
                  Administration & Key Contacts
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Property Manager
                    </label>
                    <input
                      type="text"
                      className="input w-full text-xs"
                      placeholder="Name of facilities manager"
                      value={formData.property_manager_name}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          property_manager_name: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div>
                    <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Site Contact Person
                    </label>
                    <input
                      type="text"
                      className="input w-full text-xs"
                      placeholder="Primary site liaison"
                      value={formData.contact_person_name}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          contact_person_name: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div>
                    <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Site Contact Phone
                    </label>
                    <input
                      type="text"
                      className="input w-full text-xs"
                      placeholder="e.g. 0244123456"
                      value={formData.contact_person_phone}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          contact_person_phone: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div>
                    <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Site Contact Email
                    </label>
                    <input
                      type="email"
                      className="input w-full text-xs"
                      placeholder="e.g. site@property.com"
                      value={formData.contact_person_email}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          contact_person_email: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Section 4: Valuation, Insurance & Property Structure */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Valuation, Insurance &amp; Property Structure
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="label mb-1 text-xs font-semibold">
                      Acquisition Cost{" "}
                      {defaultCurrency ? `(${defaultCurrency})` : ""}
                    </label>
                    <input
                      type="number"
                      className="input w-full text-xs"
                      value={formData.acquisition_cost}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          acquisition_cost: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="label mb-1 text-xs font-semibold">
                      Market Valuation{" "}
                      {defaultCurrency ? `(${defaultCurrency})` : ""}
                    </label>
                    <input
                      type="number"
                      className="input w-full text-xs"
                      value={formData.market_valuation}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          market_valuation: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="label mb-1 text-xs font-semibold">
                      Insurance Provider
                    </label>
                    <input
                      type="text"
                      className="input w-full text-xs"
                      value={formData.insurance_provider}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          insurance_provider: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="label mb-1 text-xs font-semibold">
                      Policy No
                    </label>
                    <input
                      type="text"
                      className="input w-full text-xs"
                      value={formData.insurance_policy_no}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          insurance_policy_no: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="label mb-1 text-xs font-semibold">
                      Insurance Expiry
                    </label>
                    <input
                      type="date"
                      className="input w-full text-xs"
                      value={formData.insurance_expiry}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          insurance_expiry: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>

                {/* Clear Radio Toggle: Standalone vs Multi-Tier Hierarchy */}
                <div className="pt-2">
                  <label className="label mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Property Structure Type
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label
                      className={`flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_2px_4px_-1px_rgba(71,85,105,0.16),0_1px_2px_-1px_rgba(71,85,105,0.10)] cursor-pointer transition-all`}
                    >
                      <input
                        type="radio"
                        name="property_structure_mode"
                        className="radio radio-xs radio-primary mt-0.5"
                        checked={!formData.has_hierarchy}
                        onChange={() =>
                          setFormData({ ...formData, has_hierarchy: false })
                        }
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Standalone Property
                        </div>
                      </div>
                    </label>

                    <label
                      className={`flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_2px_4px_-1px_rgba(71,85,105,0.16),0_1px_2px_-1px_rgba(71,85,105,0.10)] cursor-pointer transition-all`}
                    >
                      <input
                        type="radio"
                        name="property_structure_mode"
                        className="radio radio-xs radio-success mt-0.5"
                        checked={Boolean(formData.has_hierarchy)}
                        onChange={() =>
                          setFormData({ ...formData, has_hierarchy: true })
                        }
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Multi-Tier Hierarchy
                        </div>
                      </div>
                    </label>
                  </div>

                  <PropertyHierarchyBuilder
                    standalone={!formData.has_hierarchy}
                    propertyName={formData.property_name}
                    hierarchy={hierarchyNodes}
                    onChange={setHierarchyNodes}
                  />
                </div>
              </div>

              {/* Section 4: Operational Notes */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <div>
                  <label className="label mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Operational Guidelines & Site Scope Notes
                  </label>
                  <textarea
                    rows={2}
                    className="input w-full text-xs"
                    placeholder="Access control regulations, loading bay hours, building management guidelines..."
                    value={formData.notes || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, notes: e.target.value })
                    }
                  />
                </div>

                <CloudinaryDocumentUploader
                  folder="omnisuite/properties"
                  label="Property Documents & Photos (Cloudinary)"
                  description="Upload title deeds, floor plans, site photos, PDF, DOCX, PNG, JPG"
                  accept=".pdf,.dwg,.dxf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                  value={propertyAttachments}
                  onChange={setPropertyAttachments}
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn btn-secondary text-xs px-5 py-2.5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-primary text-xs px-6 py-2.5 font-bold"
                >
                  {saving
                    ? "Saving..."
                    : editingProperty
                      ? "Update Facility"
                      : "Save & Register Facility"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
