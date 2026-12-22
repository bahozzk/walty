"use client";

import { useState } from "react";
import { fr } from "@/lib/i18n";

interface GoogleWalletBadgeProps {
  label?: string;
  busy?: boolean;
  onClick: () => void;
}

/**
 * Renders the Google Wallet pill button.
 * To swap in Google's official downloaded FR SVG badge zero-code, place the file at:
 *   public/images/add-to-google-wallet-fr.svg
 * and set NEXT_PUBLIC_GOOGLE_WALLET_BADGE_ASSET=true.
 */
export function GoogleWalletBadge({
  label = fr.card.addToGoogleWallet,
  busy = false,
  onClick,
}: GoogleWalletBadgeProps) {
  const useOfficialAsset = process.env.NEXT_PUBLIC_GOOGLE_WALLET_BADGE_ASSET === "true";
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <button
      aria-label={label}
      className="flex min-h-12 w-full items-center justify-center gap-3 rounded-full border border-neutral-700 bg-[#1f1f1f] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#2a2a2a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--walty-accent-soft)] disabled:cursor-not-allowed disabled:opacity-60"
      disabled={busy}
      onClick={onClick}
      type="button"
    >
      {useOfficialAsset && !imgFailed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt={label}
          className="h-9 w-auto"
          onError={() => setImgFailed(true)}
          src="/images/add-to-google-wallet-fr.svg"
        />
      ) : (
        <>
          <svg
            aria-hidden="true"
            className="size-6 shrink-0"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect fill="#4285F4" height="10" rx="2.5" width="18" x="3" y="4" />
            <rect fill="#34A853" height="10" rx="2.5" width="18" x="3" y="6.5" />
            <rect fill="#FBBC05" height="10" rx="2.5" width="18" x="3" y="9" />
            <path
              d="M3 11.5C3 10.12 4.12 9 5.5 9h3.1c.7 0 1.35.33 1.77.89l.63.84c.23.3.58.47.96.47h6.54c1.38 0 2.5 1.12 2.5 2.5V17.5c0 1.38-1.12 2.5-2.5 2.5h-13C4.12 20 3 18.88 3 17.5v-6z"
              fill="#EA4335"
            />
          </svg>
          <span className="truncate font-semibold tracking-tight">{label}</span>
        </>
      )}
    </button>
  );
}
