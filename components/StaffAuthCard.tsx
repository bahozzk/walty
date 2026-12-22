"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Building2, ChevronDown, Fingerprint, Lock, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fr } from "@/lib/i18n";
import { InlineToast, type PillTone } from "./UiPrimitives";

interface StaffAuthCardProps {
  subtitle: string;
  nextPath: "/pro" | "/owner" | "/admin";
  onSignedIn?: (accessToken: string) => void;
}

interface ToastState {
  message: string;
  tone: PillTone;
}

const isStaffPasskeyFlagEnabled = process.env.NEXT_PUBLIC_ENABLE_STAFF_PASSKEY === "true";

function buildCallbackUrl(nextPath: "/pro" | "/owner" | "/admin"): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const origin = configured
    ? configured.replace(/\/+$/, "")
    : typeof window !== "undefined"
      ? window.location.origin
      : "";
  return `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
}

export function StaffAuthCard({ subtitle, nextPath, onSignedIn }: StaffAuthCardProps) {
  const supabase = useMemo(() => createClient(), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ssoOpen, setSsoOpen] = useState(false);
  const [ssoDomain, setSsoDomain] = useState("");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isSsoLoading, setIsSsoLoading] = useState(false);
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
    } else if (data.session?.access_token) {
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

  async function handleSsoSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedDomain = ssoDomain.trim().toLowerCase();
    if (!cleanedDomain) return;
    setIsSsoLoading(true);
    setToast(null);
    try {
      const { data, error } = await supabase.auth.signInWithSSO({
        domain: cleanedDomain,
        options: {
          redirectTo: buildCallbackUrl(nextPath),
        },
      });
      if (error || !data?.url) {
        setToast({ message: fr.staffAuth.ssoError, tone: "warning" });
        setIsSsoLoading(false);
        return;
      }
      window.location.assign(data.url);
    } catch {
      setToast({ message: fr.staffAuth.ssoError, tone: "warning" });
      setIsSsoLoading(false);
    }
  }

  const busy = isSigningIn || isGoogleLoading || isSsoLoading;

  return (
    <div className="card-surface mx-auto max-w-md space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-[var(--text)]">{fr.cashier.signInTitle}</h2>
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

      {/* Email / Password (reliable default fallback) */}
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
        <button className="button-primary w-full" disabled={busy} type="submit">
          {isSigningIn ? fr.cashier.signingIn : fr.cashier.signInPassword}
        </button>
      </form>

      {/* Collapsible Enterprise SSO */}
      <div className="border-t border-[var(--border)] pt-4">
        <button
          aria-expanded={ssoOpen}
          className="flex w-full items-center justify-between gap-2 text-sm font-medium text-[var(--text-muted)] transition hover:text-[var(--text)]"
          onClick={() => setSsoOpen((open) => !open)}
          type="button"
        >
          <span className="inline-flex items-center gap-2">
            <Building2 aria-hidden="true" size={15} />
            {fr.staffAuth.ssoToggle}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`transition-transform ${ssoOpen ? "rotate-180" : ""}`}
            size={16}
          />
        </button>
        {ssoOpen ? (
          <form className="mt-3 space-y-3" onSubmit={handleSsoSignIn}>
            <label className="field-label">
              {fr.staffAuth.ssoDomainLabel}
              <input
                className="field-input"
                disabled={busy}
                onChange={(event) => setSsoDomain(event.target.value)}
                placeholder={fr.staffAuth.ssoDomainPlaceholder}
                required
                type="text"
                value={ssoDomain}
              />
            </label>
            <button className="button-secondary w-full" disabled={busy} type="submit">
              {isSsoLoading ? fr.staffAuth.ssoStarting : fr.staffAuth.ssoButton}
            </button>
          </form>
        ) : null}
      </div>

      {/* Staff Passkey Readiness Block (strictly gated by feature flag, never bypasses Supabase Auth) */}
      {isStaffPasskeyFlagEnabled ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)] p-4 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
            <Fingerprint aria-hidden="true" size={15} />
            <span>{fr.staffAuth.passkeyTitle}</span>
          </div>
          <p className="mt-1.5 leading-5">{fr.staffAuth.passkeyNotReady}</p>
        </div>
      ) : null}
    </div>
  );
}
