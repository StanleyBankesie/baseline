/**
 * @fileoverview LoginPage component for OmniSuite ERP.
 * Handles user authentication, remembering credentials, and redirecting based on assigned branches.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

import { useAuth } from "../auth/AuthContext.jsx";
import * as authStorage from "../auth/authStorage.js";
import api from "../api/client.js";
import logoClear from "../assets/resources/OMNISUITE_LOGO_CLEAR.png";
import {
  Eye,
  EyeOff,
  Calendar as CalendarIcon,
  Clock,
  Video,
  Users,
  Megaphone,
  Gift,
  Award,
} from "lucide-react";
import Swal from "sweetalert2";
import PaymentPackageModal from "../components/PaymentPackageModal.jsx";

const CAROUSEL_MESSAGES = [
  "Empowering Your Project Operations",
  "Seamless Project & Workflow Management",
  "Streamline Your Delivery Today",
];

const LOGIN_BRANDING_CACHE_KEY = "omnisuite.login_branding";

function readCachedLoginBranding() {
  try {
    const raw = localStorage.getItem(LOGIN_BRANDING_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedLoginBranding(value) {
  try {
    localStorage.setItem(LOGIN_BRANDING_CACHE_KEY, JSON.stringify(value));
  } catch {}
}

/**
 * LoginPage component
 * Renders the login form, handles API authentication, and manages remembered credentials.
 *
 * @returns {JSX.Element} The rendered login page.
 */
