"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { ChevronDown, KeyRound, Mail, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { fr } from "@/lib/i18n";

interface PasskeyCredentialMeta {
  id: string;
  friendly_name: string | null;
  device_type: string | null;
  backed_up: boolean;
  created_at: string;
  last_used_at: string | null;
}

interface CardAccountManagerProps {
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

function formatFrenchDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function CardAccountManager({
  cardToken,
  displayName,
  hasPasskey,
}: CardAccountManagerProps) {
  const [supported, setSupported] = useState(true);
  const [linked, setLinked] = useState(hasPasskey);
  const [isOwnerSession, setIsOwnerSession] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  const [emailInput, setEmailInput] = useState("");
  const [savedEmail, setSavedEmail] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const [credentials, setCredentials] = useState<PasskeyCredentialMeta[]>([]);
  const [passkeyBusy, setPasskeyBusy] = useState<string | null>(null);
  const [passkeyMessage, setPasskeyMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");

  const loadCredentials = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/passkey/credentials", { cache: "no-store" });
      if (res.status === 401) {
        setIsOwnerSession(false);
        return;
      }
      if (!res.ok) {
        setPasskeyMessage({ text: fr.account.passkeysLoadError, isError: true });
        return;
      }
      const data = (await res.json()) as { credentials?: PasskeyCredentialMeta[] };
      const list = data.credentials ?? [];
      setCredentials(list);
      setLinked(list.length > 0);
    } catch {
      setPasskeyMessage({ text: fr.account.passkeysLoadError, isError: true });
    }
  }, []);

  const loadSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/passkey/me", { cache: "no-store" });
      if (!res.ok) {
        setIsOwnerSession(false);
        return;
      }
      const data = (await res.json()) as {
        customer?: { display_name?: string | null; email?: string | null };
        cards?: { token: string }[];
      };
      const ownsCard = (data.cards ?? []).some((c) => c.token === cardToken);
      setIsOwnerSession(ownsCard);
      if (ownsCard) {
        const currentEmail = data.customer?.email ?? null;
        setSavedEmail(currentEmail);
        setEmailInput(currentEmail ?? "");
        setLinked(true);
        await loadCredentials();
      }
    } catch {
      // Unauthenticated visitors simply see the register or unlock CTA.
    }
  }, [cardToken, loadCredentials]);

  useEffect(() => {
    setSupported(isPasskeySupported());
    void loadSession();
  }, [loadSession]);

  async function handleRegisterPasskey(isAdditional: boolean) {
    if (!isPasskeySupported()) {
      setSupported(false);
      setAuthMessage(fr.passkey.unsupported);
      return;
    }

    if (isAdditional) {
      setPasskeyBusy("add");
      setPasskeyMessage(null);
    } else {
      setAuthBusy(true);
      setAuthMessage("");
    }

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
        const msg = fr.passkey.alreadyLinked;
        if (isAdditional) setPasskeyMessage({ text: msg, isError: true });
        else setAuthMessage(msg);
        return;
      }
      if (!optionsRes.ok) {
        const msg = fr.passkey.error;
        if (isAdditional) setPasskeyMessage({ text: msg, isError: true });
        else setAuthMessage(msg);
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
        const msg = fr.passkey.alreadyLinked;
        if (isAdditional) setPasskeyMessage({ text: msg, isError: true });
        else setAuthMessage(msg);
        return;
      }
      if (!verifyRes.ok) {
        const msg = fr.passkey.error;
        if (isAdditional) setPasskeyMessage({ text: msg, isError: true });
        else setAuthMessage(msg);
        return;
      }

      setLinked(true);
      await loadSession();
      if (isAdditional) {
        setPasskeyMessage({ text: fr.account.passkeysAdded, isError: false });
      } else {
        setAuthMessage(fr.passkey.linked);
      }
    } catch (error) {
      const msg = isUserCancelledError(error) ? fr.passkey.cancelled : fr.passkey.error;
      if (isAdditional) setPasskeyMessage({ text: msg, isError: true });
      else setAuthMessage(msg);
    } finally {
      setPasskeyBusy(null);
      setAuthBusy(false);
    }
  }

  async function handleUnlockWithPasskey() {
    if (!isPasskeySupported()) {
      setSupported(false);
      setAuthMessage(fr.passkey.unsupported);
      return;
    }

    setAuthBusy(true);
    setAuthMessage("");

    try {
      const optionsRes = await fetch("/api/auth/passkey/login/options", {
        method: "POST",
      });
      if (!optionsRes.ok) {
        setAuthMessage(fr.passkey.error);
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
        setAuthMessage(fr.passkey.error);
        return;
      }

      await loadSession();
      setPanelOpen(true);
    } catch (error) {
      setAuthMessage(isUserCancelledError(error) ? fr.passkey.cancelled : fr.passkey.error);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSaveEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed) return;

    setEmailBusy(true);
    setEmailMessage(null);
    try {
      const res = await fetch("/api/auth/customer/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });

      if (res.status === 401) {
        setIsOwnerSession(false);
        setAuthMessage(fr.account.sessionExpired);
        return;
      }
      if (res.status === 409) {
        setEmailMessage({ text: fr.account.emailDuplicate, isError: true });
        return;
      }
      if (res.status === 400) {
        setEmailMessage({ text: fr.account.emailInvalid, isError: true });
        return;
      }
      if (!res.ok) {
        setEmailMessage({ text: fr.account.emailError, isError: true });
        return;
      }

      const data = (await res.json()) as { customer?: { email?: string | null } };
      const updatedEmail = data.customer?.email ?? trimmed;
      setSavedEmail(updatedEmail);
      setEmailInput(updatedEmail);
      setEmailMessage({ text: fr.account.emailSaved, isError: false });
    } catch {
      setEmailMessage({ text: fr.account.emailError, isError: true });
    } finally {
      setEmailBusy(false);
    }
  }

  async function handleRemoveEmail() {
    setEmailBusy(true);
    setEmailMessage(null);
    try {
      const res = await fetch("/api/auth/customer/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: null }),
      });

      if (res.status === 401) {
        setIsOwnerSession(false);
        setAuthMessage(fr.account.sessionExpired);
        return;
      }
      if (!res.ok) {
        setEmailMessage({ text: fr.account.emailError, isError: true });
        return;
      }

      setSavedEmail(null);
      setEmailInput("");
      setEmailMessage({ text: fr.account.emailRemoved, isError: false });
    } catch {
      setEmailMessage({ text: fr.account.emailError, isError: true });
    } finally {
      setEmailBusy(false);
    }
  }

  async function handleDeleteCredential(credentialId: string) {
    setPasskeyBusy(credentialId);
    setPasskeyMessage(null);
    try {
      const res = await fetch(`/api/auth/passkey/credentials/${credentialId}`, {
        method: "DELETE",
      });

      if (res.status === 401) {
        setIsOwnerSession(false);
        setAuthMessage(fr.account.sessionExpired);
        return;
      }
      if (!res.ok) {
        setPasskeyMessage({ text: fr.account.passkeysDeleteError, isError: true });
        return;
      }

      const data = (await res.json()) as { sessionCleared?: boolean };
      setConfirmDeleteId(null);

      if (data.sessionCleared) {
        setCredentials([]);
        setIsOwnerSession(false);
        setLinked(false);
        setPanelOpen(false);
        setAuthMessage(fr.account.passkeysLastDeleted);
        return;
      }

      await loadCredentials();
      setPasskeyMessage({ text: fr.account.passkeysDeleted, isError: false });
    } catch {
      setPasskeyMessage({ text: fr.account.passkeysDeleteError, isError: true });
    } finally {
      setPasskeyBusy(null);
    }
  }

  async function handleSignOut() {
    setAuthBusy(true);
    setAuthMessage("");
    try {
      await fetch("/api/auth/passkey/logout", { method: "POST" });
      setIsOwnerSession(false);
      setCredentials([]);
      setPanelOpen(false);
      setAuthMessage(fr.passkey.signedOut);
    } catch {
      setAuthMessage(fr.passkey.error);
    } finally {
      setAuthBusy(false);
    }
  }

  // Case 1: Card has no passkey yet -> prominent registration CTA
  if (!linked) {
    return (
      <div className="space-y-3">
        <div>
          <h2 className="font-semibold text-[var(--text)]">{fr.passkey.title}</h2>
          <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">
            {fr.passkey.description}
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
          <button
            className="button-primary flex w-full items-center justify-center gap-2"
            disabled={authBusy}
            onClick={() => void handleRegisterPasskey(false)}
            type="button"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            {authBusy ? fr.passkey.linking : fr.passkey.addForCard}
          </button>
        )}

        {authMessage ? (
          <p className="text-sm text-[var(--text)]" role="status">
            {authMessage}
          </p>
        ) : null}
      </div>
    );
  }

  // Case 2: Card has a passkey, but viewer is not authenticated as owner
  if (!isOwnerSession) {
    return (
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-sm font-medium text-[var(--success)]">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{fr.passkey.cardSaved}</span>
        </div>

        {!supported ? (
          <p
            className="rounded-lg bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text)]"
            role="status"
          >
            {fr.passkey.unsupported}
          </p>
        ) : (
          <button
            className="text-sm font-medium text-[var(--text)] underline underline-offset-4 hover:text-[var(--walty-accent)] disabled:opacity-50"
            disabled={authBusy}
            onClick={() => void handleUnlockWithPasskey()}
            type="button"
          >
            {authBusy ? fr.passkey.signingIn : fr.account.unlockCta}
          </button>
        )}

        {authMessage ? (
          <p className="text-sm text-[var(--text)]" role="status">
            {authMessage}
          </p>
        ) : null}
      </div>
    );
  }

  // Case 3: Authenticated card owner -> collapsible management panel
  return (
    <div className="space-y-3">
      <button
        aria-expanded={panelOpen}
        className="flex w-full items-center justify-between gap-2 text-left"
        onClick={() => setPanelOpen((prev) => !prev)}
        type="button"
      >
        <div>
          <h2 className="flex items-center gap-2 font-semibold text-[var(--text)]">
            <ShieldCheck className="h-4 w-4 text-[var(--success)]" aria-hidden="true" />
            {fr.account.title}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{fr.account.subtitle}</p>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
            panelOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {panelOpen ? (
        <div className="space-y-5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
          {/* Email binding section */}
          <form className="space-y-2.5" onSubmit={handleSaveEmail}>
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
              <Mail className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
              <label htmlFor="customer-account-email">{fr.account.emailTitle}</label>
            </div>
            <input
              id="customer-account-email"
              type="email"
              autoComplete="email"
              className="field-input"
              maxLength={254}
              placeholder={fr.account.emailPlaceholder}
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
            />
            <p className="text-xs leading-5 text-[var(--text-muted)]">{fr.account.emailHint}</p>
            <div className="flex flex-wrap gap-2">
              <button
                className="button-secondary text-sm"
                disabled={emailBusy || !emailInput.trim()}
                type="submit"
              >
                {emailBusy ? fr.account.emailSaving : fr.account.emailSave}
              </button>
              {savedEmail ? (
                <button
                  className="text-xs font-medium text-[var(--danger)] underline underline-offset-2 hover:opacity-80 disabled:opacity-50"
                  disabled={emailBusy}
                  onClick={() => void handleRemoveEmail()}
                  type="button"
                >
                  {fr.account.emailRemove}
                </button>
              ) : null}
            </div>
            {emailMessage ? (
              <p
                className={`text-xs font-medium ${
                  emailMessage.isError ? "text-[var(--danger)]" : "text-[var(--success)]"
                }`}
                role="status"
              >
                {emailMessage.text}
              </p>
            ) : null}
          </form>

          {/* Passkeys management section */}
          <div className="space-y-3 border-t border-[var(--border)] pt-4">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
              <KeyRound className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
              <h3>{fr.account.passkeysTitle}</h3>
            </div>

            {credentials.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">{fr.account.passkeysEmpty}</p>
            ) : (
              <ul className="space-y-2">
                {credentials.map((cred) => {
                  const isLast = credentials.length === 1;
                  const isConfirming = confirmDeleteId === cred.id;
                  const isDeleting = passkeyBusy === cred.id;
                  const deviceLabel =
                    cred.device_type === "multiDevice" || cred.backed_up
                      ? fr.account.passkeysDeviceMulti
                      : fr.account.passkeysDeviceSingle;

                  return (
                    <li
                      key={cred.id}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-[var(--text)]">
                            {cred.friendly_name || fr.account.passkeysDefaultName}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {deviceLabel} ·{" "}
                            {cred.last_used_at
                              ? fr.account.passkeysLastUsed.replace(
                                  "{date}",
                                  formatFrenchDate(cred.last_used_at),
                                )
                              : fr.account.passkeysNeverUsed}
                          </p>
                        </div>
                        {!isConfirming ? (
                          <button
                            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--danger)] hover:opacity-80 disabled:opacity-50"
                            disabled={passkeyBusy !== null}
                            onClick={() => setConfirmDeleteId(cred.id)}
                            type="button"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {fr.account.passkeysDelete}
                          </button>
                        ) : null}
                      </div>

                      {isConfirming ? (
                        <div className="mt-2.5 space-y-2 border-t border-[var(--border)] pt-2.5">
                          {isLast ? (
                            <p className="text-xs leading-5 text-[var(--warning)]">
                              {fr.account.passkeysConfirmLastWarning}
                            </p>
                          ) : null}
                          <div className="flex gap-2">
                            <button
                              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                              disabled={isDeleting}
                              onClick={() => void handleDeleteCredential(cred.id)}
                              type="button"
                            >
                              {isDeleting
                                ? fr.account.passkeysDeleting
                                : fr.account.passkeysConfirmDelete}
                            </button>
                            <button
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)]"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              type="button"
                            >
                              {fr.account.passkeysCancel}
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}

            {supported ? (
              <button
                className="button-secondary flex w-full items-center justify-center gap-1.5 text-sm"
                disabled={passkeyBusy !== null}
                onClick={() => void handleRegisterPasskey(true)}
                type="button"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {passkeyBusy === "add" ? fr.account.passkeysAdding : fr.account.passkeysAdd}
              </button>
            ) : null}

            {passkeyMessage ? (
              <p
                className={`text-xs font-medium ${
                  passkeyMessage.isError ? "text-[var(--danger)]" : "text-[var(--success)]"
                }`}
                role="status"
              >
                {passkeyMessage.text}
              </p>
            ) : null}
          </div>

          {/* Sign out */}
          <div className="border-t border-[var(--border)] pt-3 text-right">
            <button
              className="text-xs font-medium text-[var(--text-muted)] underline underline-offset-2 hover:text-[var(--text)] disabled:opacity-50"
              disabled={authBusy}
              onClick={() => void handleSignOut()}
              type="button"
            >
              {authBusy ? fr.passkey.signingOut : fr.passkey.signOut}
            </button>
          </div>
        </div>
      ) : null}

      {authMessage ? (
        <p className="text-sm text-[var(--text)]" role="status">
          {authMessage}
        </p>
      ) : null}
    </div>
  );
}
