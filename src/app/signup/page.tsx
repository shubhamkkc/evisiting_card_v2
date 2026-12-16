"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Loader2, Mail, Lock, ShieldCheck, Eye, EyeOff } from "lucide-react";

type Step = "form" | "otp";

export default function SignupPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // A promise that rejects after `ms` so a stalled network call can never
  // leave a button spinning forever with no error (the OTP verify hang).
  function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out. Please try again.`)), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer!));
  }

  async function redirectByRole() {
    try {
      const res = await fetch("/api/auth/session", {
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.json().catch(() => ({}));
      if (data.role === "admin") router.push("/admin/dashboard");
      else if (data.role === "owner") router.push("/owner/dashboard");
      else router.push("/owner/create");
    } catch {
      // Session check failed but sign-in/verify already succeeded — the
      // create page will sort out the role itself. Never hang here.
      router.push("/owner/create");
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    // Signed up server-side (/api/auth/signup): Supabase's client-side
    // signUp returns a fake success for an already-registered email, so
    // the page could never tell the user their account already exists.
    // The route checks auth.users first and reports it.
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    let result: {
      alreadyRegistered?: boolean;
      needsOtp?: boolean;
      session?: boolean;
      error?: string;
    };
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        signal: ctrl.signal,
      });
      result = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoading(false);
        if (
          typeof result.error === "string" &&
          result.error.toLowerCase().includes("already registered")
        ) {
          // Already registered → send them to login with the email
          // pre-filled and a clear message, instead of a dead-end error.
          router.push(
            `/login?email=${encodeURIComponent(email)}&already=1`
          );
        } else {
          setError(result.error || "Signup failed. Please try again.");
        }
        return;
      }
    } catch (err) {
      setLoading(false);
      setError(
        err instanceof DOMException && err.name === "AbortError"
          ? "Signup timed out. Please try again."
          : "Signup failed. Please try again."
      );
      return;
    } finally {
      clearTimeout(timer);
    }

    if (result.alreadyRegistered) {
      // Only stop loading on error — on success keep the button
      // disabled + spinning until the redirect lands, so a second
      // click can't re-submit.
      setLoading(false);
      router.push(`/login?email=${encodeURIComponent(email)}&already=1`);
      return;
    }

    // Email confirmation disabled on the project → already signed in.
    if (result.session) {
      await redirectByRole();
      return;
    }

    setLoading(false);
    setStep("otp");
    setCooldown(60);
    setInfo(`We sent a verification code to ${email}. Enter it below to verify your email.`);
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);

    const supabase = createClient();
    let data: { session: unknown } | null = null;
    let error: { message: string } | null = null;
    try {
      const result = await withTimeout(
        supabase.auth.verifyOtp({
          email,
          token: otp.trim(),
          type: "signup",
        }),
        20000,
        "Verification"
      );
      data = result.data;
      error = result.error;
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : "Verification failed. Please try again.");
      return;
    }

    if (error || !data?.session) {
      // Only stop loading on error — on success keep the button
      // disabled + spinning until the redirect lands. The token is
      // single-use: a second click here used to fail with
      // "Token has expired or is invalid".
      setLoading(false);
      setError(
        error?.message ||
          "Verification failed. Check the code and try again."
      );
      return;
    }

    await redirectByRole();
  }

  async function handleResend() {
    if (cooldown > 0 || resending) return;
    setError("");
    setInfo("");
    setResending(true);
    const supabase = createClient();
    try {
      const { error } = await withTimeout(
        supabase.auth.resend({ type: "signup", email }),
        20000,
        "Resend"
      );
      if (error) {
        setError(error.message);
        return;
      }
      setCooldown(60);
      setInfo(`A new code was sent to ${email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend the code. Please try again.");
    } finally {
      setResending(false);
    }
  }

  return (
    <>
      <h1 className="jelly-auth-title">
        {step === "form" ? "Create your free card" : "Verify your email"}
      </h1>
      <p className="jelly-auth-sub">
        {step === "form"
          ? "Sign up free — your first digital card is on us."
          : "Enter the code we emailed you."}
      </p>

      <div className="mt-7">
        {error && (
          <div className="jelly-auth-error" role="alert">{error}</div>
        )}
        {info && (
          <div className="jelly-auth-info" role="status">{info}</div>
        )}

        {step === "form" ? (
          <form onSubmit={handleSignup} className="space-y-5">
            <div>
              <label htmlFor="signup-email" className="jelly-auth-label">Email</label>
              <div className="relative">
                <Mail className="jelly-auth-field-icon" aria-hidden="true" />
                <input
                  id="signup-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your@email.com"
                  className="jelly-auth-input jelly-auth-input-icon"
                />
              </div>
            </div>
            <div>
              <label htmlFor="signup-password" className="jelly-auth-label">Password</label>
              <div className="relative">
                <Lock className="jelly-auth-field-icon" aria-hidden="true" />
                <input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="jelly-auth-input jelly-auth-input-icon jelly-auth-input-eye"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="jelly-auth-eye-btn"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="jelly-pill jelly-auth-submit"
            >
              {loading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
              {loading ? "Creating account..." : "Sign up free"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-5">
            <div>
              <label htmlFor="signup-otp" className="jelly-auth-label">Verification code</label>
              <div className="relative">
                <ShieldCheck className="jelly-auth-field-icon" aria-hidden="true" />
                <input
                  id="signup-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={8}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="12345678"
                  className="jelly-auth-input jelly-auth-input-icon text-center text-xl font-extrabold tracking-[0.35em]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading || otp.length < 6}
              className="jelly-pill jelly-auth-submit"
            >
              {loading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
              {loading ? "Verifying..." : "Verify & continue"}
            </button>
            <button
              type="button"
              onClick={handleResend}
              disabled={cooldown > 0 || resending}
              className="jelly-auth-link mx-auto block text-sm disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline"
            >
              {resending ? "Sending…" : cooldown > 0 ? `Resend code in ${cooldown}s` : "Didn't get the code? Resend it"}
            </button>
          </form>
        )}

        <p className="jelly-auth-alt">
          Already have an account?{" "}
          <a href="/login" className="jelly-auth-link">Log in →</a>
        </p>
      </div>
    </>
  );
}
