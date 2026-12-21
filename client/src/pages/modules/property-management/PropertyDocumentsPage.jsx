import React, { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  FileText,
  Plus,
  Trash2,
  X,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Search,
} from "lucide-react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";
import DocumentAttachmentsModal from "@/components/attachments/DocumentAttachmentsModal.jsx";
import { ListAttachmentIconButton } from "@/components/list/ListDocActionIconButtons.jsx";
import CloudinaryDocumentUploader from "../project-management/components/CloudinaryDocumentUploader.jsx";
import { normalizePolicyTypes } from "./policyTypes.js";
import { DEFAULT_DOCUMENT_CATEGORIES, normalizeDocumentCategories } from "./documentCategories.js";

const getInitialForm = () => ({
  entity_type: "PROPERTY",
  entity_id: "",
  category: "",
  title: "",
  reference_no: "",
  insurer_company: "",
  policy_type: "",
  issuing_authority: "",
  coverage_amount: "",
  premium_amount: "",
  issue_date: "",
  expiry_date: "",
  reminder_days: 60,
  file_url: "",
  attachments: [],
  notes: "",
});

export default function PropertyDocumentsPage() {
  const navigate = useNavigate();
  const [docs, setDocs] = useState([]);
  const [properties, setProperties] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [owners, setOwners] = useState([]);
  const [insurers, setInsurers] = useState([]);
  const [policyTypes, setPolicyTypes] = useState([]);
  const [documentCategories, setDocumentCategories] = useState(DEFAULT_DOCUMENT_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [filterCat, setFilterCat] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const [activeDocumentId, setActiveDocumentId] = useState(null);
  const [form, setForm] = useState(getInitialForm());

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, pRes, tRes, oRes] = await Promise.all([
        api.get("/property-management/pm/documents").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/pm/owners").catch(() => ({ data: { data: [] } })),
      ]);
      setDocs(dRes.data?.data || []);
      setProperties(pRes.data?.data || []);
      setTenants(tRes.data?.data || []);
      setOwners(oRes.data?.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadSetupOptions = useCallback(async () => {
    try {
      const res = await api.get("/property-management/pm/settings");
      const settings = res.data?.data || {};
      const configured = settings.insurance_companies;
      setInsurers(Array.isArray(configured) ? configured.filter((name) => typeof name === "string" && name.trim()) : []);
      setPolicyTypes(normalizePolicyTypes(settings.insurance_policy_types));
      setDocumentCategories(normalizeDocumentCategories(settings.document_categories));
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load insurance options from Property Setup");
    }
  }, []);

  useEffect(() => {
    loadSetupOptions();
  }, [loadSetupOptions]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form };
      if (!isInsuranceCategory) {
        payload.insurer_company = "";
        payload.policy_type = "";
        payload.coverage_amount = "";
        payload.premium_amount = "";
        payload.issue_date = "";
      }
      await api.post("/property-management/pm/documents", payload);
      toast.success("Document registered");
      setShowModal(false);
      setForm(getInitialForm());
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save document");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Remove this document from the register?")) return;
    await api.delete(`/property-management/pm/documents/${id}`);
    toast.success("Document removed");
    loadData();
  };

  const propMap = Object.fromEntries(properties.map((p) => [String(p.id), p.property_name]));
  const tenantMap = Object.fromEntries(tenants.map((t) => [String(t.id), t.tenant_name]));
  const ownerMap = Object.fromEntries(owners.map((o) => [String(o.id), o.owner_name]));

  const resolveEntityName = (d) => {
    if (d.entity_type === "PROPERTY") return propMap[String(d.entity_id)] || `Property #${d.entity_id}`;
    if (d.entity_type === "TENANT" || d.entity_type === "LEASE") return tenantMap[String(d.entity_id)] || `Tenant #${d.entity_id}`;
    if (d.entity_type === "OWNER") return ownerMap[String(d.entity_id)] || `Owner #${d.entity_id}`;
    return `${d.entity_type} #${d.entity_id}`;
  };

  const now = Date.now();
  const getExpiryState = (d) => {
    if (!d.expiry_date) return { key: "VALID", label: "No Expiry", cls: "badge-ghost" };
    const lead = Number(d.reminder_days || 60);
    const diffDays = Math.ceil((new Date(d.expiry_date).getTime() - now) / 86400000);
    if (diffDays < 0) return { key: "EXPIRED", label: "Expired", cls: "badge-error" };
    if (diffDays <= lead) return { key: "EXPIRING", label: `Expiring (${diffDays}d)`, cls: "badge-warning" };
    return { key: "VALID", label: "Valid", cls: "badge-success" };
  };

  const validCount = docs.filter((d) => getExpiryState(d).key === "VALID").length;
  const expiringCount = docs.filter((d) => getExpiryState(d).key === "EXPIRING").length;
  const expiredCount = docs.filter((d) => getExpiryState(d).key === "EXPIRED").length;

  const filtered = docs.filter((d) => {
    if (filterCat && d.category !== filterCat) return false;
    if (filterStatus && getExpiryState(d).key !== filterStatus) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        String(d.title || "").toLowerCase().includes(q) ||
        String(d.insurer_company || "").toLowerCase().includes(q) ||
        String(d.reference_no || "").toLowerCase().includes(q) ||
        resolveEntityName(d).toLowerCase().includes(q)
      );
    }
    return true;
  });

  const entityOptions =
    form.entity_type === "PROPERTY"
      ? properties.map((p) => ({ id: p.id, label: p.property_name }))
      : form.entity_type === "OWNER"
      ? owners.map((o) => ({ id: o.id, label: o.owner_name }))
      : tenants.map((t) => ({ id: t.id, label: t.tenant_name }));
  const selectedCategory = documentCategories.find((category) => category.value === form.category);
  const isInsuranceCategory = selectedCategory?.type === "INSURANCE";

  return (
    <div className="w-full max-w-none space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate("/property-management")} className="btn btn-secondary btn-sm">
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-6 h-6 text-indigo-500" /> Document &amp; Insurance Registery
            </h1>
            <p className="text-xs text-slate-500">
              Portfolio-wide title deeds, insurance policies, lease PDFs, and compliance expiry alerts.
            </p>
          </div>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="btn btn-primary btn-sm gap-1">
          <Plus size={14} /> Add Document
        </button>
      </div>

      {/* Approved Page Card UI */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">
        {[
          {
            label: "Total Documents",
            val: docs.length,
            icon: <FileText size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700 text-white",
          },
          {
            label: "Valid & Active",
            val: validCount,
            icon: <ShieldCheck size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600 text-white",
          },
          {
            label: "Expiring Within 60 Days",
            val: expiringCount,
            icon: <Clock size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500 text-white",
          },
          {
            label: "Expired",
            val: expiredCount,
            icon: <AlertTriangle size={20} className="stroke-[2.5]" />,
            color: "bg-rose-600 text-white",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="card p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-smoky-card flex items-center justify-between"
          >
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {stat.label}
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{stat.val}</p>
            </div>
            <div className={`w-11 h-11 rounded-full flex items-center justify-center ${stat.color} shadow-sm shrink-0`}>
              {stat.icon}
            </div>
          </div>
        ))}
      </MobileMovingCarousel>

      {/* Filters below cards */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search title, insurer, policy no, or property..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
        <select
          className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-semibold"
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value)}
        >
          <option value="">All Categories</option>
          {documentCategories.map((category) => (
            <option key={category.value} value={category.value}>{category.label}</option>
          ))}
        </select>
        <select
          className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-semibold"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="VALID">Valid</option>
          <option value="EXPIRING">Expiring Soon</option>
          <option value="EXPIRED">Expired</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
        <table className="table w-full text-xs">
          <thead>
            <tr>
              <th>Title &amp; Policy / Ref No</th>
              <th>Category</th>
              <th>Property / Entity</th>
              <th>Insurer / Authority</th>
              <th className="text-right">Coverage</th>
              <th>Expiry Date</th>
              <th>Status</th>
              <th>File</th>
              <th>Attachments</th>
              <th className="text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={10} className="text-center py-8 text-slate-400">Loading...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={10} className="text-center py-8 text-slate-400">No documents found.</td></tr>
            ) : (
              filtered.map((d) => {
                const badge = getExpiryState(d);
                return (
                  <tr key={d.id}>
                    <td>
                      <div className="font-semibold text-slate-900 dark:text-white">{d.title}</div>
                      {d.reference_no && <div className="text-[11px] font-mono text-slate-500">Ref: {d.reference_no}</div>}
                    </td>
                    <td>
                      <span className="badge badge-xs">
                        {documentCategories.find((category) => category.value === d.category)?.label || d.category}
                      </span>
                    </td>
                    <td>{resolveEntityName(d)}</td>
                    <td>
                      <div>{d.insurer_company || d.issuing_authority || "—"}</div>
                      {d.policy_type && (
                        <div className="text-[11px] text-slate-500">
                          {policyTypes.find((type) => type.value === d.policy_type)?.label || d.policy_type}
                        </div>
                      )}
                    </td>
                    <td className="text-right font-mono">
                      {Number(d.coverage_amount || 0) > 0 ? Number(d.coverage_amount).toLocaleString() : "—"}
                    </td>
                    <td className="font-mono">{d.expiry_date ? String(d.expiry_date).slice(0, 10) : "—"}</td>
                    <td><span className={`badge badge-xs ${badge.cls}`}>{badge.label}</span></td>
                    <td>{d.file_url ? <a href={d.file_url} target="_blank" rel="noreferrer" className="text-brand-600 underline">Open</a> : "—"}</td>
                    <td>
                      <ListAttachmentIconButton
                        title="Manage attachments"
                        onClick={() => {
                          setActiveDocumentId(d.id);
                          setShowAttachments(true);
                        }}
                      />
                    </td>
                    <td className="text-right">
                      <button type="button" onClick={() => handleDelete(d.id)} className="btn btn-ghost btn-xs text-rose-500"><Trash2 size={13} /></button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 rounded-2xl max-w-5xl w-full max-h-[calc(100vh-2rem)] overflow-y-auto p-6 space-y-4 border border-slate-200 dark:border-slate-800 my-auto">
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-base">Register Property Document / Policy</h3>
                <p className="text-xs text-slate-500">Capture deeds, insurance policies, statutory certificates, and expiry alerts.</p>
              </div>
              <button type="button" onClick={() => setShowModal(false)}><X size={18} /></button>
            </div>

            <section className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Document Details</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Entity Type *</label>
                  <select
                    className="input w-full text-xs"
                    value={form.entity_type}
                    onChange={(e) => setForm((f) => ({ ...f, entity_type: e.target.value, entity_id: "" }))}
                  >
                    <option value="PROPERTY">Property</option>
                    <option value="TENANT">Tenant</option>
                    <option value="LEASE">Lease</option>
                    <option value="OWNER">Owner</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Select {form.entity_type} *</label>
                  <select
                    required
                    className="input w-full text-xs"
                    value={form.entity_id}
                    onChange={(e) => setForm((f) => ({ ...f, entity_id: e.target.value }))}
                  >
                    <option value="">-- Select --</option>
                    {entityOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Document Category *</label>
                  <select
                    required
                    className="input w-full text-xs"
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  >
                    <option value="">-- Select Document Category --</option>
                    {documentCategories.map((category) => (
                      <option key={category.value} value={category.value}>{category.label}</option>
                    ))}
                  </select>
                  <Link
                    to="/property-management/setup"
                    className="mt-1 inline-block text-[11px] font-semibold text-brand-700 dark:text-brand-400 hover:underline"
                  >
                    {documentCategories.length === 0 ? "Create categories in Property Setup" : "Manage categories in Property Setup"}
                  </Link>
                </div>
                <div>
                  <label className="block font-semibold mb-1">{isInsuranceCategory ? "Policy Title *" : "Document Title *"}</label>
                  <input
                    required
                    placeholder={isInsuranceCategory ? "e.g. Comprehensive Fire & Building Policy" : "Enter document title"}
                    className="input w-full text-xs"
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Document / Policy Reference No</label>
                  <input
                    placeholder="e.g. DOC-2026-00941"
                    className="input w-full text-xs"
                    value={form.reference_no}
                    onChange={(e) => setForm((f) => ({ ...f, reference_no: e.target.value }))}
                  />
                </div>
                {!isInsuranceCategory && (
                  <div>
                    <label className="block font-semibold mb-1">Issuing Authority / Registry</label>
                    <input
                      placeholder="e.g. Lands Commission / Fire Service"
                      className="input w-full text-xs"
                      value={form.issuing_authority}
                      onChange={(e) => setForm((f) => ({ ...f, issuing_authority: e.target.value }))}
                    />
                  </div>
                )}
                <div>
                  <label className="block font-semibold mb-1">{isInsuranceCategory ? "Expiry / Renewal Date" : "Expiry Date"}</label>
                  <input
                    type="date"
                    className="input w-full text-xs"
                    value={form.expiry_date}
                    onChange={(e) => setForm((f) => ({ ...f, expiry_date: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Alert Lead Days</label>
                  <input
                    type="number"
                    min={1}
                    className="input w-full text-xs"
                    value={form.reminder_days}
                    onChange={(e) => setForm((f) => ({ ...f, reminder_days: e.target.value }))}
                  />
                </div>
                <div className="lg:col-span-3">
                  <CloudinaryDocumentUploader
                    folder="omnisuite/property-documents"
                    label={isInsuranceCategory ? "Policy Document File (Cloudinary)" : "Document File (Cloudinary)"}
                    description="Upload PDF, DOC, DOCX, XLS, XLSX, PNG, JPG"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                    value={
                      form.attachments?.length
                        ? form.attachments
                        : form.file_url
                        ? [{ url: form.file_url, filename: form.file_url.split("/").pop() || "Document" }]
                        : []
                    }
                    onChange={(files) =>
                      setForm((f) => ({
                        ...f,
                        attachments: files,
                        file_url: files?.[0]?.url || "",
                      }))
                    }
                  />
                </div>
                <div className="lg:col-span-3">
                  <label className="block font-semibold mb-1">Notes / Endorsements</label>
                  <textarea
                    rows={2}
                    placeholder="Add relevant document notes or endorsements..."
                    className="input w-full text-xs"
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  />
                </div>
              </div>
            </section>

            {isInsuranceCategory && (
              <section className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">Insurance Details</h4>
                  <p className="text-xs text-slate-500">Enter insurer, coverage, premium, and effective date information.</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Insurer / Underwriting Company</label>
                    <select
                      className="input w-full text-xs"
                      value={form.insurer_company}
                      onChange={(e) => setForm((f) => ({ ...f, insurer_company: e.target.value }))}
                    >
                      <option value="">-- Select Insurer --</option>
                      {insurers.map((insurer) => (
                        <option key={insurer} value={insurer}>{insurer}</option>
                      ))}
                    </select>
                    <Link
                      to="/property-management/setup"
                      className="mt-1 inline-block text-[11px] font-semibold text-brand-700 dark:text-brand-400 hover:underline"
                    >
                      Manage insurers in Property Setup
                    </Link>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Policy Type</label>
                    <select
                      className="input w-full text-xs"
                      value={form.policy_type}
                      onChange={(e) => setForm((f) => ({ ...f, policy_type: e.target.value }))}
                    >
                      <option value="">-- Select Policy Type --</option>
                      {policyTypes.map((type) => (
                        <option key={type.value} value={type.value}>{type.label}</option>
                      ))}
                    </select>
                    <Link
                      to="/property-management/setup"
                      className="mt-1 inline-block text-[11px] font-semibold text-brand-700 dark:text-brand-400 hover:underline"
                    >
                      Manage policy types in Property Setup
                    </Link>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Coverage / Insured Value</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="input w-full text-xs"
                      value={form.coverage_amount}
                      onChange={(e) => setForm((f) => ({ ...f, coverage_amount: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Annual Premium</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="input w-full text-xs"
                      value={form.premium_amount}
                      onChange={(e) => setForm((f) => ({ ...f, premium_amount: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Issue / Effective Date</label>
                    <input
                      type="date"
                      className="input w-full text-xs"
                      value={form.issue_date}
                      onChange={(e) => setForm((f) => ({ ...f, issue_date: e.target.value }))}
                    />
                  </div>
                </div>
              </section>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary btn-sm">Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm">Save Document</button>
            </div>
          </form>
        </div>
      )}
      <DocumentAttachmentsModal
        open={showAttachments}
        onClose={() => {
          setShowAttachments(false);
          setActiveDocumentId(null);
        }}
        docType="property-document"
        docId={activeDocumentId}
      />
    </div>
  );
}
