import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CustomerRegistrationForm } from "@/components/CustomerRegistrationForm";
import { fr } from "@/lib/i18n";

interface MerchantRegistrationPageProps {
  params: Promise<{ slug: string }>;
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
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) notFound();

  const businessName = slug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <section className="card-surface w-full max-w-md space-y-7">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-blue-700">
            {fr.registration.eyebrow} · {fr.brand.name}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            {fr.registration.title.replace("{businessName}", businessName)}
          </h1>
          <p className="mt-3 text-slate-600">{fr.registration.description}</p>
        </div>
        <CustomerRegistrationForm slug={slug} />
        <p className="text-center text-xs text-slate-400">{fr.brand.legalName}</p>
      </section>
    </main>
  );
}
