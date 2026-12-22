import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";
import { fr } from "@/lib/i18n";

export default function SupportPage() {
  return (
    <main className="mx-auto min-h-[100dvh] w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-[var(--walty-accent)] hover:opacity-80" href="/">
        <ArrowLeft aria-hidden="true" size={16} />{fr.brand.name}
      </Link>
      <section className="mt-12">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-blue-700">{fr.brand.legalName}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">{fr.support.title}</h1>
        <p className="mt-4 text-lg text-slate-600">{fr.support.subtitle}</p>
      </section>
      <div className="mt-10 space-y-5">
        <article className="card-surface">
          <h2 className="text-xl font-semibold">{fr.support.contactTitle}</h2>
          <p className="mt-3 leading-7 text-slate-600">{fr.support.contact}</p>
          <a className="mt-4 inline-flex items-center gap-2 font-medium text-blue-700" href={`mailto:${fr.support.email}`}>
            <Mail aria-hidden="true" size={17} />{fr.support.email}
          </a>
        </article>
        <article className="card-surface">
          <h2 className="text-xl font-semibold">{fr.support.privacyTitle}</h2>
          <p className="mt-3 leading-7 text-slate-600">{fr.support.privacy}</p>
        </article>
        <article className="card-surface">
          <h2 className="text-xl font-semibold">{fr.support.walletTitle}</h2>
          <p className="mt-3 leading-7 text-slate-600">{fr.support.wallet}</p>
        </article>
      </div>
      <footer className="mt-10 text-sm text-slate-500">{fr.support.legalName}</footer>
    </main>
  );
}
