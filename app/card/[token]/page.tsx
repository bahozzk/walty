import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Gift, Sparkles, Sun } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { getAppUrl } from "@/lib/config/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { fr } from "@/lib/i18n";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WalletActionButton } from "@/components/WalletActionButton";
import { CardAccountManager } from "@/components/CardAccountManager";
import { getStampIconMeta } from "@/lib/constants/stamp-icons";

interface LoyaltyCardPageProps {
  params: Promise<{ token: string }>;
}

interface StampEventRow {
  event_type: string;
  stamps_delta: number;
  rewards_delta: number;
  stamps_after: number;
  rewards_after: number;
  created_at: string;
}

export default function LoyaltyCardPage({ params }: LoyaltyCardPageProps) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col justify-center px-4 py-8">
          <section className="card-surface h-[36rem] animate-pulse" aria-hidden="true" />
        </main>
      }
    >
      <LoyaltyCardContent params={params} />
    </Suspense>
  );
}

const tokenRegex = /^[a-z0-9_-]{8,128}$/i;

function getSafeBrandColor(color: string | null | undefined, fallback: string): string {
  return color && /^#[\da-f]{6}$/i.test(color) ? color : fallback;
}

function getSafeBaseUrl(): string {
  try {
    return getAppUrl();
  } catch {
    return "";
  }
}

function formatEventLabel(event: StampEventRow): string {
  if (event.event_type === "card_created") return fr.card.historyCardCreated;
  if (event.rewards_delta > 0) return fr.card.historyRewardEarned;
  if (event.rewards_delta < 0) return fr.card.historyRewardRedeemed;
  if (event.stamps_delta > 0) {
    const template =
      event.stamps_delta === 1 ? fr.card.historyStampAdded : fr.card.historyStampsAdded;
    return template.replace("{count}", String(event.stamps_delta));
  }
  if (event.stamps_delta < 0) {
    const template =
      event.stamps_delta === -1 ? fr.card.historyStampRemoved : fr.card.historyStampsRemoved;
    return template.replace("{count}", String(event.stamps_delta));
  }
  return fr.card.historyUpdated;
}

function formatEventDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

