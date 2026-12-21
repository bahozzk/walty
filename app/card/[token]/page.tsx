import { Suspense } from "react";
import { notFound } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { createAdminClient } from "@/lib/supabase/admin";
import { fr } from "@/lib/i18n";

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

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSafeBrandColor(color: string | null | undefined): string {
  return color && /^#[\da-f]{6}$/i.test(color) ? color : "#2855d9";
}

async function LoyaltyCardContent({ params }: LoyaltyCardPageProps) {
  const { token } = await params;
  if (!uuidRegex.test(token)) notFound();

  const admin = createAdminClient();
  const { data: card, error } = await admin
    .from("loyalty_cards")
    .select("first_name, current_stamps, qr_token, merchants(business_name, brand_color, stamps_required, reward_label)")
    .eq("qr_token", token)
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to load loyalty card: ${error.message}`);
  }
  if (!card) notFound();

  const merchant = Array.isArray(card.merchants) ? card.merchants[0] : card.merchants;
  if (!merchant) notFound();

  const brandColor = getSafeBrandColor(merchant.brand_color);
  const remaining = Math.max(merchant.stamps_required - card.current_stamps, 0);
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim().replace(/\/+$/, "");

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
          <h1 className="mt-2 text-3xl font-semibold">{merchant.business_name}</h1>
          <p className="mt-1 text-slate-600">{card.first_name}</p>
          <div className="mx-auto mt-7 grid max-w-xs grid-cols-5 gap-3" aria-label={`${card.current_stamps} / ${merchant.stamps_required} ${fr.card.stamps}`}>
            {Array.from({ length: merchant.stamps_required }, (_, index) => (
              <span
                key={index}
                className={`flex aspect-square items-center justify-center rounded-full text-sm font-semibold ${
                  index < card.current_stamps ? "text-white" : "border-2 border-dashed border-slate-200 text-slate-300"
                }`}
                style={index < card.current_stamps ? { backgroundColor: brandColor } : undefined}
              >
                {index < card.current_stamps ? "✓" : index + 1}
              </span>
            ))}
          </div>
          <p className="mt-5 font-medium">
            {remaining === 0
              ? fr.card.completed
              : fr.card.remaining.replace("{count}", String(remaining))}
          </p>
          <div className="mx-auto mt-7 w-fit rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
            <QRCodeSVG value={`${baseUrl}/card/${card.qr_token}`} size={180} level="M" />
          </div>
          <p className="mt-3 text-sm text-slate-500">{fr.card.scan}</p>
        </div>
        <div className="border-t border-slate-100 bg-slate-50 p-5">
          <h2 className="font-semibold">{fr.card.addToHomeTitle}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">{fr.card.addToHome}</p>
        </div>
      </section>
      <p className="mt-5 text-center text-xs text-slate-400">{fr.brand.name} · {merchant.reward_label}</p>
    </main>
  );
}
