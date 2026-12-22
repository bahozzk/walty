"use client";

import Link from "next/link";
import { BriefcaseBusiness, LogOut, ShieldCheck, Store } from "lucide-react";
import type { ReactNode } from "react";
import { fr } from "@/lib/i18n";
import { ThemeToggle } from "./ThemeToggle";

export type AppRoleArea = "cashier" | "owner" | "admin";

interface AppShellProps {
  area: AppRoleArea;
  title: string;
  subtitle?: string;
  showAdminLink?: boolean;
  showOwnerLink?: boolean;
  onSignOut?: () => void;
  disableSignOut?: boolean;
  children: ReactNode;
}

export function AppShell({
  area,
  title,
  subtitle,
  showAdminLink = true,
  showOwnerLink = true,
  onSignOut,
  disableSignOut = false,
  children,
}: AppShellProps) {
  const navItems: { area: AppRoleArea; href: string; label: string; icon: typeof Store }[] = [
    { area: "cashier", href: "/pro", label: fr.nav.cashier, icon: BriefcaseBusiness },
    ...(showOwnerLink ? [{ area: "owner" as const, href: "/owner", label: fr.nav.owner, icon: Store }] : []),
    ...(showAdminLink
      ? [{ area: "admin" as const, href: "/admin", label: fr.nav.admin, icon: ShieldCheck }]
      : []),
  ];

  const AreaIcon =
    area === "admin" ? ShieldCheck : area === "owner" ? Store : BriefcaseBusiness;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <header className="no-print sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex size-10 shrink-0 items-center justify-center rounded-2xl text-white ${
                area === "admin"
                  ? "bg-slate-900 dark:bg-blue-600"
                  : area === "owner"
                    ? "bg-indigo-600"
                    : "bg-blue-700"
              }`}
            >
              <AreaIcon aria-hidden="true" size={19} />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold sm:text-lg">{title}</h1>
              {subtitle ? (
                <p className="hidden truncate text-xs text-[var(--text-muted)] sm:block">
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>

          <nav aria-label={fr.brand.name} className="hidden items-center gap-1 md:flex">
            {navItems.map(({ area: itemArea, href, label, icon: Icon }) => {
              const active = area === itemArea;
              return (
                <Link
                  key={href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-medium transition ${
                    active
                      ? "bg-blue-600/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
                  }`}
                  href={href}
                >
                  <Icon aria-hidden="true" size={16} />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            {onSignOut ? (
              <button
                aria-label={fr.nav.signOut}
                className="button-secondary min-h-10 px-3 text-xs sm:text-sm"
                disabled={disableSignOut}
                onClick={onSignOut}
                title={fr.nav.signOut}
                type="button"
              >
                <LogOut aria-hidden="true" size={16} />
                <span className="hidden sm:inline">{fr.nav.signOut}</span>
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-5 sm:px-6 sm:pt-7 md:pb-10">
        {children}
      </main>

      <nav
        aria-label={fr.brand.name}
        className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto flex max-w-md items-center justify-around py-1.5">
          {navItems.map(({ area: itemArea, href, label, icon: Icon }) => {
            const active = area === itemArea;
            return (
              <Link
                key={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 min-w-16 flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-medium transition ${
                  active
                    ? "text-blue-700 dark:text-blue-400"
                    : "text-[var(--text-muted)]"
                }`}
                href={href}
              >
                <Icon aria-hidden="true" size={18} />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