async function LoyaltyCardContent({ params }: LoyaltyCardPageProps) {
  const { token } = await params;
  if (!tokenRegex.test(token)) notFound();

  const admin = createAdminClient();
  let merchantStampIcon: string | null = null;
  let card: {
    id: string;
    token: string;
    google_wallet_object_id: string | null;
    stamps_count: number;
    rewards_available: number;
    rewards_redeemed: number;
    customer_id: string | null;
    merchants:
      | {
          slug: string;
          name: string;
          primary_color: string;
          accent_color: string;
          text_color: string;
          stamp_target: number;
          reward_title: string;
          stamp_icon?: string | null;
        }
      | {
          slug: string;
          name: string;
          primary_color: string;
          accent_color: string;
          text_color: string;
          stamp_target: number;
          reward_title: string;
          stamp_icon?: string | null;
        }[]
      | null;
  } | null = null;

  const primaryQuery = await admin
    .from("loyalty_cards")
    .select(
      "id, token, google_wallet_object_id, stamps_count, rewards_available, rewards_redeemed, customer_id, merchants(slug, name, primary_color, accent_color, text_color, stamp_target, reward_title, stamp_icon)",
    )
    .eq("token", token)
    .eq("status", "active")
    .maybeSingle();

  if (primaryQuery.error && primaryQuery.error.message.includes("stamp_icon")) {
    const fallbackQuery = await admin
      .from("loyalty_cards")
      .select(
        "id, token, google_wallet_object_id, stamps_count, rewards_available, rewards_redeemed, customer_id, merchants(slug, name, primary_color, accent_color, text_color, stamp_target, reward_title)",
      )
      .eq("token", token)
      .eq("status", "active")
      .maybeSingle();
    if (fallbackQuery.error) {
      throw new Error(`Unable to load loyalty card: ${fallbackQuery.error.message}`);
    }
    card = fallbackQuery.data;
  } else if (primaryQuery.error) {
    throw new Error(`Unable to load loyalty card: ${primaryQuery.error.message}`);
  } else {
    card = primaryQuery.data as typeof card;
  }

  if (!card) notFound();

  const merchant = Array.isArray(card.merchants) ? card.merchants[0] : card.merchants;
  if (!merchant) notFound();
  merchantStampIcon = merchant.stamp_icon ?? null;
  const StampIcon = getStampIconMeta(merchantStampIcon).Icon;

  const [historyResult, customerResult, passkeyResult] = await Promise.all([
    admin
      .from("stamp_events")
      .select("event_type, stamps_delta, rewards_delta, stamps_after, rewards_after, created_at")
      .eq("card_id", card.id)
      .order("created_at", { ascending: false })
      .limit(10),
    card.customer_id
      ? admin.from("customers").select("display_name").eq("id", card.customer_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    card.customer_id
      ? admin
          .from("passkey_credentials")
          .select("id", { count: "exact", head: true })
          .eq("customer_id", card.customer_id)
      : Promise.resolve({ count: 0, error: null }),
  ]);

  if (historyResult.error) {
    throw new Error(`Unable to load stamp history: ${historyResult.error.message}`);
  }
  if (customerResult.error) {
    throw new Error(`Unable to load customer display name: ${customerResult.error.message}`);
  }
  if (passkeyResult.error) {
    throw new Error(`Unable to check passkey status: ${passkeyResult.error.message}`);
  }

  const displayName = customerResult.data?.display_name ?? "";
  const hasPasskey = (passkeyResult.count ?? 0) > 0;
  const events: StampEventRow[] = historyResult.data ?? [];

  const brandColor = getSafeBrandColor(merchant.primary_color, "#1e3a8a");
  const accentColor = getSafeBrandColor(merchant.accent_color, "#f59e0b");
  const textColor = getSafeBrandColor(merchant.text_color, "#ffffff");
  const remaining = Math.max(merchant.stamp_target - card.stamps_count, 0);
  const progressPct = Math.min(
    Math.round((card.stamps_count / Math.max(merchant.stamp_target, 1)) * 100),
    100,
  );
  const baseUrl = getSafeBaseUrl();

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col px-4 py-6 sm:py-10">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
          {fr.brand.name}
        </span>
        <ThemeToggle />
      </div>

      <section className="card-surface overflow-hidden p-0">
        {/* Merchant-branded tactile card header */}
        <div
          className="px-6 pb-6 pt-7 text-center"
          style={{ backgroundColor: brandColor, color: textColor }}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.16em] opacity-80">
            {fr.card.eyebrow}
          </p>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight">{merchant.name}</h1>
          {displayName ? <p className="mt-1 text-sm opacity-90">{displayName}</p> : null}

          <div className="mt-5 flex items-center justify-center gap-2 text-xs font-medium opacity-90">
            <Gift aria-hidden="true" size={14} style={{ color: accentColor }} />
            <span>{merchant.reward_title}</span>
          </div>
        </div>

        {/* Celebratory reward banner */}
        {card.rewards_available > 0 ? (
          <div
            className="flex items-center justify-center gap-2 border-b border-emerald-500/20 bg-emerald-500/12 px-5 py-3 text-center text-sm font-semibold text-emerald-800 dark:text-emerald-200"
            role="status"
          >
            <Sparkles aria-hidden="true" size={16} />
            <span>
              {fr.common.rewardReadyBanner}{" "}
              <span className="tabular-nums">
                ({fr.common.rewardReadyCount.replace("{count}", String(card.rewards_available))})
              </span>
            </span>
          </div>
        ) : null}

        {/* Stamp punch grid + progress bar */}
        <div className="px-6 pb-6 pt-6 text-center">
          <div className="mb-4 flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span className="tabular-nums">
              {fr.common.passcodeStampProgress
                .replace("{current}", String(card.stamps_count))
                .replace("{target}", String(merchant.stamp_target))}
            </span>
            <span className="tabular-nums">{progressPct}%</span>
          </div>
          <div className="mb-6 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${progressPct}%`, backgroundColor: brandColor }}
            />
          </div>

          <div
            className="mx-auto grid max-w-xs grid-cols-5 gap-3"
            aria-label={`${card.stamps_count} / ${merchant.stamp_target} ${fr.card.stamps}`}
          >
            {Array.from({ length: merchant.stamp_target }, (_, index) => {
              const filled = index < card.stamps_count;
              return (
                <span
                  key={index}
                  className={`flex aspect-square items-center justify-center rounded-full text-sm font-semibold transition-transform ${
                    filled
                      ? "scale-100 text-white shadow-sm"
                      : "border-2 border-dashed border-[var(--border)] text-[var(--text-muted)]"
                  }`}
                  style={filled ? { backgroundColor: brandColor, color: textColor } : undefined}
                >
                  {filled ? <StampIcon aria-hidden="true" size={18} strokeWidth={2.5} /> : index + 1}
                </span>
              );
            })}
          </div>

          <p className="mt-5 text-sm font-medium text-[var(--text)]">
            {remaining === 0
              ? fr.card.completed
              : fr.card.remaining.replace("{count}", String(remaining))}
          </p>

          {card.rewards_redeemed > 0 ? (
            <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
              {card.rewards_redeemed} {fr.card.rewardsRedeemed}
            </p>
          ) : null}

          {/* Scanner-safe pure-white QR box even in dark mode */}
          <div className="mx-auto mt-6 flex flex-col items-center gap-2.5">
            <div className="qr-safe-box">
              <QRCodeSVG
                bgColor="#FFFFFF"
                fgColor="#000000"
                level="M"
                size={184}
                value={`${baseUrl}/card/${card.token}`}
              />
            </div>
            <p className="text-sm font-medium text-[var(--text)]">{fr.card.scan}</p>
            <p className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <Sun aria-hidden="true" size={13} />
              {fr.common.brightnessTip}
            </p>
          </div>
        </div>

        {/* Device-aware Wallet / PWA action */}
        <div className="border-t border-[var(--border)] bg-[var(--surface-muted)]/60 p-5">
          <WalletActionButton
            merchantSlug={merchant.slug}
            cardToken={card.token}
            hasGoogleWallet={Boolean(card.google_wallet_object_id)}
          />
        </div>

        {/* Passkey CTA / Authenticated Account Management */}
        <div className="border-t border-[var(--border)] bg-[var(--surface-muted)]/40 p-5">
          <CardAccountManager
            cardToken={card.token}
            displayName={displayName || undefined}
            hasPasskey={hasPasskey}
          />
        </div>

        {/* Recent visit / stamp history */}
        <div className="border-t border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-semibold text-[var(--text)]">{fr.card.historyTitle}</h2>
          {events.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--text-muted)]">{fr.card.historyEmpty}</p>
          ) : (
            <ol className="mt-3 space-y-2.5">
              {events.map((event, index) => (
                <li
                  key={`${event.created_at}-${event.event_type}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-muted)]/60 px-3.5 py-2.5 text-sm"
                >
                  <span className="font-medium text-[var(--text)]">{formatEventLabel(event)}</span>
                  <span className="shrink-0 tabular-nums text-xs text-[var(--text-muted)]">
                    {formatEventDate(event.created_at)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      <p className="mt-5 text-center text-xs text-[var(--text-muted)]">
        {fr.brand.legalName} · {merchant.reward_title}
      </p>
    </main>
  );
}
