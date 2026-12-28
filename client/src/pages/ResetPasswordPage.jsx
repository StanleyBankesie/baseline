/**
 * @fileoverview ResetPasswordPage component for OmniSuite ERP.
 * Matches the LoginPage UI design, CSS, and responsive mobile/desktop layout.
 */

import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { Eye, EyeOff, Megaphone, Gift, Award } from "lucide-react";
import { api } from "../api/client.js";

const CAROUSEL_MESSAGES = [
  "Empowering Your Project Operations",
  "Seamless Project & Workflow Management",
  "Streamline Your Delivery Today",
];

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);

  const [loginBackgroundUrl, setLoginBackgroundUrl] = useState(null);
  const [loginBackgroundOpacity] = useState(20);
  const [loginHeroImageUrl, setLoginHeroImageUrl] = useState(null);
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
      } catch {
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

  useEffect(() => {
    let mounted = true;
    async function loadLoginBackground() {
      try {
        const resp = await api.get("/admin/settings/login-bg-info");
        const meta = resp?.data;
        if (!mounted || !meta?.hasBackground) return;
        const version = meta.updatedAt || Date.now();
        const base = api.defaults?.baseURL || "/api";
        setLoginBackgroundUrl(
          `${base}/admin/settings/login-background?v=${encodeURIComponent(
            String(version),
          )}`,
        );
      } catch {}
    }
    loadLoginBackground().catch(() => {});

    async function loadLoginHeroBackground() {
      try {
        const resp = await api.get("/admin/settings/login-hero-bg-info");
        const meta = resp?.data;
        if (!mounted || !meta?.hasBackground) return;
        const version = meta.updatedAt || Date.now();
        const base = api.defaults?.baseURL || "/api";
        setLoginHeroImageUrl(
          `${base}/admin/settings/login-hero-background?v=${encodeURIComponent(
            String(version),
          )}`,
        );
      } catch {}
    }
    loadLoginHeroBackground().catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.post("/forgot-password/reset", {
        username,
        otp,
        new_password: newPassword,
      });
      toast.success("Password reset successfully");
      navigate("/login", { replace: true });
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to reset password";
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
            opacity:
              Math.max(0, Math.min(100, Number(loginBackgroundOpacity ?? 20))) /
              100,
          }}
        />
      )}

      <div className="w-full min-h-dvh md:min-h-0 md:max-w-3xl lg:max-w-4xl bg-white/90 md:bg-white dark:bg-slate-900/90 dark:md:bg-slate-900 backdrop-blur-xl md:backdrop-blur-none rounded-none md:rounded-3xl shadow-none md:shadow-2xl overflow-hidden flex flex-col md:flex-row md:max-h-[calc(100vh-1.5rem)] md:my-auto transition-all relative z-10 border-0 md:border border-slate-200/60 dark:border-slate-800/60">
        {/* Left Side: Form */}
        <div className="w-full md:w-1/2 flex-1 md:flex-none px-5 py-6 sm:px-8 sm:py-8 md:p-6 flex flex-col relative bg-transparent overflow-y-auto [scrollbar-width:thin] min-h-dvh md:min-h-0">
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
                opacity:
                  Math.max(
                    0,
                    Math.min(100, Number(loginBackgroundOpacity ?? 20)),
                  ) / 100,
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
                  New Password
                </h1>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium">
                  Enter the OTP sent to your email and your new password.
                </p>
              </div>

              {error ? (
                <div className="mb-3 rounded-lg border border-status-error/30 bg-red-50 px-3.5 py-2 text-status-error text-xs sm:text-sm">
                  {error}
                </div>
              ) : null}

              <form onSubmit={onSubmit} className="space-y-2.5 sm:space-y-3">
                <div className="relative w-full">
                  <label
                    className="block text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-200 mb-1 tracking-wide"
                    htmlFor="reset-username"
                  >
                    Username
                  </label>
                  <input
                    id="reset-username"
                    name="username"
                    type="text"
                    className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-sm sm:text-base font-normal text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 shadow-xs focus:border-blue-500 focus:ring-3 focus:ring-blue-400/20 outline-none transition-all"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>

                <div className="w-full">
                  <label
                    className="block text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-200 mb-1 tracking-wide"
                    htmlFor="reset-otp"
                  >
                    OTP Code
                  </label>
                  <input
                    id="reset-otp"
                    name="otp"
                    type="text"
                    className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-sm sm:text-base font-normal text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 shadow-xs focus:border-blue-500 focus:ring-3 focus:ring-blue-400/20 outline-none transition-all"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    inputMode="numeric"
                    pattern="\d{6}"
                    placeholder="6-digit code"
                    required
                  />
                </div>

                <div className="w-full">
                  <label
                    className="block text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-200 mb-1 tracking-wide"
                    htmlFor="reset-new-password"
                  >
                    New Password
                  </label>
                  <div className="relative w-full">
                    <input
                      id="reset-new-password"
                      name="newPassword"
                      type={showPassword ? "text" : "password"}
                      className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-sm sm:text-base font-normal text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 shadow-xs focus:border-blue-500 focus:ring-3 focus:ring-blue-400/20 outline-none transition-all pr-12"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                      required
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

                <button
                  type="submit"
                  className="w-full bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-sm sm:text-base py-2.5 sm:py-3 px-5 rounded-xl shadow-sm hover:shadow transition-all mt-1 tracking-wider uppercase cursor-pointer"
                  disabled={loading}
                >
                  {loading ? "Resetting…" : "Reset Password"}
                </button>

                <div className="mt-2 text-center">
                  <Link
                    to="/login"
                    className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white font-bold underline underline-offset-4 transition-colors"
                  >
                    Back to login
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

              {upcomingEvents.announcements &&
                upcomingEvents.announcements.length > 0 && (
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

              {(!upcomingEvents.announcements ||
                upcomingEvents.announcements.length === 0) &&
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
    </div>
  );
}
