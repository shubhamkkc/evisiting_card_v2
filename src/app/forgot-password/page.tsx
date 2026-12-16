"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Loader2, Mail } from "lucide-react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    });
    // Only stop loading on error — on success the page switches to
    // the "check your inbox" state, so the button is gone anyway.
    if (error) {
      setLoading(false);
      setError(error.message);
      return;
    }
    setSent(true);
  }

  return (
    <>
      <h1 className="jelly-auth-title">Reset your password</h1>
      <p className="jelly-auth-sub">
        {sent
          ? "Check your inbox for the reset link."
          : "Enter your account email and we'll send you a reset link."}
      </p>

      <div className="mt-7">
        {error && (
          <div className="jelly-auth-error" role="alert">{error}</div>
        )}

        {sent ? (
          <div className="jelly-auth-success" role="status">
            If an account exists for {email}, a password reset link is on its way. The link expires in 1 hour — open it and choose a new password.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="forgot-email" className="jelly-auth-label">Email</label>
              <div className="relative">
                <Mail className="jelly-auth-field-icon" aria-hidden="true" />
                <input
                  id="forgot-email"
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
            <button
              type="submit"
              disabled={loading}
              className="jelly-pill jelly-auth-submit"
            >
              {loading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
              {loading ? "Sending reset link..." : "Send reset link"}
            </button>
          </form>
        )}

        <p className="jelly-auth-alt">
          Remembered your password?{" "}
          <a href="/login" className="jelly-auth-link">Log in →</a>
        </p>
      </div>
    </>
  );
}
