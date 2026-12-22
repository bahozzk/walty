"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fr } from "@/lib/i18n";
import { ThemeToggle } from "./ThemeToggle";

export function LandingHeader() {
  const hasSupabase = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const supabase = useMemo(() => (hasSupabase ? createClient() : null), [hasSupabase]);
  const [workspaceHref, setWorkspaceHref] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    async function resolveWorkspace(token: string) {
      try {
        const res = await fetch("/api/auth/staff/me", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok) {
          if (active) setWorkspaceHref("/pro");
          return;
        }
        const data = (await res.json()) as { defaultPath?: string };
        if (active) setWorkspaceHref(data.defaultPath || "/pro");
      } catch {
        if (active) setWorkspaceHref("/pro");
      }
    }

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session?.access_token) {
        void resolveWorkspace(data.session.access_token);
      } else {
        setWorkspaceHref(null);
      }
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) {
        void resolveWorkspace(session.access_token);
      } else {
        setWorkspaceHref(null);
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [supabase]);

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link className="flex items-center gap-2.5" href="/">
          <span
            className="flex size-9 items-center justify-center rounded-xl"
            style={{ background: "var(--walty-accent)", color: "var(--walty-accent-text)" }}
          >
            <Sparkles aria-hidden="true" size={18} />
          </span>
          <span className="text-base font-bold tracking-tight text-[var(--text)]">
            {fr.brand.name}
          </span>
        </Link>

        <nav aria-label={fr.brand.name} className="hidden items-center gap-6 md:flex">
          <a
            className="text-sm font-medium text-[var(--text-muted)] transition hover:text-[var(--text)]"
            href="#comment-ca-marche"
          >
            {fr.landing.navHow}
          </a>
          <a
            className="text-sm font-medium text-[var(--text-muted)] transition hover:text-[var(--text)]"
            href="#pour-qui"
          >
            {fr.landing.navForWho}
          </a>
          <a
            className="text-sm font-medium text-[var(--text-muted)] transition hover:text-[var(--text)]"
            href="#tarifs"
          >
            {fr.landing.navPricing}
          </a>
          <a
            className="text-sm font-medium text-[var(--text-muted)] transition hover:text-[var(--text)]"
            href="#en-savoir-plus"
          >
            {fr.landing.navMore}
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link className="button-primary min-h-10 px-4 py-2 text-xs sm:text-sm" href={workspaceHref ?? "/login"}>
            {workspaceHref ? fr.landing.navWorkspace : fr.landing.navSignIn}
            <ArrowRight aria-hidden="true" size={14} />
          </Link>
        </div>
      </div>
    </header>
  );
}
