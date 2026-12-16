"use client";

import { createClient } from "@/lib/supabase/client";
import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Lock, Mail, Eye, EyeOff } from "lucide-react";

function LoginForm() {
  const searchParams = useSearchParams();
  // Pre-filled when signup redirects an already-registered user here.
  const [email, setEmail] = useState(searchParams.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const alreadyRegistered = searchParams.get("already") === "1";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const supabase = createClient();
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        // Only stop loading on error — on success keep the button
        // disabled + spinning until the redirect lands.
        setLoading(false);
        setError(
          error.message === "Invalid login credentials"
            ? "Invalid email or password"
            : error.message === "Email not confirmed"
              ? "Please verify your email first — check your inbox for the code."
              : error.message
        );
        return;
      }
    } catch {
      setLoading(false);
      setError("Sign-in failed. Please check your connection and try again.");
      return;
    }

    try {
      const res = await fetch("/api/auth/session", {
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.json().catch(() => ({}));
      if (data.role === "admin") router.push("/admin/dashboard");
      else if (data.role === "owner") router.push("/owner/dashboard");
      else router.push("/owner/create");
    } catch {
      router.push("/owner/create");
    }
  };

  return (
    <>
      <h1 className="jelly-auth-title">Welcome back</h1>
      <p className="jelly-auth-sub">Sign in to manage your digital card</p>

      <div className="mt-7">
        {alreadyRegistered && (
          <div className="jelly-auth-info" role="status">
            Your account already exists. Please log in with your password.
          </div>
        )}

        {error && (
          <div className="jelly-auth-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="login-email" className="jelly-auth-label">Email</label>
            <div className="relative">
              <Mail className="jelly-auth-field-icon" aria-hidden="true" />
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                placeholder="your@email.com"
                className="jelly-auth-input jelly-auth-input-icon"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label htmlFor="login-password" className="jelly-auth-label">Password</label>
            <div className="relative">
              <Lock className="jelly-auth-field-icon" aria-hidden="true" />
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                placeholder="Your password"
                className="jelly-auth-input jelly-auth-input-icon jelly-auth-input-eye"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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
          <div className="-mt-2 text-right">
            <a href="/forgot-password" className="jelly-auth-link text-sm">Forgot password?</a>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="jelly-pill jelly-auth-submit"
          >
            {loading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
        <p className="jelly-auth-alt">
          Don&apos;t have an account?{" "}
          <a href="/signup" className="jelly-auth-link">Sign up free →</a>
        </p>
      </div>
    </>
  );

}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
