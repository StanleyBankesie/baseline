import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, Phone, ShieldCheck, UserRound } from "lucide-react";
import logoClear from "../assets/resources/OMNISUITE_LOGO_CLEAR.png";
import tenantApi, { getTenantToken, saveTenantToken } from "./tenantClient.js";

let googleScriptPromise;

function loadGoogleIdentity() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!googleScriptPromise) {
    googleScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => {
        googleScriptPromise = null;
        reject(new Error("Google sign-in could not load. Check your connection and try again."));
      };
      document.head.appendChild(script);
    });
  }
  return googleScriptPromise;
}

export default function TenantPortalLoginPage() {
  const navigate = useNavigate();
  const googleButtonRef = useRef(null);
  const googleHandlerRef = useRef(null);
  const [view, setView] = useState("identify");
  const [identifier, setIdentifier] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [googleClientId, setGoogleClientId] = useState("");
  const [googleSetupError, setGoogleSetupError] = useState("");

  const enterPortal = useCallback((data) => {
    saveTenantToken(data.token, rememberMe);
    navigate("/tenant/dashboard", { replace: true });
  }, [navigate, rememberMe]);

  const handleGoogleCredential = useCallback(async (credential) => {
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const res = view === "verify"
        ? await tenantApi.post("/auth/google/verify-setup", {
            credential,
            customer_name: customerName.trim(),
            phone: phone.trim(),
            rememberMe,
          })
        : await tenantApi.post("/auth/google", { credential, rememberMe });
      enterPortal(res.data);
    } catch (err) {
      if (err.response?.data?.error === "VERIFICATION_REQUIRED") {
        setView("verify");
      }
      setError(err.response?.data?.message || "Google sign-in failed. Check your account and try again.");
    } finally {
      setLoading(false);
    }
  }, [customerName, enterPortal, phone, rememberMe, view]);

  googleHandlerRef.current = handleGoogleCredential;

  useEffect(() => {
    if (getTenantToken()) {
      navigate("/tenant/dashboard", { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    let active = true;
    tenantApi.get("/auth/google-config")
      .then((res) => {
        if (active) setGoogleClientId(res.data?.clientId || "");
      })
      .catch(() => {
        if (active) setGoogleSetupError("Google sign-in is temporarily unavailable.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!googleClientId || !googleButtonRef.current || view === "identify") return undefined;
    let active = true;
    loadGoogleIdentity()
      .then(() => {
        if (!active || !googleButtonRef.current) return;
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: ({ credential }) => googleHandlerRef.current?.(credential),
        });
        googleButtonRef.current.replaceChildren();
        window.google.accounts.id.renderButton(googleButtonRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          width: Math.min(360, googleButtonRef.current.clientWidth || 360),
        });
      })
      .catch((err) => {
        if (active) setGoogleSetupError(err.message);
      });
    return () => {
      active = false;
    };
  }, [googleClientId, view]);

  const handleIdentify = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const res = await tenantApi.post("/auth/status", { identifier: identifier.trim() });
      if (res.data.nextStep === "login") {
        setView("login");
      } else {
        if (identifier.includes("@")) setEmail(identifier.trim());
        else setCustomerName(identifier.trim());
        setView("verify");
      }
    } catch (err) {
      setError(err.response?.data?.message || "We couldn't check your account. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const res = await tenantApi.post("/auth/login", {
        identifier: identifier.trim(),
        password,
        rememberMe,
      });
      enterPortal(res.data);
    } catch (err) {
      if (err.response?.data?.error === "VERIFICATION_REQUIRED") {
        setView("verify");
        setNotice("Set up your tenant access once to continue.");
      }
      setError(err.response?.data?.message || "Sign-in failed. Check your credentials and try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await tenantApi.post("/auth/verify-setup", {
        customer_name: customerName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        confirm_password: confirmPassword,
      });
      setIdentifier(email.trim() || customerName.trim());
      setPassword("");
      setConfirmPassword("");
      setView("login");
      setNotice("Verification is complete. Sign in with your new password.");
    } catch (err) {
      setError(err.response?.data?.message || "We couldn't verify those details. Check them and try again.");
    } finally {
      setLoading(false);
    }
  };

  const goBack = () => {
    setError("");
    setNotice("");
    setView("identify");
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <header className="mb-7 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-teal-400/25 bg-teal-500/10 p-2.5">
            <img src={logoClear} alt="OmniSuite" className="h-full w-full object-contain" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Tenant Portal</h1>
          <p className="mt-2 text-sm text-slate-400">Sign in to manage your tenancy and service bills.</p>
        </header>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl shadow-black/20 sm:p-8">
          {(error || notice) && (
            <div
              role={error ? "alert" : "status"}
              aria-live="polite"
              className={`mb-5 flex items-start gap-2.5 rounded-xl border p-3 text-sm ${
                error
                  ? "border-rose-400/25 bg-rose-400/10 text-rose-200"
                  : "border-teal-400/25 bg-teal-400/10 text-teal-100"
              }`}
            >
              {error && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
              <span>{error || notice}</span>
            </div>
          )}

          {view !== "identify" && (
            <button
              type="button"
              onClick={goBack}
              className="mb-5 inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-400"
            >
              <ArrowLeft className="h-4 w-4" />
              Use a different account
            </button>
          )}

          {view === "identify" && (
            <form onSubmit={handleIdentify} className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-white">Welcome</h2>
                <p className="mt-1 text-sm text-slate-400">Enter your tenant username or registered email to continue.</p>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-200">Username or email</span>
                <span className="relative block">
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    autoComplete="username"
                    autoFocus
                    required
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-10 py-3 text-sm text-white outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20"
                    placeholder="Name or email address"
                  />
                </span>
              </label>
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Checking account…" : "Continue"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          )}

          {view === "login" && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-white">Sign in</h2>
                <p className="mt-1 break-all text-sm text-slate-400">{identifier}</p>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-200">Password</span>
                <span className="relative block">
                  <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pl-10 pr-12 text-sm text-white outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20"
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-400"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </span>
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-300">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-teal-500 focus:ring-teal-400"
                />
                Remember me on this device
              </label>
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Signing in…" : "Sign in"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
              <GoogleSignIn
                buttonRef={googleButtonRef}
                configured={Boolean(googleClientId)}
                setupError={googleSetupError}
                loading={loading}
              />
            </form>
          )}

          {view === "verify" && (
            <form onSubmit={handleVerify} className="space-y-4">
              <div className="mb-5 flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-300" />
                <div>
                  <h2 className="text-lg font-semibold text-white">Verify your tenant account</h2>
                  <p className="mt-1 text-sm text-slate-400">This one-time setup checks your details against your tenant record.</p>
                </div>
              </div>
              <TextField label="Tenant name" value={customerName} onChange={setCustomerName} icon={UserRound} autoComplete="name" required />
              <TextField label="Registered email" value={email} onChange={setEmail} icon={Mail} type="email" autoComplete="email" required />
              <TextField label="Registered phone" value={phone} onChange={setPhone} icon={Phone} autoComplete="tel" required />
              <TextField
                label="Create password"
                value={password}
                onChange={setPassword}
                icon={LockKeyhole}
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
              />
              <TextField
                label="Confirm password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                icon={LockKeyhole}
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Verifying…" : "Verify and create account"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
              <GoogleSignIn
                buttonRef={googleButtonRef}
                configured={Boolean(googleClientId)}
                setupError={googleSetupError}
                loading={loading}
              />
            </form>
          )}
        </section>

        <p className="mt-5 text-center text-xs text-slate-500">
          Need help accessing your account? Contact your property manager.
        </p>
      </div>
    </main>
  );
}

function TextField({ label, value, onChange, icon: Icon, type = "text", ...props }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-200">{label}</span>
      <span className="relative block">
        <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-10 py-3 text-sm text-white outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20"
          {...props}
        />
      </span>
    </label>
  );
}

function GoogleSignIn({ buttonRef, configured, setupError, loading }) {
  return (
    <div className="pt-1">
      <div className="mb-3 flex items-center gap-3 text-xs text-slate-500" aria-hidden="true">
        <span className="h-px flex-1 bg-slate-800" />
        <span>or continue with</span>
        <span className="h-px flex-1 bg-slate-800" />
      </div>
      {configured ? (
        <div ref={buttonRef} className={`flex min-h-10 justify-center ${loading ? "pointer-events-none opacity-60" : ""}`} />
      ) : (
        <button
          type="button"
          disabled
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm font-medium text-slate-400 disabled:cursor-not-allowed"
        >
          Continue with Google
        </button>
      )}
      {!configured && (
        <p className="mt-2 text-center text-xs text-slate-500">
          {setupError || "Google sign-in is not configured yet."}
        </p>
      )}
    </div>
  );
}
