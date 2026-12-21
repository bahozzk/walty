"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { fr } from "@/lib/i18n";
import { QrScannerLoader } from "./QrScannerLoader";

interface LoyaltyCard {
  id: string;
  merchant_id: string;
  first_name: string;
  last_name: string;
  postal_code: string;
  qr_token: string;
  current_stamps: number;
  total_rewards_claimed: number;
  last_stamped_at: string | null;
}

interface MerchantSummary {
  id: string;
  business_name: string;
  stamps_required: number;
  reward_label: string;
}

type CashierAction = "stamp" | "undo" | "reward_claim" | "delete";

const cardColumns =
  "id, merchant_id, first_name, last_name, postal_code, qr_token, current_stamps, total_rewards_claimed, last_stamped_at";
const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const searchDebounceMs = 250;

function escapePostgrestIlikePrefix(value: string): string {
  const escaped = value
    .replaceAll("*", "")
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_")
    .replaceAll('"', '\\"');
  return `"${escaped}%"`;
}

function replaceCardInList(cards: LoyaltyCard[], updated: LoyaltyCard): LoyaltyCard[] {
  return cards.map((card) => (card.id === updated.id ? updated : card));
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

  const searchSeqRef = useRef(0);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanInFlightRef = useRef(false);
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
    void supabase
      .from("merchants")
      .select("id, business_name, stamps_required, reward_label")
      .then(({ data }) => {
        if (!active || !data) return;
        const map: Record<string, MerchantSummary> = {};
        for (const merchant of data as MerchantSummary[]) {
          map[merchant.id] = merchant;
        }
        setMerchantsById(map);
      });

    return () => {
      active = false;
    };
  }, [sessionToken, supabase]);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const searchCards = useCallback(async (term: string) => {
    const normalized = term.trim();
    const cleanedTerm = normalized.replaceAll("*", "").trim();
    const requestSeq = ++searchSeqRef.current;

    if (!cleanedTerm) {
      setResults([]);
      setHasSearched(false);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const pattern = escapePostgrestIlikePrefix(cleanedTerm);
    const { data, error } = /^\d{5}$/.test(cleanedTerm)
      ? await supabase.from("loyalty_cards").select(cardColumns).eq("postal_code", cleanedTerm).limit(20)
      : await supabase
          .from("loyalty_cards")
          .select(cardColumns)
          .or(`first_name.ilike.${pattern},last_name.ilike.${pattern}`)
          .limit(20);

    if (requestSeq !== searchSeqRef.current) return;

    setIsSearching(false);
    setHasSearched(true);

    if (error) {
      setResults([]);
      setStatus(fr.cashier.searchError);
      return;
    }

    setStatus("");
    setResults((data ?? []) as LoyaltyCard[]);
  }, [supabase]);

  const handleSearchChange = useCallback((value: string) => {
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
  }, [searchCards]);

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

  const handleScan = useCallback((value: string) => {
    if (scanInFlightRef.current || isActionPending) return;
    const scanned = value.trim();
    let token = scanned;
    try {
      const scannedUrl = new URL(scanned);
      const pathMatch = scannedUrl.pathname.match(/\/card\/([0-9a-f-]{36})\/?$/i);
      if (pathMatch) token = pathMatch[1];
    } catch {
      token = scanned;
    }
    if (!uuidRegex.test(token)) {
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
        const { data, error } = await supabase
          .from("loyalty_cards")
          .select(cardColumns)
          .eq("qr_token", token)
          .maybeSingle();

        if (error || !data) {
          setStatus(fr.cashier.noResults);
          return;
        }
        const card = data as LoyaltyCard;
        selectCard(card);
        setResults([card]);
        setHasSearched(true);
        setScannerOpen(false);
      } finally {
        scanInFlightRef.current = false;
      }
    })();
  }, [isActionPending, selectCard, supabase]);

  const handleScannerError = useCallback((message: string) => {
    setStatus(message);
  }, []);

  async function handleAction(action: CashierAction) {
    if (!selectedCard || !sessionToken || isActionPending) return;
    if (action === "delete" && !window.confirm(fr.cashier.deleteConfirm)) return;

    if (action === "stamp") {
      if (activeMerchant && selectedCard.current_stamps >= activeMerchant.stamps_required) {
        setStatus(fr.cashier.rewardRequired);
        return;
      }
      if (selectedCard.last_stamped_at) {
        const msSinceLastStamp = Date.now() - new Date(selectedCard.last_stamped_at).getTime();
        if (msSinceLastStamp < 60_000) {
          setShowDuplicateWarning(true);
          return;
        }
      }
    }

    if (action === "undo" && selectedCard.current_stamps <= 0) {
      setStatus(fr.cashier.noStampToUndo);
      return;
    }

    if (action === "reward_claim" && activeMerchant && selectedCard.current_stamps < activeMerchant.stamps_required) {
      setStatus(fr.cashier.rewardNotReady);
      return;
    }

    const previousCard = selectedCard;
    setShowDuplicateWarning(false);
    setStatus("");
    setPendingAction(action);

    if (action !== "delete") {
      const optimisticCard: LoyaltyCard =
        action === "stamp"
          ? {
              ...previousCard,
              current_stamps: previousCard.current_stamps + 1,
              last_stamped_at: new Date().toISOString(),
            }
          : action === "undo"
            ? {
                ...previousCard,
                current_stamps: Math.max(previousCard.current_stamps - 1, 0),
              }
            : {
                ...previousCard,
                current_stamps: 0,
                total_rewards_claimed: previousCard.total_rewards_claimed + 1,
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
        body: JSON.stringify({ cardId: previousCard.id, action }),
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
    ? `${selectedCard?.current_stamps ?? 0} / ${activeMerchant.stamps_required} ${fr.cashier.stamps}`
    : `${selectedCard?.current_stamps ?? 0} ${fr.cashier.stamps}`;
  const isRewardReady = activeMerchant ? (selectedCard?.current_stamps ?? 0) >= activeMerchant.stamps_required : false;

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
          <h2 className="text-lg font-semibold">{fr.cashier.scannerTitle}</h2>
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
                <span className="font-medium">{card.first_name} {card.last_name} · {card.postal_code}</span>
                <button
                  className="button-secondary"
                  disabled={isActionPending}
                  onClick={() => selectCard(card)}
                  type="button"
                >
                  {fr.cashier.stamps}: {card.current_stamps}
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
              <h2 className="text-xl font-semibold">{selectedCard.first_name} {selectedCard.last_name}</h2>
              <p className="mt-1 text-sm text-slate-600">{selectedCard.postal_code}</p>
              <p className="mt-2 text-sm text-slate-600">
                {fr.cashier.lastVisit}:{" "}
                {selectedCard.last_stamped_at
                  ? new Date(selectedCard.last_stamped_at).toLocaleString("fr-FR")
                  : fr.cashier.neverVisited}
              </p>
              {selectedCard.total_rewards_claimed > 0 ? (
                <p className="mt-1 text-sm text-slate-500">
                  {fr.cashier.rewardsClaimed}: {selectedCard.total_rewards_claimed}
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
              disabled={isActionPending || isRewardReady}
              onClick={() => void handleAction("stamp")}
              type="button"
            >
              {fr.cashier.stamp}
            </button>
            <button
              className="button-secondary disabled:opacity-50"
              disabled={isActionPending || selectedCard.current_stamps <= 0}
              onClick={() => void handleAction("undo")}
              type="button"
            >
              {fr.cashier.undo}
            </button>
            <button
              className="button-secondary disabled:opacity-50"
              disabled={isActionPending || (activeMerchant ? !isRewardReady : false)}
              onClick={() => void handleAction("reward_claim")}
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
