"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Loader2, Lock, Eye, EyeOff } from "lucide-react";

export default function ResetPasswordPage() {
  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let alive = true;
    const finish = () => {
      if (alive) setChecking(false);
    };

    const run = async () => {
      const params = new URLSearchParams(window.location.search);
      const linkError = params.get("error_description") || params.get("error");
      if (linkError) {
        if (alive) {
          setError(decodeURIComponent(linkError));
          finish();
        }
        return;
      }

      // 1. PKCE links arrive with ?code= — exchange it for a session.
      const code = params.get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (!alive) return;
        if (!error) {
          setHasSession(true);
          finish();
          return;
        }
      }

      // 2. Implicit links arrive with #access_token=... — the browser
      // client picks the session up from the URL hash automatically.
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      if (data.session) {
        setHasSession(true);
        finish();
        return;
      }

      // 3. Hash detection can land a moment later — listen for it,
      // then stop waiting after a few seconds.
      const { data: sub } = supabase.auth.onAuthStateChange(
        (_event, session) => {
          if (session && alive) {
            setHasSession(true);
            finish();
          }
        }
      );
      setTimeout(() => {
        sub.subscription.unsubscribe();
        finish();
      }, 5000);
    };

    run();
    return () => {
      alive = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }
    setDone(true);
  }

  return (
    <>
      <h1 className="jelly-auth-title">Choose a new password</h1>
      <p className="jelly-auth-sub">
        {done ? "Your password has been updated." : "Enter a new password for your account."}
      </p>

      <div className="mt-7">
        {error && (
          <div className="jelly-auth-error" role="alert">{error}</div>
        )}

        {checking ? (
          <div className="flex items-center justify-center gap-2 py-6 font-bold opacity-80" role="status">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            Checking your reset link…
          </div>
        ) : done ? (
          <div>
            <div className="jelly-auth-success" role="status">
              Password updated. You can now log in with your new password.
            </div>
            <a href="/login" className="jelly-pill jelly-auth-submit">
              Log in →
            </a>
          </div>
        ) : !hasSession ? (
          <div>
            <div className="jelly-auth-error" role="alert">
              This reset link is invalid or has expired. Request a new one from the forgot-password page.
            </div>
            <a href="/forgot-password" className="jelly-pill jelly-auth-submit">
              Request a new reset link →
            </a>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="reset-password" className="jelly-auth-label">New password</label>
              <div className="relative">
                <Lock className="jelly-auth-field-icon" aria-hidden="true" />
                <input
                  id="reset-password"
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
            <div>
              <label htmlFor="reset-confirm" className="jelly-auth-label">Confirm new password</label>
              <div className="relative">
                <Lock className="jelly-auth-field-icon" aria-hidden="true" />
                <input
                  id="reset-confirm"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Repeat your new password"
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
              {loading ? "Updating password..." : "Update password"}
            </button>
          </form>
        )}

        <p className="jelly-auth-alt">
          <a href="/login" className="jelly-auth-link">Back to login →</a>
        </p>
      </div>
    </>
  );
}
