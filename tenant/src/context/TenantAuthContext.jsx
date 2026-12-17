import { createContext, useContext, useEffect, useState } from "react";

const TenantAuthContext = createContext(null);

export function TenantAuthProvider({ children }) {
  const [token, setToken] = useState(localStorage.getItem("tenant_portal_token") || null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [password_setup, setPasswordSetup] = useState(true);

  useEffect(() => {
    if (token) {
      fetchMe();
    } else {
      setLoading(false);
    }
  }, [token]);

  const fetchMe = async () => {
    try {
      const res = await fetch("/api/tenant/me", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.customer || data.tenant);
        setPasswordSetup(Boolean(data.password_setup));
      } else {
        logout();
      }
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  };

  const login = async (newToken, newUser, reqpc) => {
    setToken(newToken);
    setUser(newUser);
    setPasswordSetup(Boolean(reqpc));
    localStorage.setItem("tenant_portal_token", newToken);
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setPasswordSetup(false);
    setLoading(false);
    localStorage.removeItem("tenant_portal_token");
  };

  const value = {
    token,
    user,
    loading,
    login,
    logout,
    password_setup,
    setPasswordSetup,
  };

  return <TenantAuthContext.Provider value={value}>{children}</TenantAuthContext.Provider>;
}

export const useTenantAuth = () => {
  const ctx = useContext(TenantAuthContext);
  if (!ctx) throw new Error("useTenantAuth must be used within TenantAuthProvider");
  return ctx;
};
