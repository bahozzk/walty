export default function Loading() {
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="min-h-[100dvh] bg-[var(--bg)] text-[var(--text)]"
    >
      <div className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="size-10 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
            <div className="space-y-1.5">
              <div className="h-4 w-36 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
              <div className="hidden h-3 w-48 animate-pulse rounded-lg bg-[var(--surface-muted)] sm:block" />
            </div>
          </div>
          <div className="h-9 w-20 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
        </div>
      </div>

      <main className="mx-auto w-full max-w-7xl space-y-5 px-4 pt-6 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-24 animate-pulse rounded-3xl border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-24 animate-pulse rounded-3xl border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-24 animate-pulse rounded-3xl border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-24 animate-pulse rounded-3xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
        <div className="h-64 animate-pulse rounded-3xl border border-[var(--border)] bg-[var(--surface)]" />
      </main>
    </div>
  );
}
