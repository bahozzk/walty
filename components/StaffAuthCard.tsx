"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Lock, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fr } from "@/lib/i18n";
import { InlineToast, type PillTone } from "./UiPrimitives";

interface StaffAuthCardProps {
  title?: string;
  subtitle?: string;
  nextPath?: "/pro" | "/owner" | "/admin" | "/login";
  onSignedIn?: (accessToken: string) => void;
}

interface ToastState {
  message: string;
  tone: PillTone;
}

function buildCallbackUrl(nextPath: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const origin = configured
    ? configured.replace(/\/+$/, "")
    : typeof window !== "undefined"
      ? window.location.origin
      : "";
  return `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
}

export function StaffAuthCard({
  title = fr.login.title,
  subtitle = fr.login.subtitle,
  nextPath = "/login",
  onSignedIn,
}: StaffAuthCardProps) {
  const supabase = useMemo(() => createClient(), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("auth_error") === "callback") {
      setToast({ message: fr.staffAuth.callbackError, tone: "warning" });
    }
  }, []);

  async function handlePasswordSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSigningIn(true);
    setToast(null);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setToast({ message: fr.cashier.invalidCredentials, tone: "danger" });
      setIsSigningIn(false);
      return;
    }
    if (data.session?.access_token) {
      setPassword("");
      onSignedIn?.(data.session.access_token);
    }
    setIsSigningIn(false);
  }

  async function handleGoogleSignIn() {
    setIsGoogleLoading(true);
    setToast(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: buildCallbackUrl(nextPath),
        },
      });
      if (error) {
        setToast({ message: fr.staffAuth.googleError, tone: "warning" });
        setIsGoogleLoading(false);
      }
    } catch {
      setToast({ message: fr.staffAuth.googleError, tone: "warning" });
      setIsGoogleLoading(false);
    }
  }

  async function handleForgotPassword() {
    const cleanedEmail = email.trim();
    if (!cleanedEmail) {
      setToast({ message: fr.login.resetEnterEmail, tone: "warning" });
      return;
    }
    setIsResetting(true);
    setToast(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanedEmail, {
        redirectTo: buildCallbackUrl("/login"),
      });
      if (error) {
        setToast({ message: fr.login.resetError, tone: "warning" });
      } else {
        setToast({ message: fr.login.resetSent, tone: "success" });
      }
    } catch {
      setToast({ message: fr.login.resetError, tone: "warning" });
    } finally {
      setIsResetting(false);
    }
  }

  const busy = isSigningIn || isGoogleLoading || isResetting;

  return (
    <div className="card-surface mx-auto max-w-md space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[var(--text)]">{title}</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">{subtitle}</p>
      </div>

      {toast ? (
        <InlineToast
          message={toast.message}
          onDismiss={() => setToast(null)}
          tone={toast.tone}
        />
      ) : null}

      {/* Google OAuth */}
      <button
        className="button-secondary w-full"
        disabled={busy}
        onClick={() => void handleGoogleSignIn()}
        type="button"
      >
        <svg aria-hidden="true" className="size-4 shrink-0" viewBox="0 0 24 24">
          <path
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            fill="#4285F4"
          />
          <path
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            fill="#34A853"
          />
          <path
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            fill="#FBBC05"
          />
          <path
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            fill="#EA4335"
          />
        </svg>
        {isGoogleLoading ? fr.staffAuth.googleStarting : fr.staffAuth.googleButton}
      </button>

      {/* Divider */}
      <div className="relative flex items-center py-0.5">
        <div className="flex-1 border-t border-[var(--border)]" />
        <span className="px-3 text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
          {fr.staffAuth.orDivider}
        </span>
        <div className="flex-1 border-t border-[var(--border)]" />
      </div>

      {/* Email / Password */}
      <form className="space-y-4" onSubmit={handlePasswordSignIn}>
        <label className="field-label">
          {fr.cashier.email}
          <div className="relative">
            <Mail
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              size={16}
            />
            <input
              autoComplete="email"
              className="field-input w-full pl-10"
              disabled={busy}
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </div>
        </label>
        <div className="space-y-1.5">
          <label className="field-label">
            {fr.cashier.password}
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                size={16}
              />
              <input
                autoComplete="current-password"
                className="field-input w-full pl-10"
                disabled={busy}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </div>
          </label>
          <div className="flex justify-end">
            <button
              className="text-xs font-medium text-[var(--text-muted)] underline-offset-2 transition hover:text-[var(--text)] hover:underline disabled:opacity-50"
              disabled={busy}
              onClick={() => void handleForgotPassword()}
              type="button"
            >
              {isResetting ? fr.login.resetSending : fr.login.forgotPassword}
            </button>
          </div>
        </div>
        <button className="button-primary w-full" disabled={busy} type="submit">
          {isSigningIn ? fr.cashier.signingIn : fr.cashier.signInPassword}
        </button>
      </form>
    </div>
  );
}
