import { Suspense } from "react";
import { notFound } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { getAppUrl } from "@/lib/config/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { fr } from "@/lib/i18n";
import { PasskeyButton } from "@/components/PasskeyButton";

interface LoyaltyCardPageProps {
  params: Promise<{ token: string }>;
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

async function LoyaltyCardContent({ params }: LoyaltyCardPageProps) {
  const { token } = await params;
  if (!tokenRegex.test(token)) notFound();

  const admin = createAdminClient();
  const { data: card, error } = await admin
    .from("loyalty_cards")
    .select(
      "token, stamps_count, rewards_available, rewards_redeemed, customer_id, merchants(name, primary_color, stamp_target, reward_title)",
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

  let displayName = "";
  let hasPasskey = false;
  if (card.customer_id) {
    const [
      { data: customer, error: customerError },
      { count: passkeyCount, error: passkeyError },
    ] = await Promise.all([
      admin.from("customers").select("display_name").eq("id", card.customer_id).maybeSingle(),
      admin
        .from("passkey_credentials")
        .select("id", { count: "exact", head: true })
        .eq("customer_id", card.customer_id),
    ]);

    if (customerError) {
      throw new Error(`Unable to load customer display name: ${customerError.message}`);
    }
    if (passkeyError) {
      throw new Error(`Unable to check passkey status: ${passkeyError.message}`);
    }
    displayName = customer?.display_name ?? "";
    hasPasskey = (passkeyCount ?? 0) > 0;
  }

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
          <p className="text-sm font-semibold uppercase tracking-[0.16em]" style={{ color: brandColor }}>
            {fr.card.eyebrow}
          </p>
          <h1 className="mt-2 text-3xl font-semibold">{merchant.name}</h1>
          <p className="mt-1 text-slate-600">{displayName}</p>
          <div className="mx-auto mt-7 grid max-w-xs grid-cols-5 gap-3" aria-label={`${card.stamps_count} / ${merchant.stamp_target} ${fr.card.stamps}`}>
            {Array.from({ length: merchant.stamp_target }, (_, index) => (
              <span
                key={index}
                className={`flex aspect-square items-center justify-center rounded-full text-sm font-semibold ${
                  index < card.stamps_count ? "text-white" : "border-2 border-dashed border-slate-200 text-slate-300"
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
        <div className="border-t border-slate-100 bg-slate-50 p-5">
          <PasskeyButton
            cardToken={card.token}
            displayName={displayName || undefined}
            hasPasskey={hasPasskey}
          />
        </div>
        <div className="border-t border-slate-100 bg-slate-50 p-5">
          <h2 className="font-semibold">{fr.card.addToHomeTitle}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">{fr.card.addToHome}</p>
        </div>
      </section>
      <p className="mt-5 text-center text-xs text-slate-400">{fr.brand.name} · {merchant.reward_title}</p>
    </main>
  );
}
