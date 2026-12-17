import { useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useTenantAuth } from "../context/TenantAuthContext.jsx";
import { Home, Menu, Receipt, User, LogOut, X } from "lucide-react";

export default function PortalLayout({ children }) {
  const { user, logout } = useTenantAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAuthPage = location.pathname === "/login" || location.pathname === "/forgot-password" || location.pathname === "/reset-password";

  const navItems = [
    { path: "/", label: "Dashboard", icon: <Home size={18} /> },
    { path: "/bills", label: "My Bills", icon: <Receipt size={18} /> },
    { path: "/profile", label: "Profile", icon: <User size={18} /> },
  ];

  const renderNavItems = (mobile = false) =>
    navItems.map((item) => {
      const isActive = item.path === "/"
        ? location.pathname === "/"
        : location.pathname.startsWith(item.path);

      return (
        <Link
          key={item.path}
          to={item.path}
          onClick={() => setMobileMenuOpen(false)}
          aria-current={isActive ? "page" : undefined}
          className={
            mobile
              ? `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-brand-50 text-brand-900 dark:bg-brand-950/60 dark:text-brand-200"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`
              : `inline-flex h-full items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors ${
                  isActive
                    ? "border-gold-500 text-brand-900 dark:text-brand-200"
                    : "border-transparent text-slate-600 hover:text-brand-900 dark:text-slate-300 dark:hover:text-white"
                }`
          }
        >
          {item.icon}
          {item.label}
        </Link>
      );
    });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0b0f19] dark:text-slate-100">
      {!isAuthPage && (
        <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/95">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
            <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="OmniSuite Tenant Portal home">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-950">
                <img
                  src="/OMNISUITE_ICON_CLEAR.png"
                  alt=""
                  className="h-7 w-7 object-contain"
                />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">OmniSuite</span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Tenant Portal</span>
              </span>
            </Link>

            <nav aria-label="Main navigation" className="hidden h-full items-center gap-1 md:flex">
              {renderNavItems()}
            </nav>

            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden max-w-[140px] truncate text-xs font-medium text-slate-500 dark:text-slate-400 sm:inline">
                {user?.customer_name || user?.tenant_name || user?.full_name || "Tenant"}
              </span>
              <button
                type="button"
                onClick={logout}
                className="hidden items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 md:inline-flex dark:border-rose-900/70 dark:bg-slate-950 dark:text-rose-300 dark:hover:bg-rose-950/40"
              >
                <LogOut size={16} />
                Sign out
              </button>
              <button
                type="button"
                aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((open) => !open)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-900/40 md:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>
          {mobileMenuOpen && (
            <nav aria-label="Mobile navigation" className="space-y-1 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
              {renderNavItems(true)}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                className="mt-1 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"
              >
                <LogOut size={18} />
                Sign out
              </button>
            </nav>
          )}
        </header>
      )}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}

export function PortalProtectedRoute({ children }) {
  const { token, loading, user } = useTenantAuth();

  if (loading) return null;

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  return children || <Outlet />;
}

export function PortalGuestRoute({ children }) {
  const { token, loading } = useTenantAuth();

  if (loading) return null;

  if (token) {
    return <Navigate to="/" replace />;
  }

  return children;
}
