/**
 * @fileoverview HR VisitorLogForm component.
 * Provides a plain Welcome landing screen ("Welcome to {company name}", centered logo,
 * "Tap to Log In") for new visitor check-ins, transitioning into a standard full-page
 * application form layout.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { TimePicker } from "antd";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  Users,
  WifiOff,
} from "lucide-react";
import { api } from "../../../../api/client.js";
import { useAuth } from "@/auth/AuthContext.jsx";
import { touchLastActivity } from "@/auth/authStorage.js";
import { toDayjsValue } from "@/components/common/AntDateTimeInput.jsx";

const OFFLINE_QUEUE_KEY = "omnisuite.visitors.offline_queue_v1";
const CACHED_DEPTS_KEY = "omnisuite.visitors.departments_v1";
const CACHED_LOGO_KEY = "omnisuite.visitors.company_logo_v1";
const CACHED_ACTIVE_KEY = "omnisuite.visitors.active_today_v1";

function readJsonStorage(key, fallback) {
  try {
    if (typeof localStorage === "undefined") return fallback;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function isNetworkOrOfflineError(err) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (!err) return false;
  if (!err.response) return true;
  const code = String(err.code || "").toUpperCase();
  if (code === "ERR_NETWORK" || code === "ECONNABORTED" || code === "ERR_INTERNET_DISCONNECTED") {
    return true;
  }
  const status = Number(err.response?.status || 0);
  return status === 0 || status === 502 || status === 503 || status === 504;
}

const buildInitialForm = () => ({
  visitorName: "",
  phoneNumber: "",
  organisation: "",
  departmentVisited: "",
  tempAddress: "",
  timeIn: new Date().toTimeString().slice(0, 5),
  timeOut: "",
  visitDate: new Date().toISOString().split("T")[0],
  purpose: "",
  status: "ACTIVE",
});

export default function VisitorLogForm() {
  const { user, scope } = useAuth() || {};
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isEdit = Boolean(id);
  const isView = new URLSearchParams(location.search).get("mode") === "view";
  const readOnly = isView;

  // Show plain welcome landing page first when creating a new visitor entry
  const [showLanding, setShowLanding] = useState(!isEdit);
  const [showSignOut, setShowSignOut] = useState(false);
  const [activeTodayVisitors, setActiveTodayVisitors] = useState([]);
  const [loadingActiveVisitors, setLoadingActiveVisitors] = useState(false);
  const [signOutSearch, setSignOutSearch] = useState("");
  const [selectedSignOutVisitor, setSelectedSignOutVisitor] = useState(null);
  const [signOutTime, setSignOutTime] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [landingSuccessMsg, setLandingSuccessMsg] = useState("");
  const [logoDataUrl, setLogoDataUrl] = useState(() => {
    try {
      return typeof localStorage !== "undefined"
        ? localStorage.getItem(CACHED_LOGO_KEY) || null
        : null;
    } catch {
      return null;
    }
  });
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine !== false : true,
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(
    () => readJsonStorage(OFFLINE_QUEUE_KEY, []).length,
  );
  const [syncingOffline, setSyncingOffline] = useState(false);
  const syncingRef = useRef(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [departments, setDepartments] = useState(() =>
    readJsonStorage(CACHED_DEPTS_KEY, []),
  );
  const [form, setForm] = useState(buildInitialForm);

  useEffect(() => {
    setShowLanding(!isEdit);
  }, [isEdit]);

  // Hide AppShell navbar, menu, and floating AI/chat widgets on both landing and form pages
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("omnisuite:kiosk-fullscreen", {
        detail: { active: true },
      }),
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent("omnisuite:kiosk-fullscreen", {
          detail: { active: false },
        }),
      );
    };
  }, []);

  // Keep session alive & prevent auto-logout while the Visitors Log landing page is open,
  // even when the device screen turns off or wakes up later
  useEffect(() => {
    touchLastActivity();
    const keepSessionFresh = () => {
      touchLastActivity();
    };
    const timer = setInterval(keepSessionFresh, 25000);
    window.addEventListener("focus", keepSessionFresh);
    window.addEventListener("pageshow", keepSessionFresh);
    document.addEventListener("visibilitychange", keepSessionFresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", keepSessionFresh);
      window.removeEventListener("pageshow", keepSessionFresh);
      document.removeEventListener("visibilitychange", keepSessionFresh);
    };
  }, []);

  // Auto-sync offline visitor queue to database whenever internet returns
  const syncOfflineQueue = useCallback(async ({ silent = false } = {}) => {
    if (syncingRef.current) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    const queue = readJsonStorage(OFFLINE_QUEUE_KEY, []);
    if (!Array.isArray(queue) || queue.length === 0) {
      setPendingSyncCount(0);
      return;
    }

    syncingRef.current = true;
    setSyncingOffline(true);
    let syncedCount = 0;
    const remaining = [];

    for (let i = 0; i < queue.length; i++) {
      const entry = queue[i];
      try {
        if (entry.type === "CREATE") {
          await api.post("/visitors", entry.payload);
          syncedCount++;
        } else if (entry.type === "UPDATE" && entry.serverId) {
          await api.put(`/visitors/${entry.serverId}`, entry.payload);
          syncedCount++;
        }
      } catch (err) {
        if (isNetworkOrOfflineError(err)) {
          // Stop and keep this + all subsequent entries for next online retry
          remaining.push(...queue.slice(i));
          break;
        }
        // Non-network error (e.g. 404/400): drop invalid entry so it doesn't block queue
      }
    }

    writeJsonStorage(OFFLINE_QUEUE_KEY, remaining);
    setPendingSyncCount(remaining.length);
    syncingRef.current = false;
    setSyncingOffline(false);

    if (syncedCount > 0 && !silent) {
      toast.success(
        `Synced ${syncedCount} offline visitor ${syncedCount === 1 ? "entry" : "entries"} to database`,
      );
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      touchLastActivity();
      syncOfflineQueue();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleVisibilitySync = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        setIsOnline(true);
        syncOfflineQueue({ silent: true });
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibilitySync);

    // Sync any leftover offline entries on mount & periodically when online
    syncOfflineQueue({ silent: true });
    const retryTimer = setInterval(() => {
      if (navigator.onLine) {
        syncOfflineQueue({ silent: true });
      }
    }, 20000);

    return () => {
      clearInterval(retryTimer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibilitySync);
    };
  }, [syncOfflineQueue]);

  // Load ONLY the logged-in user's company logo strictly from adm_companies table (cached for offline)
  useEffect(() => {
    let cancelled = false;
    async function loadCompanyLogo() {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      try {
        let companyId =
          Number(
            scope?.companyId ||
              user?.companyId ||
              user?.company_id ||
              user?.companyIds?.[0] ||
              0,
          ) || null;
        if (!companyId) {
          try {
            const res = await api.get("/admin/companies/current");
            const co = res.data?.item || res.data || null;
            if (co?.id) companyId = Number(co.id);
          } catch {
            // Fall through if unavailable
          }
        }
        if (!companyId) return;
        const logoRes = await api.get(
          `/admin/companies/${companyId}/logo?t=${Date.now()}`,
          { responseType: "blob" },
        );
        if (logoRes?.data && logoRes.data.size > 0) {
          const reader = new FileReader();
          reader.onloadend = () => {
            if (!cancelled && reader.result) {
              setLogoDataUrl(reader.result);
              try {
                localStorage.setItem(CACHED_LOGO_KEY, String(reader.result));
              } catch {}
            }
          };
          reader.readAsDataURL(logoRes.data);
        }
      } catch (err) {
        // Only clear cached logo if server explicitly returned 404 (not on offline/network error)
        if (!cancelled && err?.response?.status === 404) {
          setLogoDataUrl(null);
          try {
            localStorage.removeItem(CACHED_LOGO_KEY);
          } catch {}
        }
      }
    }
    loadCompanyLogo();
    return () => {
      cancelled = true;
    };
  }, [scope?.companyId, user?.companyId, user?.company_id]);

  useEffect(() => {
    async function loadData() {
      if (!isEdit) return;
      setLoading(true);
      try {
        const res = await api.get(`/visitors/${id}`);
        const item = res.data?.item || {};
        setForm({
          visitorName: item.visitor_name || "",
          phoneNumber: item.phone_number || "",
          organisation: item.organisation || "",
          departmentVisited: item.department_visited || "",
          tempAddress: item.temp_address || "",
          timeIn: item.time_in || "",
          timeOut: item.time_out || "",
          visitDate: item.visit_date
            ? item.visit_date.split("T")[0]
            : new Date().toISOString().split("T")[0],
          purpose: item.purpose || "",
          status: item.status || "ACTIVE",
        });
      } catch (e) {
        toast.error(
          e?.response?.data?.message || "Failed to load visitor record",
        );
        navigate("/human-resources/reports/visitors-log");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [id, isEdit, navigate]);

  // Load departments strictly from adm_departments table (/admin/departments) and cache for offline use
  useEffect(() => {
    async function loadDepartments() {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      try {
        const res = await api.get("/admin/departments");
        const list = Array.isArray(res.data?.items) ? res.data.items : [];
        const activeNames = Array.from(
          new Set(
            list
              .filter(
                (d) =>
                  d &&
                  (d.is_active === undefined ||
                    Number(d.is_active) === 1 ||
                    d.is_active === true),
              )
              .map((d) => String(d.name || d.dept_name || d.code || "").trim())
              .filter(Boolean),
          ),
        );
        setDepartments(activeNames);
        writeJsonStorage(CACHED_DEPTS_KEY, activeNames);
      } catch {
        // Keep cached departments when offline
      }
    }
    loadDepartments();
  }, []);

  function updateField(field, value) {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "timeOut") {
        next.status = String(value || "").trim() ? "COMPLETED" : "ACTIVE";
      }
      return next;
    });
  }

  function handleOpenFormFromLanding() {
    setLandingSuccessMsg("");
    setShowSignOut(false);
    setSelectedSignOutVisitor(null);
    setForm(buildInitialForm());
    setShowLanding(false);
  }

  function mergeOfflineActiveVisitors(serverList, today) {
    const queue = readJsonStorage(OFFLINE_QUEUE_KEY, []);
    const completedServerIds = new Set(
      queue
        .filter((q) => q.type === "UPDATE" && q.payload?.status === "COMPLETED")
        .map((q) => String(q.serverId)),
    );
    const activeFromServer = (serverList || []).filter(
      (v) =>
        String(v.status || "").toUpperCase() === "ACTIVE" &&
        !String(v.time_out || "").trim() &&
        !completedServerIds.has(String(v.id)),
    );
    const offlineCreatedActive = queue
      .filter(
        (q) =>
          q.type === "CREATE" &&
          String(q.payload?.status || "").toUpperCase() === "ACTIVE" &&
          !String(q.payload?.timeOut || "").trim() &&
          String(q.payload?.visitDate || today).slice(0, 10) === today,
      )
      .map((q) => ({
        id: q.localId,
        visitor_name: q.payload.visitorName,
        phone_number: q.payload.phoneNumber,
        organisation: q.payload.organisation,
        department_visited: q.payload.departmentVisited,
        temp_address: q.payload.tempAddress || "",
        time_in: q.payload.timeIn,
        time_out: q.payload.timeOut || "",
        visit_date: q.payload.visitDate || today,
        purpose: q.payload.purpose,
        status: "ACTIVE",
        _offline: true,
      }));
    return [...offlineCreatedActive, ...activeFromServer];
  }

  async function handleOpenSignOut() {
    setLandingSuccessMsg("");
    setShowLanding(false);
    setShowSignOut(true);
    setSelectedSignOutVisitor(null);
    setSignOutSearch("");
    setLoadingActiveVisitors(true);
    const today = new Date().toISOString().split("T")[0];
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const cached = readJsonStorage(CACHED_ACTIVE_KEY, { date: "", items: [] });
        const baseItems = cached.date === today && Array.isArray(cached.items) ? cached.items : [];
        setActiveTodayVisitors(mergeOfflineActiveVisitors(baseItems, today));
        return;
      }
      const res = await api.get("/visitors", {
        params: { from: today, to: today, status: "ACTIVE", _t: Date.now() },
        __skipWarmCache: true,
      });
      const list = Array.isArray(res.data?.items) ? res.data.items : [];
      writeJsonStorage(CACHED_ACTIVE_KEY, { date: today, items: list });
      setActiveTodayVisitors(mergeOfflineActiveVisitors(list, today));
    } catch {
      // Fall back to cached + offline-queued active visitors
      const cached = readJsonStorage(CACHED_ACTIVE_KEY, { date: "", items: [] });
      const baseItems = cached.date === today && Array.isArray(cached.items) ? cached.items : [];
      setActiveTodayVisitors(mergeOfflineActiveVisitors(baseItems, today));
    } finally {
      setLoadingActiveVisitors(false);
    }
  }

  function handleSelectVisitorForSignOut(visitor) {
    setSelectedSignOutVisitor(visitor);
    setSignOutTime(new Date().toTimeString().slice(0, 5));
  }

  async function handleConfirmSignOut(e) {
    e.preventDefault();
    if (!selectedSignOutVisitor) return;
    const effectiveTimeOut = String(signOutTime || "").trim();
    if (!effectiveTimeOut) {
      toast.error("Please enter Time Out before logging out");
      return;
    }
    setSigningOut(true);
    const systemDate = new Date().toISOString().split("T")[0];
    const updatePayload = {
      visitorName: selectedSignOutVisitor.visitor_name || "",
      phoneNumber: selectedSignOutVisitor.phone_number || "",
      organisation: selectedSignOutVisitor.organisation || "",
      departmentVisited: selectedSignOutVisitor.department_visited || "",
      tempAddress: selectedSignOutVisitor.temp_address || "",
      timeIn: selectedSignOutVisitor.time_in || "",
      timeOut: effectiveTimeOut,
      visitDate: selectedSignOutVisitor.visit_date
        ? String(selectedSignOutVisitor.visit_date).split("T")[0]
        : systemDate,
      purpose: selectedSignOutVisitor.purpose || "",
      status: "COMPLETED",
    };

    const isLocalOfflineRecord = String(selectedSignOutVisitor.id).startsWith("offline_");

    try {
      if (isLocalOfflineRecord) {
        // Update the queued offline CREATE entry directly with Time Out & COMPLETED status
        const queue = readJsonStorage(OFFLINE_QUEUE_KEY, []);
        const updatedQueue = queue.map((q) =>
          q.localId === selectedSignOutVisitor.id
            ? { ...q, payload: { ...q.payload, timeOut: effectiveTimeOut, status: "COMPLETED" } }
            : q,
        );
        writeJsonStorage(OFFLINE_QUEUE_KEY, updatedQueue);
        setPendingSyncCount(updatedQueue.length);
        if (navigator.onLine) {
          syncOfflineQueue({ silent: true });
        }
      } else if (typeof navigator !== "undefined" && !navigator.onLine) {
        // Queue offline UPDATE for server record
        const queue = readJsonStorage(OFFLINE_QUEUE_KEY, []);
        queue.push({
          localId: `offline_out_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          type: "UPDATE",
          serverId: selectedSignOutVisitor.id,
          payload: updatePayload,
          createdAt: Date.now(),
        });
        writeJsonStorage(OFFLINE_QUEUE_KEY, queue);
        setPendingSyncCount(queue.length);
      } else {
        await api.put(`/visitors/${selectedSignOutVisitor.id}`, updatePayload);
      }

      // Immediately remove the completed visitor from local active list
      setActiveTodayVisitors((prev) =>
        prev.filter((v) => String(v.id) !== String(selectedSignOutVisitor.id)),
      );
      const offlineSaved =
        isLocalOfflineRecord || (typeof navigator !== "undefined" && !navigator.onLine);
      toast.success(
        offlineSaved
          ? "Logged out offline — will sync automatically when online."
          : "Logged out successfully. Safe travels!",
      );
      setSelectedSignOutVisitor(null);
      setShowSignOut(false);
      setLandingSuccessMsg(
        offlineSaved
          ? "Thank you for visiting! Logged out offline (will auto-sync)."
          : "Thank you for visiting! You have been logged out.",
      );
      setShowLanding(true);
      setTimeout(() => setLandingSuccessMsg(""), 4500);
    } catch (err) {
      if (isNetworkOrOfflineError(err) && !isLocalOfflineRecord) {
        const queue = readJsonStorage(OFFLINE_QUEUE_KEY, []);
        queue.push({
          localId: `offline_out_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          type: "UPDATE",
          serverId: selectedSignOutVisitor.id,
          payload: updatePayload,
          createdAt: Date.now(),
        });
        writeJsonStorage(OFFLINE_QUEUE_KEY, queue);
        setPendingSyncCount(queue.length);
        setActiveTodayVisitors((prev) =>
          prev.filter((v) => String(v.id) !== String(selectedSignOutVisitor.id)),
        );
        toast.success("Logged out offline — will sync automatically when online.");
        setSelectedSignOutVisitor(null);
        setShowSignOut(false);
        setLandingSuccessMsg("Thank you for visiting! Logged out offline (will auto-sync).");
        setShowLanding(true);
        setTimeout(() => setLandingSuccessMsg(""), 4500);
      } else {
        toast.error(err?.response?.data?.message || "Failed to log out visitor");
      }
    } finally {
      setSigningOut(false);
    }
  }

  function formatTime12(val) {
    if (!val) return "-";
    const d = toDayjsValue(val, "time");
    return d ? d.format("hh:mm A") : val;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (readOnly) return;
    if (
      !String(form.visitorName || "").trim() ||
      !String(form.phoneNumber || "").trim() ||
      !String(form.organisation || "").trim() ||
      !String(form.departmentVisited || "").trim() ||
      !String(form.timeIn || "").trim() ||
      !String(form.purpose || "").trim()
    ) {
      toast.error("Please fill in all required fields");
      return;
    }
    setSaving(true);

    const systemDate = new Date().toISOString().split("T")[0];
    const hasTimeOut = Boolean(String(form.timeOut || "").trim());
    const payload = {
      visitorName: String(form.visitorName).trim(),
      phoneNumber: String(form.phoneNumber).trim(),
      organisation: String(form.organisation).trim(),
      departmentVisited: String(form.departmentVisited).trim(),
      tempAddress: form.tempAddress || "",
      timeIn: form.timeIn,
      timeOut: form.timeOut || "",
      visitDate: isEdit ? form.visitDate || systemDate : systemDate,
      purpose: String(form.purpose).trim(),
      status: hasTimeOut ? "COMPLETED" : "ACTIVE",
    };

    const enqueueOfflineCreate = () => {
      const queue = readJsonStorage(OFFLINE_QUEUE_KEY, []);
      queue.push({
        localId: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        type: "CREATE",
        payload,
        createdAt: Date.now(),
      });
      writeJsonStorage(OFFLINE_QUEUE_KEY, queue);
      setPendingSyncCount(queue.length);
      toast.success("Saved offline — will sync automatically when internet returns.");
      setForm(buildInitialForm());
      setSaving(false);
      setLandingSuccessMsg("Saved offline! Your visit will sync automatically when online.");
      setShowLanding(true);
      setTimeout(() => setLandingSuccessMsg(""), 4500);
    };

    try {
      if (isEdit) {
        await api.put(`/visitors/${id}`, payload);
        toast.success("Visitor record updated successfully");
        navigate("/human-resources/reports/visitors-log");
      } else if (typeof navigator !== "undefined" && !navigator.onLine) {
        enqueueOfflineCreate();
      } else {
        await api.post("/visitors", payload);
        toast.success("Visitor signed in successfully!");
        setForm(buildInitialForm());
        setSaving(false);
        setLandingSuccessMsg("Thank you! Your visit has been logged successfully.");
        setShowLanding(true);
        setTimeout(() => setLandingSuccessMsg(""), 4500);
      }
    } catch (e) {
      if (!isEdit && isNetworkOrOfflineError(e)) {
        enqueueOfflineCreate();
      } else {
        toast.error(
          e?.response?.data?.message || "Failed to save visitor record",
        );
        setSaving(false);
      }
    }
  }

  function setCurrentTime(field) {
    const now = new Date();
    const timeString = now.toTimeString().slice(0, 5);
    updateField(field, timeString);
  }

  // Plain Full-Screen Welcome Landing Page for Visitor Sign-In
  // Completely flat (no shadows anywhere), only a Back button in upper-left corner
  if (!isEdit && showLanding) {
    const noShadow = { boxShadow: "none", textShadow: "none", filter: "none" };
    return (
      <div
        onClick={handleOpenFormFromLanding}
        style={noShadow}
        className="relative min-h-screen w-full bg-white dark:bg-slate-900 flex flex-col items-center justify-between px-6 py-14 sm:py-20 text-center cursor-pointer select-none overflow-y-auto"
      >
        {/* Upper-Left Corner: Back to HR Module Home */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate("/human-resources");
          }}
          data-rbac-exempt="true"
          style={noShadow}
          className="absolute top-5 left-5 sm:top-6 sm:left-6 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold !shadow-none"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        {/* Upper-Right Corner: Offline / Sync Indicator (only shown when offline or syncing) */}
        {(!isOnline || pendingSyncCount > 0 || syncingOffline) && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (isOnline && pendingSyncCount > 0) syncOfflineQueue();
            }}
            style={noShadow}
            className={`absolute top-5 right-5 sm:top-6 sm:right-6 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border text-xs font-semibold !shadow-none ${
              !isOnline
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-sky-200 bg-sky-50 text-sky-800"
            }`}
          >
            {!isOnline ? (
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${syncingOffline ? "animate-spin" : ""}`}
              />
            )}
            <span>
              {!isOnline
                ? pendingSyncCount > 0
                  ? `Offline • ${pendingSyncCount} pending sync`
                  : "Offline Mode"
                : syncingOffline
                  ? "Syncing..."
                  : `${pendingSyncCount} pending sync`}
            </span>
          </div>
        )}

        {/* Upper Part: Welcome */}
        <div className="mt-8 sm:mt-4 space-y-3 !shadow-none" style={noShadow}>
          {landingSuccessMsg && (
            <div
              style={noShadow}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-sm font-semibold !shadow-none"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{landingSuccessMsg}</span>
            </div>
          )}
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white !shadow-none"
            style={noShadow}
          >
            Welcome
          </h1>
        </div>

        {/* Middle: Logged-in Company Logo strictly from adm_companies */}
        <div
          className="my-10 flex items-center justify-center !shadow-none"
          style={noShadow}
        >
          {logoDataUrl ? (
            <img
              src={logoDataUrl}
              alt="Company Logo"
              style={noShadow}
              className="max-h-44 sm:max-h-56 max-w-[280px] sm:max-w-[360px] object-contain !shadow-none"
            />
          ) : null}
        </div>

        {/* Bottom: Tap to Log In & Log Out */}
        <div className="space-y-3 mb-4 !shadow-none" style={noShadow}>
          <div
            className="flex flex-col sm:flex-row items-center justify-center gap-3 !shadow-none"
            style={noShadow}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenFormFromLanding();
              }}
              data-rbac-exempt="true"
              style={{ ...noShadow, backgroundColor: "#0E3646", color: "#ffffff" }}
              className="px-10 py-3.5 rounded-full text-base font-semibold inline-flex items-center justify-center gap-2.5 !shadow-none hover:opacity-95 active:scale-[0.98] transition-opacity w-full sm:w-auto"
            >
              <LogIn className="w-5 h-5" />
              <span>Tap to Log In</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenSignOut();
              }}
              data-rbac-exempt="true"
              style={noShadow}
              className="px-8 py-3.5 rounded-full text-base font-semibold inline-flex items-center justify-center gap-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 !shadow-none active:scale-[0.98] transition-colors w-full sm:w-auto"
            >
              <LogOut className="w-5 h-5" />
              <span>Log Out</span>
            </button>
          </div>
          <p
            className="text-xs text-slate-400 dark:text-slate-500 !shadow-none"
            style={noShadow}
          >
            Tap anywhere on the screen to sign in, or click Log Out when leaving
          </p>
        </div>
      </div>
    );
  }

  // Visitor Sign-Out View: Pulls all ACTIVE entries for today so departing visitors can log out
  if (!isEdit && showSignOut) {
    const filteredActive = activeTodayVisitors.filter((v) => {
      const q = signOutSearch.trim().toLowerCase();
      if (!q) return true;
      return [
        v.visitor_name,
        v.phone_number,
        v.organisation,
        v.department_visited,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q));
    });

    return (
      <div className="min-h-screen w-full bg-[#fbfcfd] dark:bg-slate-950 px-4 sm:px-8 py-6 sm:py-8">
        <div className="max-w-5xl mx-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-brand-50 dark:bg-brand-950/70 border border-brand-100 dark:border-brand-900 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
                  <LogOut className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    Visitor Log Out
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Select your active check-in for today to sign out
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (selectedSignOutVisitor) {
                    setSelectedSignOutVisitor(null);
                  } else {
                    setShowSignOut(false);
                    setShowLanding(true);
                  }
                }}
                className="btn-secondary h-10 px-4 flex items-center justify-center gap-2 text-sm font-semibold w-full sm:w-auto"
                data-rbac-exempt="true"
              >
                <ArrowLeft className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span>{selectedSignOutVisitor ? "Back to List" : "Back"}</span>
              </button>
            </div>

            {selectedSignOutVisitor ? (
              <form onSubmit={handleConfirmSignOut} className="p-6 sm:p-8 space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Visitor Name
                    </div>
                    <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {selectedSignOutVisitor.visitor_name || "-"}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Phone Number
                    </div>
                    <div className="text-base font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {selectedSignOutVisitor.phone_number || "-"}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Organisation
                    </div>
                    <div className="text-base font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {selectedSignOutVisitor.organisation || "-"}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Visiting Department
                    </div>
                    <div className="text-base font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {selectedSignOutVisitor.department_visited || "-"}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Time In
                    </div>
                    <div className="text-base font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {formatTime12(selectedSignOutVisitor.time_in)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Purpose of Visit
                    </div>
                    <div className="text-base font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {selectedSignOutVisitor.purpose || "-"}
                    </div>
                  </div>
                </div>

                <div className="max-w-md space-y-2">
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Time Out <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex gap-2.5">
                    <TimePicker
                      use12Hours
                      format="hh:mm A"
                      value={toDayjsValue(signOutTime, "time")}
                      onChange={(d) =>
                        setSignOutTime(d ? d.format("HH:mm") : "")
                      }
                      placeholder="Select time (AM/PM)"
                      className="input flex-1 min-w-0 h-12 text-base"
                      style={{ height: "48px" }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary h-12 px-4 text-sm shrink-0 inline-flex items-center gap-1.5"
                      onClick={() =>
                        setSignOutTime(new Date().toTimeString().slice(0, 5))
                      }
                      data-rbac-exempt="true"
                    >
                      <Clock className="w-4 h-4" />
                      <span>Now</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedSignOutVisitor(null)}
                    className="btn-secondary h-12 px-6 text-base w-full sm:w-auto"
                    data-rbac-exempt="true"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={signingOut}
                    className="btn-primary h-12 px-8 text-base w-full sm:w-auto inline-flex items-center justify-center gap-2 font-semibold"
                    data-rbac-exempt="true"
                  >
                    <LogOut className="w-5 h-5" />
                    <span>{signingOut ? "Logging Out..." : "Confirm Log Out"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-6 sm:p-8 space-y-5">
                <div className="relative">
                  <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    className="input w-full h-12 pl-12 text-base"
                    placeholder="Search your name, phone, organisation, or department..."
                    value={signOutSearch}
                    onChange={(e) => setSignOutSearch(e.target.value)}
                  />
                </div>

                {loadingActiveVisitors ? (
                  <div className="py-12 text-center text-slate-500 flex items-center justify-center gap-3">
                    <div className="w-5 h-5 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
                    <span>Loading today&apos;s active visitors...</span>
                  </div>
                ) : filteredActive.length === 0 ? (
                  <div className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <p className="text-base font-medium">
                      No active visitors found for today.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {filteredActive.map((v) => (
                      <div
                        key={v.id}
                        onClick={() => handleSelectVisitorForSignOut(v)}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-brand-600 dark:hover:border-brand-400 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-base font-bold text-slate-900 dark:text-white truncate">
                            {v.visitor_name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {[v.organisation, v.department_visited]
                              .filter(Boolean)
                              .join(" • ") || v.phone_number || "-"}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Signed in at {formatTime12(v.time_in)}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectVisitorForSignOut(v);
                          }}
                          className="btn-primary h-10 px-4 text-sm shrink-0 inline-flex items-center gap-1.5"
                          data-rbac-exempt="true"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>Log Out</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const canSubmit =
    Boolean(String(form.visitorName || "").trim()) &&
    Boolean(String(form.phoneNumber || "").trim()) &&
    Boolean(String(form.organisation || "").trim()) &&
    Boolean(String(form.departmentVisited || "").trim()) &&
    Boolean(String(form.timeIn || "").trim()) &&
    Boolean(String(form.purpose || "").trim());

  return (
    <div className="min-h-screen w-full bg-[#fbfcfd] dark:bg-slate-950 px-4 sm:px-8 py-6 sm:py-8">
      <div className="max-w-5xl mx-auto space-y-5">
        {loading ? (
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-base flex items-center gap-3">
            <div className="w-5 h-5 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
            <span>Loading visitor record...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <fieldset
              disabled={readOnly}
              className="border-0 p-0 m-0 min-w-0 disabled:opacity-95"
            >
              {/* Single Large Section with Visitor Sign-In & Back moved into header */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-brand-50 dark:bg-brand-950/70 border border-brand-100 dark:border-brand-900 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
                      <Users className="w-6 h-6" />
                    </div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                        {isView
                          ? form.visitorName || "Visitor Record Details"
                          : isEdit
                            ? `Edit ${form.visitorName || "Visitor Record"}`
                            : "Visitor Sign-In"}
                      </h1>
                      {isView && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          <Lock className="w-3 h-3" />
                          Read-Only
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      isEdit
                        ? navigate("/human-resources/reports/visitors-log")
                        : setShowLanding(true)
                    }
                    className="btn-secondary h-10 px-4 flex items-center justify-center gap-2 text-sm font-semibold w-full sm:w-auto"
                    data-rbac-exempt="true"
                  >
                    <ArrowLeft className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                    <span>{isEdit ? "Back to Report" : "Back"}</span>
                  </button>
                </div>

                <div className="p-6 sm:p-8 space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Visitor Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        className="input w-full h-12 text-base px-4"
                        value={form.visitorName}
                        onChange={(e) =>
                          updateField("visitorName", e.target.value)
                        }
                        placeholder="Enter visitor name"
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Phone Number <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="tel"
                        className="input w-full h-12 text-base px-4"
                        value={form.phoneNumber}
                        onChange={(e) =>
                          updateField("phoneNumber", e.target.value)
                        }
                        placeholder="Enter phone number"
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Organisation <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        className="input w-full h-12 text-base px-4"
                        value={form.organisation}
                        onChange={(e) =>
                          updateField("organisation", e.target.value)
                        }
                        placeholder="Enter organisation"
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Visiting Department <span className="text-rose-500">*</span>
                      </label>
                      <select
                        className="input w-full h-12 text-base px-4"
                        value={form.departmentVisited}
                        onChange={(e) =>
                          updateField("departmentVisited", e.target.value)
                        }
                        required
                      >
                        <option value="">-- Select Visiting Department --</option>
                        {form.departmentVisited &&
                          !departments.includes(form.departmentVisited) && (
                            <option value={form.departmentVisited}>
                              {form.departmentVisited}
                            </option>
                          )}
                        {departments.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Time In <span className="text-rose-500">*</span>
                      </label>
                      <div className="flex gap-2.5">
                        <TimePicker
                          use12Hours
                          format="hh:mm A"
                          value={toDayjsValue(form.timeIn, "time")}
                          onChange={(d) =>
                            updateField("timeIn", d ? d.format("HH:mm") : "")
                          }
                          disabled={readOnly}
                          placeholder="Select time (AM/PM)"
                          className="input flex-1 min-w-0 h-12 text-base"
                          style={{ height: "48px" }}
                        />
                        {!readOnly && (
                          <button
                            type="button"
                            className="btn btn-secondary h-12 px-4 text-sm shrink-0 inline-flex items-center gap-1.5"
                            onClick={() => setCurrentTime("timeIn")}
                            data-rbac-exempt="true"
                          >
                            <Clock className="w-4 h-4" />
                            <span>Now</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Time Out
                      </label>
                      <div className="flex gap-2.5">
                        <TimePicker
                          use12Hours
                          format="hh:mm A"
                          value={toDayjsValue(form.timeOut, "time")}
                          onChange={(d) =>
                            updateField("timeOut", d ? d.format("HH:mm") : "")
                          }
                          disabled={readOnly}
                          placeholder="Select time (AM/PM)"
                          className="input flex-1 min-w-0 h-12 text-base"
                          style={{ height: "48px" }}
                        />
                        {!readOnly && (
                          <button
                            type="button"
                            className="btn btn-secondary h-12 px-4 text-sm shrink-0 inline-flex items-center gap-1.5"
                            onClick={() => setCurrentTime("timeOut")}
                            data-rbac-exempt="true"
                          >
                            <Clock className="w-4 h-4" />
                            <span>Now</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                      Purpose of Visit <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      className="input w-full text-base px-4 py-3 resize-none"
                      rows={4}
                      value={form.purpose}
                      onChange={(e) => updateField("purpose", e.target.value)}
                      placeholder="Enter purpose of visit"
                      required
                    />
                  </div>
                </div>
              </div>
            </fieldset>

            {/* Bottom Action Bar */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                {readOnly ? (
                  <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                    <Lock className="w-4 h-4" />
                    Read-only mode.
                  </span>
                ) : (
                  <span>
                    Required fields are indicated by{" "}
                    <span className="text-rose-500 font-bold">*</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() =>
                    isEdit
                      ? navigate("/human-resources/reports/visitors-log")
                      : setShowLanding(true)
                  }
                  className="btn-secondary h-12 px-6 text-base w-full sm:w-auto"
                  data-rbac-exempt="true"
                >
                  {readOnly ? "Close" : "Cancel"}
                </button>
                {!readOnly && (
                  <button
                    type="submit"
                    className="btn-primary h-12 px-8 text-base w-full sm:w-auto inline-flex items-center justify-center gap-2 font-semibold"
                    disabled={saving || !canSubmit}
                    data-rbac-exempt="true"
                  >
                    {saving ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-5 h-5" />
                        <span>{isEdit ? "Update Record" : "Save Record"}</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
