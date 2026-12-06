import React from "react";
import { useLocation, useNavigate, NavLink } from "react-router-dom";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { usePermission } from "../auth/PermissionContext.jsx";
import { MODULES_REGISTRY } from "../data/modulesRegistry.js";

// ─── Module Top Navigation Dropdown Component ───────────────────
export function ModuleNavDropdown({ section, location, navigate, moduleKey }) {
  const [open, setOpen] = React.useState(false);
  const [menuPos, setMenuPos] = React.useState({ top: 0, left: 0 });
  const ref = React.useRef(null);
  const btnRef = React.useRef(null);
  const { canPerformAction, canViewDashboardElement, canAccessPath } = usePermission();

  const visibleItems = React.useMemo(() => {
    const rawItems = section.items || section.features || [];
    const mk = moduleKey || (location.pathname.split("/").filter(Boolean)[0] || "");
    const moduleInfo = MODULES_REGISTRY[mk] || {};
    const features = moduleInfo.features || [];
    const dashboards = moduleInfo.dashboards || [];

    return rawItems.filter((item) => {
      if (!item || item.hidden || !(item.path || item.title || item.name || item.label)) return false;
      const title = item.title || item.name || item.label;

      if (item.feature_key) {
        if (!canPerformAction(`${mk}:${item.feature_key}`, "view")) return false;
      }

      // 1. Check if it's a known feature by exact label
      const featureMatch = features.find(f => f.label === title || f.name === title);
      if (featureMatch) {
        if (!canPerformAction(`${mk}:${featureMatch.key}`, "view")) return false;
        return true;
      }
      
      // 2. Check if it's a known dashboard
      const dashboardMatch = dashboards.find(d => d.label === title || d.name === title);
      if (dashboardMatch) {
        if (!canViewDashboardElement(mk, "dashboard", dashboardMatch.key)) return false;
        return true;
      }

      // 3. Fuzzy match on title/label
      const searchTitle = title.toLowerCase().replace(/[^a-z0-9]/g, '');
      const fuzzyFeature = features.find(f => {
        const fLabel = (f.label || "").toLowerCase().replace(/[^a-z0-9]/g, '');
        if (fLabel.length > 4 && searchTitle.length > 4) {
           return searchTitle.includes(fLabel) || fLabel.includes(searchTitle);
        }
        return false;
      });
      
      if (fuzzyFeature) {
        if (!canPerformAction(`${mk}:${fuzzyFeature.key}`, "view")) return false;
        return true;
      }

      // 4. Try to derive feature key from path
      if (item.path) {
        const parts = item.path.split("/").filter(Boolean);
        if (parts.length > 1 && parts[0] === mk) {
           const pathKey = parts[parts.length - 1];
           const pathFeatureMatch = features.find(f => f.key === pathKey);
           if (pathFeatureMatch) {
             if (!canPerformAction(`${mk}:${pathFeatureMatch.key}`, "view")) return false;
             return true;
           }
        }
        
        // 5. Special fallback for reports (many reports don't match feature keys exactly)
        if (item.path.includes('/reports')) {
           const hasGenericReports = features.find(f => f.key === 'reports' || f.key === 'project-reports' || f.key === 'production-reports');
           if (hasGenericReports) {
              if (!canPerformAction(`${mk}:${hasGenericReports.key}`, "view")) return false;
           }
        }

        // 6. Final fallback: use the system's canAccessPath
        if (!canAccessPath(item.path, "view")) return false;
        return true;
      }
      
      return false;
    });
  }, [section, canPerformAction, canViewDashboardElement, canAccessPath, moduleKey, location]);

  React.useEffect(() => {
    if (!open) return;
    function handler(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  if (visibleItems.length === 0) return null;

  const sectionTitle = section.title || section.name || section.category || "Section";
  const isSectionActive = visibleItems.some((i) => location.pathname === i.path);

  return (
    <div ref={ref} className="relative flex-shrink-0">
      <button
        ref={btnRef}
        type="button"
        onClick={() => {
          if (!open && btnRef.current) {
            const rect = btnRef.current.getBoundingClientRect();
            const maxLeft = typeof window !== "undefined" ? Math.max(8, window.innerWidth - 280) : rect.left;
            setMenuPos({
              top: rect.bottom + 8,
              left: Math.min(rect.left, maxLeft),
            });
          }
          setOpen((v) => !v);
        }}
        className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all whitespace-nowrap ${
          isSectionActive
            ? "bg-brand-900 text-white shadow-sm"
            : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-brand-800 dark:hover:text-brand-300"
        }`}
      >
        <span>{sectionTitle}</span>
        <ChevronDown size={13} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          className="fixed z-[60] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl overflow-hidden animate-fadeIn"
          style={{ top: menuPos.top, left: menuPos.left, minWidth: 240, maxWidth: 340 }}
        >
          <div className="p-1.5 grid grid-cols-1 gap-1 max-h-80 overflow-y-auto">
            {visibleItems.map((item, idx) => {
              const itemTitle = item.title || item.name || item.label;
              const itemPath = item.path;
              const itemIcon = item.icon;
              const itemDesc = item.description || item.desc;
              const isActive = location.pathname === itemPath;

              return (
                <button
                  key={itemPath || itemTitle || idx}
                  type="button"
                  onClick={() => {
                    if (itemPath) navigate(itemPath);
                    setOpen(false);
                  }}
                  className={`flex items-start gap-2.5 w-full px-3 py-2 rounded-lg text-sm font-medium text-left transition-colors ${
                    isActive
                      ? "bg-brand-900 text-white"
                      : "text-slate-700 dark:text-slate-300 hover:bg-brand-50 dark:hover:bg-brand-900/20 hover:text-brand-700 dark:hover:text-brand-300"
                  }`}
                >
                  {typeof itemIcon === "string" ? (
                    <span className="text-base flex-shrink-0 mt-0.5">{itemIcon}</span>
                  ) : itemIcon && (typeof itemIcon === "function" || (typeof itemIcon === "object" && (itemIcon.$typeof || itemIcon.render))) ? (
                    React.createElement(itemIcon, { className: "w-4 h-4 flex-shrink-0 mt-0.5" })
                  ) : (
                    <span className="text-base flex-shrink-0 mt-0.5">📄</span>
                  )}
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="truncate leading-snug">{itemTitle}</span>
                    {itemDesc && (
                      <span
                        className={`text-[11px] font-normal truncate leading-tight ${
                          isActive ? "text-white/80" : "text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {itemDesc}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Module Top Navigation Bar Component ───────────────────────
export function ModuleTopNavBar({ sections = [], headerActions = [], moduleKey }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { canAccessPath } = usePermission();

  const mk = moduleKey || (location.pathname.split("/").filter(Boolean)[0] || "");
  const moduleInfo = MODULES_REGISTRY[mk];

  const resolvedHeaderActions = React.useMemo(() => {
    const actions = Array.isArray(headerActions) ? [...headerActions] : [];
    // Remove Dashboard button from top navigation bar
    return actions.filter((a) => {
      const p = String(a?.path || "").toLowerCase();
      const l = String(a?.label || a?.title || "").toLowerCase();
      if (l === "dashboard" || p.endsWith("/dashboard") || p.endsWith("/dashboards")) {
        return false;
      }
      return true;
    });
  }, [headerActions]);

  if (!sections.length && !resolvedHeaderActions.length) return null;

  return (
    <div className="hidden md:block sticky top-0 z-30 mx-3 sm:mx-5 -mt-2 lg:-mt-3 mb-1">
      <div className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/70 rounded-2xl shadow-md shadow-slate-900/5 dark:shadow-black/25 px-3 py-1.5 transition-all">
        <div className="flex items-center gap-1 flex-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {/* Back to Modules */}
          <NavLink
            to="/"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/80 hover:text-brand-800 dark:hover:text-brand-300 hover:bg-brand-50 dark:hover:bg-brand-900/30 transition-colors flex-shrink-0 whitespace-nowrap"
          >
            <ArrowLeft size={13} />
            Home
          </NavLink>

          <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1 flex-shrink-0" />

          {/* Header Actions (e.g. Helpdesk) */}
          {resolvedHeaderActions.map((a, i) => (
            <button
              key={i}
              type="button"
              onClick={() => navigate(a.path)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all flex-shrink-0 ${
                location.pathname === a.path
                  ? "bg-brand-900 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-brand-800 dark:hover:text-brand-300"
              }`}
            >
              {a.icon && <span className="text-xs">{typeof a.icon === "string" ? a.icon : React.createElement(a.icon, { className: "w-3.5 h-3.5 inline" })}</span>}
              <span>{a.label || a.title || "Dashboard"}</span>
            </button>
          ))}

          {/* Section Dropdowns */}
          {sections.map((section, idx) => (
            <ModuleNavDropdown
              key={section.title || section.name || idx}
              section={section}
              location={location}
              navigate={navigate}
              moduleKey={mk}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Module Layout Wrapper ─────────────────────────────────────
export default function ModuleLayout({ children, sections = [], headerActions = [], moduleKey }) {
  return (
    <div className="min-h-screen flex flex-col bg-transparent text-slate-900 dark:text-slate-100 w-full max-w-full">
      <div className="flex-1 w-full max-w-full">{children}</div>
    </div>
  );
}
