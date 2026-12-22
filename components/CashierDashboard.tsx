"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Gift,
  Minus,
  Plus,
  ScanBarcode,
  Search,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fr } from "@/lib/i18n";
import { AppShell, type StaffRole } from "./AppShell";
import { ForcePasswordChange } from "./ForcePasswordChange";
import { QrScannerLoader } from "./QrScannerLoader";
import { StaffAuthCard } from "./StaffAuthCard";
import {
  ConfirmBar,
  EmptyState,
  InlineToast,
  SkeletonCard,
  StatusPill,
  formatRelativeFr,
  type PillTone,
} from "./UiPrimitives";

interface LoyaltyCard {
  id: string;
  merchant_id: string;
  token: string;
  stamps_count: number;
  rewards_available: number;
  rewards_redeemed: number;
  last_visit_at: string | null;
  status: string;
  customer_display_name: string | null;
}

interface MerchantSummary {
  id: string;
  slug: string;
  name: string;
  primary_color: string;
  stamp_target: number;
  reward_title: string;
}

type CashierAction = "stamp_add" | "stamp_remove" | "reward_redeem" | "delete";

interface ToastState {
  message: string;
  tone: PillTone;
}

const tokenRegex = /^[a-z0-9_-]{8,128}$/i;
const searchDebounceMs = 200;

function replaceCardInList(cards: LoyaltyCard[], updated: LoyaltyCard): LoyaltyCard[] {
  return cards.map((card) => (card.id === updated.id ? updated : card));
}

function getCardDisplayName(card: LoyaltyCard): string {
  return card.customer_display_name?.trim() || card.token.slice(0, 12);
}

function formatLastVisit(isoDate: string | null): { relative: string; exact: string } | null {
  if (!isoDate) return null;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    relative: formatRelativeFr(isoDate),
    exact: parsed.toLocaleString("fr-FR"),
  };
}

function triggerHaptic(pattern: number | number[] = 40) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore haptic errors on unsupported devices
  }
}

function getPublicBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (typeof window !== "undefined") return window.location.origin;
  return "";
}

