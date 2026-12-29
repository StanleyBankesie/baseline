import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, FileCode2, Plus, Printer, Save } from "lucide-react";
import DOMPurify from "dompurify";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";

function escapeHtmlText(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export default function PropertyTemplatesPage({ embedded = false }) {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [properties, setProperties] = useState([]);
  const [selectedTpl, setSelectedTpl] = useState(null);
  const [selectedTenantId, setSelectedTenantId] = useState("");
  const [form, setForm] = useState({ template_name: "", template_type: "LEASE_AGREEMENT", body_html: "" });

  const loadData = useCallback(async () => {
    const [tplRes, tRes, pRes] = await Promise.all([
      api.get("/property-management/pm/templates").catch(() => ({ data: { data: [] } })),
      api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
      api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
    ]);
    const list = tplRes.data?.data || [];
    setTemplates(list);
    setTenants(tRes.data?.data || []);
    setProperties(pRes.data?.data || []);
    if (list.length > 0 && !selectedTpl) {
      setSelectedTpl(list[0]);
      setForm({ template_name: list[0].template_name, template_type: list[0].template_type, body_html: list[0].body_html });
    }
  }, [selectedTpl]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await api.post("/property-management/pm/templates", { id: selectedTpl?.id, ...form });
      toast.success("Template saved");
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save template");
    }
  };

  const renderPreviewHtml = () => {
    const tenant = tenants.find((t) => String(t.id) === String(selectedTenantId)) || tenants[0] || {};
    const prop = properties.find((p) => String(p.id) === String(tenant.property_id)) || {};
    const replacements = {
      "{{today}}": new Date().toISOString().slice(0, 10),
      "{{company_name}}": "Property Management Office",
      "{{tenant_name}}": tenant.tenant_name || "[Tenant Name]",
      "{{property_name}}": prop.property_name || tenant.property_name || "[Property Name]",
      "{{space_name}}": tenant.occupied_rooms_or_units || "[Unit]",
      "{{lease_ref}}": tenant.lease_ref || "LSE-XXXX",
      "{{lease_start_date}}": tenant.lease_start_date ? String(tenant.lease_start_date).slice(0, 10) : "—",
      "{{lease_end_date}}": tenant.lease_end_date ? String(tenant.lease_end_date).slice(0, 10) : "—",
      "{{monthly_rent}}": Number(tenant.monthly_rent || 0).toLocaleString(),
      "{{security_deposit}}": Number(tenant.security_deposit || 0).toLocaleString(),
      "{{escalation_pct}}": tenant.escalation_pct ?? 0,
      "{{payment_due_day}}": tenant.payment_due_day ?? 5,
    };
    let html = form.body_html || "";
    Object.entries(replacements).forEach(([k, v]) => {
      html = html.split(k).join(escapeHtmlText(v));
    });
    return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          {!embedded && (
            <button type="button" onClick={() => navigate("/property-management")} className="btn btn-secondary btn-sm">
              <ArrowLeft size={16} /> Back
            </button>
          )}
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCode2 className="w-6 h-6 text-indigo-500" /> Lease &amp; Notice Templates
            </h1>
            <p className="text-xs text-slate-500">Customize lease agreements, renewal addenda, arrears notices, and handover certificates with live merge tags.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedTpl(null);
              setForm({ template_name: "New Template", template_type: "LEASE_AGREEMENT", body_html: "<h2>DOCUMENT TITLE</h2>\n<p>Tenant: {{tenant_name}}</p>" });
            }}
            className="btn btn-outline btn-sm gap-1"
          >
            <Plus size={14} /> New Template
          </button>
          <button type="button" onClick={() => window.print()} className="btn btn-secondary btn-sm gap-1">
            <Printer size={14} /> Print / PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Templates</h3>
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSelectedTpl(t);
                setForm({ template_name: t.template_name, template_type: t.template_type, body_html: t.body_html });
              }}
              className={`w-full text-left p-3 rounded-xl border text-xs transition ${
                selectedTpl?.id === t.id
                  ? "border-brand-500 bg-brand-50 dark:bg-brand-950/30 font-bold"
                  : "border-slate-200 dark:border-slate-800"
              }`}
            >
              <div>{t.template_name}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">{t.template_type}</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2 space-y-4">
          <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required className="input w-full text-xs" value={form.template_name} onChange={(e) => setForm((f) => ({ ...f, template_name: e.target.value }))} />
              <select className="input w-full text-xs" value={form.template_type} onChange={(e) => setForm((f) => ({ ...f, template_type: e.target.value }))}>
                <option value="LEASE_AGREEMENT">Lease Agreement</option>
                <option value="RENEWAL_ADDENDUM">Renewal Addendum</option>
                <option value="ARREARS_NOTICE">Arrears Notice</option>
                <option value="TERMINATION_NOTICE">Termination Notice</option>
                <option value="HANDOVER_CERTIFICATE">Handover Certificate</option>
              </select>
            </div>
            <textarea rows={7} className="input w-full font-mono text-xs" value={form.body_html} onChange={(e) => setForm((f) => ({ ...f, body_html: e.target.value }))} />
            <div className="flex justify-between items-center">
              <span className="text-[11px] text-slate-400">Tags: {"{{tenant_name}}"}, {"{{property_name}}"}, {"{{space_name}}"}, {"{{monthly_rent}}"}, {"{{lease_ref}}"}</span>
              <button type="submit" className="btn btn-primary btn-sm gap-1"><Save size={14} /> Save Template</button>
            </div>
          </form>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Live Merge Preview</span>
              <select className="input text-xs" value={selectedTenantId} onChange={(e) => setSelectedTenantId(e.target.value)}>
                <option value="">-- Preview with First Tenant --</option>
                {tenants.map((t) => <option key={t.id} value={t.id}>{t.tenant_name}</option>)}
              </select>
            </div>
            <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: renderPreviewHtml() }} />
          </div>
        </div>
      </div>
    </div>
  );
}
