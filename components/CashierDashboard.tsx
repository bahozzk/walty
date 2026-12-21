"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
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

export function CashierDashboard() {
  const supabase = useMemo(() => createClient(), []);
  const [sessionToken, setSessionToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isActionPending, setIsActionPending] = useState(false);
  const [status, setStatus] = useState("");
  const [searchText, setSearchText] = useState("");
  const [results, setResults] = useState<LoyaltyCard[]>([]);
  const [selectedCard, setSelectedCard] = useState<LoyaltyCard | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [showDuplicateWarning, setShowDuplicateWarning] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setStatus(fr.cashier.authError);
      setSessionToken(data.session?.access_token ?? "");
      setIsLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setSessionToken(session?.access_token ?? "");
      setStatus("");
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [supabase]);

  const searchCards = useCallback(async (term: string) => {
    const normalized = term.trim();
    if (!normalized) {
      setResults([]);
      return;
    }

    const columns = "id, merchant_id, first_name, last_name, postal_code, qr_token, current_stamps, total_rewards_claimed, last_stamped_at";
    const firstQuery = supabase.from("loyalty_cards").select(columns).limit(20);
    const secondQuery = supabase.from("loyalty_cards").select(columns).limit(20);
    const [firstResult, secondResult] = /^\d{5}$/.test(normalized)
      ? [await firstQuery.eq("postal_code", normalized), null]
      : await Promise.all([
          firstQuery.ilike("first_name", `${normalized}%`),
          secondQuery.ilike("last_name", `${normalized}%`),
        ]);

    if (firstResult.error || secondResult?.error) {
      setStatus(fr.cashier.searchError);
      return;
    }

    const cards = [...(firstResult.data ?? []), ...(secondResult?.data ?? [])] as LoyaltyCard[];
    setResults(Array.from(new Map(cards.map((card) => [card.id, card])).values()));
  }, [supabase]);

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSigningIn(true);
    setStatus("");
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setStatus("E-mail ou mot de passe incorrect.");
    } else if (data.session?.access_token) {
      setSessionToken(data.session.access_token);
      setPassword("");
    }
    setIsSigningIn(false);
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("");
    await searchCards(searchText);
  }

  const handleScan = useCallback((value: string) => {
    const scanned = value.trim();
    let token = scanned;
    try {
      const scannedUrl = new URL(scanned);
      const pathMatch = scannedUrl.pathname.match(/\/card\/([0-9a-f-]{36})$/i);
      if (pathMatch) token = pathMatch[1];
    } catch {
      token = scanned;
    }
    if (!token) return;
    void supabase
      .from("loyalty_cards")
      .select("id, merchant_id, first_name, last_name, postal_code, qr_token, current_stamps, total_rewards_claimed, last_stamped_at")
      .eq("qr_token", token)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) {
          setStatus(fr.cashier.noResults);
          return;
        }
        const card = data as LoyaltyCard;
        setSelectedCard(card);
        setResults([card]);
        setScannerOpen(false);
      });
  }, [supabase]);

  const handleScannerError = useCallback((message: string) => {
    setStatus(message);
  }, []);

  async function handleAction(action: "stamp" | "undo" | "reward_claim" | "delete") {
    if (!selectedCard || !sessionToken || isActionPending) return;
    if (action === "delete" && !window.confirm(fr.cashier.deleteConfirm)) return;
    if (action === "stamp" && selectedCard.last_stamped_at) {
      const secondsSinceLastStamp = Date.now() - new Date(selectedCard.last_stamped_at).getTime();
      if (secondsSinceLastStamp < 60_000) {
        setShowDuplicateWarning(true);
        return;
      }
    }

    setShowDuplicateWarning(false);
    setStatus("");
    setIsActionPending(true);
    try {
      const response = await fetch("/api/wallet/stamp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ cardId: selectedCard.id, action }),
      });
      const result = (await response.json()) as { card?: LoyaltyCard; error?: string };

      if (result.card) {
        setSelectedCard(result.card);
        setResults((current) => current.map((card) => (card.id === result.card?.id ? result.card : card)));
      }

      if (!response.ok) {
        setStatus(result.error ?? fr.cashier.actionError);
        return;
      }

      if (action === "delete") {
        setResults((current) => current.filter((card) => card.id !== selectedCard.id));
        setSelectedCard(null);
        setStatus("");
      }
    } catch {
      setStatus(fr.cashier.actionError);
    } finally {
      setIsActionPending(false);
    }
  }

  async function handleSignOut() {
    const { error } = await supabase.auth.signOut();
    if (error) setStatus(fr.cashier.authError);
    setSelectedCard(null);
    setResults([]);
    setPassword("");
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
            Mot de passe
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
          {isSigningIn ? fr.cashier.signingIn : "Se connecter"}
        </button>
      </form>
    );
  }

  return (
    <div className="relative space-y-6">
      {isActionPending ? (
        <div
          aria-live="assertive"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-white px-7 py-6 shadow-xl">
            <span className="size-9 animate-spin rounded-full border-4 border-slate-200 border-t-blue-700" />
            <p className="text-sm font-medium text-slate-800">Traitement en cours…</p>
          </div>
        </div>
      ) : null}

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
            onChange={(event) => setSearchText(event.target.value)}
            placeholder={fr.cashier.searchPlaceholder}
            value={searchText}
          />
          <button className="button-primary" disabled={isActionPending} type="submit">
            {fr.cashier.search}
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
                  onClick={() => setSelectedCard(card)}
                  type="button"
                >
                  {fr.cashier.stamps}: {card.current_stamps}
                </button>
              </li>
            ))}
          </ul>
        ) : searchText.trim() && !status ? (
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
            </div>
            <p className="text-lg font-semibold text-blue-700">
              {selectedCard.current_stamps} {fr.cashier.stamps}
            </p>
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
              onClick={() => void handleAction("stamp")}
              type="button"
            >
              {fr.cashier.stamp}
            </button>
            <button
              className="button-secondary disabled:opacity-50"
              disabled={isActionPending}
              onClick={() => void handleAction("undo")}
              type="button"
            >
              {fr.cashier.undo}
            </button>
            <button
              className="button-secondary disabled:opacity-50"
              disabled={isActionPending}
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
