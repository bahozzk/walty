import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Wallet,
} from "lucide-react";
import { LandingHeader } from "@/components/LandingHeader";
import { fr } from "@/lib/i18n";

async function getCopyrightYear() {
  "use cache";
  return new Date().getFullYear();
}

export default async function HomePage() {
  const year = await getCopyrightYear();

  return (
    <div className="min-h-[100dvh] bg-[var(--bg)] text-[var(--text)]">
      <LandingHeader />

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <span
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1 text-xs font-semibold text-[var(--text-muted)]"
            >
              <Sparkles
                aria-hidden="true"
                size={13}
                style={{ color: "var(--walty-accent)" }}
              />
              {fr.landing.heroEyebrow}
            </span>

            <h1 className="mt-6 text-3xl font-bold tracking-tight text-[var(--text)] sm:text-5xl sm:leading-[1.1]">
              {fr.landing.heroTitle}
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-[var(--text-muted)] sm:text-lg">
              {fr.landing.heroSubtitle}
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link className="button-primary w-full px-6 py-3 text-sm sm:w-auto" href="/login">
                {fr.landing.heroPrimaryCta}
                <ArrowRight aria-hidden="true" size={16} />
              </Link>
              <a
                className="button-secondary w-full px-6 py-3 text-sm sm:w-auto"
                href="#comment-ca-marche"
              >
                {fr.landing.heroSecondaryCta}
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <Wallet aria-hidden="true" size={14} style={{ color: "var(--walty-accent)" }} />
                {fr.landing.heroBadgeWallet}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Smartphone aria-hidden="true" size={14} style={{ color: "var(--walty-accent)" }} />
                {fr.landing.heroBadgeNoApp}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck aria-hidden="true" size={14} style={{ color: "var(--walty-accent)" }} />
                {fr.landing.heroBadgePasskey}
              </span>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section
          className="border-t border-[var(--border)] bg-[var(--surface)]/50 py-16 sm:py-20"
          id="comment-ca-marche"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
                {fr.landing.howTitle}
              </h2>
              <p className="mt-2 text-sm text-[var(--text-muted)] sm:text-base">
                {fr.landing.howSubtitle}
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {[
                { icon: QrCode, title: fr.landing.step1Title, desc: fr.landing.step1Desc },
                { icon: Smartphone, title: fr.landing.step2Title, desc: fr.landing.step2Desc },
                { icon: Check, title: fr.landing.step3Title, desc: fr.landing.step3Desc },
              ].map(({ icon: Icon, title, desc }) => (
                <div key={title} className="card-surface space-y-3">
                  <span
                    className="flex size-10 items-center justify-center rounded-xl"
                    style={{
                      background: "var(--walty-accent-soft)",
                      color: "var(--walty-accent)",
                    }}
                  >
                    <Icon aria-hidden="true" size={20} />
                  </span>
                  <h3 className="text-base font-semibold text-[var(--text)]">{title}</h3>
                  <p className="text-sm leading-6 text-[var(--text-muted)]">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pour qui */}
        <section className="py-16 sm:py-20" id="pour-qui">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
                {fr.landing.whoTitle}
              </h2>
              <p className="mt-2 text-sm text-[var(--text-muted)] sm:text-base">
                {fr.landing.whoSubtitle}
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {fr.landing.whoItems.map((item) => (
                <div key={item.title} className="card-elevated space-y-2">
                  <div className="flex items-center gap-2">
                    <Store aria-hidden="true" size={16} style={{ color: "var(--walty-accent)" }} />
                    <h3 className="text-sm font-semibold text-[var(--text)]">{item.title}</h3>
                  </div>
                  <p className="text-sm leading-6 text-[var(--text-muted)]">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Tarifs */}
        <section
          className="border-t border-[var(--border)] bg-[var(--surface)]/50 py-16 sm:py-20"
          id="tarifs"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
                {fr.landing.pricingTitle}
              </h2>
              <p className="mt-2 text-sm text-[var(--text-muted)] sm:text-base">
                {fr.landing.pricingSubtitle}
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {fr.landing.plans.map((plan) => (
                <div
                  key={plan.name}
                  className={`card-surface flex flex-col gap-5 ${
                    plan.highlighted ? "ring-2 ring-[var(--walty-accent)]" : ""
                  }`}
                >
                  <div className="space-y-1.5">
                    <h3 className="text-base font-semibold text-[var(--text)]">{plan.name}</h3>
                    <div className="flex items-baseline gap-1">
                      <span className="tabular-nums text-3xl font-bold tracking-tight text-[var(--text)]">
                        {plan.price}
                      </span>
                      {plan.period ? (
                        <span className="text-sm text-[var(--text-muted)]">{plan.period}</span>
                      ) : null}
                    </div>
                    <p className="text-sm text-[var(--text-muted)]">{plan.desc}</p>
                  </div>

                  <ul className="flex-1 space-y-2.5 text-sm text-[var(--text)]">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <Check
                          aria-hidden="true"
                          className="mt-0.5 shrink-0"
                          size={15}
                          style={{ color: "var(--walty-accent)" }}
                        />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <Link
                    className={plan.highlighted ? "button-primary w-full" : "button-secondary w-full"}
                    href="/login"
                  >
                    {plan.cta}
                  </Link>
                </div>
              ))}
            </div>

            <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
              {fr.landing.pricingNote}
            </p>
          </div>
        </section>

        {/* FAQ / En savoir plus */}
        <section className="py-16 sm:py-20" id="en-savoir-plus">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="text-center text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
              {fr.landing.faqTitle}
            </h2>
            <div className="mt-8 space-y-3">
              {fr.landing.faqItems.map((item) => (
                <details
                  key={item.q}
                  className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[var(--text)]">
                    <span>{item.q}</span>
                    <ChevronDown
                      aria-hidden="true"
                      className="shrink-0 text-[var(--text-muted)] transition-transform group-open:rotate-180"
                      size={16}
                    />
                  </summary>
                  <p className="mt-3 text-sm leading-6 text-[var(--text-muted)]">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Legal summary anchor */}
        <section
          className="border-t border-[var(--border)] bg-[var(--surface)]/50 py-10"
          id="mentions-legales"
        >
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
            <h2 className="text-sm font-semibold text-[var(--text)]">{fr.landing.legalTitle}</h2>
            <p className="mx-auto mt-2 max-w-2xl text-xs leading-5 text-[var(--text-muted)]">
              {fr.landing.legalBody}
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-[var(--text-muted)] sm:flex-row sm:px-6">
          <div className="text-center sm:text-left">
            <p className="font-semibold text-[var(--text)]">{fr.brand.name}</p>
            <p className="mt-0.5">{fr.landing.footerTagline}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link className="transition hover:text-[var(--text)]" href="/support">
              {fr.landing.footerContact}
            </Link>
            <a className="transition hover:text-[var(--text)]" href="#mentions-legales">
              {fr.landing.footerLegal}
            </a>
            <a className="transition hover:text-[var(--text)]" href="#mentions-legales">
              {fr.landing.footerPrivacy}
            </a>
          </div>
          <p>{fr.landing.footerCopyright.replace("{year}", String(year))}</p>
        </div>
      </footer>
    </div>
  );
}
