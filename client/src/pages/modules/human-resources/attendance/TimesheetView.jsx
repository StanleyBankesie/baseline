/**
 * @fileoverview TimesheetView — Full-screen Timesheet Entry & Biometric Sync page.
 * Syncs automatically with Biometric Attendance 2.0 (clock-in/clock-out, GPS location, face verification).
 */

import React, { useEffect, useState, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client.js";
import { toast } from "react-toastify";
import FaceCaptureModal from "@/components/common/FaceCaptureModal";
import FingerprintCaptureModal from "@/components/common/FingerprintCaptureModal";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";
import {
  Clock,
  MapPin,
  Camera,
  Fingerprint,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  RefreshCw,
  Save,
  LocateFixed,
} from "lucide-react";

function formatTimeHHMM(dtVal) {
  if (!dtVal) return "";
  const d = new Date(dtVal);
  if (Number.isNaN(d.getTime())) {
    const m = String(dtVal).match(/(\d{2}:\d{2})/);
    return m ? m[1] : "";
  }
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export default function TimesheetView({ onSuccess }) {
  const [employees, setEmployees] = useState([]);
  const [recentTimesheets, setRecentTimesheets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [syncingAtt, setSyncingAtt] = useState(false);
  const [regularWorkingHours, setRegularWorkingHours] = useState(8);

  const [showFaceModal, setShowFaceModal] = useState(false);
  const [showFingerprintModal, setShowFingerprintModal] = useState(false);
  const [biometricTab, setBiometricTab] = useState("face");

  const [syncedAttendance, setSyncedAttendance] = useState(null);
  const [faceVerification, setFaceVerification] = useState({
    verified: false,
    confidence: null,
    verifiedAt: null,
  });
  const [fingerprintVerification, setFingerprintVerification] = useState({
    verified: false,
    confidence: null,
    verifiedAt: null,
  });

  const [form, setForm] = useState({
    employee_id: "",
    work_date: new Date().toISOString().slice(0, 10),
    time_in: "",
    time_out: "",
    hours_worked: "0.00",
    overtime_hours: "0.00",
    short_hours: "0.00",
    location_gps: "",
    remarks: "",
    on_leave: false,
  });

  const loadRecentTimesheets = useCallback(async () => {
    try {
      const res = await api.get("/hr/timesheets");
      setRecentTimesheets((res.data?.items || []).slice(0, 20));
    } catch {}
  }, []);

  const getCurrentLocation = useCallback(() => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setForm((prev) => ({
            ...prev,
            location_gps: `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`,
          }));
        },
        () => {},
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 }
      );
    }
  }, []);

  useEffect(() => {
    api
      .get("/hr/employees?status=ALL")
      .then((res) => setEmployees(res.data?.items || []))
      .catch(() => {});
    api
      .get("/hr/setup/parameters")
      .then((res) => {
        const wh = (res?.data?.items || []).find((p) => p.param_key === "REGULAR_WORKING_HOURS");
        if (wh) setRegularWorkingHours(Number(wh.param_value) || 8);
      })
      .catch(() => {});
    loadRecentTimesheets();
    getCurrentLocation();
  }, [getCurrentLocation, loadRecentTimesheets]);

  const selectedEmployee = useMemo(
    () => employees.find((e) => String(e.id) === String(form.employee_id)) || null,
    [employees, form.employee_id]
  );

  const hasFaceEnrolled = Boolean(
    selectedEmployee?.biometric_enrolled || selectedEmployee?.face_registered_at
  );
  const hasFingerprintEnrolled = Boolean(selectedEmployee?.fingerprint_template);

  // Auto-sync existing Biometric / Attendance clock-in & clock-out when employee or work_date changes
  const syncFromAttendance = useCallback(async (empId, workDate) => {
    if (!empId || !workDate) {
      setSyncedAttendance(null);
      return;
    }
    setSyncingAtt(true);
    try {
      const res = await api.get("/hr/attendance", {
        params: { employee_id: empId, from_date: workDate, to_date: workDate },
      });
      const rec = (res.data?.items || [])[0] || null;
      setSyncedAttendance(rec);
      if (rec) {
        const tIn = formatTimeHHMM(rec.clock_in);
        const tOut = formatTimeHHMM(rec.clock_out);
        const gps =
          rec.latitude != null && rec.longitude != null
            ? `${Number(rec.latitude).toFixed(6)}, ${Number(rec.longitude).toFixed(6)}`
            : "";

        setForm((prev) => ({
          ...prev,
          time_in: tIn || prev.time_in,
          time_out: tOut || prev.time_out,
          location_gps: gps || prev.location_gps,
          on_leave: rec.status === "ON_LEAVE",
          remarks: rec.remarks || prev.remarks,
        }));

        if (rec.face_verified) {
          setFaceVerification({
            verified: true,
            confidence: rec.face_confidence ? Number(rec.face_confidence) : 95,
            verifiedAt: tIn || "Synced",
          });
        }
      }
    } catch {
      setSyncedAttendance(null);
    } finally {
      setSyncingAtt(false);
    }
  }, []);

  useEffect(() => {
    if (form.employee_id && form.work_date) {
      syncFromAttendance(form.employee_id, form.work_date);
    }
  }, [form.employee_id, form.work_date, syncFromAttendance]);

  // Live Regular / Overtime / Short hours calculation
  useEffect(() => {
    if (form.on_leave) {
      setForm((prev) => ({
        ...prev,
        hours_worked: "0.00",
        overtime_hours: "0.00",
        short_hours: "0.00",
      }));
      return;
    }
    if (form.time_in && form.time_out) {
      const start = new Date(`2000-01-01T${form.time_in}`);
      const end = new Date(`2000-01-01T${form.time_out}`);
      if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
        let diff = (end - start) / (1000 * 60 * 60);
        if (diff < 0) diff += 24;
        const regular = Math.min(diff, regularWorkingHours);
        const ot = Math.max(0, diff - regularWorkingHours);
        const short = Math.max(0, regularWorkingHours - diff);
        setForm((prev) => ({
          ...prev,
          hours_worked: regular.toFixed(2),
          overtime_hours: ot.toFixed(2),
          short_hours: short.toFixed(2),
        }));
      }
    }
  }, [form.time_in, form.time_out, form.on_leave, regularWorkingHours]);

  const handleEmployeeChange = (empId) => {
    setForm((prev) => ({ ...prev, employee_id: empId, time_in: "", time_out: "", remarks: "" }));
    setSyncedAttendance(null);
    setFaceVerification({ verified: false, confidence: null, verifiedAt: null });
    setFingerprintVerification({ verified: false, confidence: null, verifiedAt: null });

    const emp = employees.find((e) => String(e.id) === String(empId));
    if (emp && emp.fingerprint_template && !(emp.biometric_enrolled || emp.face_registered_at)) {
      setBiometricTab("fingerprint");
    } else {
      setBiometricTab("face");
    }
  };

  const handleFaceVerified = ({ confidence, verified }) => {
    setFaceVerification({
      verified: Boolean(verified),
      confidence: confidence || null,
      verifiedAt: new Date().toLocaleTimeString(),
    });
    if (verified) {
      toast.success(`Face identity verified (${confidence || 95}% match)`);
      // Auto-populate current time if time_in is empty
      const nowHHMM = formatTimeHHMM(new Date());
      setForm((prev) => ({
        ...prev,
        time_in: prev.time_in || nowHHMM,
        time_out: prev.time_in && !prev.time_out ? nowHHMM : prev.time_out,
      }));
    } else {
      toast.warn("Face biometric verification did not pass.");
    }
  };

  const handleFingerprintVerified = ({ confidence, verified }) => {
    setFingerprintVerification({
      verified: Boolean(verified),
      confidence: confidence || null,
      verifiedAt: new Date().toLocaleTimeString(),
    });
    if (verified) toast.success(`Fingerprint verified (${confidence}% match)`);
    else toast.warn("Fingerprint verification did not pass.");
  };

  const stampNow = (field) => {
    setForm((prev) => ({ ...prev, [field]: formatTimeHHMM(new Date()) }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.employee_id) return toast.error("Please select an employee");

    const isVerified = faceVerification.verified || fingerprintVerification.verified;
    const hasAnyBio = hasFaceEnrolled || hasFingerprintEnrolled;

    if (hasAnyBio && !isVerified && !form.on_leave) {
      const proceed = window.confirm(
        "Biometric verification has not been completed for this employee. Save timesheet without biometric confirmation?"
      );
      if (!proceed) {
        if (biometricTab === "fingerprint" && hasFingerprintEnrolled) setShowFingerprintModal(true);
        else if (hasFaceEnrolled) setShowFaceModal(true);
        return;
      }
    }

    setLoading(true);
    try {
      let bioType = "NONE";
      if (faceVerification.verified && fingerprintVerification.verified) bioType = "BOTH";
      else if (faceVerification.verified) bioType = "FACIAL_RECOGNITION";
      else if (fingerprintVerification.verified) bioType = "FINGERPRINT";

      await api.post("/hr/timesheets", {
        ...form,
        hours_worked: Number(form.hours_worked || 0),
        overtime_hours: Number(form.overtime_hours || 0),
        short_hours: Number(form.short_hours || 0),
        face_verified: faceVerification.verified ? 1 : 0,
        face_confidence: faceVerification.confidence || null,
        fingerprint_verified: fingerprintVerification.verified ? 1 : 0,
        fingerprint_confidence: fingerprintVerification.confidence || null,
        biometric_type: bioType,
      });

      toast.success("Timesheet saved and synced with attendance.");
      loadRecentTimesheets();
      if (onSuccess) onSuccess();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save timesheet");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <Link
            to="/human-resources"
            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 mb-0.5"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Back to Human Resources
          </Link>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className="w-5 h-5 text-emerald-600" /> Timesheet Entry &amp; Biometric Verification
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/human-resources/biometric-clock" className="btn-primary btn-sm inline-flex items-center gap-1.5 px-3">
            <Camera className="w-3.5 h-3.5" /> Biometric Clock
          </Link>
          <Link to="/human-resources/attendance" className="btn-secondary btn-sm px-3">
            Attendance Dashboard
          </Link>
        </div>
      </div>

      {/* Main Two-Column Full-Screen Form */}
      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Entry Form */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 uppercase text-[11px] mb-1">
                Employee <span className="text-rose-500">*</span>
              </label>
              <select
                required
                className="input w-full"
                value={form.employee_id}
                onChange={(e) => handleEmployeeChange(e.target.value)}
              >
                <option value="">-- Select Employee --</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.emp_code} — {e.first_name} {e.last_name}
                    {e.biometric_enrolled || e.face_registered_at ? " (Face Enrolled)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 uppercase text-[11px] mb-1">
                Work Date <span className="text-rose-500">*</span>
              </label>
              <AntDateTimeInput
                type="date"
                className="input w-full"
                value={form.work_date}
                onChange={(e) => setForm({ ...form, work_date: e.target.value })}
              />
            </div>
          </div>

          {/* Synced Attendance Status Pill */}
          {syncedAttendance && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-4 h-4" /> Synced from Attendance ({syncedAttendance.status})
              </span>
              {syncedAttendance.location_status === "IN_LOCATION" && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                  At Work {syncedAttendance.location_distance_meters != null ? `(${syncedAttendance.location_distance_meters}m)` : ""}
                </span>
              )}
              {syncedAttendance.location_status === "OUT_OF_LOCATION" && (
                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                  Outside Location {syncedAttendance.location_distance_meters != null ? `(${syncedAttendance.location_distance_meters}m)` : ""}
                </span>
              )}
            </div>
          )}

          <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.on_leave}
              onChange={(e) => setForm({ ...form, on_leave: e.target.checked })}
              className="rounded text-emerald-600"
            />
            <span className="font-medium text-slate-700 dark:text-slate-200">
              Employee On Leave / Vacation / Official Off
            </span>
          </label>

          {/* Time In / Time Out */}
          {!form.on_leave && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 uppercase text-[11px]">
                    Time In <span className="text-rose-500">*</span>
                  </label>
                  <button type="button" onClick={() => stampNow("time_in")} className="text-[11px] text-emerald-600 hover:underline font-semibold">
                    Set Now
                  </button>
                </div>
                <input
                  type="time"
                  required={!form.on_leave}
                  className="input w-full font-mono"
                  value={form.time_in}
                  onChange={(e) => setForm({ ...form, time_in: e.target.value })}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 uppercase text-[11px]">
                    Time Out
                  </label>
                  <button type="button" onClick={() => stampNow("time_out")} className="text-[11px] text-emerald-600 hover:underline font-semibold">
                    Set Now
                  </button>
                </div>
                <input
                  type="time"
                  className="input w-full font-mono"
                  value={form.time_out}
                  onChange={(e) => setForm({ ...form, time_out: e.target.value })}
                />
              </div>
            </div>
          )}

          {/* Computed Hours Summary */}
          <div className="grid grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-center">
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Regular</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">{form.hours_worked} hrs</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-emerald-600">Overtime</div>
              <div className="text-sm font-bold text-emerald-600">{form.overtime_hours} hrs</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-amber-600">Short</div>
              <div className="text-sm font-bold text-amber-600">{form.short_hours} hrs</div>
            </div>
          </div>

          {/* GPS Location */}
          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 uppercase text-[11px] mb-1">
              Location (GPS Coordinates)
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  className="input w-full pl-9 font-mono"
                  placeholder="Coordinates (e.g. 5.554500, -0.190200)"
                  value={form.location_gps}
                  onChange={(e) => setForm({ ...form, location_gps: e.target.value })}
                />
              </div>
              <button
                type="button"
                onClick={getCurrentLocation}
                className="btn-secondary px-3 inline-flex items-center gap-1.5"
              >
                <LocateFixed className="w-4 h-4 text-emerald-600" /> GPS
              </button>
            </div>
          </div>

          {/* Remarks */}
          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 uppercase text-[11px] mb-1">
              Remarks / Task Details
            </label>
            <textarea
              rows={2}
              className="input w-full"
              placeholder="Optional notes or tasks completed..."
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] text-slate-400">
              {syncingAtt ? "Syncing attendance..." : "Saves to Timesheets & syncs Attendance"}
            </span>
            <button type="submit" disabled={loading} className="btn-primary text-xs px-5 inline-flex items-center gap-1.5">
              <Save className="w-4 h-4" /> {loading ? "Saving..." : "Save Timesheet"}
            </button>
          </div>
        </div>

        {/* Right: Biometric Verification Panel */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between space-y-4 text-xs">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Biometric Verification</h2>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBiometricTab("face")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                    biometricTab === "face" ? "bg-[#0E3646] text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600"
                  }`}
                >
                  Face
                </button>
                <button
                  type="button"
                  onClick={() => setBiometricTab("fingerprint")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                    biometricTab === "fingerprint" ? "bg-[#0E3646] text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600"
                  }`}
                >
                  Fingerprint
                </button>
              </div>
            </div>

            {!selectedEmployee ? (
              <div className="py-12 text-center border border-dashed rounded-xl border-slate-200 dark:border-slate-700 text-slate-400">
                Select an employee on the left to verify biometric credentials.
              </div>
            ) : biometricTab === "face" ? (
              !hasFaceEnrolled ? (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
                  <div className="font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> Face Biometrics Not Enrolled
                  </div>
                  <p className="text-amber-700 dark:text-amber-300 text-[11px]">
                    {selectedEmployee.first_name} {selectedEmployee.last_name} does not have an active facial template yet.
                  </p>
                  <Link
                    to="/human-resources/biometric-enrollment"
                    className="btn-secondary btn-sm inline-flex items-center gap-1.5 px-3"
                  >
                    Enroll Employee Now
                  </Link>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3 text-center">
                  {faceVerification.verified ? (
                    <>
                      <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                      <div className="font-bold text-emerald-700 dark:text-emerald-400">
                        Face Identity Verified ({faceVerification.confidence || 95}%)
                      </div>
                      <div className="text-[11px] text-slate-400">Confirmed at {faceVerification.verifiedAt}</div>
                    </>
                  ) : (
                    <>
                      <Camera className="w-9 h-9 text-slate-400 mx-auto" />
                      <div className="font-semibold text-slate-700 dark:text-slate-200">
                        Ready for Automatic Face Verification
                      </div>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowFaceModal(true)}
                    className="btn-primary w-full text-xs py-2.5 inline-flex items-center justify-center gap-1.5"
                  >
                    <Camera className="w-4 h-4" />
                    {faceVerification.verified ? "Re-verify Face" : "Verify Face Automatically"}
                  </button>
                </div>
              )
            ) : !hasFingerprintEnrolled ? (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300">
                No fingerprint template enrolled for this employee.
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3 text-center">
                <Fingerprint className="w-9 h-9 text-emerald-600 mx-auto" />
                {fingerprintVerification.verified && (
                  <div className="font-bold text-emerald-700">
                    Fingerprint Verified ({fingerprintVerification.confidence}%)
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setShowFingerprintModal(true)}
                  className="btn-primary w-full text-xs py-2.5"
                >
                  Verify Fingerprint
                </button>
              </div>
            )}
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700 text-[11px] text-slate-500">
            Biometric verification status, Time In/Out, and GPS coordinates are synced automatically between Timesheets and Attendance.
          </div>
        </div>
      </form>

      {/* Recent Synced Timesheets Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Recent Timesheets
          </h3>
          <button type="button" onClick={loadRecentTimesheets} className="btn-secondary btn-sm btn-icon" title="Refresh">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-800/60 uppercase font-semibold text-[10px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Employee</th>
                <th className="px-4 py-2.5">Regular</th>
                <th className="px-4 py-2.5">Overtime</th>
                <th className="px-4 py-2.5">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTimesheets.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    No timesheet entries recorded yet.
                  </td>
                </tr>
              ) : (
                recentTimesheets.map((ts) => (
                  <tr key={ts.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-[11px]">
                      {ts.work_date ? new Date(ts.work_date).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                      {ts.first_name ? `${ts.first_name} ${ts.last_name}` : `Emp #${ts.employee_id}`}
                    </td>
                    <td className="px-4 py-2.5 font-mono">{Number(ts.hours_worked || 0).toFixed(2)}h</td>
                    <td className="px-4 py-2.5 font-mono text-emerald-600">{Number(ts.overtime_hours || 0).toFixed(2)}h</td>
                    <td className="px-4 py-2.5 text-[11px] text-slate-500 max-w-md truncate">{ts.remarks || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Automatic Face Verification Modal (Biometric 2.0) */}
      {showFaceModal && (
        <FaceCaptureModal
          open={showFaceModal}
          onClose={() => setShowFaceModal(false)}
          onCapture={handleFaceVerified}
          mode="verify"
          employeeId={selectedEmployee?.id}
          employeeName={
            selectedEmployee ? `${selectedEmployee.first_name || ""} ${selectedEmployee.last_name || ""}`.trim() : "Employee"
          }
        />
      )}

      {/* Fingerprint Verification Modal */}
      {showFingerprintModal && (
        <FingerprintCaptureModal
          open={showFingerprintModal}
          onClose={() => setShowFingerprintModal(false)}
          onCapture={handleFingerprintVerified}
          mode="verify"
          enrolledTemplate={selectedEmployee?.fingerprint_template}
          enrolledPhoto={selectedEmployee?.fingerprint_photo}
          employeeName={
            selectedEmployee ? `${selectedEmployee.first_name || ""} ${selectedEmployee.last_name || ""}`.trim() : "Employee"
          }
        />
      )}
    </div>
  );
}
