"use client";

import type { ReactNode } from "react";
import { fr } from "@/lib/i18n";

export type PillTone = "neutral" | "success" | "warning" | "danger" | "info";

const toneClasses: Record<PillTone, string> = {
  neutral: "bg-slate-500/12 text-slate-700 dark:text-slate-300",
  success: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  warning: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  danger: "bg-red-500/15 text-red-700 dark:text-red-300",
  info: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
};

export function StatusPill({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: PillTone;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${toneClasses[tone]}`}
    >
      {children}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="card-elevated flex flex-col gap-1">
      <span className="text-xs font-medium text-[var(--text-muted)]">{label}</span>
      <span className="tabular-nums text-2xl font-bold tracking-tight text-[var(--text)]">
        {value}
      </span>
      {hint ? <span className="text-xs text-[var(--text-muted)]">{hint}</span> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] px-6 py-10 text-center">
      <p className="text-sm font-medium text-[var(--text)]">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-xs text-[var(--text-muted)]">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function InlineToast({
  message,
  tone = "info",
  onDismiss,
}: {
  message: string;
  tone?: PillTone;
  onDismiss?: () => void;
}) {
  if (!message) return null;
  const barClasses: Record<PillTone, string> = {
    neutral: "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]",
    success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
    warning: "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200",
    danger: "border-red-500/30 bg-red-500/10 text-red-800 dark:text-red-200",
    info: "border-blue-500/30 bg-blue-500/10 text-blue-900 dark:text-blue-200",
  };
  return (
    <div
      className={`no-print flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${barClasses[tone]}`}
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
    >
      <span>{message}</span>
      {onDismiss ? (
        <button
          className="shrink-0 text-xs font-semibold underline-offset-2 hover:underline"
          onClick={onDismiss}
          type="button"
        >
          {fr.common.close}
        </button>
      ) : null}
    </div>
  );
}

export function ConfirmBar({
  message,
  confirmLabel = fr.common.confirm,
  cancelLabel = fr.common.cancel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-[var(--text)]"
      role="alert"
    >
      <span className="min-w-0 flex-1">{message}</span>
      <div className="flex items-center gap-2">
        <button
          className="button-secondary min-h-9 px-3 py-1.5 text-xs"
          disabled={busy}
          onClick={onCancel}
          type="button"
        >
          {cancelLabel}
        </button>
        <button
          className={`${danger ? "button-danger" : "button-primary"} min-h-9 px-3 py-1.5 text-xs`}
          disabled={busy}
          onClick={onConfirm}
          type="button"
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div aria-busy="true" className="card-surface animate-pulse space-y-3">
      <div className="h-5 w-1/3 rounded-lg bg-[var(--surface-muted)]" />
      {Array.from({ length: lines }).map((_, index) => (
        <div key={index} className="h-4 w-full rounded-lg bg-[var(--surface-muted)]" />
      ))}
    </div>
  );
}

export function formatRelativeFr(isoDate: string | null | undefined): string {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  const diffMs = Date.now() - date.getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return fr.common.justNow;
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return fr.common.justNow;
  if (diffMin < 60) return fr.common.minutesAgo.replace("{count}", String(diffMin));
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return fr.common.hoursAgo.replace("{count}", String(diffHours));
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return fr.common.yesterday;
  if (diffDays < 30) return fr.common.daysAgo.replace("{count}", String(diffDays));
  return date.toLocaleDateString("fr-FR");
}
