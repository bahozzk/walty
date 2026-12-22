"use client";

import { useState, type FormEvent } from "react";
import { KeyRound, Lock } from "lucide-react";
import { fr } from "@/lib/i18n";
import { InlineToast } from "./UiPrimitives";

interface ForcePasswordChangeProps {
  sessionToken: string;
  onCompleted: () => void;
  onSignOut?: () => void;
}

export function ForcePasswordChange({
  sessionToken,
  onCompleted,
  onSignOut,
}: ForcePasswordChangeProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (newPassword.length < 8) {
      setError(fr.login.passwordTooShort);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(fr.login.passwordMismatch);
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/auth/staff/change-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ newPassword }),
      });

      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? fr.login.changePasswordError);
        setBusy(false);
        return;
      }

      onCompleted();
    } catch {
      setError(fr.login.changePasswordError);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md items-center justify-center px-4 py-10">
      <form className="card-surface w-full space-y-5" onSubmit={handleSubmit}>
        <div className="space-y-2 text-center">
          <span
            className="mx-auto flex size-12 items-center justify-center rounded-2xl"
            style={{ background: "var(--walty-accent-soft)", color: "var(--walty-accent)" }}
          >
            <KeyRound aria-hidden="true" size={22} />
          </span>
          <h1 className="text-xl font-bold text-[var(--text)]">{fr.login.mustChangeTitle}</h1>
          <p className="text-sm text-[var(--text-muted)]">{fr.login.mustChangeSubtitle}</p>
        </div>

        {error ? <InlineToast message={error} tone="danger" /> : null}

        <label className="field-label">
          {fr.login.newPasswordLabel}
          <div className="relative">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              size={16}
            />
            <input
              autoComplete="new-password"
              className="field-input w-full pl-10"
              disabled={busy}
              minLength={8}
              onChange={(event) => setNewPassword(event.target.value)}
              required
              type="password"
              value={newPassword}
            />
          </div>
          <span className="text-xs font-normal text-[var(--text-muted)]">
            {fr.login.passwordHint}
          </span>
        </label>

        <label className="field-label">
          {fr.login.confirmPasswordLabel}
          <div className="relative">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              size={16}
            />
            <input
              autoComplete="new-password"
              className="field-input w-full pl-10"
              disabled={busy}
              minLength={8}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              type="password"
              value={confirmPassword}
            />
          </div>
        </label>

        <button className="button-primary w-full" disabled={busy} type="submit">
          {busy ? fr.login.changingPassword : fr.login.changePasswordCta}
        </button>

        {onSignOut ? (
          <button
            className="button-ghost w-full text-xs"
            disabled={busy}
            onClick={onSignOut}
            type="button"
          >
            {fr.nav.signOut}
          </button>
        ) : null}
      </form>
    </div>
  );
}