export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, setScope, token, initialized, scope } = useAuth();

  const usernameRef = useRef(null);
  const passwordRef = useRef(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const initialBranding = useRef(readCachedLoginBranding()).current;
  const [loginBackgroundUrl, setLoginBackgroundUrl] = useState(
    () => initialBranding?.backgroundUrl || null,
  );
  const [loginBackgroundOpacity, setLoginBackgroundOpacity] = useState(() =>
    typeof initialBranding?.backgroundOpacity === "number"
      ? initialBranding.backgroundOpacity
      : 20,
  );
  const [loginHeroImageUrl, setLoginHeroImageUrl] = useState(
    () => initialBranding?.heroUrl || null,
  );
  const [rememberMe, setRememberMe] = useState(() =>
    authStorage.readRememberMePreference(),
  );
  const handledStartupRedirect = useRef(false);
  const [upcomingEvents, setUpcomingEvents] = useState({
    announcements: [],
    birthdays: [],
    anniversaries: [],
  });

  // Date and carousel state for right panel
  const [currentDate, setCurrentDate] = useState(new Date());
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [announcementIndex, setAnnouncementIndex] = useState(0);

  useEffect(() => {
    async function fetchUpcomingEvents() {
      try {
        const res = await api.get("/public/upcoming-events", {
          __background: true,
          __skipNetworkRetry: true,
        });
        if (res?.data) {
          setUpcomingEvents(res.data);
        }
      } catch (err) {
        // ignore
      }
    }
    fetchUpcomingEvents();

    const timer = setInterval(() => setCurrentDate(new Date()), 60000);
    const carouselTimer = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % CAROUSEL_MESSAGES.length);
    }, 4000);
    return () => {
      clearInterval(timer);
      clearInterval(carouselTimer);
    };
  }, []);

  useEffect(() => {
    if (!upcomingEvents.announcements || upcomingEvents.announcements.length <= 1) return;
    const annTimer = setInterval(() => {
      setAnnouncementIndex((prev) => (prev + 1) % upcomingEvents.announcements.length);
    }, 5000);
    return () => clearInterval(annTimer);
  }, [upcomingEvents.announcements]);

  // ── Remembered credential suggestion state ──────────────────
  const [savedProfiles, setSavedProfiles] = useState([]);
  const [usernameQuery, setUsernameQuery] = useState("");
  const [showSuggestion, setShowSuggestion] = useState(false);
  const suggestionRef = useRef(null);

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const renewingLicenseRef = useRef(false);

  const setInputValue = useCallback((input, value) => {
    if (!input) return;
    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set;
    nativeInputValueSetter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, []);

  const isAutoFillingRef = useRef(false);

  // Automatically clear all fields when login page is loaded or refreshed
  useEffect(() => {
    const profiles = authStorage.readRememberedCredentialProfiles?.() || [];
    if (profiles.length) {
      setSavedProfiles(profiles);
      setRememberMe(true);
    }
    setTimeout(() => {
      if (usernameRef.current) {
        setInputValue(usernameRef.current, "");
      }
      if (passwordRef.current) {
        setInputValue(passwordRef.current, "");
      }
      setShowSuggestion(false);
      setUsernameQuery("");
    }, 50);
  }, [setInputValue]);

  // Check global license status on mount
  useEffect(() => {
    async function checkGlobalLicense() {
      try {
        const res = await api.get("/licenses/system-state");
        if (
          res.data?.status === "EXPIRED" ||
          res.data?.status === "INACTIVE" ||
          res.data?.message?.toLowerCase().includes("expired")
        ) {
          // 1. Informational Alert First
          Swal.fire({
            title: "License Expired",
            text: "The license for your organization has expired. Access to certain features may be restricted until the license is renewed. Please contact your administrator.",
            icon: "warning",
            allowOutsideClick: false,
            allowEscapeKey: false,
            showCancelButton: false,
            confirmButtonText: "Close",
            buttonsStyling: false,
            customClass: {
              container: "backdrop-blur-sm bg-slate-900/40",
              popup: "rounded-2xl shadow-2xl border-0 p-6",
              title: "text-2xl font-bold text-slate-800 mt-2",
              htmlContainer: "text-slate-500 text-base mt-2",
              confirmButton:
                "bg-brand-600 text-white px-8 py-3 rounded-xl font-semibold hover:bg-brand-700 transition-all shadow-sm w-full mt-4",
              icon: "border-0 text-amber-500",
            },
          });
        }
      } catch (err) {
        // Silently fail if endpoint is not accessible or returns error
      }
    }
    checkGlobalLicense();
  }, [login, setScope]);

  useEffect(() => {
    let mounted = true;
    const base = api.defaults?.baseURL || "/api";

    async function fetchBrandingMeta() {
      try {
        // Single combined roundtrip for both background & hero metadata
        const resp = await api.get("/admin/settings/login-branding-info", {
          __background: true,
          __skipNetworkRetry: true,
        });
        if (resp?.data?.background && resp?.data?.hero) {
          return resp.data;
        }
      } catch {}

      // Fallback for older servers lacking the combined endpoint
      const [bgResp, heroResp] = await Promise.all([
        api.get("/admin/settings/login-bg-info", { __background: true, __skipNetworkRetry: true }).catch(() => null),
        api.get("/admin/settings/login-hero-bg-info", { __background: true, __skipNetworkRetry: true }).catch(() => null),
      ]);
      return {
        background: bgResp?.data || { hasBackground: false, opacity: 20, updatedAt: null },
        hero: heroResp?.data || { hasBackground: false, updatedAt: null },
      };
    }

    fetchBrandingMeta()
      .then((meta) => {
        if (!mounted || !meta) return;
        const bgMeta = meta.background || {};
        const heroMeta = meta.hero || {};

        const nextBgOpacity =
          typeof bgMeta.opacity === "number" && !isNaN(bgMeta.opacity)
            ? bgMeta.opacity
            : 20;
        const nextBgUrl = bgMeta.hasBackground
          ? `${base}/admin/settings/login-background${
              bgMeta.updatedAt ? `?v=${encodeURIComponent(String(bgMeta.updatedAt))}` : ""
            }`
          : null;
        const nextHeroUrl = heroMeta.hasBackground
          ? `${base}/admin/settings/login-hero-background${
              heroMeta.updatedAt ? `?v=${encodeURIComponent(String(heroMeta.updatedAt))}` : ""
            }`
          : null;

        setLoginBackgroundOpacity(nextBgOpacity);
        setLoginBackgroundUrl(nextBgUrl);
        setLoginHeroImageUrl(nextHeroUrl);
        writeCachedLoginBranding({
          backgroundUrl: nextBgUrl,
          backgroundOpacity: nextBgOpacity,
          heroUrl: nextHeroUrl,
        });
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  // Close suggestion dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (
        suggestionRef.current &&
        !suggestionRef.current.contains(e.target) &&
        e.target !== usernameRef.current
      ) {
        setShowSuggestion(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // When user focuses or clicks the username field, show saved credential suggestion if typed >= 2 chars
  const handleUsernameFocus = useCallback(() => {
    if (
      savedProfiles.length &&
      usernameQuery.trim().length >= 2 &&
      !isAutoFillingRef.current
    ) {
      setShowSuggestion(true);
    }
  }, [savedProfiles, usernameQuery]);

  // When user selects the suggested username, fill username field and focus password
  const handleSelectSuggestion = useCallback(
    (profile) => {
      if (!profile) return;
      if (usernameRef.current) {
        usernameRef.current.value = profile.username || "";
        setInputValue(usernameRef.current, profile.username || "");
      }
      if (passwordRef.current && profile.password) {
        passwordRef.current.value = profile.password;
        setInputValue(passwordRef.current, profile.password);
      }
      setUsernameQuery(profile.username || "");
      setRememberMe(true);
      setShowSuggestion(false);
    },
    [setInputValue],
  );

  const filteredProfiles = savedProfiles.filter((profile) => {
    const query = usernameQuery.trim().toLowerCase();
    if (!query) return true;
    return profile.username.toLowerCase().includes(query);
  });

  const shouldShowSuggestion =
    showSuggestion &&
    usernameQuery.trim().length >= 2 &&
    filteredProfiles.length > 0;

  useEffect(() => {
    if (
      initialized &&
      token &&
      !handledStartupRedirect.current &&
      !renewingLicenseRef.current
    ) {
      handledStartupRedirect.current = true;
      navigate("/", { replace: true });
    }
  }, [initialized, token, navigate]);

  /**
   * Handles the login form submission.
   * Authenticates the user, saves credentials if rememberMe is true, and sets the active branch scope.
   * @param {React.FormEvent<HTMLFormElement>} e - The form submission event.
   */
  async function onSubmit(e) {
    e.preventDefault();

    // Read values directly from refs (fixes React/Browser autofill mismatch)
    const submittedUsername = usernameRef.current?.value?.trim() || "";
    const submittedPassword = passwordRef.current?.value || "";

    if (!submittedUsername || !submittedPassword) {
      setError("Please enter both username and password");
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const data = await login({
        username: submittedUsername,
        password: submittedPassword,
        rememberMe,
      });

      // ── Save or clear remembered credentials ──────────────
      if (rememberMe) {
        authStorage.saveRememberedCredentials(
          submittedUsername,
          submittedPassword,
          { profilePictureUrl: data?.user?.profile_picture_url || "" },
        );
        authStorage.saveRememberMePreference(true);
      } else {
        authStorage.clearRememberedCredentials(submittedUsername);
        authStorage.saveRememberMePreference(false);
      }

      // ── Clear form fields on successful login ──────────────
      if (usernameRef.current) {
        setInputValue(usernameRef.current, "");
      }
      if (passwordRef.current) {
        setInputValue(passwordRef.current, "");
      }
      setUsernameQuery("");

      const branches = Array.isArray(data?.user?.branchIds)
        ? data.user.branchIds.map(Number).filter((n) => Number.isFinite(n))
        : [];
      const companies = Array.isArray(data?.user?.companyIds)
        ? data.user.companyIds.map(Number).filter((n) => Number.isFinite(n))
        : [];

      if (branches.length === 1) {
        const branchId = branches[0];
        let companyId =
          Number(data?.user?.companyId || data?.user?.company_id) ||
          (companies.length > 0 ? companies[0] : null);
        if (!companyId) {
          try {
            const res = await api.get("/admin/branches");
            const items = Array.isArray(res.data?.items) ? res.data.items : [];
            const b = items.find((x) => Number(x.id) === Number(branchId));
            if (b) companyId = Number(b.company_id);
          } catch {
            companyId = companies[0] || 1;
          }
        }
        setScope((prev) => ({
          ...prev,
          companyId: companyId || prev.companyId || 1,
          branchId: branchId,
        }));

        navigate("/", { replace: true });
      } else {
        navigate("/select-branch", { replace: true });
      }
    } catch (err) {
      if (err?.response?.data?.error === "PASSWORD_RESET_REQUIRED") {
        navigate("/reset-password", { replace: true });
        return;
      }

      if (err?.response?.data?.error === "LICENSE_EXPIRED") {
        setLoading(false);
        const canRenew = err.response.data.canRenew;

        if (canRenew) {
          Swal.fire({
            title: "License Expired",
            html: `
              <p class="text-slate-500 text-sm mb-5">Your company license has expired. Please log in to renew your license.</p>
              <div class="space-y-4">
                <input id="swal-login-username-retry" class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all outline-none text-slate-700 placeholder-slate-400 bg-white dark:bg-slate-900 focus:bg-white" placeholder="Username" value="${submittedUsername}">
                <input id="swal-login-password-retry" type="password" class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all outline-none text-slate-700 placeholder-slate-400 bg-white dark:bg-slate-900 focus:bg-white" placeholder="Password">
              </div>
            `,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Renew License",
            cancelButtonText: "Cancel",
            buttonsStyling: false,
            customClass: {
              container: "backdrop-blur-sm bg-slate-900/40",
              popup: "rounded-2xl shadow-2xl border-0 p-6",
              title: "text-xl font-bold text-slate-800 mt-2",
              actions: "w-full flex gap-3 mt-6",
              confirmButton:
                "flex-1 bg-brand-600 text-white px-6 py-3 rounded-xl font-semibold hover:bg-brand-700 transition-all shadow-sm",
              cancelButton:
                "flex-1 bg-slate-100 text-slate-600 px-6 py-3 rounded-xl font-semibold hover:bg-slate-200 transition-all",
              icon: "border-0 text-amber-500",
            },
            didOpen: () => {
              const u = document.getElementById("swal-login-username-retry");
              const p = document.getElementById("swal-login-password-retry");
              if (u && !u.value) u.focus();
              else if (p) p.focus();
            },
            preConfirm: () => {
              const u = document.getElementById(
                "swal-login-username-retry",
              ).value;
              const p = document.getElementById(
                "swal-login-password-retry",
              ).value;
              if (!u || !p) {
                Swal.showValidationMessage(
                  "Please enter both username and password",
                );
                return false;
              }
              return { username: u, password: p };
            },
          }).then(async (result) => {
            if (result.isConfirmed) {
              setLoading(true);
              renewingLicenseRef.current = true;
              try {
                const data = await login({
                  username: result.value.username,
                  password: result.value.password,
                  rememberMe: false,
                  intent: "renew",
                });

                const branches = Array.isArray(data?.user?.branchIds)
                  ? data.user.branchIds.map(Number).filter(Number.isFinite)
                  : [];
                const companies = Array.isArray(data?.user?.companyIds)
                  ? data.user.companyIds.map(Number).filter(Number.isFinite)
                  : [];

                if (branches.length === 1) {
                  const branchId = branches[0];
                  let companyId = companies.length === 1 ? companies[0] : null;
                  if (!companyId) companyId = companies[0] || 1;
                  setScope((prev) => ({
                    ...prev,
                    companyId: companyId || prev.companyId || 1,
                    branchId: branchId,
                  }));
                }

                setShowPaymentModal(true);
              } catch (retryErr) {
                toast.error(
                  retryErr?.response?.data?.message ||
                    retryErr?.message ||
                    "Renewal login failed",
                );
              } finally {
                setLoading(false);
              }
            }
          });
        } else {
          Swal.fire({
            title: "License Expired",
            text: "Your company license has expired. Please contact your administrator to renew.",
            icon: "error",
            allowOutsideClick: false,
            allowEscapeKey: false,
            showCancelButton: false,
            confirmButtonText: "Close",
            buttonsStyling: false,
            customClass: {
              container: "backdrop-blur-sm bg-slate-900/40",
              popup: "rounded-2xl shadow-2xl border-0 p-6",
              title: "text-2xl font-bold text-slate-800 mt-2",
              htmlContainer: "text-slate-500 text-base mt-2",
              confirmButton:
                "bg-brand-600 text-white px-8 py-3 rounded-xl font-semibold hover:bg-brand-700 transition-all shadow-sm w-full mt-4",
              icon: "border-0 text-red-500",
            },
          });
        }
        return;
      }

      const msg =
        err?.response?.data?.message || err?.message || "Login failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh w-full flex items-stretch md:items-center justify-center relative overflow-y-auto bg-white dark:bg-slate-950 p-0 md:p-6">
      {/* Small devices (< md): Background image is the Login Hero Image updated in System Administration Settings */}
      {loginHeroImageUrl && (
        <>
          <div
            className="block md:hidden fixed inset-0 pointer-events-none z-0 bg-cover bg-center transition-all duration-300"
            style={{
              backgroundImage: `url(${loginHeroImageUrl})`,
            }}
          />
          {/* Mobile contrast & readability overlay */}
          <div className="block md:hidden fixed inset-0 pointer-events-none z-0 bg-slate-950/30 backdrop-blur-[1px]" />
        </>
      )}

      {/* Desktop (md+): Full-device background layer with configured portal background */}
      {loginBackgroundUrl && (
        <div
          className="hidden md:block fixed inset-0 pointer-events-none z-0 bg-cover bg-center transition-opacity duration-300"
          style={{
            backgroundImage: `url(${loginBackgroundUrl})`,
            opacity: Math.max(0, Math.min(100, Number(loginBackgroundOpacity ?? 20))) / 100,
          }}
        />
      )}

      <div className="w-full min-h-dvh md:min-h-0 md:max-w-3xl lg:max-w-4xl bg-white/90 md:bg-white dark:bg-slate-900/90 dark:md:bg-slate-900 backdrop-blur-xl md:backdrop-blur-none rounded-none md:rounded-3xl shadow-none md:shadow-2xl overflow-hidden flex flex-col md:flex-row md:max-h-[calc(100vh-1.5rem)] md:my-auto transition-all relative z-10 border-0 md:border border-slate-200/60 dark:border-slate-800/60">
        {/* Left Side: Form */}
        <div
          className="w-full md:w-1/2 flex-1 md:flex-none px-5 py-6 sm:px-8 sm:py-8 md:p-6 flex flex-col relative bg-transparent overflow-y-auto [scrollbar-width:thin] min-h-dvh md:min-h-0"
        >
          {/* Inner background on small devices (< md): Login Hero Image */}
          {loginHeroImageUrl && (
            <div
              className="block md:hidden absolute inset-0 pointer-events-none z-0 bg-cover bg-center"
              style={{
                backgroundImage: `url(${loginHeroImageUrl})`,
                opacity: 0.08,
              }}
            />
          )}

          {/* Subtle inner background for desktop contrast */}
          {loginBackgroundUrl && (
            <div
              className="hidden md:block absolute inset-0 pointer-events-none transition-opacity duration-300 z-0 bg-cover bg-center"
              style={{
                backgroundImage: `url(${loginBackgroundUrl})`,
                opacity: Math.max(0, Math.min(100, Number(loginBackgroundOpacity ?? 20))) / 100,
              }}
            />
          )}

          <div className="max-w-md w-full mx-auto relative z-10 flex-1 flex flex-col justify-between md:flex-none md:my-auto md:py-1">
            {/* Logo pinned to top on mobile/small devices */}
            <div className="flex justify-center pt-2 pb-4 md:pt-0 md:pb-0 md:mb-3.5">
              <div className="w-full max-w-[260px] md:w-auto md:max-w-none justify-center bg-white/95 backdrop-blur-md px-6 py-2.5 md:px-5 md:py-2 rounded-full shadow-sm flex items-center gap-2.5 border border-slate-200">
                <img
                  src="/OMNISUITE_ICON_CLEAR.png"
                  alt="OmniSuite ERP"
                  className="h-7 w-auto object-contain"
                />
                <span className="font-bold text-slate-900 text-lg tracking-tight">
                  OmniSuite ERP
                </span>
              </div>
            </div>

            <div className="my-auto w-full py-4 md:my-0 md:py-0">
              <div className="text-center mb-3 sm:mb-4 md:mb-3.5">
                <h1 className="text-2xl sm:text-3xl font-normal text-slate-900 dark:text-white tracking-tight mb-1">
                  {savedProfiles.length > 0 ? "Welcome Back" : "Welcome"}
                </h1>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium">
                  Sign in to manage your enterprise operations.
                </p>
              </div>

            {error ? (
              <div className="mb-3 rounded-lg border border-status-error/30 bg-red-50 px-3.5 py-2 text-status-error text-xs sm:text-sm">
                {error}
              </div>
            ) : null}

            <form
              onSubmit={onSubmit}
              className="space-y-2.5 sm:space-y-3"
              autoComplete="on"
              method="post"
            >
              <div className="relative w-full">
                <label
                  className="block text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-200 mb-1 tracking-wide"
                  htmlFor="username"
                >
                  Username
                </label>
                <input
                  id="username"
                  name="username"
                  type="text"
                  className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-sm sm:text-base font-normal text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 shadow-xs focus:border-blue-500 focus:ring-3 focus:ring-blue-400/20 outline-none transition-all"
                  ref={usernameRef}
                  autoComplete="username"
                  required
                  defaultValue=""
                  onFocus={handleUsernameFocus}
                  onClick={handleUsernameFocus}
                  onChange={(e) => {
                    const val = e.target.value;
                    setUsernameQuery(val);
                    if (savedProfiles.length && !isAutoFillingRef.current) {
                      if (val.trim().length >= 2) {
                        setShowSuggestion(true);
                      }
                      const matched = savedProfiles.find(
                        (p) =>
                          p.username.toLowerCase() === val.trim().toLowerCase(),
                      );
                      if (matched && matched.password && passwordRef.current) {
                        setInputValue(passwordRef.current, matched.password);
                      }
                    }
                  }}
                />

                {/* Credential suggestion dropdown */}
                {shouldShowSuggestion && (
                  <div
                    ref={suggestionRef}
                    className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-50 max-h-56 overflow-y-auto overflow-x-hidden"
                  >
                    {filteredProfiles.map((profile) => (
                      <button
                        key={profile.username}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleSelectSuggestion(profile);
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleSelectSuggestion(profile);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 transition-colors border-b border-slate-100 last:border-0 text-left"
                      >
                        {profile.profilePictureUrl ? (
                          <img
                            src={profile.profilePictureUrl}
                            alt=""
                            className="w-7 h-7 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div
                            className="w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-xs shrink-0"
                            style={{
                              background:
                                profile.avatarColor ||
                                authStorage.getRememberedAvatarColor(
                                  profile.username,
                                ),
                            }}
                          >
                            {profile.username.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-xs sm:text-sm text-slate-800 leading-tight truncate">
                            {profile.username}
                          </div>
                          <div className="text-[11px] text-slate-400 leading-tight">
                            ••••••••
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="w-full">
                <label
                  className="block text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-200 mb-1 tracking-wide"
                  htmlFor="password"
                >
                  Password
                </label>
                <div className="relative w-full">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-sm sm:text-base font-normal text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 shadow-xs focus:border-blue-500 focus:ring-3 focus:ring-blue-400/20 outline-none transition-all pr-12"
                    ref={passwordRef}
                    autoComplete="current-password"
                    required
                    defaultValue=""
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer pt-0.5">
                <input
                  type="checkbox"
                  className="rounded border-slate-300 dark:border-slate-700 text-amber-500 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                  checked={rememberMe}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRememberMe(checked);
                    authStorage.saveRememberMePreference(checked);
                  }}
                />
                Remember me
              </label>

              <button
                type="submit"
                className="w-full bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-sm sm:text-base py-2.5 sm:py-3 px-5 rounded-xl shadow-sm hover:shadow transition-all mt-1 tracking-wider uppercase cursor-pointer"
                disabled={loading}
              >
                {loading ? "Signing in…" : "Submit"}
              </button>

              <div className="mt-2 text-center">
                <Link
                  to="/forgot-password"
                  className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white font-bold underline underline-offset-4 transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
            </form>
            </div>

            <div className="mt-auto pt-4 pb-1 md:mt-4 md:pt-2.5 md:pb-0 border-t border-amber-200/60 flex flex-col items-center gap-1 text-xs font-medium text-slate-600">
              <div>
                Powered by{" "}
                <a
                  href="https://www.stannesstechnologies.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-slate-800 transition-colors font-medium"
                >
                  Stanness Technologies
                </a>
              </div>
              <div className="flex gap-4">
                <Link
                  to="/privacy-policy"
                  className="hover:text-slate-800 transition-colors text-[11px]"
                >
                  Privacy Policy
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Image and Glassmorphic Elements */}
        <div
          className={`hidden md:flex md:w-1/2 relative overflow-hidden flex-col justify-between p-3 sm:p-4 lg:p-5 select-none max-h-[calc(100vh-1rem)] sm:max-h-[calc(100vh-1.5rem)] ${
            loginHeroImageUrl
              ? "bg-slate-900"
              : "bg-white border-l border-slate-200/80 dark:border-slate-800"
          }`}
        >
          {/* Full-bleed hero image covering the entire right window (only when configured) */}
          {loginHeroImageUrl && (
            <>
              <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none select-none">
                <img
                  src={loginHeroImageUrl}
                  alt="Hero Illustration"
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  className="w-full h-full object-cover object-center transition-all duration-300"
                />
              </div>

              {/* Subtle dimming layer for text contrast */}
              <div className="absolute inset-0 bg-black/20 pointer-events-none z-[1]" />
            </>
          )}

          {/* Glassmorphic Carousel */}
          <div className="w-full flex justify-center z-10 shrink-0">
            <div
              className={`backdrop-blur-md px-3.5 py-2 rounded-xl shadow-sm flex items-center justify-between w-full max-w-md border ${
                loginHeroImageUrl
                  ? "bg-white/20 border-white/30 text-white shadow-lg"
                  : "bg-slate-50 border-slate-200 text-slate-800"
              }`}
            >
              <div className="flex-1 overflow-hidden relative h-5">
                {CAROUSEL_MESSAGES.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`absolute inset-0 w-full flex items-center font-bold transition-all duration-500 ease-in-out text-xs sm:text-sm truncate ${
                      loginHeroImageUrl ? "text-white" : "text-slate-800"
                    }`}
                    style={{
                      transform: `translateY(${(idx - carouselIndex) * 100}%)`,
                      opacity: idx === carouselIndex ? 1 : 0,
                    }}
                  >
                    {msg}
                  </div>
                ))}
              </div>
              <div className="w-2 h-2 bg-amber-400 rounded-full animate-pulse ml-3 shrink-0"></div>
            </div>
          </div>

          {/* Glassmorphic Calendar & Upcoming Events */}
          <div className="w-full flex flex-col gap-2 z-10 mt-auto shrink-0">
            {/* Calendar Strip */}
            <div
              className={`backdrop-blur-md px-3 py-1.5 rounded-2xl border ${
                loginHeroImageUrl
                  ? "bg-black/25 border-white/20 text-white"
                  : "bg-slate-50 border-slate-200 text-slate-800"
              }`}
            >
              <div className="flex justify-between items-center px-1">
                {[...Array(7)].map((_, i) => {
                  const d = new Date(currentDate);
                  d.setDate(d.getDate() - 3 + i);
                  const isToday = i === 3;
                  return (
                    <div
                      key={i}
                      className={`flex flex-col items-center px-1.5 py-0.5 rounded-lg transition-all ${
                        isToday
                          ? loginHeroImageUrl
                            ? "bg-white/25 scale-105 font-black text-amber-300"
                            : "bg-amber-100 scale-105 font-black text-amber-700"
                          : "opacity-75"
                      }`}
                    >
                      <span className="text-[10px] font-semibold">
                        {d.toLocaleDateString("en-US", { weekday: "short" })}
                      </span>
                      <span
                        className={`font-bold ${isToday ? "text-sm sm:text-base" : "text-xs"}`}
                      >
                        {d.getDate()}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Upcoming Events Widget */}
            <div className="backdrop-blur-md bg-white/95 dark:bg-slate-900/95 border border-white/40 dark:border-slate-800 p-2.5 sm:p-3 rounded-xl shadow-lg flex flex-col gap-1.5 w-full max-h-[110px] sm:max-h-[130px] overflow-y-auto">
              <h3 className="font-bold text-slate-900 text-xs sm:text-sm border-b border-slate-200 pb-1 flex items-center justify-between">
                <span>Upcoming Events</span>
              </h3>

              {upcomingEvents.announcements && upcomingEvents.announcements.length > 0 && (
                <div className="flex items-start gap-2 bg-blue-50/70 p-2 rounded-lg">
                  <div className="bg-blue-100 text-blue-600 p-1.5 rounded-md shrink-0">
                    <Megaphone size={16} />
                  </div>
                  <div className="relative flex-1 overflow-hidden min-h-[32px]">
                    {upcomingEvents.announcements.map((ann, idx) => (
                      <div
                        key={idx}
                        className="absolute inset-0 transition-all duration-500 ease-in-out flex items-center"
                        style={{
                          transform: `translateX(${(idx - announcementIndex) * 100}%)`,
                          opacity: idx === announcementIndex ? 1 : 0,
                        }}
                      >
                        <p className="text-slate-900 text-xs sm:text-sm font-normal leading-snug w-full truncate">
                          {ann}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {upcomingEvents.birthdays?.map((bd, idx) => (
                <div key={`bd-${idx}`} className="flex items-center gap-2">
                  <div className="bg-pink-100 text-pink-600 p-1.5 rounded-md shrink-0">
                    <Gift size={15} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-normal text-slate-700 text-xs truncate">
                      {bd.full_name}'s Birthday
                    </h4>
                    <p className="text-slate-500 text-[10px]">
                      {bd.celebration_date}
                    </p>
                  </div>
                </div>
              ))}

              {upcomingEvents.anniversaries?.map((an, idx) => (
                <div key={`an-${idx}`} className="flex items-center gap-2">
                  <div className="bg-amber-100 text-amber-600 p-1.5 rounded-md shrink-0">
                    <Award size={15} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-normal text-slate-700 text-xs truncate">
                      {an.full_name}'s Work Anniversary
                    </h4>
                    <p className="text-slate-500 text-[10px]">
                      {an.celebration_date}
                    </p>
                  </div>
                </div>
              ))}

              {(!upcomingEvents.announcements || upcomingEvents.announcements.length === 0) &&
                upcomingEvents.birthdays?.length === 0 &&
                upcomingEvents.anniversaries?.length === 0 && (
                  <div className="text-center py-2 text-slate-400 text-xs">
                    No upcoming events
                  </div>
                )}
            </div>
          </div>
        </div>
      </div>
      <PaymentPackageModal
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        companyId={scope?.companyId || null}
      />
    </div>
  );

}