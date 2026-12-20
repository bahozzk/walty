import Link from "next/link";
import { ArrowRight, Check, ShieldCheck, WalletCards } from "lucide-react";
import type { ReactNode } from "react";
import { fr } from "@/lib/i18n";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-8 sm:px-10">
      <header className="flex items-center justify-between">
        <Link aria-label={fr.brand.name} className="text-2xl font-bold tracking-tight text-blue-700" href="/">
          Walty<span className="text-slate-900">.</span>
        </Link>
        <Link className="text-sm font-medium text-slate-600 hover:text-blue-700" href="/support">
          {fr.home.supportAction}
        </Link>
      </header>

      <section className="grid flex-1 items-center gap-12 py-16 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="max-w-2xl">
          <p className="mb-5 text-sm font-semibold uppercase tracking-[0.16em] text-blue-700">
            {fr.home.eyebrow}
          </p>
          <h1 className="text-5xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
            {fr.home.title}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
            {fr.home.description}
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link className="button-primary inline-flex items-center gap-2" href="/pro">
              {fr.home.primaryAction}<ArrowRight aria-hidden="true" size={18} />
            </Link>
            <Link className="button-secondary" href="/support">
              {fr.home.supportAction}
            </Link>
          </div>
        </div>

        <div className="card-surface mx-auto w-full max-w-md rotate-1 p-7 shadow-xl shadow-blue-950/5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-blue-700">{fr.brand.name}</p>
              <p className="mt-1 text-xl font-semibold">{fr.home.demoBusiness}</p>
            </div>
            <WalletCards aria-hidden="true" className="text-blue-700" size={24} />
          </div>
          <div className="my-8 grid grid-cols-5 gap-3">
            {Array.from({ length: 10 }, (_, index) => (
              <span
                key={index}
                className={`flex aspect-square items-center justify-center rounded-full ${
                  index < 6 ? "bg-blue-600 text-white" : "border-2 border-dashed border-slate-200 text-slate-300"
                }`}
              >
                {index < 6 ? <Check aria-hidden="true" size={17} /> : null}
              </span>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-sm">
            <span className="text-slate-500">6 / 10</span>
            <span className="font-medium text-blue-700">{fr.home.demoProgress}</span>
          </div>
        </div>
      </section>

      <section className="grid gap-4 border-t border-slate-200 py-8 md:grid-cols-3">
        <Feature icon={<WalletCards aria-hidden="true" size={20} />} text={fr.home.featureWallet} />
        <Feature icon={<ArrowRight aria-hidden="true" size={20} />} text={fr.home.featureWeb} />
        <Feature icon={<ShieldCheck aria-hidden="true" size={20} />} text={fr.home.featurePrivacy} />
      </section>
      <footer className="pb-6 text-center text-xs text-slate-500">{fr.brand.legalName}</footer>
    </main>
  );
}

function Feature({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-white/70 p-4 text-sm leading-6 text-slate-600">
      <span className="mt-0.5 text-blue-700">{icon}</span>
      <p>{text}</p>
    </div>
  );
}
