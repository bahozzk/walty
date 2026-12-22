import { Suspense } from "react";
import { notFound } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { getAppUrl } from "@/lib/config/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { fr } from "@/lib/i18n";
import { WalletActionButton } from "@/components/WalletActionButton";
import { CardAccountManager } from "@/components/CardAccountManager";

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
        <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-5 py-8">
          <section className="card-surface h-[32rem] animate-pulse" aria-hidden="true" />
        </main>
      }
    >
      <LoyaltyCardContent params={params} />
    </Suspense>
  );
}

const tokenRegex = /^[a-z0-9_-]{8,128}$/i;

function getSafeBrandColor(color: string | null | undefined): string {
  return color && /^#[\da-f]{6}$/i.test(color) ? color : "#2855d9";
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
  const { data: card, error } = await admin
    .from("loyalty_cards")
    .select(
      "id, token, google_wallet_object_id, stamps_count, rewards_available, rewards_redeemed, customer_id, merchants(slug, name, primary_color, stamp_target, reward_title)",
    )
    .eq("token", token)
    .eq("status", "active")
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to load loyalty card: ${error.message}`);
  }
  if (!card) notFound();

  const merchant = Array.isArray(card.merchants) ? card.merchants[0] : card.merchants;
  if (!merchant) notFound();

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

  const brandColor = getSafeBrandColor(merchant.primary_color);
  const remaining = Math.max(merchant.stamp_target - card.stamps_count, 0);
  const baseUrl = getSafeBaseUrl();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-5 py-8">
      <section
        className="card-surface overflow-hidden p-0"
        style={{ borderTop: `8px solid ${brandColor}` }}
      >
        <div className="p-7 text-center">
          <p
            className="text-sm font-semibold uppercase tracking-[0.16em]"
            style={{ color: brandColor }}
          >
            {fr.card.eyebrow}
          </p>
          <h1 className="mt-2 text-3xl font-semibold">{merchant.name}</h1>
          {displayName ? <p className="mt-1 text-slate-600">{displayName}</p> : null}
          <div
            className="mx-auto mt-7 grid max-w-xs grid-cols-5 gap-3"
            aria-label={`${card.stamps_count} / ${merchant.stamp_target} ${fr.card.stamps}`}
          >
            {Array.from({ length: merchant.stamp_target }, (_, index) => (
              <span
                key={index}
                className={`flex aspect-square items-center justify-center rounded-full text-sm font-semibold ${
                  index < card.stamps_count
                    ? "text-white"
                    : "border-2 border-dashed border-slate-200 text-slate-300"
                }`}
                style={index < card.stamps_count ? { backgroundColor: brandColor } : undefined}
              >
                {index < card.stamps_count ? "✓" : index + 1}
              </span>
            ))}
          </div>
          <p className="mt-5 font-medium">
            {remaining === 0
              ? fr.card.completed
              : fr.card.remaining.replace("{count}", String(remaining))}
          </p>
          {card.rewards_available > 0 || card.rewards_redeemed > 0 ? (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-medium">
              {card.rewards_available > 0 ? (
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700 ring-1 ring-emerald-200">
                  {card.rewards_available} {fr.card.rewardsAvailable}
                </span>
              ) : null}
              {card.rewards_redeemed > 0 ? (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">
                  {card.rewards_redeemed} {fr.card.rewardsRedeemed}
                </span>
              ) : null}
            </div>
          ) : null}
          <div className="mx-auto mt-7 w-fit rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
            <QRCodeSVG value={`${baseUrl}/card/${card.token}`} size={180} level="M" />
          </div>
          <p className="mt-3 text-sm text-slate-500">{fr.card.scan}</p>
        </div>

        {/* Device-aware Wallet / PWA action */}
        <div className="border-t border-slate-100 bg-slate-50/70 p-5">
          <WalletActionButton
            merchantSlug={merchant.slug}
            cardToken={card.token}
            hasGoogleWallet={Boolean(card.google_wallet_object_id)}
          />
        </div>

        {/* Passkey CTA / Authenticated Account Management */}
        <div className="border-t border-slate-100 bg-slate-50 p-5">
          <CardAccountManager
            cardToken={card.token}
            displayName={displayName || undefined}
            hasPasskey={hasPasskey}
          />
        </div>

        {/* Recent visit / stamp history */}
        <div className="border-t border-slate-100 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">{fr.card.historyTitle}</h2>
          {events.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">{fr.card.historyEmpty}</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {events.map((event, index) => (
                <li
                  key={`${event.created_at}-${event.event_type}-${index}`}
                  className="flex items-center justify-between gap-3 py-2 text-sm"
                >
                  <span className="font-medium text-slate-800">{formatEventLabel(event)}</span>
                  <span className="shrink-0 text-xs text-slate-500">
                    {formatEventDate(event.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <p className="mt-5 text-center text-xs text-slate-400">
        {fr.brand.name} · {merchant.reward_title}
      </p>
    </main>
  );
}
