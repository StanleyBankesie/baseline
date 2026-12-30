import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  UserCheck,
  Search,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Trash2,
  History,
  ChevronLeft,
  ArrowRight,
  Ban,
  Camera,
} from "lucide-react";
import { api } from "@/api/client.js";
import { toast } from "react-toastify";
import Modal from "@/components/Modal";
import AutoFaceScanner from "@/components/biometric/AutoFaceScanner";

/**
 * OmniSuite Biometric Attendance 2.0 — Employee Facial Enrollment & Management.
 * Links directly to existing hr_employees; never creates a duplicate employee DB.
 */
export default function BiometricEnrollmentPage() {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Active enrollment workflow
  const [selectedEmp, setSelectedEmp] = useState(null);
  const [isReEnroll, setIsReEnroll] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [reEnrollReason, setReEnrollReason] = useState("");
  const [scannerStarted, setScannerStarted] = useState(false);
  const [enrollResult, setEnrollResult] = useState(null);

  // History modal
  const [historyModal, setHistoryModal] = useState({ open: false, employee: null, data: null });

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/hr/biometrics/enrollments", {
        params: { q: search || undefined, status: statusFilter },
      });
      setEmployees(res.data?.items || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load employees for biometric enrollment");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const openEnrollmentFor = (emp, replace = false) => {
    setSelectedEmp(emp);
    setIsReEnroll(replace);
    setConsentGiven(false);
    setReEnrollReason("");
    setScannerStarted(false);
    setEnrollResult(null);
  };

  const handleFramesCaptured = async ({ frames, sessionUuid, nonce }) => {
    if (!selectedEmp) return;
    let geo = {};
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      try {
        const pos = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            timeout: 4000,
            enableHighAccuracy: true,
            maximumAge: 30000,
          })
        );
        geo = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          gps_accuracy: pos.coords.accuracy,
        };
      } catch {}
    }

    try {
      const res = await api.post("/hr/biometrics/enrollments", {
        employee_id: selectedEmp.employee_id,
        frames,
        consent_given: consentGiven,
        replace_existing: isReEnroll,
        reason: isReEnroll ? reEnrollReason || "Authorized re-enrollment" : "Initial biometric enrollment",
        session_uuid: sessionUuid,
        nonce,
        ...geo,
      });

      setEnrollResult({
        success: true,
        message: res.data?.message || "Registration successful.",
        quality_score: res.data?.quality_score,
      });
      toast.success(res.data?.message || "Employee enrolled successfully");
      loadEmployees();
    } catch (err) {
      const msg = err.response?.data?.message || "Biometric registration failed. Please try again.";
      setEnrollResult({
        success: false,
        message: msg,
        code: err.response?.data?.code,
      });
      toast.error(msg);
    }
  };

  const handleDeactivate = async (emp) => {
    const reason = window.prompt(
      `Enter reason for deactivating biometric access for ${emp.employee_name}:`,
      "Temporarily deactivated by HR"
    );
    if (reason === null) return;
    try {
      await api.post(`/hr/biometrics/enrollments/${emp.employee_id}/deactivate`, { reason });
      toast.success("Biometric enrollment deactivated.");
      loadEmployees();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to deactivate enrollment");
    }
  };

  const handleRevoke = async (emp) => {
    const reason = window.prompt(
      `PERMANENT ERASURE: Enter reason for revoking & deleting biometric template for ${emp.employee_name}:`,
      "Revoked under Ghana Data Protection Act (Act 843)"
    );
    if (reason === null) return;
    try {
      await api.delete(`/hr/biometrics/enrollments/${emp.employee_id}`, {
        data: { reason },
      });
      toast.success("Biometric access revoked and encrypted template permanently erased.");
      loadEmployees();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to revoke enrollment");
    }
  };

  const openHistory = async (emp) => {
    try {
      const res = await api.get(`/hr/biometrics/enrollments/${emp.employee_id}/history`);
      setHistoryModal({ open: true, employee: emp, data: res.data });
    } catch {
      toast.error("Could not load enrollment history");
    }
  };

  const handleNextEmployee = () => {
    const unenrolled = employees.find(
      (e) => !e.is_enrolled && e.employee_id !== selectedEmp?.employee_id
    );
    if (unenrolled) {
      openEnrollmentFor(unenrolled, false);
    } else {
      setSelectedEmp(null);
      setScannerStarted(false);
      setEnrollResult(null);
    }
  };

  const enrolledCount = employees.filter((e) => e.is_enrolled).length;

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
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-emerald-600" /> Biometric Facial Enrollment
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select an OmniSuite employee to automatically register, replace, or revoke encrypted facial credentials.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/human-resources/biometric-clock" className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5">
            <Camera className="w-4 h-4" /> Open Verification Page
          </Link>
          <Link to="/human-resources/biometric-analytics" className="btn-secondary text-xs px-3 py-2">
            Audit & Reports
          </Link>
        </div>
      </div>

      {/* Main Layout: Employee Selector + Active Automatic Registration Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Employee List */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search employee name or number..."
                className="input w-full pl-9 text-xs"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="input text-xs sm:w-44"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Employees ({employees.length})</option>
              <option value="ENROLLED">Enrolled ({enrolledCount})</option>
              <option value="NOT_ENROLLED">Not Enrolled ({employees.length - enrolledCount})</option>
            </select>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-slate-800/60 uppercase font-semibold text-[10px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Department & Branch</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                        Loading employees...
                      </td>
                    </tr>
                  ) : employees.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                        No employees found matching your filter.
                      </td>
                    </tr>
                  ) : (
                    employees.map((emp) => (
                      <tr
                        key={emp.employee_id}
                        className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                          selectedEmp?.employee_id === emp.employee_id ? "bg-emerald-50/60 dark:bg-emerald-950/20" : ""
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{emp.employee_name}</div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {emp.emp_code} • {emp.employment_status}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div>{emp.department_name || "—"}</div>
                          <div className="text-[11px] text-slate-400">
                            {emp.designation || "—"} • {emp.branch_name || "Main"}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {emp.is_enrolled ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3 h-3" /> Enrolled
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500">
                              Not Enrolled
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {!emp.is_enrolled ? (
                              <button
                                type="button"
                                onClick={() => openEnrollmentFor(emp, false)}
                                className="btn-primary text-[11px] px-2.5 py-1.5"
                              >
                                Enroll
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEnrollmentFor(emp, true)}
                                  className="btn-secondary text-[11px] px-2 py-1.5"
                                  title="Re-enroll / Replace template"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeactivate(emp)}
                                  className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                                  title="Deactivate enrollment"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRevoke(emp)}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                  title="Revoke & Erase template"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => openHistory(emp)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Enrollment history"
                            >
                              <History className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Automatic On-Demand Registration Panel */}
        <div className="lg:col-span-5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm sticky top-4 space-y-4">
            {!selectedEmp ? (
              <div className="py-12 text-center space-y-2">
                <Camera className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Select an employee to begin enrollment
                </p>
                <p className="text-xs text-slate-500 max-w-xs mx-auto">
                  The camera activates automatically once consent is confirmed and releases immediately after registration.
                </p>
              </div>
            ) : (
              <>
                <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-600">
                      {isReEnroll ? "Authorized Re-Enrollment" : "New Biometric Registration"}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">{selectedEmp.emp_code}</span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedEmp.employee_name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedEmp.department_name || "General"} • {selectedEmp.designation || "Staff"} •{" "}
                    {selectedEmp.branch_name || "Main Branch"}
                  </p>
                </div>

                {/* Consent & Audit Reason */}
                {!scannerStarted && !enrollResult && (
                  <div className="space-y-4 text-xs">
                    {isReEnroll && (
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Reason for Template Replacement *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Appearance change or improved lighting scan"
                          className="input w-full text-xs"
                          value={reEnrollReason}
                          onChange={(e) => setReEnrollReason(e.target.value)}
                        />
                      </div>
                    )}

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        Privacy Notice (Ghana Data Protection Act, 2012 — Act 843)
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Only an encrypted mathematical facial template is stored for workplace attendance verification. No raw facial photographs or videos are retained. Employees may request revocation or an alternative attendance method at any time.
                      </p>
                      <label className="flex items-start gap-2 pt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={consentGiven}
                          onChange={(e) => setConsentGiven(e.target.checked)}
                          className="mt-0.5 rounded text-emerald-600"
                        />
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          I confirm the employee has been notified and consented to biometric attendance enrollment.
                        </span>
                      </label>
                    </div>

                    <button
                      type="button"
                      disabled={!consentGiven || (isReEnroll && !reEnrollReason.trim())}
                      onClick={() => setScannerStarted(true)}
                      className="btn-primary w-full text-xs py-2.5 disabled:opacity-50"
                    >
                      Start Automatic Face Registration
                    </button>
                  </div>
                )}

                {/* Automatic Scanner */}
                {scannerStarted && !enrollResult && (
                  <AutoFaceScanner
                    sessionType="ENROLLMENT"
                    targetEmployeeId={selectedEmp.employee_id}
                    autoStart={true}
                    active={true}
                    processingLabel="Encrypting and saving biometric template..."
                    onCaptured={handleFramesCaptured}
                  />
                )}

                {/* Result Card */}
                {enrollResult && (
                  <div
                    className={`p-4 rounded-xl border text-center space-y-3 ${
                      enrollResult.success
                        ? "bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                        : "bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800"
                    }`}
                  >
                    {enrollResult.success ? (
                      <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                    ) : (
                      <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
                    )}
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {enrollResult.success ? "Registration Successful" : "Registration Failed"}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{enrollResult.message}</p>

                    <div className="flex items-center justify-center gap-2 pt-2">
                      {!enrollResult.success && (
                        <button
                          type="button"
                          onClick={() => {
                            setEnrollResult(null);
                            setScannerStarted(true);
                          }}
                          className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Retry Scan
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleNextEmployee}
                        className="btn-secondary text-xs px-4 py-2 flex items-center gap-1.5"
                      >
                        Next Employee <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Enrollment History Modal */}
      {historyModal.open && (
        <Modal
          open={historyModal.open}
          onClose={() => setHistoryModal({ open: false, employee: null, data: null })}
          title={`Enrollment History — ${historyModal.employee?.employee_name}`}
          subtitle="Immutable lifecycle & audit trail"
          maxWidth="max-w-2xl"
          showFooter={false}
        >
          <div className="space-y-4 text-xs max-h-[65vh] overflow-y-auto">
            <div>
              <h4 className="font-semibold text-slate-800 dark:text-slate-200 mb-2">Templates</h4>
              <div className="space-y-2">
                {(historyModal.data?.enrollments || []).map((e) => (
                  <div
                    key={e.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-semibold">v{e.template_version}</span> • {e.model_version}
                      <div className="text-[11px] text-slate-400">
                        Enrolled: {new Date(e.enrolled_at).toLocaleString()}
                        {e.revocation_reason ? ` • Reason: ${e.revocation_reason}` : ""}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800">
                      {e.status}
                    </span>
                  </div>
                ))}
                {(!historyModal.data?.enrollments || historyModal.data.enrollments.length === 0) && (
                  <p className="text-slate-400">No enrollments recorded yet.</p>
                )}
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-slate-800 dark:text-slate-200 mb-2">Audit Events</h4>
              <div className="space-y-1.5">
                {(historyModal.data?.audit_history || []).map((a) => (
                  <div key={a.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 flex justify-between">
                    <div>
                      <span className="font-semibold">{a.action}</span> — {a.reason || "—"}
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {new Date(a.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
