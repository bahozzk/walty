"use client";

import Link from "next/link";
import { BriefcaseBusiness, LogOut, ShieldCheck, Store } from "lucide-react";
import type { ReactNode } from "react";
import { fr } from "@/lib/i18n";
import { ThemeToggle } from "./ThemeToggle";

export type AppRoleArea = "cashier" | "owner" | "admin";
export type StaffRole = "admin" | "owner" | "cashier" | "none";

interface AppShellProps {
  area: AppRoleArea;
  title: string;
  subtitle?: string;
  role?: StaffRole;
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
  role,
  showAdminLink,
  showOwnerLink,
  onSignOut,
  disableSignOut = false,
  children,
}: AppShellProps) {
  // Determine role switcher items strictly from verified role when provided:
  // - platform_admin: Admin / Propriétaire / Caisse
  // - owner: Propriétaire / Caisse
  // - cashier: NO role switcher at all
  let navItems: { area: AppRoleArea; href: string; label: string; icon: typeof Store }[] = [];

  if (role === "admin") {
    navItems = [
      { area: "admin", href: "/admin", label: fr.nav.admin, icon: ShieldCheck },
      { area: "owner", href: "/owner", label: fr.nav.owner, icon: Store },
      { area: "cashier", href: "/pro", label: fr.nav.cashier, icon: BriefcaseBusiness },
    ];
  } else if (role === "owner") {
    navItems = [
      { area: "owner", href: "/owner", label: fr.nav.owner, icon: Store },
      { area: "cashier", href: "/pro", label: fr.nav.cashier, icon: BriefcaseBusiness },
    ];
  } else if (role === "cashier" || role === "none") {
    navItems = [];
  } else if (showAdminLink || showOwnerLink) {
    navItems = [
      { area: "cashier", href: "/pro", label: fr.nav.cashier, icon: BriefcaseBusiness },
      ...(showOwnerLink
        ? [{ area: "owner" as const, href: "/owner", label: fr.nav.owner, icon: Store }]
        : []),
      ...(showAdminLink
        ? [{ area: "admin" as const, href: "/admin", label: fr.nav.admin, icon: ShieldCheck }]
        : []),
    ];
  }

  const AreaIcon =
    area === "admin" ? ShieldCheck : area === "owner" ? Store : BriefcaseBusiness;

  const badgeStyle =
    area === "admin"
      ? { background: "var(--walty-accent)", color: "var(--walty-accent-text)" }
      : { background: "var(--merchant-primary)", color: "var(--merchant-text)" };

  return (
    <div className="min-h-[100dvh] bg-[var(--bg)] text-[var(--text)]">
      <header className="no-print sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2.5 px-4 py-2.5 sm:gap-4 sm:px-6 sm:py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <Link
              aria-label={fr.brand.name}
              className="flex size-9 shrink-0 items-center justify-center rounded-xl transition hover:opacity-90 sm:size-10 sm:rounded-2xl"
              href="/"
              style={badgeStyle}
            >
              <AreaIcon aria-hidden="true" size={18} />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold leading-tight text-[var(--text)] sm:text-lg sm:leading-snug">
                {title}
              </h1>
              {subtitle ? (
                <p className="hidden truncate text-xs text-[var(--text-muted)] sm:block">
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>

          {navItems.length > 0 ? (
            <nav
              aria-label={fr.brand.name}
              className="hidden shrink-0 items-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-1 md:flex"
            >
              {navItems.map(({ area: itemArea, href, label, icon: Icon }) => {
                const active = area === itemArea;
                return (
                  <Link
                    key={href}
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex min-h-9 items-center gap-2 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap transition ${
                      active
                        ? "bg-[var(--surface-elevated)] text-[var(--text)] shadow-xs ring-1 ring-[var(--border)]"
                        : "text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
                    }`}
                    href={href}
                  >
                    <Icon aria-hidden="true" size={15} />
                    {label}
                  </Link>
                );
              })}
            </nav>
          ) : null}

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            {onSignOut ? (
              <button
                aria-label={fr.nav.signOut}
                className="button-secondary min-h-9 px-2.5 py-1.5 text-xs sm:min-h-10 sm:px-3.5 sm:text-sm"
                disabled={disableSignOut}
                onClick={onSignOut}
                title={fr.nav.signOut}
                type="button"
              >
                <LogOut aria-hidden="true" size={15} />
                <span className="hidden sm:inline">{fr.nav.signOut}</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Dedicated compact mobile role switcher right below top bar */}
        {navItems.length > 0 ? (
          <div className="border-t border-[var(--border)] bg-[var(--surface)]/80 px-4 py-2 md:hidden">
            <nav
              aria-label={fr.brand.name}
              className={`grid gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1 ${
                navItems.length === 3 ? "grid-cols-3" : "grid-cols-2"
              }`}
            >
              {navItems.map(({ area: itemArea, href, label, icon: Icon }) => {
                const active = area === itemArea;
                return (
                  <Link
                    key={href}
                    aria-current={active ? "page" : undefined}
                    className={`touch-manipulation inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium whitespace-nowrap transition ${
                      active
                        ? "bg-[var(--surface-elevated)] text-[var(--text)] shadow-xs ring-1 ring-[var(--border)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                    href={href}
                  >
                    <Icon aria-hidden="true" size={14} />
                    <span className="truncate">{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ) : null}
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-7">
        {children}
      </main>
    </div>
  );
}
