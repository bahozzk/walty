"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { fr } from "@/lib/i18n";
import { QrScannerLoader } from "./QrScannerLoader";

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

const tokenRegex = /^[a-z0-9_-]{8,128}$/i;
const searchDebounceMs = 250;

function replaceCardInList(cards: LoyaltyCard[], updated: LoyaltyCard): LoyaltyCard[] {
  return cards.map((card) => (card.id === updated.id ? updated : card));
}

function getCardDisplayName(card: LoyaltyCard): string {
  return card.customer_display_name?.trim() || card.token.slice(0, 12);
}

export function CashierDashboard() {
  const supabase = useMemo(() => createClient(), []);
  const [sessionToken, setSessionToken] = useState("");
  const [merchantsById, setMerchantsById] = useState<Record<string, MerchantSummary>>({});
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [pendingAction, setPendingAction] = useState<CashierAction | null>(null);
  const [status, setStatus] = useState("");
  const [searchText, setSearchText] = useState("");
  const [results, setResults] = useState<LoyaltyCard[]>([]);
  const [selectedCard, setSelectedCard] = useState<LoyaltyCard | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [showDuplicateWarning, setShowDuplicateWarning] = useState(false);
  const [hidActive, setHidActive] = useState(false);

  const searchSeqRef = useRef(0);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanInFlightRef = useRef(false);
  const hidBufferRef = useRef("");
  const hidLastKeyTimeRef = useRef(0);
  const hidResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isActionPending = pendingAction !== null;
  const activeMerchant = selectedCard ? merchantsById[selectedCard.merchant_id] : undefined;

  const resetDashboardState = useCallback(() => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    searchSeqRef.current += 1;
    setSelectedCard(null);
    setResults([]);
    setMerchantsById({});
    setHasSearched(false);
    setIsSearching(false);
    setSearchText("");
    setShowDuplicateWarning(false);
    setScannerOpen(false);
  }, []);

  const fetchMerchantCards = useCallback(
    async (params: { q?: string; token?: string }) => {
      const searchParams = new URLSearchParams();
      if (params.q) searchParams.set("q", params.q);
      if (params.token) searchParams.set("token", params.token);

      const queryString = searchParams.toString();
      const response = await fetch(`/api/merchant/cards${queryString ? `?${queryString}` : ""}`, {
        headers: {
          Authorization: `Bearer ${sessionToken}`,
        },
        cache: "no-store",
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
      if (error) setStatus(fr.cashier.authError);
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
  }, [resetDashboardState, supabase]);

  useEffect(() => {
    if (!sessionToken) return;

    let active = true;
    void fetchMerchantCards({}).then(({ merchants }) => {
      if (!active || merchants.length === 0) return;
      mergeMerchants(merchants);
    });

    return () => {
      active = false;
    };
  }, [fetchMerchantCards, mergeMerchants, sessionToken]);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const searchCards = useCallback(
    async (term: string) => {
      const cleanedTerm = term.trim().slice(0, 80);
      const requestSeq = ++searchSeqRef.current;

      if (!cleanedTerm || !sessionToken) {
        setResults([]);
        setHasSearched(false);
        setIsSearching(false);
        return;
      }

      setIsSearching(true);
      const { merchants, cards, error } = await fetchMerchantCards({ q: cleanedTerm });

      if (requestSeq !== searchSeqRef.current) return;

      setIsSearching(false);
      setHasSearched(true);

      if (error) {
        setResults([]);
        setStatus(error);
        return;
      }

      mergeMerchants(merchants);
      setStatus("");
      setResults(cards);
    },
    [fetchMerchantCards, mergeMerchants, sessionToken],
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchText(value);
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

      const normalized = value.trim();
      if (!normalized) {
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

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSigningIn(true);
    setStatus("");
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setStatus(fr.cashier.invalidCredentials);
    } else if (data.session?.access_token) {
      setSessionToken(data.session.access_token);
      setPassword("");
    }
    setIsSigningIn(false);
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    setStatus("");
    await searchCards(searchText);
  }

  const selectCard = useCallback((card: LoyaltyCard) => {
    setSelectedCard(card);
    setShowDuplicateWarning(false);
    setStatus("");
  }, []);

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
        setStatus(fr.cashier.noResults);
        return;
      }

      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
      searchSeqRef.current += 1;

      scanInFlightRef.current = true;
      void (async () => {
        try {
          const { merchants, cards, error } = await fetchMerchantCards({ token });

          if (error || cards.length === 0) {
            setStatus(error ?? fr.cashier.noResults);
            return;
          }
          mergeMerchants(merchants);
          const card = cards[0];
          selectCard(card);
          setResults([card]);
          setHasSearched(true);
          setScannerOpen(false);
        } finally {
          scanInFlightRef.current = false;
        }
      })();
    },
    [fetchMerchantCards, isActionPending, mergeMerchants, selectCard, sessionToken],
  );

  const handleScannerError = useCallback((message: string) => {
    setStatus(message);
  }, []);

  useEffect(() => {
    if (!sessionToken) return;

    const resetHidBuffer = () => {
      hidBufferRef.current = "";
      hidLastKeyTimeRef.current = 0;
      setHidActive(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target.isContentEditable
        ) {
          return;
        }
      }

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
  }, [handleScan, sessionToken]);

  async function handleAction(action: CashierAction) {
    if (!selectedCard || !sessionToken || isActionPending) return;
    if (action === "delete" && !window.confirm(fr.cashier.deleteConfirm)) return;

    if (action === "stamp_add" && selectedCard.last_visit_at) {
      const msSinceLastVisit = Date.now() - new Date(selectedCard.last_visit_at).getTime();
      if (msSinceLastVisit < 60_000) {
        setShowDuplicateWarning(true);
        return;
      }
    }

    if (action === "stamp_remove" && selectedCard.stamps_count <= 0) {
      setStatus(fr.cashier.noStampToUndo);
      return;
    }

    if (action === "reward_redeem" && selectedCard.rewards_available <= 0) {
      setStatus(fr.cashier.rewardNotReady);
      return;
    }

    const previousCard = selectedCard;
    const idempotencyKey = action === "delete" ? undefined : crypto.randomUUID();
    setShowDuplicateWarning(false);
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
              stamps_count: rolledReward && activeMerchant ? nextStamps - activeMerchant.stamp_target : nextStamps,
              rewards_available: rolledReward ? previousCard.rewards_available + 1 : previousCard.rewards_available,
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
      const result = (await response.json().catch(() => ({}))) as { card?: LoyaltyCard; error?: string };

      if (result.card) {
        const authoritativeCard = result.card;
        setSelectedCard((current) => (current?.id === authoritativeCard.id ? authoritativeCard : current));
        setResults((current) => replaceCardInList(current, authoritativeCard));
      }

      if (!response.ok) {
        if (action !== "delete" && !result.card) {
          setSelectedCard((current) => (current?.id === previousCard.id ? previousCard : current));
          setResults((current) => replaceCardInList(current, previousCard));
        }
        if (response.status === 409 && result.error === fr.cashier.duplicateWarning) {
          setShowDuplicateWarning(true);
        }
        setStatus(result.error ?? fr.cashier.actionError);
        return;
      }

      if (action === "delete") {
        setResults((current) => current.filter((card) => card.id !== previousCard.id));
        setSelectedCard((current) => (current?.id === previousCard.id ? null : current));
        setStatus("");
      } else if (!result.card) {
        setSelectedCard((current) => (current?.id === previousCard.id ? previousCard : current));
        setResults((current) => replaceCardInList(current, previousCard));
        setStatus(fr.cashier.actionError);
      }
    } catch {
      if (action !== "delete") {
        setSelectedCard((current) => (current?.id === previousCard.id ? previousCard : current));
        setResults((current) => replaceCardInList(current, previousCard));
      }
      setStatus(fr.cashier.actionError);
    } finally {
      setPendingAction(null);
    }
  }

  async function handleSignOut() {
    resetDashboardState();
    setPassword("");
    const { error } = await supabase.auth.signOut();
    if (error) setStatus(fr.cashier.authError);
  }

  if (isLoading) {
    return <p className="text-sm text-slate-600">{fr.cashier.cardLoading}</p>;
  }

  if (!sessionToken) {
    return (
      <form className="card-surface mx-auto max-w-md space-y-5" onSubmit={handleSignIn}>
        <div>
          <h2 className="text-xl font-semibold">{fr.cashier.signInTitle}</h2>
          <label className="field-label mt-5">
            {fr.cashier.email}
            <input
              autoComplete="email"
              className="field-input"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label className="field-label mt-4">
            {fr.cashier.password}
            <input
              autoComplete="current-password"
              className="field-input"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
        </div>
        {status ? <p role="status" className="text-sm text-red-600">{status}</p> : null}
        <button className="button-primary w-full" disabled={isSigningIn} type="submit">
          {isSigningIn ? fr.cashier.signingIn : fr.cashier.signInPassword}
        </button>
      </form>
    );
  }

  const stampsLabel = activeMerchant
    ? `${selectedCard?.stamps_count ?? 0} / ${activeMerchant.stamp_target} ${fr.cashier.stamps}`
    : `${selectedCard?.stamps_count ?? 0} ${fr.cashier.stamps}`;
  const isRewardReady = (selectedCard?.rewards_available ?? 0) > 0;

  return (
    <div className="relative space-y-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-slate-600">{fr.cashier.subtitle}</p>
        <button className="button-secondary" disabled={isActionPending} onClick={handleSignOut} type="button">
          {fr.cashier.signOut}
        </button>
      </div>

      <section className="card-surface space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{fr.cashier.scannerTitle}</h2>
            <p className="mt-1 text-xs text-slate-500">
              {hidActive ? fr.cashier.hidDetected : fr.cashier.hidReady}
            </p>
          </div>
          <button
            className="button-secondary"
            disabled={isActionPending}
            onClick={() => setScannerOpen((open) => !open)}
            type="button"
          >
            {scannerOpen ? fr.cashier.scannerStop : fr.cashier.scannerStart}
          </button>
        </div>
        {scannerOpen ? (
          <QrScannerLoader onError={handleScannerError} onScan={handleScan} />
        ) : null}
      </section>

      <section className="card-surface space-y-4">
        <h2 className="text-lg font-semibold">{fr.cashier.searchTitle}</h2>
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={handleSearch}>
          <input
            className="field-input flex-1"
            onChange={(event) => handleSearchChange(event.target.value)}
            placeholder={fr.cashier.searchPlaceholder}
            value={searchText}
          />
          <button className="button-primary" disabled={isActionPending} type="submit">
            {isSearching ? fr.cashier.searching : fr.cashier.search}
          </button>
        </form>
        {results.length ? (
          <ul className="divide-y divide-slate-100">
            {results.map((card) => (
              <li key={card.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <span className="block truncate font-medium">{getCardDisplayName(card)}</span>
                  <span className="block text-xs text-slate-500">
                    {fr.cashier.lastVisit} :{" "}
                    {card.last_visit_at
                      ? new Date(card.last_visit_at).toLocaleString("fr-FR")
                      : fr.cashier.neverVisited}
                  </span>
                </div>
                <button
                  className="button-secondary shrink-0"
                  disabled={isActionPending}
                  onClick={() => selectCard(card)}
                  type="button"
                >
                  {fr.cashier.stamps}: {card.stamps_count}
                </button>
              </li>
            ))}
          </ul>
        ) : hasSearched && searchText.trim() && !isSearching && !status ? (
          <p className="text-sm text-slate-500">{fr.cashier.noResults}</p>
        ) : null}
      </section>

      {selectedCard ? (
        <section className="card-surface space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold">{getCardDisplayName(selectedCard)}</h2>
              <p className="mt-2 text-sm text-slate-600">
                {fr.cashier.lastVisit}:{" "}
                {selectedCard.last_visit_at
                  ? new Date(selectedCard.last_visit_at).toLocaleString("fr-FR")
                  : fr.cashier.neverVisited}
              </p>
              {selectedCard.rewards_redeemed > 0 ? (
                <p className="mt-1 text-sm text-slate-500">
                  {fr.cashier.rewardsClaimed}: {selectedCard.rewards_redeemed}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col items-end gap-2">
              <p className="text-lg font-semibold text-blue-700">{stampsLabel}</p>
              {isActionPending ? (
                <span
                  aria-live="polite"
                  className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                >
                  <span className="size-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-blue-700" />
                  {pendingAction === "delete" ? fr.cashier.deleting : fr.cashier.processing}
                </span>
              ) : null}
            </div>
          </div>
          {showDuplicateWarning ? (
            <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              {fr.cashier.duplicateWarning}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <button
              className="button-primary disabled:opacity-50"
              disabled={isActionPending}
              onClick={() => void handleAction("stamp_add")}
              type="button"
            >
              {fr.cashier.stamp}
            </button>
            <button
              className="button-secondary disabled:opacity-50"
              disabled={isActionPending || selectedCard.stamps_count <= 0}
              onClick={() => void handleAction("stamp_remove")}
              type="button"
            >
              {fr.cashier.undo}
            </button>
            <button
              className="button-secondary disabled:opacity-50"
              disabled={isActionPending || !isRewardReady}
              onClick={() => void handleAction("reward_redeem")}
              type="button"
            >
              {fr.cashier.reward}
            </button>
            <button
              className="button-danger disabled:opacity-50"
              disabled={isActionPending}
              onClick={() => void handleAction("delete")}
              type="button"
            >
              {fr.cashier.delete}
            </button>
          </div>
        </section>
      ) : (
        <p className="text-sm text-slate-600">{fr.cashier.selectCard}</p>
      )}
      {status ? <p role="status" className="text-sm text-slate-700">{status}</p> : null}
    </div>
  );
}
