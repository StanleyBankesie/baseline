import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import tenantApi from "../api/client.js";
import { toast } from "react-toastify";
import { Eye, EyeOff, Mail, ShieldCheck, User, Lock, Phone } from "lucide-react";
import { useTenantAuth } from "../context/TenantAuthContext.jsx";

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useTenantAuth();
  const [step, setStep] = useState("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Verification fields
  const [customer_name, setCustomerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Login fields
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);

  // Setup fields
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [googleCredential, setGoogleCredential] = useState("");
  const [googleClientId, setGoogleClientId] = useState("");
  const [googleStatus, setGoogleStatus] = useState("loading");
  const googleButtonRef = useRef(null);
  const googleHandlerRef = useRef(null);

  const handleVerify = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await tenantApi.verifySetup({
        customer_name: customer_name.trim(),
        email: email.trim(),
        phone: phone.trim(),
      });
      const verifiedCustomer = res.data.customer;
      if (verifiedCustomer) {
        setCustomerName(verifiedCustomer.customer_name || customer_name.trim());
        setEmail(verifiedCustomer.email || email.trim());
        setPhone(verifiedCustomer.phone || phone.trim());
      }
      if (res.data.password_setup === false) {
        // Not yet set up — go to setup password step
        setStep("setup");
      } else {
        // Already has password — go to login step (pre-fill username with customer name)
        setUsername(verifiedCustomer?.customer_name || customer_name.trim());
        setStep("login");
      }
    } catch (err) {
      setError(err?.response?.data?.message || "Verification failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleVerify = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await tenantApi.googleVerifySetup({
        credential: googleCredential,
        customer_name: customer_name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        rememberMe,
      });
      login(res.data.token, res.data.customer, res.data.requiresPasswordChange);
      navigate("/");
      toast.success("Your Google account is linked. Welcome to the tenant portal!");
    } catch (err) {
      setError(err?.response?.data?.message || "We couldn't verify those details. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSetupPassword = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    let passwordWasCreated = false;
    try {
      await tenantApi.verifySetup({
        customer_name: customer_name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password: newPassword,
        confirm_password: confirmPassword,
      });
      passwordWasCreated = true;
      const res = await tenantApi.login({
        username: customer_name.trim(),
        password: newPassword,
        rememberMe,
      });
      login(res.data.token, res.data.customer, res.data.requiresPasswordChange);
      navigate("/");
      toast.success("Your password is ready. Welcome to the tenant portal!");
    } catch (err) {
      if (passwordWasCreated) {
        setUsername(customer_name.trim());
        setPassword(newPassword);
        setStep("login");
        setError("Your password was saved, but we couldn't sign you in. Please try again.");
      } else {
        setError(err?.response?.data?.message || "Failed to set password.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (response) => {
    if (!response?.credential) {
      setError("Google didn't return a sign-in credential. Please try again.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await tenantApi.googleLogin({
        credential: response.credential,
        rememberMe,
      });
      login(res.data.token, res.data.customer, res.data.requiresPasswordChange);
      navigate("/");
      toast.success("Welcome back!");
    } catch (err) {
      const errorCode = err?.response?.data?.error || err?.response?.data?.code;
      if (["TENANT_NOT_FOUND", "VERIFICATION_REQUIRED"].includes(errorCode)) {
        setGoogleCredential(response.credential);
        setCustomerName("");
        setEmail("");
        setPhone("");
        setStep("google-verify");
        setError("Verify your registered tenant name, email, and mobile number to link Google sign-in.");
      } else {
        setError(err?.response?.data?.message || "Google sign-in failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  googleHandlerRef.current = handleGoogleCredential;

  useEffect(() => {
    let active = true;
    tenantApi.googleConfig()
      .then((res) => {
        if (!active) return;
        const clientId = String(res.data?.clientId || "").trim();
        setGoogleClientId(clientId);
        setGoogleStatus(clientId ? "loading" : "unavailable");
      })
      .catch(() => {
        if (active) setGoogleStatus("error");
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (step !== "login" || !googleClientId || !googleButtonRef.current) return undefined;

    let active = true;
    let script = document.querySelector("script[data-google-identity-sdk]");
    const renderGoogleButton = () => {
      const googleIdentity = window.google?.accounts?.id;
      if (!active || !googleIdentity || !googleButtonRef.current) return;

      googleIdentity.initialize({
        client_id: googleClientId,
        callback: (response) => googleHandlerRef.current?.(response),
        auto_select: false,
        context: "signin",
      });
      const button = googleButtonRef.current;
      button.replaceChildren();
      googleIdentity.renderButton(button, {
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        logo_alignment: "left",
        width: Math.min(button.clientWidth || 320, 400),
      });
      setGoogleStatus("ready");
    };
    const handleScriptError = () => {
      if (active) setGoogleStatus("error");
    };

    if (window.google?.accounts?.id) {
      renderGoogleButton();
    } else {
      if (!script) {
        script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.dataset.googleIdentitySdk = "true";
      }
      script.addEventListener("load", renderGoogleButton);
      script.addEventListener("error", handleScriptError);
      if (!script.isConnected) document.head.appendChild(script);
    }

    return () => {
      active = false;
      script?.removeEventListener("load", renderGoogleButton);
      script?.removeEventListener("error", handleScriptError);
    };
  }, [googleClientId, step]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await tenantApi.login({
        username,
        password,
        rememberMe,
      });
      login(res.data.token, res.data.customer, res.data.requiresPasswordChange);
      navigate("/");
      toast.success("Welcome back!");
    } catch (err) {
      setError(err?.response?.data?.message || "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-100 dark:bg-[#0b0f19] sm:flex sm:items-center sm:justify-center sm:p-5 lg:p-8">
      <div className="tenant-auth-shell flex min-h-screen w-full max-w-6xl flex-col overflow-hidden bg-white dark:bg-slate-900 sm:min-h-[calc(100vh-2.5rem)] sm:rounded-3xl lg:min-h-[680px] lg:flex-row">
        <section className="flex w-full flex-1 items-center px-5 py-8 sm:px-8 lg:w-1/2 lg:px-12 lg:py-10">
          <div className="mx-auto w-full max-w-md">
        <div className="tenant-auth-mobile-brand mb-7 flex items-center justify-center gap-3 pb-5 lg:hidden">
          <img
            src="/OMNISUITE_ICON_CLEAR.png"
            alt=""
            className="h-10 w-10 object-contain"
          />
          <div className="text-left leading-tight">
            <p className="text-base font-bold tracking-tight text-slate-900 dark:text-white">OmniSuite</p>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tenant Portal</p>
          </div>
        </div>

        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Tenant Portal</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
            {step === "verify" && "Confirm your registered details to create your portal access."}
            {step === "google-verify" && "Confirm your registered details to link Google sign-in."}
            {step === "setup" && "Verify your details. Set up a password to access the portal."}
            {step === "login" && "Sign in to manage your tenancy, bills, and payments."}
          </p>
        </div>

        {error && (
          <div role="alert" className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* First-time tenant verification */}
        {(step === "verify" || step === "google-verify") && (
          <form onSubmit={step === "google-verify" ? handleGoogleVerify : handleVerify} className="space-y-4">
            <div>
              <label htmlFor="verify-tenant-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tenant Name
              </label>
              <div className="relative">
                <User size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="verify-tenant-name"
                  type="text"
                  className="input pl-10"
                  value={customer_name}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter tenant name as in your records"
                  required
                  autoComplete="name"
                />
              </div>
            </div>

            <div>
              <label htmlFor="verify-email" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="verify-email"
                  type="email"
                  className="input pl-10"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={step === "google-verify" ? "Email linked to your Google account" : "Enter registered email"}
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            <div>
              <label htmlFor="verify-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Mobile Number
              </label>
              <div className="relative">
                <Phone size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="verify-phone"
                  type="tel"
                  className="input pl-10"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter registered phone number"
                  required
                  autoComplete="tel"
                />
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary tenant-auth-submit w-full disabled:opacity-60">
              {loading
                ? "Verifying..."
                : step === "google-verify"
                  ? "Verify and continue with Google"
                  : "Verify Details"}
            </button>
            <button
              type="button"
              onClick={() => {
                setGoogleCredential("");
                setStep("login");
                setError("");
              }}
              className="btn-ghost w-full"
            >
              Back to sign in
            </button>
          </form>
        )}

        {/* Step 2a: Set up password */}
        {step === "setup" && (
          <form onSubmit={handleSetupPassword} className="space-y-4">
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-300 text-xs font-semibold">
              Welcome {customer_name}! Your details were verified. Set a password to create your portal account.
            </div>
            <div>
              <label htmlFor="new-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                New Password
              </label>
              <div className="relative">
                <Lock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="new-password"
                  type={showNewPassword ? "text" : "password"}
                  className="input pl-10 pr-12"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  required
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                  aria-pressed={showNewPassword}
                  onClick={() => setShowNewPassword((visible) => !visible)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-900/40 dark:hover:text-slate-200"
                >
                  {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="confirm-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Confirm Password
              </label>
              <div className="relative">
                <Lock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  className="input pl-10 pr-12"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm your new password"
                  required
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"}
                  aria-pressed={showConfirmPassword}
                  onClick={() => setShowConfirmPassword((visible) => !visible)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-900/40 dark:hover:text-slate-200"
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Password must include uppercase, number, and special character.
            </div>
            <button type="submit" disabled={loading} className="btn-primary tenant-auth-submit w-full disabled:opacity-60">
              {loading ? "Setting up..." : "Set Password & Continue"}
            </button>
            <button
              type="button"
              onClick={() => { setStep("verify"); setNewPassword(""); setConfirmPassword(""); }}
              className="btn-ghost w-full"
            >
              Back
            </button>
          </form>
        )}

        {/* Step 2b: Login */}
        {step === "login" && (
          <>
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-username" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Username
                </label>
                <div className="relative">
                  <User size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-username"
                    type="text"
                    className="input pl-10"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter your username"
                    required
                    autoComplete="username"
                    autoFocus
                  />
                </div>
              </div>
              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    className="input pl-10 pr-12"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-900/40 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <label className="text-sm text-slate-600 dark:text-slate-400">Remember me</label>
                </div>
                <Link to="/forgot-password" className="text-sm text-brand-600 dark:text-brand-400 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <button type="submit" disabled={loading} className="btn-primary tenant-auth-submit w-full disabled:opacity-60">
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>

            <div className="mt-5 space-y-4">
              <div className="flex items-center gap-3 text-xs text-slate-400" aria-hidden="true">
                <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                <span>or continue with</span>
                <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
              </div>
              {googleClientId ? (
                <div
                  ref={googleButtonRef}
                  className="flex min-h-10 justify-center"
                  aria-label="Continue with Google"
                />
              ) : null}
              {googleStatus === "loading" && (
                <p className="text-center text-xs text-slate-500 dark:text-slate-400" role="status">
                  Loading Google sign-in…
                </p>
              )}
              {googleStatus === "unavailable" && (
                <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                  Google sign-in isn’t configured for this portal.
                </p>
              )}
              {googleStatus === "error" && (
                <p className="text-center text-xs text-rose-600 dark:text-rose-300" role="status">
                  Google sign-in couldn’t load. You can still sign in with your username and password.
                </p>
              )}
              <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                First time here?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setGoogleCredential("");
                    setStep("verify");
                    setError("");
                  }}
                  className="font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-900/40 dark:text-brand-300 dark:hover:text-white"
                >
                  We’ll verify your registered details
                </button>
              </p>
            </div>
          </>
        )}

        <div className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
          {(step === "verify" || step === "google-verify") && "Your details are checked against your existing tenant record."}
        </div>
          </div>
        </section>
        <aside className="tenant-auth-brand-panel relative hidden w-1/2 flex-col justify-between overflow-hidden p-10 text-white lg:flex xl:p-14">
          <div className="relative z-10 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
              <img
                src="/OMNISUITE_ICON_CLEAR.png"
                alt=""
                className="h-8 w-8 object-contain"
              />
            </span>
            <div className="leading-tight">
              <p className="text-base font-bold tracking-tight">OmniSuite</p>
              <p className="text-xs font-medium text-white/65">Tenant Portal</p>
            </div>
          </div>

          <div className="relative z-10 max-w-md py-12">
            <div className="mb-7 h-1 w-12 rounded-full bg-gold-500" />
            <ShieldCheck size={30} className="mb-5 text-gold-400" />
            <h2 className="max-w-sm text-3xl font-semibold leading-tight tracking-tight xl:text-4xl">
              Rent, bills, and payments—together.
            </h2>
            <p className="mt-5 max-w-sm text-base leading-7 text-white/75">
              Review your service bills, track your balance, and make payments from your tenant account.
            </p>
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-5 text-xs text-white/65">
            <span>OmniSuite Tenant Portal</span>
            <span>OmniSuite</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