export function CashierDashboard() {
  const supabase = useMemo(() => createClient(), []);
  const [sessionToken, setSessionToken] = useState("");
  const [staffRole, setStaffRole] = useState<StaffRole>("cashier");
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [merchantsById, setMerchantsById] = useState<Record<string, MerchantSummary>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [pendingAction, setPendingAction] = useState<CashierAction | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [searchText, setSearchText] = useState("");
  const [results, setResults] = useState<LoyaltyCard[]>([]);
  const [selectedCard, setSelectedCard] = useState<LoyaltyCard | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [showDuplicateWarning, setShowDuplicateWarning] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [hidActive, setHidActive] = useState(false);
  const [copiedCardLink, setCopiedCardLink] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchSeqRef = useRef(0);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanInFlightRef = useRef(false);
  const hidBufferRef = useRef("");
  const hidLastKeyTimeRef = useRef(0);
  const hidResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isActionPending = pendingAction !== null;
  const activeMerchant = selectedCard ? merchantsById[selectedCard.merchant_id] : undefined;

  const setStatus = useCallback((message: string, tone: PillTone = "info") => {
    if (!message) {
      setToast(null);
      return;
    }
    setToast({ message, tone });
  }, []);

  const resetDashboardState = useCallback(() => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    searchSeqRef.current += 1;
    setSelectedCard(null);
    setResults([]);
    setMerchantsById({});
    setHasSearched(false);
    setIsSearching(false);
    setSearchText("");
    setShowDuplicateWarning(false);
    setConfirmDeleteOpen(false);
    setScannerOpen(false);
    setMustChangePassword(false);
    setStaffRole("cashier");
  }, []);

  const fetchMerchantCards = useCallback(
    async (params: { q?: string; token?: string }, signal?: AbortSignal) => {
      const searchParams = new URLSearchParams();
      if (params.q) searchParams.set("q", params.q);
      if (params.token) searchParams.set("token", params.token);

      const queryString = searchParams.toString();
      const response = await fetch(`/api/merchant/cards${queryString ? `?${queryString}` : ""}`, {
        headers: {
          Authorization: `Bearer ${sessionToken}`,
        },
        cache: "no-store",
        signal,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        merchants?: MerchantSummary[];
        cards?: LoyaltyCard[];
        error?: string;
      };

      if (!response.ok) {
        return { error: payload.error ?? fr.cashier.searchError, merchants: [], cards: [] };
      }

      return {
        error: null,
        merchants: payload.merchants ?? [],
        cards: payload.cards ?? [],
      };
    },
    [sessionToken],
  );

  const mergeMerchants = useCallback((merchants: MerchantSummary[]) => {
    if (merchants.length === 0) return;
    setMerchantsById((current) => {
      const next = { ...current };
      for (const merchant of merchants) {
        next[merchant.id] = merchant;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setStatus(fr.cashier.authError, "danger");
      setSessionToken(data.session?.access_token ?? "");
      setIsLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setSessionToken(session?.access_token ?? "");
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        setStatus("");
      }
      if (!session?.access_token) {
        resetDashboardState();
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [resetDashboardState, setStatus, supabase]);

  useEffect(() => {
    if (!sessionToken) return;
    let active = true;

    void Promise.all([
      fetch("/api/auth/staff/me", {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : null)),
      fetchMerchantCards({}),
    ]).then(([me, initialCards]) => {
      if (!active) return;
      if (me && typeof me === "object") {
        const info = me as { role?: StaffRole; mustChangePassword?: boolean };
        if (info.role) setStaffRole(info.role);
        setMustChangePassword(Boolean(info.mustChangePassword));
      }
      if (initialCards.merchants.length > 0) {
        mergeMerchants(initialCards.merchants);
      }
    });

    return () => {
      active = false;
    };
  }, [fetchMerchantCards, mergeMerchants, sessionToken]);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      searchAbortRef.current?.abort();
    };
  }, []);

  const searchCards = useCallback(
    async (term: string, openTopResult = false) => {
      const cleanedTerm = term.trim().slice(0, 80);
      const requestSeq = ++searchSeqRef.current;

      searchAbortRef.current?.abort();

      if (!cleanedTerm || !sessionToken) {
        setResults([]);
        setHasSearched(false);
        setIsSearching(false);
        return;
      }

      const controller = new AbortController();
      searchAbortRef.current = controller;
      setIsSearching(true);

      try {
        const { merchants, cards, error } = await fetchMerchantCards(
          { q: cleanedTerm },
          controller.signal,
        );

        if (requestSeq !== searchSeqRef.current || controller.signal.aborted) return;

        setIsSearching(false);
        setHasSearched(true);

        if (error) {
          setResults([]);
          setStatus(error, "danger");
          return;
        }

        mergeMerchants(merchants);
        setStatus("");
        setResults(cards);
        if (openTopResult && cards.length > 0) {
          setSelectedCard(cards[0]);
          setShowDuplicateWarning(false);
          setConfirmDeleteOpen(false);
          triggerHaptic(30);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        if (requestSeq !== searchSeqRef.current) return;
        setIsSearching(false);
        setStatus(fr.cashier.searchError, "danger");
      }
    },
    [fetchMerchantCards, mergeMerchants, setStatus, sessionToken],
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchText(value);
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

      const normalized = value.trim();
      if (!normalized) {
        searchAbortRef.current?.abort();
        searchSeqRef.current += 1;
        setResults([]);
        setHasSearched(false);
        setIsSearching(false);
        return;
      }

      setHasSearched(false);
      searchTimerRef.current = setTimeout(() => {
        void searchCards(normalized);
      }, searchDebounceMs);
    },
    [searchCards],
  );

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    setStatus("");
    if (results.length > 0 && !isSearching) {
      selectCard(results[0]);
      return;
    }
    await searchCards(searchText, true);
  }

  const selectCard = useCallback(
    (card: LoyaltyCard) => {
      // Display cached card instantly (0 ms)
      setSelectedCard(card);
      setShowDuplicateWarning(false);
      setConfirmDeleteOpen(false);
      setCopiedCardLink(false);
      setStatus("");
    },
    [setStatus],
  );

  const handleScan = useCallback(
    (value: string) => {
      if (scanInFlightRef.current || isActionPending || !sessionToken) return;
      const scanned = value.trim();
      let token = scanned;
      try {
        const scannedUrl = new URL(scanned);
        const pathMatch = scannedUrl.pathname.match(/\/card\/([a-z0-9_-]{8,128})\/?$/i);
        if (pathMatch) token = pathMatch[1];
      } catch {
        token = scanned;
      }
      if (!tokenRegex.test(token)) {
        setStatus(fr.cashier.noResults, "warning");
        return;
      }

      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
      searchAbortRef.current?.abort();
      searchSeqRef.current += 1;

      scanInFlightRef.current = true;
      void (async () => {
        try {
          const { merchants, cards, error } = await fetchMerchantCards({ token });

          if (error || cards.length === 0) {
            setStatus(error ?? fr.cashier.noResults, "warning");
            return;
          }
          mergeMerchants(merchants);
          const card = cards[0];
          selectCard(card);
          setResults([card]);
          setHasSearched(true);
          setScannerOpen(false);
          triggerHaptic(40);
          setStatus(getCardDisplayName(card), "success");
        } finally {
          scanInFlightRef.current = false;
        }
      })();
    },
    [fetchMerchantCards, isActionPending, mergeMerchants, selectCard, sessionToken, setStatus],
  );

  const handleScannerError = useCallback(
    (message: string) => {
      setStatus(message, "danger");
    },
    [setStatus],
  );

  // Keyboard shortcuts: "/" focuses search, HID barcode/QR scanner captures rapid bursts
  useEffect(() => {
    if (!sessionToken || mustChangePassword) return;

    const resetHidBuffer = () => {
      hidBufferRef.current = "";
      hidLastKeyTimeRef.current = 0;
      setHidActive(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (event.key === "/" && !inEditable) {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (inEditable) return;

      const now = Date.now();
      if (event.key === "Enter") {
        const scanned = hidBufferRef.current.trim();
        if (hidResetTimerRef.current) {
          clearTimeout(hidResetTimerRef.current);
          hidResetTimerRef.current = null;
        }
        resetHidBuffer();
        if (scanned.length >= 8) {
          event.preventDefault();
          handleScan(scanned);
        }
        return;
      }

      if (event.key.length !== 1) return;

      if (hidLastKeyTimeRef.current && now - hidLastKeyTimeRef.current > 80) {
        hidBufferRef.current = "";
      }

      hidBufferRef.current += event.key;
      hidLastKeyTimeRef.current = now;
      if (hidBufferRef.current.length >= 3) {
        setHidActive(true);
      }

      if (hidResetTimerRef.current) clearTimeout(hidResetTimerRef.current);
      hidResetTimerRef.current = setTimeout(() => {
        resetHidBuffer();
      }, 150);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (hidResetTimerRef.current) {
        clearTimeout(hidResetTimerRef.current);
        hidResetTimerRef.current = null;
      }
      hidBufferRef.current = "";
      hidLastKeyTimeRef.current = 0;
    };
  }, [handleScan, mustChangePassword, sessionToken]);

  async function handleCopyCardLink(token: string) {
    const base = getPublicBaseUrl();
    const url = base ? `${base}/card/${token}` : `/card/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCardLink(true);
      setStatus(fr.cardActions.linkCopied, "success");
      setTimeout(() => setCopiedCardLink(false), 2000);
    } catch {
      setStatus(fr.errors.generic, "warning");
    }
  }

  async function handleAction(action: CashierAction) {
    if (!selectedCard || !sessionToken || isActionPending) return;

    if (action === "delete" && !confirmDeleteOpen) {
      setConfirmDeleteOpen(true);
      return;
    }

    if (action === "stamp_add" && selectedCard.last_visit_at) {
      const msSinceLastVisit = Date.now() - new Date(selectedCard.last_visit_at).getTime();
      if (msSinceLastVisit < 60_000) {
        setShowDuplicateWarning(true);
        return;
      }
    }

    if (action === "stamp_remove" && selectedCard.stamps_count <= 0) {
      setStatus(fr.cashier.noStampToUndo, "warning");
      return;
    }

    if (action === "reward_redeem" && selectedCard.rewards_available <= 0) {
      setStatus(fr.cashier.rewardNotReady, "warning");
      return;
    }

    const previousCard = selectedCard;
    const idempotencyKey = action === "delete" ? undefined : crypto.randomUUID();
    setShowDuplicateWarning(false);
    setConfirmDeleteOpen(false);
    setStatus("");
    setPendingAction(action);

    if (action !== "delete") {
      const nextStamps =
        action === "stamp_add"
          ? previousCard.stamps_count + 1
          : action === "stamp_remove"
            ? Math.max(previousCard.stamps_count - 1, 0)
            : previousCard.stamps_count;
      const rolledReward =
        action === "stamp_add" && activeMerchant && nextStamps >= activeMerchant.stamp_target;

      const optimisticCard: LoyaltyCard =
        action === "stamp_add"
          ? {
              ...previousCard,
              stamps_count:
                rolledReward && activeMerchant
                  ? nextStamps - activeMerchant.stamp_target
                  : nextStamps,
              rewards_available: rolledReward
                ? previousCard.rewards_available + 1
                : previousCard.rewards_available,
              last_visit_at: new Date().toISOString(),
            }
          : action === "stamp_remove"
            ? {
                ...previousCard,
                stamps_count: nextStamps,
              }
            : {
                ...previousCard,
                rewards_available: Math.max(previousCard.rewards_available - 1, 0),
                rewards_redeemed: previousCard.rewards_redeemed + 1,
                last_visit_at: new Date().toISOString(),
              };

      setSelectedCard(optimisticCard);
      setResults((current) => replaceCardInList(current, optimisticCard));
    }

    try {
      const response = await fetch("/api/wallet/stamp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          cardId: previousCard.id,
          action,
          amount: 1,
          source: "pos_scan",
          ...(idempotencyKey ? { idempotencyKey } : {}),
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        card?: LoyaltyCard;
        error?: string;
      };

      if (result.card) {
        const authoritativeCard = result.card;
        setSelectedCard((current) =>
          current?.id === authoritativeCard.id ? authoritativeCard : current,
        );
        setResults((current) => replaceCardInList(current, authoritativeCard));
      }

      if (!response.ok) {
        if (action !== "delete" && !result.card) {
          setSelectedCard((current) =>
            current?.id === previousCard.id ? previousCard : current,
          );
          setResults((current) => replaceCardInList(current, previousCard));
        }
        if (response.status === 409 && result.error === fr.cashier.duplicateWarning) {
          setShowDuplicateWarning(true);
        }
        setStatus(result.error ?? fr.cashier.actionError, "danger");
        return;
      }

      if (action === "delete") {
        setResults((current) => current.filter((card) => card.id !== previousCard.id));
        setSelectedCard((current) => (current?.id === previousCard.id ? null : current));
        setStatus(fr.cardActions.cardDeleted, "success");
      } else if (!result.card) {
        setSelectedCard((current) => (current?.id === previousCard.id ? previousCard : current));
        setResults((current) => replaceCardInList(current, previousCard));
        setStatus(fr.cashier.actionError, "danger");
      } else {
        triggerHaptic(action === "reward_redeem" ? [40, 60, 40] : 40);
        const toastMessage =
          action === "stamp_add"
            ? fr.cashier.stamp
            : action === "stamp_remove"
              ? fr.cashier.undo
              : fr.cashier.reward;
        setStatus(toastMessage, "success");
      }
    } catch {
      if (action !== "delete") {
        setSelectedCard((current) => (current?.id === previousCard.id ? previousCard : current));
        setResults((current) => replaceCardInList(current, previousCard));
      }
      setStatus(fr.cashier.actionError, "danger");
    } finally {
      setPendingAction(null);
    }
  }

  async function handleSignOut() {
    resetDashboardState();
    const { error } = await supabase.auth.signOut();
    if (error) setStatus(fr.cashier.authError, "danger");
  }

  if (isLoading) {
    return (
      <AppShell area="cashier" role="cashier" subtitle={fr.brand.legalName} title={fr.cashier.title}>
        <div className="space-y-4">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={3} />
        </div>
      </AppShell>
    );
  }

  if (!sessionToken) {
    return (
      <AppShell area="cashier" role="cashier" subtitle={fr.brand.legalName} title={fr.cashier.title}>
        <StaffAuthCard
          nextPath="/pro"
          onSignedIn={(token) => setSessionToken(token)}
          subtitle={fr.cashier.subtitle}
        />
      </AppShell>
    );
  }

  if (mustChangePassword) {
    return (
      <AppShell area="cashier" role="cashier" subtitle={fr.brand.legalName} title={fr.cashier.title}>
        <ForcePasswordChange
          onCompleted={() => setMustChangePassword(false)}
          onSignOut={() => void handleSignOut()}
          sessionToken={sessionToken}
        />
      </AppShell>
    );
  }

  const stampTarget = activeMerchant?.stamp_target ?? 10;
  const currentStamps = selectedCard?.stamps_count ?? 0;
  const progressPercent = Math.min(100, Math.round((currentStamps / Math.max(stampTarget, 1)) * 100));
  const stampsLabel = activeMerchant
    ? fr.common.passcodeStampProgress
        .replace("{current}", String(currentStamps))
        .replace("{target}", String(stampTarget))
    : `${currentStamps} ${fr.cashier.stamps}`;
  const isRewardReady = (selectedCard?.rewards_available ?? 0) > 0;
  const activeVisit = formatLastVisit(selectedCard?.last_visit_at ?? null);
  const merchantPrimary = activeMerchant?.primary_color || undefined;

  return (
    <AppShell
      area="cashier"
      disableSignOut={isActionPending}
      onSignOut={handleSignOut}
      role={staffRole}
      subtitle={fr.cashier.subtitle}
      title={fr.cashier.title}
    >
      <div className="space-y-5 pb-20 md:pb-0">
        {toast ? (
          <InlineToast
            message={toast.message}
            onDismiss={() => setToast(null)}
            tone={toast.tone}
          />
        ) : null}

        {/* Universal Scanner Bar */}
        <section className="card-surface space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-2xl transition"
                style={{
                  background: hidActive ? "var(--success-bg)" : "var(--surface-muted)",
                  color: hidActive ? "var(--success)" : "var(--text)",
                }}
              >
                <ScanBarcode aria-hidden="true" size={20} />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-[var(--text)]">
                    {fr.cashier.scannerTitle}
                  </h2>
                  <StatusPill tone={hidActive ? "success" : "neutral"}>
                    <span
                      className={`mr-1.5 inline-block size-2 rounded-full ${
                        hidActive ? "animate-ping bg-emerald-500" : "bg-neutral-400"
                      }`}
                    />
                    {hidActive ? "Scan HID…" : "USB / BT"}
                  </StatusPill>
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {hidActive ? fr.cashier.hidDetected : fr.cashier.hidReady}
                </p>
              </div>
            </div>
            <button
              className={scannerOpen ? "button-primary" : "button-secondary"}
              disabled={isActionPending}
              onClick={() => setScannerOpen((open) => !open)}
              type="button"
            >
              {scannerOpen ? (
                <>
                  <CameraOff aria-hidden="true" size={16} />
                  {fr.cashier.scannerStop}
                </>
              ) : (
                <>
                  <Camera aria-hidden="true" size={16} />
                  {fr.cashier.scannerStart}
                </>
              )}
            </button>
          </div>
          {scannerOpen ? (
            <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-black/10 p-2">
              <QrScannerLoader onError={handleScannerError} onScan={handleScan} />
            </div>
          ) : null}
        </section>

        {/* Fast Search Section */}
        <section className="card-surface space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--text)]">{fr.cashier.searchTitle}</h2>
            <span className="hidden text-xs text-[var(--text-muted)] sm:inline">
              {fr.cardActions.shortcutHint}
            </span>
          </div>
          <form className="flex flex-col gap-2.5 sm:flex-row" onSubmit={handleSearch}>
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                size={16}
              />
              <input
                ref={searchInputRef}
                className="field-input w-full pl-10"
                onChange={(event) => handleSearchChange(event.target.value)}
                placeholder={fr.cashier.searchPlaceholder}
                type="search"
                value={searchText}
              />
            </div>
            <button className="button-primary shrink-0" disabled={isActionPending} type="submit">
              {isSearching ? fr.cashier.searching : fr.cashier.search}
            </button>
          </form>

          {results.length ? (
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {results.map((card) => {
                const isSelected = selectedCard?.id === card.id;
                const visit = formatLastVisit(card.last_visit_at);
                const merchant = merchantsById[card.merchant_id];
                const target = merchant?.stamp_target ?? 10;
                return (
                  <li key={card.id}>
                    <button
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                        isSelected
                          ? "border-[var(--walty-accent)] bg-[var(--surface-muted)] ring-2 ring-[var(--walty-accent-soft)]"
                          : "border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-muted)]"
                      }`}
                      disabled={isActionPending}
                      onClick={() => selectCard(card)}
                      type="button"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-[var(--text)]">
                            {getCardDisplayName(card)}
                          </span>
                          {card.rewards_available > 0 ? (
                            <StatusPill tone="success">
                              <Gift aria-hidden="true" className="mr-1" size={11} />
                              {card.rewards_available}
                            </StatusPill>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
                          <Clock aria-hidden="true" className="shrink-0" size={12} />
                          {visit ? (
                            <>
                              <span className="font-semibold text-[var(--text)]">
                                {visit.relative}
                              </span>
                              <span className="tabular-nums opacity-80">({visit.exact})</span>
                            </>
                          ) : (
                            <span>{fr.cashier.neverVisited}</span>
                          )}
                        </div>
                      </div>
                      <span className="tabular-nums shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--text)]">
                        {card.stamps_count}/{target}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : hasSearched && searchText.trim() && !isSearching && !toast ? (
            <EmptyState title={fr.cashier.noResults} />
          ) : null}
        </section>

        {/* Active Card Panel */}
        {selectedCard ? (
          <section className="card-surface space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold text-[var(--text)]">
                    {getCardDisplayName(selectedCard)}
                  </h2>
                  {activeMerchant ? (
                    <StatusPill tone="neutral">{activeMerchant.name}</StatusPill>
                  ) : null}
                </div>
                <p className="flex flex-wrap items-center gap-1.5 text-sm text-[var(--text-muted)]">
                  <Clock aria-hidden="true" size={14} />
                  <span>{fr.cashier.lastVisit} :</span>
                  {activeVisit ? (
                    <>
                      <strong className="text-[var(--text)]">{activeVisit.relative}</strong>
                      <span className="tabular-nums text-xs">({activeVisit.exact})</span>
                    </>
                  ) : (
                    <span>{fr.cashier.neverVisited}</span>
                  )}
                </p>
                {selectedCard.rewards_redeemed > 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    {fr.cashier.rewardsClaimed} :{" "}
                    <span className="tabular-nums font-semibold text-[var(--text)]">
                      {selectedCard.rewards_redeemed}
                    </span>
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col items-end gap-2">
                <span className="tabular-nums text-lg font-bold text-[var(--text)]">
                  {stampsLabel}
                </span>
                {isRewardReady ? (
                  <StatusPill tone="success">
                    <CheckCircle2 aria-hidden="true" className="mr-1" size={12} />
                    {fr.common.rewardReadyCount.replace(
                      "{count}",
                      String(selectedCard.rewards_available),
                    )}
                  </StatusPill>
                ) : null}
                <button
                  className="button-secondary min-h-9 px-3 py-1.5 text-xs"
                  onClick={() => void handleCopyCardLink(selectedCard.token)}
                  type="button"
                >
                  {copiedCardLink ? (
                    <Check aria-hidden="true" size={14} />
                  ) : (
                    <Copy aria-hidden="true" size={14} />
                  )}
                  {copiedCardLink ? fr.cardActions.linkCopied : fr.cardActions.copyCardLink}
                </button>
              </div>
            </div>

            {/* Live stamp progress indicator */}
            <div className="space-y-2 rounded-2xl bg-[var(--surface-muted)] p-4">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${progressPercent}%`,
                    backgroundColor: merchantPrimary ?? "var(--walty-accent)",
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: Math.min(stampTarget, 20) }).map((_, index) => {
                  const filled = index < currentStamps;
                  return (
                    <span
                      key={index}
                      aria-hidden="true"
                      className={`size-3 rounded-full transition-transform duration-200 ${
                        filled
                          ? "scale-105"
                          : "border border-[var(--border)] bg-[var(--surface)]"
                      }`}
                      style={
                        filled
                          ? { backgroundColor: merchantPrimary ?? "var(--walty-accent)" }
                          : undefined
                      }
                    />
                  );
                })}
              </div>
            </div>

            {showDuplicateWarning ? (
              <InlineToast
                message={fr.cashier.duplicateWarning}
                onDismiss={() => setShowDuplicateWarning(false)}
                tone="warning"
              />
            ) : null}

            {confirmDeleteOpen ? (
              <ConfirmBar
                busy={pendingAction === "delete"}
                confirmLabel={fr.cashier.delete}
                danger
                message={fr.cashier.deleteConfirm}
                onCancel={() => setConfirmDeleteOpen(false)}
                onConfirm={() => void handleAction("delete")}
              />
            ) : null}

            {/* Primary desktop actions */}
            <div className="hidden flex-wrap gap-3 md:flex">
              <button
                className="button-primary min-h-12 flex-1"
                disabled={isActionPending}
                onClick={() => void handleAction("stamp_add")}
                style={
                  merchantPrimary ? { backgroundColor: merchantPrimary, color: "#ffffff" } : undefined
                }
                type="button"
              >
                <Plus aria-hidden="true" size={18} />
                {fr.cashier.stamp}
              </button>
              <button
                className="button-secondary min-h-12"
                disabled={isActionPending || selectedCard.stamps_count <= 0}
                onClick={() => void handleAction("stamp_remove")}
                type="button"
              >
                <Minus aria-hidden="true" size={16} />
                {fr.cashier.undo}
              </button>
              <button
                className={`min-h-12 ${isRewardReady ? "button-primary" : "button-secondary"}`}
                disabled={isActionPending || !isRewardReady}
                onClick={() => void handleAction("reward_redeem")}
                type="button"
              >
                <Gift aria-hidden="true" size={16} />
                {fr.cashier.reward}
              </button>
              {staffRole === "owner" || staffRole === "admin" ? (
                <button
                  className="button-danger min-h-12"
                  disabled={isActionPending}
                  onClick={() => void handleAction("delete")}
                  type="button"
                >
                  <Trash2 aria-hidden="true" size={16} />
                  {fr.cashier.delete}
                </button>
              ) : null}
            </div>

            {/* Secondary delete control on mobile (owner/admin only) */}
            {staffRole === "owner" || staffRole === "admin" ? (
              <div className="flex justify-end md:hidden">
                <button
                  className="button-danger min-h-10 px-3 text-xs"
                  disabled={isActionPending}
                  onClick={() => void handleAction("delete")}
                  type="button"
                >
                  <Trash2 aria-hidden="true" size={14} />
                  {fr.cashier.delete}
                </button>
              </div>
            ) : null}
          </section>
        ) : (
          <EmptyState title={fr.cashier.selectCard} />
        )}

        {/* Thumb-friendly sticky mobile action bar */}
        {selectedCard ? (
          <div
            className={`no-print fixed inset-x-0 z-20 border-t border-[var(--border)] bg-[var(--surface)]/95 px-4 py-2.5 backdrop-blur-md md:hidden ${
              staffRole === "cashier"
                ? "bottom-[env(safe-area-inset-bottom)]"
                : "bottom-[calc(4rem+env(safe-area-inset-bottom))]"
            }`}
          >
            <div className="mx-auto flex max-w-md items-center gap-2">
              <button
                aria-label={fr.cashier.undo}
                className="button-secondary min-h-12 shrink-0 px-3.5"
                disabled={isActionPending || selectedCard.stamps_count <= 0}
                onClick={() => void handleAction("stamp_remove")}
                type="button"
              >
                <Minus aria-hidden="true" size={18} />
              </button>
              <button
                className="button-primary min-h-12 flex-1 text-base"
                disabled={isActionPending}
                onClick={() => void handleAction("stamp_add")}
                style={
                  merchantPrimary ? { backgroundColor: merchantPrimary, color: "#ffffff" } : undefined
                }
                type="button"
              >
                <Plus aria-hidden="true" size={18} />
                {fr.cashier.stamp}
              </button>
              <button
                className={`min-h-12 shrink-0 px-3.5 ${
                  isRewardReady ? "button-primary" : "button-secondary"
                }`}
                disabled={isActionPending || !isRewardReady}
                onClick={() => void handleAction("reward_redeem")}
                type="button"
              >
                <Gift aria-hidden="true" size={18} />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
