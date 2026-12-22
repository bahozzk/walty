"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fr } from "@/lib/i18n";
import { StaffAuthCard } from "@/components/StaffAuthCard";
import { ForcePasswordChange } from "@/components/ForcePasswordChange";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SkeletonCard } from "@/components/UiPrimitives";

export default function LoginPage() {
  const router = useRouter();
  const hasSupabase = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const supabase = useMemo(() => (hasSupabase ? createClient() : null), [hasSupabase]);

  const [checking, setChecking] = useState(hasSupabase);
  const [sessionToken, setSessionToken] = useState("");
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [routing, setRouting] = useState(false);

  const routeByRole = useCallback(
    async (token: string) => {
      setRouting(true);
      try {
        const res = await fetch("/api/auth/staff/me", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok) {
          setRouting(false);
          setChecking(false);
          return;
        }
        const data = (await res.json()) as {
          defaultPath?: string;
          mustChangePassword?: boolean;
        };
        if (data.mustChangePassword) {
          setSessionToken(token);
          setMustChangePassword(true);
          setRouting(false);
          setChecking(false);
          return;
        }
        router.replace(data.defaultPath || "/pro");
      } catch {
        router.replace("/pro");
      }
    },
    [router],
  );

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session?.access_token) {
        void routeByRole(data.session.access_token);
      } else {
        setChecking(false);
      }
    });

    return () => {
      active = false;
    };
  }, [routeByRole, supabase]);

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSessionToken("");
    setMustChangePassword(false);
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--bg)] text-[var(--text)]">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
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
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        {!hasSupabase ? (
          <div className="card-surface mx-auto max-w-md text-sm text-[var(--text-muted)]">
            {fr.cashier.supabaseNotConfigured}
          </div>
        ) : mustChangePassword && sessionToken ? (
          <ForcePasswordChange
            onCompleted={() => {
              setMustChangePassword(false);
              void routeByRole(sessionToken);
            }}
            onSignOut={() => void handleSignOut()}
            sessionToken={sessionToken}
          />
        ) : checking || routing ? (
          <div className="mx-auto max-w-md space-y-3">
            <SkeletonCard lines={3} />
            <p className="text-center text-xs text-[var(--text-muted)]">{fr.login.routing}</p>
          </div>
        ) : (
          <StaffAuthCard
            nextPath="/login"
            onSignedIn={(token) => void routeByRole(token)}
          />
        )}
      </main>
    </div>
  );
}
