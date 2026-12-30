import React, { useState, useEffect } from "react";
import { api } from "../api/client.js";
import { toast } from "react-toastify";
import {
  MapPin,
  ShieldCheck,
  AlertTriangle,
  Edit2,
  LocateFixed,
  Radio,
  Sliders,
  Bell,
  Mail,
  Smartphone,
  MessageCircle,
  CheckCircle2,
  X,
  Plus,
  Loader2,
  Navigation,
  Building2,
} from "lucide-react";

function parseList(str) {
  return String(str || "")
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Biometric & Company Location Security Section (General Settings — Dedicated Tab).
 * Conforms to OmniSuite Application Page Design UI (card / card-body / 42px controls).
 * Supports per-mode alert recipient entries for Email, SMS (Arkesel), and WhatsApp (Green API).
 */
export default function BiometricLocationSecuritySection() {
  const [companies, setCompanies] = useState([]);
  const [editingCompany, setEditingCompany] = useState(null);
  const [loadingCompany, setLoadingCompany] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [faceServiceHealth, setFaceServiceHealth] = useState(null);

  const [settings, setSettings] = useState({
    match_threshold: 0.4,
    liveness_threshold: 0.7,
    require_liveness: true,
    enforce_geofence: false,
    geofence_policy: "FLAG_AND_NOTIFY",
    default_geofence_radius: 150,
    alert_email_enabled: true,
    alert_sms_enabled: false,
    alert_whatsapp_enabled: false,
    emailList: [],
    smsList: [],
    whatsappList: [],
  });

  // Per-mode input drafts
  const [draftEmail, setDraftEmail] = useState("");
  const [draftSms, setDraftSms] = useState("");
  const [draftWhatsapp, setDraftWhatsapp] = useState("");

  // Streamlined Edit Company GPS Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [savingLocation, setSavingLocation] = useState(false);
  const [locForm, setLocForm] = useState({
    latitude: "",
    longitude: "",
    allowable_distance_m: 150,
  });

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoadingCompany(true);
    try {
      const [compRes, setRes, healthRes] = await Promise.allSettled([
        api.get("/hr/biometrics/company-location"),
        api.get("/hr/biometrics/settings"),
        api.get("/hr/biometrics/health"),
      ]);

      if (compRes.status === "fulfilled") {
        const list = compRes.value.data?.companies || (compRes.value.data?.company ? [compRes.value.data.company] : []);
        setCompanies(list);
      }
      if (setRes.status === "fulfilled" && setRes.value.data?.settings) {
        const s = setRes.value.data.settings;
        const legacy = parseList(s.alert_recipients);
        const emailList = parseList(s.alert_email_recipients).length
          ? parseList(s.alert_email_recipients)
          : legacy.filter((x) => x.includes("@"));
        const smsList = parseList(s.alert_sms_recipients).length
          ? parseList(s.alert_sms_recipients)
          : legacy.filter((x) => !x.includes("@") && /\d/.test(x));
        const whatsappList = parseList(s.alert_whatsapp_recipients);

        setSettings({
          match_threshold: Number(s.recognition_threshold ?? s.match_threshold ?? 0.4),
          liveness_threshold: Number(s.liveness_threshold ?? 0.7),
          require_liveness: Boolean(s.require_liveness ?? 1),
          enforce_geofence: Boolean(s.enforce_geofence ?? 0),
          geofence_policy: s.geofence_policy || "FLAG_AND_NOTIFY",
          default_geofence_radius: Number(s.default_geofence_radius_m ?? s.default_geofence_radius ?? 150),
          alert_email_enabled: Boolean(s.alert_email_enabled ?? 1),
          alert_sms_enabled: Boolean(s.alert_sms_enabled ?? 0),
          alert_whatsapp_enabled: Boolean(s.alert_whatsapp_enabled ?? 0),
          emailList,
          smsList,
          whatsappList,
        });
      }
      if (healthRes.status === "fulfilled" && healthRes.value.data) {
        setFaceServiceHealth(healthRes.value.data.service || healthRes.value.data);
      }
    } catch (err) {
      console.warn("Error loading biometric & company location data:", err);
    } finally {
      setLoadingCompany(false);
    }
  }

  function handleOpenModal(comp) {
    if (!comp) return;
    setEditingCompany(comp);
    setLocForm({
      latitude: comp.latitude != null ? String(comp.latitude) : "",
      longitude: comp.longitude != null ? String(comp.longitude) : "",
      allowable_distance_m: Number(comp.allowable_distance_m ?? settings.default_geofence_radius ?? 150),
    });
    setModalOpen(true);
  }

  function handleDetectCurrentGPS() {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocForm((prev) => ({
          ...prev,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        }));
        toast.success("Current GPS coordinates captured.");
      },
      (err) => {
        toast.error("Could not capture GPS: " + (err.message || "Permission denied"));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  async function handleSaveCompanyLocation(e) {
    e.preventDefault();
    if (!editingCompany) return;
    setSavingLocation(true);
    try {
      await api.put("/hr/biometrics/company-location", {
        company_id: editingCompany.id,
        latitude: locForm.latitude,
        longitude: locForm.longitude,
        allowable_distance_m: Number(locForm.allowable_distance_m || 150),
      });
      toast.success(`GPS location & allowable distance saved for ${editingCompany.name}.`);
      setModalOpen(false);
      setEditingCompany(null);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update company location");
    } finally {
      setSavingLocation(false);
    }
  }

  function addEntry(listKey, value, clearFn, validator, invalidMsg) {
    const clean = String(value || "").trim();
    if (!clean) return;
    if (validator && !validator(clean)) {
      toast.warning(invalidMsg);
      return;
    }
    setSettings((prev) => {
      if (prev[listKey].includes(clean)) return prev;
      return { ...prev, [listKey]: [...prev[listKey], clean] };
    });
    clearFn("");
  }

  function removeEntry(listKey, item) {
    setSettings((prev) => ({
      ...prev,
      [listKey]: prev[listKey].filter((x) => x !== item),
    }));
  }

  async function handleSaveSettings(e) {
    if (e) e.preventDefault();
    setSavingSettings(true);
    try {
      const emailStr = settings.emailList.join(", ");
      const smsStr = settings.smsList.join(", ");
      const waStr = settings.whatsappList.join(", ");
      await api.put("/hr/biometrics/settings", {
        recognition_threshold: Number(settings.match_threshold),
        liveness_threshold: Number(settings.liveness_threshold),
        require_liveness: settings.require_liveness ? 1 : 0,
        enforce_geofence: settings.enforce_geofence ? 1 : 0,
        geofence_policy: settings.geofence_policy,
        default_geofence_radius_m: Number(settings.default_geofence_radius || 150),
        alert_email_enabled: settings.alert_email_enabled ? 1 : 0,
        alert_sms_enabled: settings.alert_sms_enabled ? 1 : 0,
        alert_whatsapp_enabled: settings.alert_whatsapp_enabled ? 1 : 0,
        alert_email_recipients: emailStr,
        alert_sms_recipients: smsStr,
        alert_whatsapp_recipients: waStr,
        alert_recipients: [...settings.emailList, ...settings.smsList].join(", "),
      });
      toast.success("Biometric security, distance, and alert settings saved successfully.");
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save settings");
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Card 1: Company Work Locations (adm_companies) */}
      <div className="card border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900">
        <div className="card-body space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/60 border border-brand-100 dark:border-brand-900 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Company Work Locations (Company Setup)
                </h2>
                <p className="text-xs text-slate-500">
                  All companies from Company Setup. Employee biometric scans are automatically compared against their company&apos;s GPS coordinates.
                </p>
              </div>
            </div>

            {faceServiceHealth?.online ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 size={14} /> Biometric AI Service Online
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                <AlertTriangle size={14} /> Biometric AI Service Offline
              </span>
            )}
          </div>

          {loadingCompany ? (
            <div className="py-6 text-center text-xs text-slate-400">Loading companies...</div>
          ) : companies.length === 0 ? (
            <div className="p-6 text-center border border-dashed rounded-xl border-slate-300 dark:border-slate-700 text-xs text-slate-400">
              No companies found in Company Setup.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 uppercase text-[10px] font-semibold">
                  <tr>
                    <th className="py-3 px-4">Company Name</th>
                    <th className="py-3 px-4">GPS Coordinates</th>
                    <th className="py-3 px-4">Allowable Distance</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {companies.map((comp) => {
                    const compHasGps = comp.latitude != null && comp.longitude != null;
                    return (
                      <tr key={comp.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {comp.name}
                            {comp.code && (
                              <span className="text-[10px] font-mono text-slate-400 ml-1.5">({comp.code})</span>
                            )}
                          </div>
                          {comp.address && <div className="text-[11px] text-slate-400">{comp.address}</div>}
                        </td>
                        <td className="py-3 px-4">
                          {compHasGps ? (
                            <a
                              href={`https://www.google.com/maps?q=${comp.latitude},${comp.longitude}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-600 hover:underline"
                            >
                              <MapPin size={12} /> {Number(comp.latitude).toFixed(6)}, {Number(comp.longitude).toFixed(6)}
                            </a>
                          ) : (
                            <span className="text-amber-600 text-[11px] inline-flex items-center gap-1">
                              <AlertTriangle size={12} /> Not Set — Click Edit GPS
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                            {comp.allowable_distance_m || settings.default_geofence_radius}m
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenModal(comp)}
                            className="btn-secondary btn-sm inline-flex items-center gap-1.5 px-3"
                          >
                            <Edit2 size={12} /> Edit GPS
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Card 2: Biometric Calibration & Distance Tuning */}
      <div className="card border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900">
        <div className="card-body space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center shrink-0">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Biometric Calibration &amp; Allowable Distance Tuning
              </h2>
              <p className="text-xs text-slate-500">
                Tune the permitted distance between company GPS and verified employee GPS, plus recognition strictness.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Allowable Distance from Company Location:{" "}
                    <strong className="text-emerald-600 font-mono">{settings.default_geofence_radius}m</strong>
                  </span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="1000"
                  step="5"
                  value={settings.default_geofence_radius}
                  onChange={(e) => setSettings({ ...settings, default_geofence_radius: Number(e.target.value) })}
                  className="w-full accent-emerald-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                  <span>5m (Strict)</span>
                  <span>150m (Standard)</span>
                  <span>500m (Campus)</span>
                  <span>1000m</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-emerald-600" /> Enforce Geofence Policy
                </span>
                <input
                  type="checkbox"
                  checked={settings.enforce_geofence}
                  onChange={(e) => setSettings({ ...settings, enforce_geofence: e.target.checked })}
                  className="rounded text-emerald-600"
                />
              </div>

              <div>
                <label className="block text-slate-500 mb-1">Out-of-Location Policy</label>
                <select
                  value={settings.geofence_policy}
                  onChange={(e) => setSettings({ ...settings, geofence_policy: e.target.value })}
                  disabled={!settings.enforce_geofence}
                  className="input w-full text-xs"
                >
                  <option value="FLAG_AND_NOTIFY">Flag as Outside Location &amp; Allow Clock-in</option>
                  <option value="STRICT_REJECT">Strict Rejection (Block Clock-in Outside Distance)</option>
                </select>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    SFace Recognition Threshold:{" "}
                    <strong className="text-emerald-600 font-mono">{Number(settings.match_threshold).toFixed(3)}</strong>
                  </span>
                  <span className="text-[11px] text-slate-400">Recommended: 0.400</span>
                </div>
                <input
                  type="range"
                  min="0.300"
                  max="0.650"
                  step="0.005"
                  value={settings.match_threshold}
                  onChange={(e) => setSettings({ ...settings, match_threshold: parseFloat(e.target.value) })}
                  className="w-full accent-emerald-600"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-200 block">
                    Require Passive Anti-Spoofing
                  </span>
                  <span className="text-[11px] text-slate-400">MiniFASNetV2 presentation attack check</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.require_liveness}
                  onChange={(e) => setSettings({ ...settings, require_liveness: e.target.checked })}
                  className="rounded text-emerald-600"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Card 3: Out-of-Location Alert Dispatch (Per-Mode Entries: Email, SMS, WhatsApp) */}
      <div className="card border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900">
        <div className="card-body space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Out-of-Location Alert Dispatch
                </h2>
                <p className="text-xs text-slate-500">
                  Enable alert channels and add recipients per mode (uses system SMTP, Arkesel SMS, and Green API WhatsApp configs).
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
            {/* Mode 1: Email */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-sky-600" /> Email Alerts
                </span>
                <input
                  type="checkbox"
                  checked={settings.alert_email_enabled}
                  onChange={(e) => setSettings({ ...settings, alert_email_enabled: e.target.checked })}
                  className="rounded text-emerald-600"
                />
              </label>

              {settings.alert_email_enabled && (
                <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-700">
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={draftEmail}
                      onChange={(e) => setDraftEmail(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addEntry("emailList", draftEmail, setDraftEmail, (v) => v.includes("@"), "Enter a valid email address");
                        }
                      }}
                      placeholder="hr@company.com"
                      className="input flex-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addEntry("emailList", draftEmail, setDraftEmail, (v) => v.includes("@"), "Enter a valid email address")
                      }
                      className="btn-secondary btn-sm px-3 inline-flex items-center gap-1"
                    >
                      <Plus size={13} /> Add
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                    {settings.emailList.length === 0 ? (
                      <span className="text-[11px] text-slate-400">No email recipients added yet.</span>
                    ) : (
                      settings.emailList.map((email) => (
                        <span
                          key={email}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px]"
                        >
                          {email}
                          <button
                            type="button"
                            onClick={() => removeEntry("emailList", email)}
                            className="text-slate-400 hover:text-rose-500"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Mode 2: SMS (Arkesel) */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-amber-600" /> SMS Alerts
                </span>
                <input
                  type="checkbox"
                  checked={settings.alert_sms_enabled}
                  onChange={(e) => setSettings({ ...settings, alert_sms_enabled: e.target.checked })}
                  className="rounded text-emerald-600"
                />
              </label>

              {settings.alert_sms_enabled && (
                <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-700">
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      value={draftSms}
                      onChange={(e) => setDraftSms(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addEntry("smsList", draftSms, setDraftSms, (v) => /\d{7,}/.test(v), "Enter a valid phone number");
                        }
                      }}
                      placeholder="+233241234567"
                      className="input flex-1 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addEntry("smsList", draftSms, setDraftSms, (v) => /\d{7,}/.test(v), "Enter a valid phone number")
                      }
                      className="btn-secondary btn-sm px-3 inline-flex items-center gap-1"
                    >
                      <Plus size={13} /> Add
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                    {settings.smsList.length === 0 ? (
                      <span className="text-[11px] text-slate-400">No SMS phone numbers added yet.</span>
                    ) : (
                      settings.smsList.map((phone) => (
                        <span
                          key={phone}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px]"
                        >
                          {phone}
                          <button
                            type="button"
                            onClick={() => removeEntry("smsList", phone)}
                            className="text-slate-400 hover:text-rose-500"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Mode 3: WhatsApp (Green API) */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-emerald-600" /> WhatsApp Alerts
                </span>
                <input
                  type="checkbox"
                  checked={settings.alert_whatsapp_enabled}
                  onChange={(e) => setSettings({ ...settings, alert_whatsapp_enabled: e.target.checked })}
                  className="rounded text-emerald-600"
                />
              </label>

              {settings.alert_whatsapp_enabled && (
                <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-700">
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      value={draftWhatsapp}
                      onChange={(e) => setDraftWhatsapp(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addEntry("whatsappList", draftWhatsapp, setDraftWhatsapp, (v) => /\d{7,}/.test(v), "Enter a valid WhatsApp number");
                        }
                      }}
                      placeholder="+233241234567"
                      className="input flex-1 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addEntry("whatsappList", draftWhatsapp, setDraftWhatsapp, (v) => /\d{7,}/.test(v), "Enter a valid WhatsApp number")
                      }
                      className="btn-secondary btn-sm px-3 inline-flex items-center gap-1"
                    >
                      <Plus size={13} /> Add
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                    {settings.whatsappList.length === 0 ? (
                      <span className="text-[11px] text-slate-400">No WhatsApp numbers added yet.</span>
                    ) : (
                      settings.whatsappList.map((phone) => (
                        <span
                          key={phone}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px]"
                        >
                          {phone}
                          <button
                            type="button"
                            onClick={() => removeEntry("whatsappList", phone)}
                            className="text-slate-400 hover:text-rose-500"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleSaveSettings}
              disabled={savingSettings}
              className="btn-primary text-xs inline-flex items-center gap-2 px-5"
            >
              {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Save Biometric, Distance &amp; Alert Settings
            </button>
          </div>
        </div>
      </div>

      {/* Streamlined Edit Company GPS Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-sm text-slate-800 dark:text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-600" />
                Company GPS Location &amp; Distance
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveCompanyLocation} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-500 mb-1">Company (from Company Setup)</label>
                <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 font-semibold text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700">
                  {editingCompany?.name || "Company"}
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                    <Navigation size={12} className="text-emerald-600" /> GPS Coordinates
                  </span>
                  <button
                    type="button"
                    onClick={handleDetectCurrentGPS}
                    className="text-[11px] font-semibold text-emerald-600 hover:underline flex items-center gap-1"
                  >
                    <LocateFixed size={12} /> Use My Current GPS
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      value={locForm.latitude}
                      onChange={(e) => setLocForm({ ...locForm, latitude: e.target.value })}
                      placeholder="e.g. 5.603717"
                      className="input w-full text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      value={locForm.longitude}
                      onChange={(e) => setLocForm({ ...locForm, longitude: e.target.value })}
                      placeholder="e.g. -0.186964"
                      className="input w-full text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Allowable Distance (Meters): <strong>{locForm.allowable_distance_m}m</strong>
                  </label>
                  <input
                    type="range"
                    min="5"
                    max="1000"
                    step="5"
                    value={locForm.allowable_distance_m}
                    onChange={(e) => setLocForm({ ...locForm, allowable_distance_m: Number(e.target.value) })}
                    className="w-full accent-emerald-600"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                    <span>5m (Strict)</span>
                    <span>150m (Standard)</span>
                    <span>500m (Campus)</span>
                    <span>1000m</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary text-xs px-4">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingLocation}
                  className="btn-primary text-xs inline-flex items-center gap-1.5 px-4"
                >
                  {savingLocation && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Update Location
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
