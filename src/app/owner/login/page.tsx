"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Mail, Eye, EyeOff } from "lucide-react";
import JellyAuthShell from "@/components/JellyAuthShell";

export default function OwnerLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      setError(
        error.message === "Invalid login credentials"
          ? "Invalid email or password. Please contact your card administrator."
          : error.message === "Email not confirmed"
            ? "Please verify your email first — check your inbox for the code."
            : error.message
      );
      setLoading(false);
      return;
    }

    const res = await fetch("/api/auth/session");
    const data = await res.json().catch(() => ({}));
    if (data.role === "admin") router.push("/admin/dashboard");
    else if (data.role === "owner") router.push("/owner/dashboard");
    else router.push("/owner/create");
  };

  return (
    <JellyAuthShell>
      <h1 className="jelly-auth-title">Business Owner Portal</h1>
      <p className="jelly-auth-sub">Log in to manage your digital card</p>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "28px" }}>
        <div>
          <label className="jelly-auth-label" htmlFor="owner-email">Owner Email</label>
          <div style={{ position: "relative" }}>
            <Mail className="jelly-auth-field-icon" />
            <input id="owner-email" type="email" required autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com"
              className="jelly-auth-input jelly-auth-input-icon" />
          </div>
        </div>

        <div>
          <label className="jelly-auth-label" htmlFor="owner-password">Password</label>
          <div style={{ position: "relative" }}>
            <Lock className="jelly-auth-field-icon" />
            <input id="owner-password" type={showPass ? "text" : "password"} required autoComplete="current-password"
              value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••"
              className="jelly-auth-input jelly-auth-input-icon jelly-auth-input-eye" />
            <button type="button" onClick={() => setShowPass(!showPass)} className="jelly-auth-eye-btn"
              aria-label={showPass ? "Hide password" : "Show password"}>
              {showPass ? <EyeOff style={{ width: "18px", height: "18px" }} /> : <Eye style={{ width: "18px", height: "18px" }} />}
            </button>
          </div>
        </div>

        <div style={{ textAlign: "right", marginTop: "-8px" }}>
          <a href="/forgot-password" className="jelly-auth-link" style={{ fontSize: "13px" }}>Forgot password?</a>
        </div>

        {error && <div className="jelly-auth-error" role="alert" style={{ marginBottom: 0 }}>{error}</div>}

        <button type="submit" disabled={loading} className="jelly-pill jelly-auth-submit">
          {loading && <Loader2 className="animate-spin" style={{ width: "16px", height: "16px" }} />}
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>

      <p className="jelly-auth-alt">
        New here? <a href="/signup" className="jelly-auth-link">Create your free card →</a>
      </p>
      <p className="jelly-auth-alt" style={{ marginTop: "8px" }}>
        Are you the platform admin? <a href="/admin/login" className="jelly-auth-link">Admin Login →</a>
      </p>
    </JellyAuthShell>
  );
}
