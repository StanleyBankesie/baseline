import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Clock, Globe } from "lucide-react";

const FORMAT_STORAGE_KEY = "omnisuite.clock24h";

function getInitial24h() {
  try {
    return localStorage.getItem(FORMAT_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Advanced live date & time UI widget.
 * - variant="header": Compact interactive pill for the global topbar with expandable details popover.
 * - variant="card": Elevated calendar-tile + digital clock card for page headers.
 */
export default function LiveDateTimeDisplay({
  variant = "header",
  tone = "auto",
  externalNow = null,
  className = "",
}) {
  const [internalNow, setInternalNow] = useState(() => new Date());
  const [is24h, setIs24h] = useState(getInitial24h);
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const now = externalNow || internalNow;

  useEffect(() => {
    if (externalNow) return undefined;
    const timer = setInterval(() => setInternalNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [externalNow]);

  useEffect(() => {
    if (!open) return undefined;
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const toggle24h = () => {
    setIs24h((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(FORMAT_STORAGE_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  const parts = useMemo(() => {
    const monthShort = now
      .toLocaleDateString(undefined, { month: "short" })
      .toUpperCase();
    const dayNum = String(now.getDate()).padStart(2, "0");
    const weekdayShort = now.toLocaleDateString(undefined, { weekday: "short" });
    const weekdayLong = now.toLocaleDateString(undefined, { weekday: "long" });
    const fullDate = now.toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const compactDate = now.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    const rawHours = now.getHours();
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const seconds = String(now.getSeconds()).padStart(2, "0");
    const period = rawHours >= 12 ? "PM" : "AM";
    const displayHours = is24h
      ? String(rawHours).padStart(2, "0")
      : String(rawHours % 12 || 12).padStart(2, "0");

    const timeMain = `${displayHours}:${minutes}`;
    const timeZone =
      Intl.DateTimeFormat(undefined, { timeZoneName: "short" })
        .formatToParts(now)
        .find((p) => p.type === "timeZoneName")?.value || "Local";
    const ianaZone =
      Intl.DateTimeFormat().resolvedOptions().timeZone || "Local Time";

    return {
      monthShort,
      dayNum,
      weekdayShort,
      weekdayLong,
      fullDate,
      compactDate,
      timeMain,
      seconds,
      period,
      timeZone,
      ianaZone,
    };
  }, [now, is24h]);

  if (variant === "card") {
    const isDark = tone === "dark";
    return (
      <div
        className={`inline-flex items-center gap-3 rounded-2xl px-3.5 py-2 border backdrop-blur-md transition-all ${
          isDark
            ? "bg-white/10 border-white/20 text-white shadow-lg shadow-black/10"
            : "bg-white/90 dark:bg-slate-900/90 border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 shadow-sm"
        } ${className}`}
      >
        {/* Mini Calendar Tile */}
        <div
          className={`flex flex-col items-center justify-center w-11 h-11 rounded-xl overflow-hidden border shrink-0 ${
            isDark
              ? "bg-white/15 border-white/25"
              : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
          }`}
        >
          <span
            className={`w-full text-center text-[9px] font-bold tracking-wider py-0.5 ${
              isDark
                ? "bg-white/20 text-white"
                : "bg-brand-600 text-white"
            }`}
          >
            {parts.monthShort}
          </span>
          <span className="text-sm font-extrabold leading-tight tabular-nums">
            {parts.dayNum}
          </span>
        </div>

        {/* Date & Live Clock */}
        <div className="flex flex-col text-left">
          <div
            className={`text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 ${
              isDark ? "text-white/80" : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <span>{parts.weekdayLong}</span>
            <span className="opacity-40">•</span>
            <span>{parts.fullDate}</span>
          </div>

          <div className="flex items-center gap-2 mt-0.5">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>

            <button
              type="button"
              onClick={toggle24h}
              title="Click to toggle 12h / 24h format"
              className="flex items-baseline gap-1 font-mono tabular-nums cursor-pointer hover:opacity-85 transition-opacity"
            >
              <span className="text-lg font-extrabold tracking-tight leading-none">
                {parts.timeMain}
              </span>
              <span
                className={`text-xs font-bold leading-none ${
                  isDark ? "text-white/75" : "text-slate-400 dark:text-slate-500"
                }`}
              >
                :{parts.seconds}
              </span>
              {!is24h && (
                <span
                  className={`ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                    isDark
                      ? "bg-white/20 text-white"
                      : "bg-brand-50 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300"
                  }`}
                >
                  {parts.period}
                </span>
              )}
            </button>

            <span
              className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md ${
                isDark
                  ? "bg-white/10 text-white/80"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
              }`}
            >
              {parts.timeZone}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Default: compact interactive header pill
  return (
    <div ref={containerRef} className={`relative hidden md:block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group inline-flex items-center gap-2.5 h-9 px-3 rounded-xl bg-slate-100/85 hover:bg-slate-200/75 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 transition-all shadow-xs active:scale-[0.99]"
        title="Click for date & time details"
      >
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
        </span>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          <Calendar className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
          <span>{parts.compactDate}</span>
        </span>

        <span className="h-3.5 w-px bg-slate-300 dark:bg-slate-700" />

        <span className="inline-flex items-baseline gap-0.5 font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-white">
          <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 self-center mr-1" />
          <span>{parts.timeMain}</span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            :{parts.seconds}
          </span>
          {!is24h && (
            <span className="ml-1 text-[10px] font-bold px-1 py-0.2 rounded bg-brand-100/80 dark:bg-brand-900/50 text-brand-700 dark:text-brand-300">
              {parts.period}
            </span>
          )}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-4 z-50 animate-fadeIn">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <div className="flex flex-col items-center justify-center w-10 h-10 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <span className="w-full text-center text-[9px] font-bold tracking-wider py-0.5 bg-brand-600 text-white">
                  {parts.monthShort}
                </span>
                <span className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight tabular-nums">
                  {parts.dayNum}
                </span>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {parts.weekdayLong}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {parts.fullDate}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={toggle24h}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
            >
              {is24h ? "24H" : "12H"}
            </button>
          </div>

          <div className="py-3 flex items-baseline justify-center gap-1 font-mono tabular-nums">
            <span className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {parts.timeMain}
            </span>
            <span className="text-lg font-bold text-slate-400 dark:text-slate-500">
              :{parts.seconds}
            </span>
            {!is24h && (
              <span className="ml-1.5 text-xs font-bold px-2 py-0.5 rounded-md bg-brand-100 dark:bg-brand-900/50 text-brand-700 dark:text-brand-300">
                {parts.period}
              </span>
            )}
          </div>

          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{parts.ianaZone}</span>
            </span>
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
              {parts.timeZone}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
