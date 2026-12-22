"use client";

import { useState } from "react";
import { fr } from "@/lib/i18n";

interface GoogleWalletBadgeProps {
  label?: string;
  busy?: boolean;
  onClick: () => void;
}

/**
 * Renders Google's official French "Ajouter à Google Wallet" SVG badge
 * from /images/add-to-google-wallet-fr.svg, with an inline fallback strictly
 * if the image asset fails to load.
 */
export function GoogleWalletBadge({
  label = fr.card.addToGoogleWallet,
  busy = false,
  onClick,
}: GoogleWalletBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <button
      aria-label={label}
      className="inline-flex min-h-12 w-full items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--walty-accent-soft)] disabled:cursor-not-allowed disabled:opacity-60"
      disabled={busy}
      onClick={onClick}
      type="button"
    >
      {!imgFailed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt={label}
          className="h-12 w-auto max-w-full rounded-full transition hover:opacity-95 dark:ring-1 dark:ring-neutral-700"
          height={55}
          onError={() => setImgFailed(true)}
          src="/images/add-to-google-wallet-fr.svg"
          width={199}
        />
      ) : (
        <span className="flex min-h-12 w-full items-center justify-center gap-3 rounded-full border border-neutral-700 bg-[#1f1f1f] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#2a2a2a]">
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
        </span>
      )}
    </button>
  );
}
