import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CustomerRegistrationForm } from "@/components/CustomerRegistrationForm";
import { PasskeySignInButton } from "@/components/PasskeyButton";
import { createAdminClient } from "@/lib/supabase/admin";
import { fr } from "@/lib/i18n";

interface MerchantRegistrationPageProps {
  params: Promise<{ slug: string }>;
}

function getSafeBrandColor(color: string | null | undefined): string {
  return color && /^#[\da-f]{6}$/i.test(color) ? color : "#2855d9";
}

export default function MerchantRegistrationPage({ params }: MerchantRegistrationPageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center px-5 py-10">
          <section className="card-surface h-[32rem] w-full max-w-md animate-pulse" aria-hidden="true" />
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
    .select("id, slug, name, primary_color")
    .eq("slug", slug)
    .eq("status", "active")
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to load merchant: ${error.message}`);
  }
  if (!merchant) notFound();

  const brandColor = getSafeBrandColor(merchant.primary_color);

  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <section className="card-surface w-full max-w-md space-y-7" style={{ borderTop: `6px solid ${brandColor}` }}>
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em]" style={{ color: brandColor }}>
            {fr.registration.eyebrow} · {fr.brand.name}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            {fr.registration.title.replace("{businessName}", merchant.name)}
          </h1>
          <p className="mt-3 text-slate-600">{fr.registration.description}</p>
        </div>
        <CustomerRegistrationForm slug={merchant.slug} />
        <div className="border-t border-slate-100 pt-5">
          <PasskeySignInButton merchantId={merchant.id} />
        </div>
        <p className="text-center text-xs text-slate-400">{fr.brand.legalName}</p>
      </section>
    </main>
  );
}
