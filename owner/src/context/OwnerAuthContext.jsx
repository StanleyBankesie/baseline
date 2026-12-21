import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import ownerApi from "../api/client.js";

const OwnerAuthContext = createContext(null);

const TOKEN_KEY = "owner_portal_token";

export function OwnerAuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || "");
  const [owner, setOwner] = useState(null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_KEY)));
  const skipNextRefreshRef = useRef(false);

  const logout = useCallback(() => {
    ownerApi.logout().catch(() => {});
    localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setOwner(null);
    setLoading(false);
  }, []);

  const refreshProfile = useCallback(async (activeToken) => {
    const t = activeToken ?? token;
    if (!t) {
      setOwner(null);
      setLoading(false);
      return;
    }
    try {
      const res = await ownerApi.me(t);
      setOwner(res.data?.data || null);
    } catch (err) {
      const status = err?.response?.status;
      // Only clear session on explicit authentication/authorization failure
      if (status === 401 || status === 403) {
        localStorage.removeItem(TOKEN_KEY);
        setToken("");
        setOwner(null);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (skipNextRefreshRef.current) {
      skipNextRefreshRef.current = false;
      setLoading(false);
      return;
    }
    if (token) {
      refreshProfile(token);
    } else {
      setLoading(false);
    }
  }, [token, refreshProfile]);

  const setSession = useCallback((newToken, ownerData) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    skipNextRefreshRef.current = true;
    setToken(newToken);
    if (ownerData) setOwner(ownerData);
    setLoading(false);
  }, []);

  return (
    <OwnerAuthContext.Provider
      value={{ token, owner, loading, setSession, login: setSession, logout, refreshProfile }}
    >
      {children}
    </OwnerAuthContext.Provider>
  );
}

export function useOwnerAuth() {
  const ctx = useContext(OwnerAuthContext);
  if (!ctx) throw new Error("useOwnerAuth must be used inside OwnerAuthProvider");
  return ctx;
}
