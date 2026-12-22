"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { fr } from "@/lib/i18n";

interface PasskeyCardSummary {
  token: string;
  merchant_id?: string;
  stamps_count: number;
  rewards_available: number;
  rewards_redeemed: number;
}

interface PasskeySession {
  displayName: string | null;
  cards: PasskeyCardSummary[];
}

interface PasskeyButtonProps {
  cardToken: string;
  displayName?: string;
  hasPasskey: boolean;
}

function isPasskeySupported(): boolean {
  return typeof window !== "undefined" && typeof window.PublicKeyCredential !== "undefined";
}

function isUserCancelledError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "NotAllowedError" || error.name === "AbortError")
  );
}

export function PasskeyButton({ cardToken, displayName, hasPasskey }: PasskeyButtonProps) {
  const [supported, setSupported] = useState(true);
  const [busyAction, setBusyAction] = useState<"register" | "logout" | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [session, setSession] = useState<PasskeySession | null>(null);
  const [linked, setLinked] = useState(hasPasskey);

  useEffect(() => {
    setSupported(isPasskeySupported());

    let cancelled = false;
    async function loadSession() {
      try {
        const res = await fetch("/api/auth/passkey/me", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          customer?: { display_name?: string | null };
          cards?: PasskeyCardSummary[];
        };
        if (cancelled) return;
        const cards = data.cards ?? [];
        setSession({
          displayName: data.customer?.display_name ?? null,
          cards,
        });
        if (cards.some((card) => card.token === cardToken)) {
          setLinked(true);
        }
      } catch {
        // Silent: unauthenticated visitors simply see the register CTA when no passkey exists.
      }
    }

    void loadSession();
    return () => {
      cancelled = true;
    };
  }, [cardToken]);

  async function refreshSession(): Promise<boolean> {
    const res = await fetch("/api/auth/passkey/me", { cache: "no-store" });
    if (!res.ok) return false;
    const data = (await res.json()) as {
      customer?: { display_name?: string | null };
      cards?: PasskeyCardSummary[];
    };
    const cards = data.cards ?? [];
    setSession({
      displayName: data.customer?.display_name ?? null,
      cards,
    });
    if (cards.some((card) => card.token === cardToken)) {
      setLinked(true);
    }
    return true;
  }

  async function handleRegister() {
    if (!isPasskeySupported()) {
      setSupported(false);
      setStatusMessage(fr.passkey.unsupported);
      return;
    }

    setBusyAction("register");
    setStatusMessage("");

    try {
      const optionsRes = await fetch("/api/auth/passkey/register/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cardToken,
          ...(displayName?.trim() ? { displayName: displayName.trim() } : {}),
        }),
      });

      if (optionsRes.status === 403) {
        setStatusMessage(fr.passkey.alreadyLinked);
        return;
      }
      if (!optionsRes.ok) {
        setStatusMessage(fr.passkey.error);
        return;
      }

      const optionsJSON = (await optionsRes.json()) as PublicKeyCredentialCreationOptionsJSON;
      const attestationResponse = await startRegistration({ optionsJSON });

      const verifyRes = await fetch("/api/auth/passkey/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: attestationResponse }),
      });

      if (verifyRes.status === 403) {
        setStatusMessage(fr.passkey.alreadyLinked);
        return;
      }
      if (!verifyRes.ok) {
        setStatusMessage(fr.passkey.error);
        return;
      }

      setLinked(true);
      await refreshSession();
      setStatusMessage(fr.passkey.linked);
    } catch (error) {
      setStatusMessage(isUserCancelledError(error) ? fr.passkey.cancelled : fr.passkey.error);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSignOut() {
    setBusyAction("logout");
    setStatusMessage("");

    try {
      await fetch("/api/auth/passkey/logout", { method: "POST" });
      setSession(null);
      setStatusMessage(fr.passkey.signedOut);
    } catch {
      setStatusMessage(fr.passkey.error);
    } finally {
      setBusyAction(null);
    }
  }

  const isBusy = busyAction !== null;

  return (
    <div className="space-y-3">
      <div>
        <h2 className="font-semibold text-[var(--text)]">{fr.passkey.title}</h2>
        <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">
          {linked ? fr.passkey.cardSaved : fr.passkey.description}
        </p>
      </div>

      {!supported ? (
        <p
          className="rounded-lg bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text)]"
          role="status"
        >
          {fr.passkey.unsupported}
        </p>
      ) : (
        <div className="grid gap-2.5">
          {!linked ? (
            <button
              className="button-primary w-full"
              disabled={isBusy}
              onClick={handleRegister}
              type="button"
            >
              {busyAction === "register" ? fr.passkey.linking : fr.passkey.addForCard}
            </button>
          ) : null}

          {session ? (
            <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5 text-left">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-[var(--text)]">
                  {session.displayName
                    ? fr.passkey.signedInAs.replace("{name}", session.displayName)
                    : fr.passkey.signedInGeneric}
                </p>
                <button
                  className="text-xs font-medium text-[var(--text-muted)] underline underline-offset-2 hover:text-[var(--text)] disabled:opacity-50"
                  disabled={isBusy}
                  onClick={handleSignOut}
                  type="button"
                >
                  {busyAction === "logout" ? fr.passkey.signingOut : fr.passkey.signOut}
                </button>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {fr.passkey.yourCards}
                </p>
                {session.cards.length === 0 ? (
                  <p className="mt-1 text-sm text-[var(--text-muted)]">{fr.passkey.noCards}</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {session.cards.map((savedCard) => {
                      const isCurrent = savedCard.token === cardToken;
                      return (
                        <li
                          key={savedCard.token}
                          className="flex items-center justify-between gap-3 rounded-lg bg-[var(--surface-muted)] px-3 py-2 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[var(--text)]">
                              {savedCard.stamps_count} {fr.card.stamps}
                              {savedCard.rewards_available > 0
                                ? ` · ${savedCard.rewards_available} ${fr.card.rewardsAvailable}`
                                : ""}
                            </p>
                            {isCurrent ? (
                              <p className="text-xs text-[var(--text-muted)]">
                                {fr.passkey.currentCard}
                              </p>
                            ) : null}
                          </div>
                          {!isCurrent ? (
                            <Link
                              className="shrink-0 text-xs font-semibold text-[var(--walty-accent)] underline underline-offset-2 hover:opacity-80"
                              href={`/card/${savedCard.token}`}
                            >
                              {fr.passkey.openCard}
                            </Link>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {statusMessage ? (
        <p className="text-sm text-[var(--text)]" role="status">
          {statusMessage}
        </p>
      ) : null}
    </div>
  );
}

interface PasskeySignInButtonProps {
  merchantId?: string;
}

export function PasskeySignInButton({ merchantId }: PasskeySignInButtonProps) {
  const [supported, setSupported] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    setSupported(isPasskeySupported());
  }, []);

  async function handleSignIn() {
    if (!isPasskeySupported()) {
      setSupported(false);
      setStatusMessage(fr.passkey.unsupported);
      return;
    }

    setBusy(true);
    setStatusMessage("");

    try {
      const optionsRes = await fetch("/api/auth/passkey/login/options", {
        method: "POST",
      });

      if (!optionsRes.ok) {
        setStatusMessage(fr.passkey.error);
        return;
      }

      const optionsJSON = (await optionsRes.json()) as PublicKeyCredentialRequestOptionsJSON;
      const assertionResponse = await startAuthentication({ optionsJSON });

      const verifyRes = await fetch("/api/auth/passkey/login/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: assertionResponse }),
      });

      if (!verifyRes.ok) {
        setStatusMessage(fr.passkey.error);
        return;
      }

      const meRes = await fetch("/api/auth/passkey/me", { cache: "no-store" });
      if (!meRes.ok) {
        setStatusMessage(fr.passkey.error);
        return;
      }

      const data = (await meRes.json()) as {
        cards?: PasskeyCardSummary[];
      };
      const cards = data.cards ?? [];
      const targetCard =
        (merchantId ? cards.find((card) => card.merchant_id === merchantId) : undefined) ??
        cards[0];

      if (!targetCard) {
        setStatusMessage(fr.passkey.noCards);
        return;
      }

      window.location.assign(`/card/${targetCard.token}`);
    } catch (error) {
      setStatusMessage(isUserCancelledError(error) ? fr.passkey.cancelled : fr.passkey.error);
    } finally {
      setBusy(false);
    }
  }

  if (!supported) {
    return (
      <p
        className="rounded-lg bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text)]"
        role="status"
      >
        {fr.passkey.unsupported}
      </p>
    );
  }

  return (
    <div className="space-y-2.5 text-center">
      <p className="text-sm font-medium text-[var(--text-muted)]">
        {fr.passkey.alreadyHaveAccount}
      </p>
      <button
        className="button-secondary w-full"
        disabled={busy}
        onClick={handleSignIn}
        type="button"
      >
        {busy ? fr.passkey.signingIn : fr.passkey.signIn}
      </button>
      {statusMessage ? (
        <p className="text-sm text-[var(--text)]" role="status">
          {statusMessage}
        </p>
      ) : null}
    </div>
  );
}
