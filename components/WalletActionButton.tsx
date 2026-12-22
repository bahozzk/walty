"use client";

import { useEffect, useState } from "react";
import { Share, Smartphone, Wallet } from "lucide-react";
import { fr } from "@/lib/i18n";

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
        <button
          className="button-primary flex w-full items-center justify-center gap-2"
          disabled={busy}
          onClick={handleGoogleWallet}
          type="button"
        >
          <Wallet className="h-4 w-4" aria-hidden="true" />
          {busy
            ? fr.card.openingWallet
            : hasGoogleWallet
              ? fr.card.openGoogleWallet
              : fr.card.addToGoogleWallet}
        </button>
        {hasGoogleWallet ? (
          <p className="text-center text-xs text-slate-500">{fr.card.walletAttached}</p>
        ) : null}
        {error ? (
          <p className="text-center text-xs font-medium text-red-700" role="alert">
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
          className="button-secondary flex w-full items-center justify-center gap-2"
          onClick={() => setShowIosGuide((prev) => !prev)}
          type="button"
          aria-expanded={showIosGuide}
        >
          <Share className="h-4 w-4" aria-hidden="true" />
          {fr.card.iosButton}
        </button>
        {showIosGuide ? (
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-6 text-slate-600">
            <p className="font-medium text-slate-800">{fr.card.iosTitle}</p>
            <p className="mt-1">{fr.card.iosSteps}</p>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2.5 rounded-xl bg-slate-100/80 px-3.5 py-2.5 text-sm text-slate-600">
      <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      <p>{fr.card.desktopFallback}</p>
    </div>
  );
}
