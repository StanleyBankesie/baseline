import React, { useCallback, useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Plus, UserPlus } from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";

const STAGES = ["ENQUIRY", "VIEWING", "APPLICATION", "SCREENING", "OFFER", "ACCEPTED", "CONVERTED", "REJECTED"];

export default function LettingPipelineTab({ properties = [], spaces = [], onConverted }) {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [stageFilter, setStageFilter] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [convertTarget, setConvertTarget] = useState(null);

  const [form, setForm] = useState({
    property_id: "",
    space_id: "",
    applicant_type: "INDIVIDUAL",
    applicant_name: "",
    applicant_email: "",
    applicant_phone: "",
    stage: "ENQUIRY",
    viewing_date: "",
    desired_move_in: "",
    offered_rent: "",
    guarantor_name: "",
    guarantor_phone: "",
    notes: "",
  });

  const [convertForm, setConvertForm] = useState({
    lease_start_date: new Date().toISOString().slice(0, 10),
    lease_end_date: "",
    monthly_rent: "",
    security_deposit: "0",
    billing_frequency: "MONTHLY",
  });

  const fetchApps = useCallback(async () => {
    setLoading(true);
    try {
      const url = stageFilter
        ? `/property-management/pm/letting-applications?stage=${encodeURIComponent(stageFilter)}`
        : "/property-management/pm/letting-applications";
      const res = await api.get(url);
      setApplications(res.data?.data || []);
    } catch {
      setApplications([]);
    } finally {
      setLoading(false);
    }
  }, [stageFilter]);

  useEffect(() => {
    fetchApps();
  }, [fetchApps]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post("/property-management/pm/letting-applications", form);
      toast.success("Letting enquiry / application recorded");
      setShowModal(false);
      setForm({
        property_id: "",
        space_id: "",
        applicant_type: "INDIVIDUAL",
        applicant_name: "",
        applicant_email: "",
        applicant_phone: "",
        stage: "ENQUIRY",
        viewing_date: "",
        desired_move_in: "",
        offered_rent: "",
        guarantor_name: "",
        guarantor_phone: "",
        notes: "",
      });
      fetchApps();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save application");
    }
  };

  const handleStageChange = async (id, nextStage) => {
    try {
      await api.put(`/property-management/pm/letting-applications/${id}`, { stage: nextStage });
      toast.success(`Stage updated to ${nextStage}`);
      fetchApps();
    } catch {
      toast.error("Failed to update stage");
    }
  };

  const handleConvert = async (e) => {
    e.preventDefault();
    if (!convertTarget) return;
    try {
      await api.post(`/property-management/pm/letting-applications/${convertTarget.id}/convert`, convertForm);
      toast.success("Applicant converted to active tenant & lease!");
      setConvertTarget(null);
      fetchApps();
      onConverted?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Conversion failed");
    }
  };

  const vacantSpaces = spaces.filter(
    (s) =>
      (!form.property_id || String(s.property_id) === String(form.property_id)) &&
      String(s.status || "").toUpperCase() !== "OCCUPIED"
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <select
            className="select select-bordered select-sm"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
          >
            <option value="">All Pipeline Stages ({applications.length})</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="btn btn-primary btn-sm gap-1.5">
          <Plus size={14} /> New Enquiry / Application
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">App No</th>
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Property / Unit</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3 text-right">Offered Rent</th>
                <th className="px-4 py-3">Desired Move-In</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {applications.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-xs text-slate-400">
                    {loading ? "Loading letting pipeline..." : "No letting enquiries or applications yet."}
                  </td>
                </tr>
              ) : (
                applications.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono text-xs">{a.application_no}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{a.applicant_name}</div>
                      <div className="text-xs text-slate-500">{a.applicant_phone || a.applicant_email || "—"}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {a.property_name || "—"} {a.space_name ? `• ${a.space_name}` : ""}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        disabled={a.stage === "CONVERTED"}
                        className="select select-bordered select-xs"
                        value={a.stage}
                        onChange={(e) => handleStageChange(a.id, e.target.value)}
                      >
                        {STAGES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs">
                      {Number(a.offered_rent || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {a.desired_move_in ? String(a.desired_move_in).slice(0, 10) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {a.stage === "CONVERTED" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                          <CheckCircle2 size={13} /> Converted
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setConvertTarget(a);
                            setConvertForm({
                              lease_start_date: a.desired_move_in
                                ? String(a.desired_move_in).slice(0, 10)
                                : new Date().toISOString().slice(0, 10),
                              lease_end_date: "",
                              monthly_rent: String(a.offered_rent || 0),
                              security_deposit: "0",
                              billing_frequency: "MONTHLY",
                            });
                          }}
                          className="btn btn-xs btn-primary gap-1"
                        >
                          <UserPlus size={12} /> Convert to Lease <ArrowRight size={11} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full border border-slate-200 dark:border-slate-700 p-6 space-y-4">
            <h3 className="text-base font-bold">New Letting Enquiry / Application</h3>
            <form onSubmit={handleCreate} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Property *</label>
                  <select
                    required
                    className="select select-bordered select-sm w-full"
                    value={form.property_id}
                    onChange={(e) => setForm((f) => ({ ...f, property_id: e.target.value, space_id: "" }))}
                  >
                    <option value="">Select Property...</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>{p.property_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Vacant Unit / Space</label>
                  <select
                    className="select select-bordered select-sm w-full"
                    value={form.space_id}
                    onChange={(e) => setForm((f) => ({ ...f, space_id: e.target.value }))}
                  >
                    <option value="">Any / Whole Property</option>
                    {vacantSpaces.map((s) => (
                      <option key={s.id} value={s.id}>{s.space_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Applicant Name *</label>
                  <input
                    required
                    className="input input-bordered input-sm w-full"
                    value={form.applicant_name}
                    onChange={(e) => setForm((f) => ({ ...f, applicant_name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Applicant Phone</label>
                  <input
                    className="input input-bordered input-sm w-full"
                    value={form.applicant_phone}
                    onChange={(e) => setForm((f) => ({ ...f, applicant_phone: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Offered Monthly Rent</label>
                  <input
                    type="number"
                    className="input input-bordered input-sm w-full"
                    value={form.offered_rent}
                    onChange={(e) => setForm((f) => ({ ...f, offered_rent: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Desired Move-In Date</label>
                  <input
                    type="date"
                    className="input input-bordered input-sm w-full"
                    value={form.desired_move_in}
                    onChange={(e) => setForm((f) => ({ ...f, desired_move_in: e.target.value }))}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-ghost btn-sm">Cancel</button>
                <button type="submit" className="btn btn-primary btn-sm">Save Application</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {convertTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-700 p-6 space-y-4">
            <h3 className="text-base font-bold">Convert {convertTarget.applicant_name} to Lease</h3>
            <form onSubmit={handleConvert} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Lease Start Date *</label>
                <input
                  type="date"
                  required
                  className="input input-bordered input-sm w-full"
                  value={convertForm.lease_start_date}
                  onChange={(e) => setConvertForm((f) => ({ ...f, lease_start_date: e.target.value }))}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Lease End Date</label>
                <input
                  type="date"
                  className="input input-bordered input-sm w-full"
                  value={convertForm.lease_end_date}
                  onChange={(e) => setConvertForm((f) => ({ ...f, lease_end_date: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Monthly Rent</label>
                  <input
                    type="number"
                    className="input input-bordered input-sm w-full"
                    value={convertForm.monthly_rent}
                    onChange={(e) => setConvertForm((f) => ({ ...f, monthly_rent: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Security Deposit</label>
                  <input
                    type="number"
                    className="input input-bordered input-sm w-full"
                    value={convertForm.security_deposit}
                    onChange={(e) => setConvertForm((f) => ({ ...f, security_deposit: e.target.value }))}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setConvertTarget(null)} className="btn btn-ghost btn-sm">Cancel</button>
                <button type="submit" className="btn btn-primary btn-sm">Activate Lease</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
