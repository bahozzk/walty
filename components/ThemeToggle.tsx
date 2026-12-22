"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { fr } from "@/lib/i18n";
import { useTheme, type ThemePreference } from "./ThemeProvider";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  const options: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
    { value: "light", label: fr.theme.light, icon: Sun },
    { value: "dark", label: fr.theme.dark, icon: Moon },
    { value: "system", label: fr.theme.system, icon: Monitor },
  ];

  return (
    <div
      aria-label={fr.theme.label}
      className="no-print inline-flex items-center gap-0.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-0.5"
      role="group"
    >
      {options.map(({ value, label, icon: Icon }) => {
        const active = theme === value;
        return (
          <button
            key={value}
            aria-label={label}
            aria-pressed={active}
            className={`inline-flex size-9 items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              active
                ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
            onClick={() => setTheme(value)}
            title={label}
            type="button"
          >
            <Icon aria-hidden="true" size={16} />
          </button>
        );
      })}
    </div>
  );
}
