import { useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useOwnerAuth } from "../context/OwnerAuthContext.jsx";
import {
  Building2,
  Home,
  LogOut,
  Menu,
  Receipt,
  User,
  Wallet,
  X,
} from "lucide-react";

export function OwnerProtectedRoute() {
  const { token, loading } = useOwnerAuth();
  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-500">
        Loading owner portal...
      </div>
    );
  }
  if (!token) return <Navigate to="/login" replace />;
  return <Outlet />;
}

export function OwnerGuestRoute({ children }) {
  const { token, loading } = useOwnerAuth();
  if (loading) return null;
  if (token) return <Navigate to="/" replace />;
  return children;
}

export default function OwnerLayout({ children }) {
  const { owner, logout } = useOwnerAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAuthPage =
    location.pathname === "/login" ||
    location.pathname === "/forgot-password" ||
    location.pathname === "/reset-password";

  const navItems = [
    { path: "/", label: "Dashboard", icon: <Home size={17} /> },
    { path: "/distributions", label: "Distributions", icon: <Wallet size={17} /> },
    { path: "/expenses", label: "Expenses", icon: <Receipt size={17} /> },
    { path: "/profile", label: "Profile", icon: <User size={17} /> },
  ];

  const renderNavItems = (mobile = false) =>
    navItems.map((item) => {
      const isActive =
        item.path === "/"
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
                    ? "bg-slate-100 text-slate-900"
                    : "text-slate-600 hover:bg-slate-50"
                }`
              : `inline-flex h-full items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors ${
                  isActive
                    ? "border-slate-900 text-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`
          }
        >
          {item.icon}
          {item.label}
        </Link>
      );
    });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {!isAuthPage && (
        <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 shadow-sm backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
            <Link to="/" className="flex shrink-0 items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
                <img
                  src="/OMNISUITE_ICON_CLEAR.png"
                  alt=""
                  className="h-7 w-7 object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
                <Building2 size={18} className="hidden" />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-sm font-bold tracking-tight text-slate-900">OmniSuite</span>
                <span className="text-[10px] font-medium text-slate-500">Owner Portal</span>
              </span>
            </Link>

            <nav className="hidden h-full items-center gap-1 md:flex">
              {renderNavItems()}
            </nav>

            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden max-w-[160px] truncate text-xs font-medium text-slate-500 sm:inline">
                {owner?.owner_name || "Owner"}
              </span>
              <button
                type="button"
                onClick={logout}
                className="hidden items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 md:inline-flex"
              >
                <LogOut size={15} />
                Sign out
              </button>
              <button
                type="button"
                aria-label="Toggle navigation menu"
                onClick={() => setMobileMenuOpen((o) => !o)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 md:hidden"
              >
                {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <nav className="space-y-1 border-t border-slate-200 bg-white px-4 py-3 md:hidden">
              {renderNavItems(true)}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                className="mt-1 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                <LogOut size={17} />
                Sign out
              </button>
            </nav>
          )}
        </header>
      )}
      <main className={isAuthPage ? "" : "mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8"}>
        {children}
      </main>
    </div>
  );
}
