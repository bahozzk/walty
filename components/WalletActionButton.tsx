"use client";

import { useEffect, useState } from "react";
import { Share, Smartphone } from "lucide-react";
import { fr } from "@/lib/i18n";
import { GoogleWalletBadge } from "./GoogleWalletBadge";

type DeviceKind = "unknown" | "android" | "ios" | "desktop";

function detectDevice(): DeviceKind {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent || "";
  const platform = navigator.platform || "";
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  if (/android/i.test(ua)) return "android";
  if (/iPad|iPhone|iPod/i.test(ua) || (platform === "MacIntel" && maxTouchPoints > 1)) {
    return "ios";
  }
  return "desktop";
}

interface WalletActionButtonProps {
  merchantSlug: string;
  cardToken: string;
  hasGoogleWallet: boolean;
}

export function WalletActionButton({
  merchantSlug,
  cardToken,
  hasGoogleWallet,
}: WalletActionButtonProps) {
  const [device, setDevice] = useState<DeviceKind>("unknown");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    setDevice(detectDevice());
  }, []);

  async function handleGoogleWallet() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/wallet/google/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchantSlug,
          existingToken: cardToken,
          walletPlatform: "google",
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        saveUrl?: string;
        error?: string;
      };

      if (!response.ok || !result.saveUrl) {
        setError(result.error ?? fr.errors.walletUnavailable);
        return;
      }

      window.location.assign(result.saveUrl);
    } catch {
      setError(fr.errors.walletUnavailable);
    } finally {
      setBusy(false);
    }
  }

  if (device === "unknown") {
    return null;
  }

  if (device === "android") {
    return (
      <div className="space-y-2">
        <GoogleWalletBadge
          busy={busy}
          label={
            busy
              ? fr.card.openingWallet
              : hasGoogleWallet
                ? fr.card.openGoogleWallet
                : fr.card.addToGoogleWallet
          }
          onClick={() => void handleGoogleWallet()}
        />
        {hasGoogleWallet ? (
          <p className="text-center text-xs text-[var(--text-muted)]">{fr.card.walletAttached}</p>
        ) : null}
        {error ? (
          <p className="text-center text-xs font-medium text-[var(--danger)]" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (device === "ios") {
    return (
      <div className="space-y-2.5">
        <button
          aria-expanded={showIosGuide}
          className="button-secondary flex w-full items-center justify-center gap-2"
          onClick={() => setShowIosGuide((prev) => !prev)}
          type="button"
        >
          <Share aria-hidden="true" className="h-4 w-4" />
          {fr.card.iosButton}
        </button>
        {showIosGuide ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-sm leading-6 text-[var(--text-muted)]">
            <p className="font-medium text-[var(--text)]">{fr.card.iosTitle}</p>
            <p className="mt-1">{fr.card.iosSteps}</p>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-muted)]">
      <Smartphone aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
      <p>{fr.card.desktopFallback}</p>
    </div>
  );
}
