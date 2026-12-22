import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Gift } from "lucide-react";
import { CustomerRegistrationForm } from "@/components/CustomerRegistrationForm";
import { PasskeySignInButton } from "@/components/PasskeyButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { createAdminClient } from "@/lib/supabase/admin";
import { fr } from "@/lib/i18n";

interface MerchantRegistrationPageProps {
  params: Promise<{ slug: string }>;
}

function getSafeBrandColor(color: string | null | undefined, fallback: string): string {
  return color && /^#[\da-f]{6}$/i.test(color) ? color : fallback;
}

export default function MerchantRegistrationPage({ params }: MerchantRegistrationPageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-[100dvh] items-center justify-center px-4 py-8">
          <section className="card-surface h-[34rem] w-full max-w-md animate-pulse" aria-hidden="true" />
        </main>
      }
    >
      <MerchantRegistrationContent params={params} />
    </Suspense>
  );
}

async function MerchantRegistrationContent({ params }: MerchantRegistrationPageProps) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 2 || slug.length > 80) notFound();

  const admin = createAdminClient();
  const { data: merchant, error } = await admin
    .from("merchants")
    .select("id, slug, name, primary_color, accent_color, text_color, stamp_target, reward_title")
    .eq("slug", slug)
    .eq("status", "active")
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to load merchant: ${error.message}`);
  }
  if (!merchant) notFound();

  const primary = getSafeBrandColor(merchant.primary_color, "#1e3a8a");
  const accent = getSafeBrandColor(merchant.accent_color, "#f59e0b");
  const textColor = getSafeBrandColor(merchant.text_color, "#ffffff");
  const previewSlots = Math.min(Math.max(merchant.stamp_target, 2), 10);

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center px-4 py-8 sm:py-12">
      <div className="mb-4 flex w-full max-w-md items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
          {fr.brand.name}
        </span>
        <ThemeToggle />
      </div>

      <section className="card-surface w-full max-w-md space-y-6 overflow-hidden p-0">
        {/* Merchant-branded hero & mini card preview */}
        <div
          className="relative space-y-4 px-6 pb-6 pt-7"
          style={{
            backgroundColor: primary,
            color: textColor,
          }}
        >
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] opacity-80">
              {fr.registration.eyebrow}
            </p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {fr.registration.title.replace("{businessName}", merchant.name)}
            </h1>
            <p className="text-sm opacity-90">{fr.registration.description}</p>
          </div>

          <div
            className="rounded-2xl border border-white/20 bg-black/15 p-4 backdrop-blur-xs"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5">
                <Gift aria-hidden="true" size={14} style={{ color: accent }} />
                {merchant.reward_title}
              </span>
              <span className="tabular-nums opacity-85">
                {merchant.stamp_target} {fr.card.stamps}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5" aria-hidden="true">
              {Array.from({ length: previewSlots }).map((_, index) => (
                <span
                  key={index}
                  className="size-4 rounded-full border border-white/40"
                  style={
                    index < 2
                      ? { backgroundColor: accent, borderColor: accent }
                      : { backgroundColor: "rgba(255,255,255,0.12)" }
                  }
                />
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6 px-6 pb-7">
          <CustomerRegistrationForm slug={merchant.slug} />

          <div className="border-t border-[var(--border)] pt-5">
            <PasskeySignInButton merchantId={merchant.id} />
          </div>

          <p className="text-center text-xs text-[var(--text-muted)]">{fr.brand.legalName}</p>
        </div>
      </section>
    </main>
  );
}
