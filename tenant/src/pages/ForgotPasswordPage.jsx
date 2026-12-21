import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import tenantApi from "../api/client.js";
import { toast } from "react-toastify";
import { ArrowLeft, Eye, EyeOff, Lock, Mail, ShieldCheck, User } from "lucide-react";

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await tenantApi.forgotRequestOtp({ identifier: identifier.trim(), email: email.trim() });
      setStep(2);
      toast.success("OTP sent to your registered email");
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("Password and confirmation do not match.");
      return;
    }
    setLoading(true);
    try {
      await tenantApi.forgotReset({
        identifier: identifier.trim(),
        otp: otp.trim(),
        new_password: newPassword,
      });
      toast.success("Password reset successfully");
      navigate("/login");
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to reset password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-100 dark:bg-[#0b0f19] sm:flex sm:items-center sm:justify-center sm:p-5 lg:p-8">
      <div className="tenant-auth-shell flex min-h-screen w-full max-w-6xl flex-col overflow-hidden bg-white dark:bg-slate-900 sm:min-h-[calc(100vh-2.5rem)] sm:rounded-3xl lg:min-h-[680px] lg:flex-row">
        <section className="flex w-full flex-1 items-center px-5 py-8 sm:px-8 lg:w-1/2 lg:px-12 lg:py-10">
          <div className="mx-auto w-full max-w-md">
            <div className="mb-6">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <ArrowLeft size={16} /> Back to sign in
              </Link>
            </div>

            <div className="text-center mb-8">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                {step === 1 ? "Forgot Password" : "Reset Password"}
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                {step === 1
                  ? "Enter your tenant details and we'll send an OTP to your email."
                  : "Enter the 6-digit OTP sent to your email and your new password."}
              </p>
            </div>

            {error && (
              <div role="alert" className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300">
                {error}
              </div>
            )}

            {step === 1 ? (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div>
                  <label htmlFor="tenant-reset-id" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tenant Name / Email
                  </label>
                  <div className="relative">
                    <User size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="tenant-reset-id"
                      type="text"
                      className="input pl-10"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter tenant name or email"
                      required
                      autoComplete="off"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="tenant-reset-email" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Registered Email Address
                  </label>
                  <div className="relative">
                    <Mail size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="tenant-reset-email"
                      type="email"
                      className="input pl-10"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      autoComplete="email"
                    />
                  </div>
                </div>
                <button type="submit" disabled={loading} className="btn-primary tenant-auth-submit w-full disabled:opacity-60">
                  {loading ? "Sending..." : "Send OTP"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleReset} className="space-y-4">
                <div>
                  <label htmlFor="tenant-reset-otp" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    6-Digit OTP Code
                  </label>
                  <input
                    id="tenant-reset-otp"
                    type="text"
                    maxLength="6"
                    className="input text-center tracking-widest font-mono"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
                    required
                    autoComplete="off"
                  />
                </div>
                <div>
                  <label htmlFor="tenant-reset-new-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="tenant-reset-new-password"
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
                      onClick={() => setShowNewPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="tenant-reset-confirm-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="tenant-reset-confirm-password"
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
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Password must be at least 8 characters and include uppercase, number, and special character.
                </p>
                <button type="submit" disabled={loading} className="btn-primary tenant-auth-submit w-full disabled:opacity-60">
                  {loading ? "Resetting..." : "Reset Password"}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="btn-ghost w-full"
                >
                  Request a new OTP
                </button>
              </form>
            )}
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
              Secure account recovery.
            </h2>
            <p className="mt-5 max-w-sm text-base leading-7 text-white/75">
              Verify your registered email with a one-time passcode to regain access to your tenant account.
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
