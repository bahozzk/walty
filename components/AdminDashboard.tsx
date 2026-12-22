"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { fr } from "@/lib/i18n";

type AdminTab = "merchants" | "customers" | "payments";

interface AdminMerchant {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  status: string;
  stamp_target: number;
  reward_title: string;
  cards_count: number;
  members_count: number;
  created_at: string;
}

interface AdminCustomer {
  id: string;
  display_name: string | null;
  email: string | null;
  phone: string | null;
  locale: string;
  last_seen_at: string | null;
  created_at: string;
  cards_count: number;
}

interface CustomerCardDetail {
  id: string;
  merchant_id: string;
  merchant_name: string | null;
  stamps_count: number;
  total_stamps_lifetime: number;
  rewards_available: number;
  rewards_redeemed: number;
  last_visit_at: string | null;
  status: string;
}

interface CustomerDetail {
  customer: Omit<AdminCustomer, "cards_count">;
  passkeys_count: number;
  cards: CustomerCardDetail[];
}

interface AdminPayment {
  id: string;
  merchant_id: string;
  merchant_name: string | null;
  amount_cents: number;
  currency: string;
  status: string;
  period_start: string | null;
  period_end: string | null;
  paid_at: string | null;
  reference: string | null;
  note: string | null;
  created_at: string;
}

function formatPaymentStatus(status: string): string {
  switch (status) {
    case "pending":
      return fr.admin.paymentStatusPending;
    case "paid":
      return fr.admin.paymentStatusPaid;
    case "overdue":
      return fr.admin.paymentStatusOverdue;
    case "refunded":
      return fr.admin.paymentStatusRefunded;
    case "cancelled":
      return fr.admin.paymentStatusCancelled;
    default:
      return status;
  }
}

function formatMerchantStatus(status: string): string {
  switch (status) {
    case "draft":
      return fr.admin.statusDraft;
    case "active":
      return fr.admin.statusActive;
    case "paused":
      return fr.admin.statusPaused;
    case "archived":
      return fr.admin.statusArchived;
    default:
      return status;
  }
}

function formatAmount(cents: number, currency: string): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency,
  }).format(cents / 100);
}

export function AdminDashboard() {
  const supabase = useMemo(() => createClient(), []);
  const [sessionToken, setSessionToken] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [isForbidden, setIsForbidden] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("merchants");

  const [merchants, setMerchants] = useState<AdminMerchant[]>([]);
  const [newMerchantSlug, setNewMerchantSlug] = useState("");
  const [newMerchantName, setNewMerchantName] = useState("");
  const [isCreatingMerchant, setIsCreatingMerchant] = useState(false);

  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerDetail | null>(null);
  const [editCustomerName, setEditCustomerName] = useState("");
  const [editCustomerEmail, setEditCustomerEmail] = useState("");
  const [editCustomerPhone, setEditCustomerPhone] = useState("");
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);

  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [paymentMerchantId, setPaymentMerchantId] = useState("");
  const [paymentAmountEur, setPaymentAmountEur] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<"pending" | "paid" | "overdue">("paid");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [paymentPeriodStart, setPaymentPeriodStart] = useState("");
  const [paymentPeriodEnd, setPaymentPeriodEnd] = useState("");
  const [isCreatingPayment, setIsCreatingPayment] = useState(false);

  const resetState = useCallback(() => {
    setMerchants([]);
    setCustomers([]);
    setSelectedCustomer(null);
    setPayments([]);
    setIsForbidden(false);
    setCustomerSearch("");
  }, []);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setStatusMessage(fr.cashier.authError);
      setSessionToken(data.session?.access_token ?? "");
      setIsLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setSessionToken(session?.access_token ?? "");
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        setStatusMessage("");
      }
      if (!session?.access_token) {
        resetState();
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [resetState, supabase]);

  const loadMerchants = useCallback(async () => {
    if (!sessionToken) return;
    setIsForbidden(false);
    const response = await fetch("/api/admin/merchants", {
      headers: { Authorization: `Bearer ${sessionToken}` },
      cache: "no-store",
    });

    if (response.status === 403) {
      setIsForbidden(true);
      return;
    }

    const payload = (await response.json().catch(() => ({}))) as {
      merchants?: AdminMerchant[];
      error?: string;
    };

    if (!response.ok) {
      setStatusMessage(payload.error ?? fr.admin.merchantLoadError);
      return;
    }

    const list = payload.merchants ?? [];
    setMerchants(list);
    setPaymentMerchantId((current) => current || list[0]?.id || "");
  }, [sessionToken]);

  const loadCustomers = useCallback(
    async (query = "") => {
      if (!sessionToken) return;
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      const qs = params.toString();
      const response = await fetch(`/api/admin/customers${qs ? `?${qs}` : ""}`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: "no-store",
      });

      if (response.status === 403) {
        setIsForbidden(true);
        return;
      }

      const payload = (await response.json().catch(() => ({}))) as {
        customers?: AdminCustomer[];
        error?: string;
      };

      if (!response.ok) {
        setStatusMessage(payload.error ?? fr.admin.customersLoadError);
        return;
      }

      setCustomers(payload.customers ?? []);
    },
    [sessionToken],
  );

  const loadPayments = useCallback(async () => {
    if (!sessionToken) return;
    const response = await fetch("/api/admin/payments", {
      headers: { Authorization: `Bearer ${sessionToken}` },
      cache: "no-store",
    });

    if (response.status === 403) {
      setIsForbidden(true);
      return;
    }

    const payload = (await response.json().catch(() => ({}))) as {
      payments?: AdminPayment[];
      error?: string;
    };

    if (!response.ok) {
      setStatusMessage(payload.error ?? fr.admin.paymentLoadError);
      return;
    }

    setPayments(payload.payments ?? []);
  }, [sessionToken]);

  useEffect(() => {
    if (!sessionToken) return;
    void loadMerchants();
  }, [loadMerchants, sessionToken]);

  useEffect(() => {
    if (!sessionToken || isForbidden) return;
    if (activeTab === "customers") {
      void loadCustomers(customerSearch);
    } else if (activeTab === "payments") {
      void loadPayments();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, isForbidden, sessionToken]);

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSigningIn(true);
    setStatusMessage("");
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setStatusMessage(fr.cashier.invalidCredentials);
    } else if (data.session?.access_token) {
      setSessionToken(data.session.access_token);
      setPassword("");
    }
    setIsSigningIn(false);
  }

  async function handleSignOut() {
    resetState();
    setPassword("");
    const { error } = await supabase.auth.signOut();
    if (error) setStatusMessage(fr.cashier.authError);
  }

  async function handleCreateMerchant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionToken) return;
    setIsCreatingMerchant(true);
    setStatusMessage("");

    const response = await fetch("/api/admin/merchants", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        slug: newMerchantSlug.trim().toLowerCase(),
        name: newMerchantName.trim(),
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    setIsCreatingMerchant(false);

    if (!response.ok) {
      setStatusMessage(payload.error ?? fr.admin.merchantSaveError);
      return;
    }

    setNewMerchantSlug("");
    setNewMerchantName("");
    setStatusMessage(fr.admin.merchantCreated);
    await loadMerchants();
  }

  async function handleUpdateMerchantStatus(merchantId: string, nextStatus: string) {
    if (!sessionToken) return;
    setStatusMessage("");

    const response = await fetch("/api/admin/merchants", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ id: merchantId, status: nextStatus }),
    });

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setStatusMessage(payload.error ?? fr.admin.merchantSaveError);
      return;
    }

    setStatusMessage(fr.admin.merchantUpdated);
    await loadMerchants();
  }

  async function handleOpenCustomer(customerId: string) {
    if (!sessionToken) return;
    setStatusMessage("");
    const response = await fetch(`/api/admin/customers/${encodeURIComponent(customerId)}`, {
      headers: { Authorization: `Bearer ${sessionToken}` },
      cache: "no-store",
    });

    const payload = (await response.json().catch(() => ({}))) as CustomerDetail & {
      error?: string;
    };

    if (!response.ok || !payload.customer) {
      setStatusMessage(payload.error ?? fr.admin.customersLoadError);
      return;
    }

    setSelectedCustomer({
      customer: payload.customer,
      passkeys_count: payload.passkeys_count,
      cards: payload.cards,
    });
    setEditCustomerName(payload.customer.display_name ?? "");
    setEditCustomerEmail(payload.customer.email ?? "");
    setEditCustomerPhone(payload.customer.phone ?? "");
  }

  async function handleSaveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionToken || !selectedCustomer) return;
    setIsSavingCustomer(true);
    setStatusMessage("");

    const response = await fetch(
      `/api/admin/customers/${encodeURIComponent(selectedCustomer.customer.id)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          display_name: editCustomerName.trim(),
          email: editCustomerEmail.trim(),
          phone: editCustomerPhone.trim(),
        }),
      },
    );

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    setIsSavingCustomer(false);

    if (!response.ok) {
      setStatusMessage(payload.error ?? fr.admin.customerSaveError);
      return;
    }

    setStatusMessage(fr.admin.customerSaved);
    await Promise.all([loadCustomers(customerSearch), handleOpenCustomer(selectedCustomer.customer.id)]);
  }

  async function handleDeleteCustomer(customerId: string) {
    if (!sessionToken) return;
    if (!window.confirm(fr.admin.customerDeleteConfirm)) return;
    setStatusMessage("");

    const response = await fetch(`/api/admin/customers/${encodeURIComponent(customerId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${sessionToken}` },
    });

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setStatusMessage(payload.error ?? fr.admin.customerSaveError);
      return;
    }

    setSelectedCustomer(null);
    setStatusMessage(fr.admin.customerDeleted);
    await loadCustomers(customerSearch);
  }

  async function handleCreatePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionToken || !paymentMerchantId) return;

    const parsedAmount = Number.parseFloat(paymentAmountEur.replace(",", "."));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setStatusMessage(fr.admin.invalidPayload);
      return;
    }

    setIsCreatingPayment(true);
    setStatusMessage("");

    const response = await fetch("/api/admin/payments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        merchant_id: paymentMerchantId,
        amount_cents: Math.round(parsedAmount * 100),
        currency: "EUR",
        status: paymentStatus,
        reference: paymentReference.trim() || null,
        note: paymentNote.trim() || null,
        period_start: paymentPeriodStart || null,
        period_end: paymentPeriodEnd || null,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    setIsCreatingPayment(false);

    if (!response.ok) {
      setStatusMessage(payload.error ?? fr.admin.paymentSaveError);
      return;
    }

    setPaymentAmountEur("");
    setPaymentReference("");
    setPaymentNote("");
    setPaymentPeriodStart("");
    setPaymentPeriodEnd("");
    setStatusMessage(fr.admin.paymentCreated);
    await loadPayments();
  }

  async function handleMarkPaymentPaid(paymentId: string) {
    if (!sessionToken) return;
    setStatusMessage("");

    const response = await fetch("/api/admin/payments", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ id: paymentId, status: "paid" }),
    });

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setStatusMessage(payload.error ?? fr.admin.paymentSaveError);
      return;
    }

    setStatusMessage(fr.admin.paymentUpdated);
    await loadPayments();
  }

  if (isLoading) {
    return <p className="text-sm text-slate-600">{fr.admin.loading}</p>;
  }

  if (!sessionToken) {
    return (
      <form className="card-surface mx-auto max-w-md space-y-5" onSubmit={handleSignIn}>
        <h2 className="text-xl font-semibold">{fr.cashier.signInTitle}</h2>
        <label className="field-label">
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
        <label className="field-label">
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
        {statusMessage ? (
          <p role="status" className="text-sm text-red-600">
            {statusMessage}
          </p>
        ) : null}
        <button className="button-primary w-full" disabled={isSigningIn} type="submit">
          {isSigningIn ? fr.cashier.signingIn : fr.cashier.signInPassword}
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">{fr.admin.subtitle}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Link className="button-secondary" href="/owner">
            {fr.admin.navOwner}
          </Link>
          <Link className="button-secondary" href="/pro">
            {fr.admin.navCashier}
          </Link>
          <button className="button-secondary" onClick={() => void handleSignOut()} type="button">
            {fr.cashier.signOut}
          </button>
        </div>
      </div>

      {isForbidden ? (
        <p role="alert" className="card-surface text-sm text-red-700">
          {fr.admin.forbidden}
        </p>
      ) : (
        <>
          <nav className="card-surface flex flex-wrap gap-2">
            {(["merchants", "customers", "payments"] as const).map((tab) => {
              const label =
                tab === "merchants"
                  ? fr.admin.tabMerchants
                  : tab === "customers"
                    ? fr.admin.tabCustomers
                    : fr.admin.tabPayments;
              return (
                <button
                  key={tab}
                  className={activeTab === tab ? "button-primary" : "button-secondary"}
                  onClick={() => {
                    setStatusMessage("");
                    setActiveTab(tab);
                  }}
                  type="button"
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {statusMessage ? (
            <p role="status" className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-800">
              {statusMessage}
            </p>
          ) : null}

          {activeTab === "merchants" ? (
            <div className="space-y-6">
              <form className="card-surface space-y-4" onSubmit={handleCreateMerchant}>
                <h2 className="text-lg font-semibold">{fr.admin.merchantCreateTitle}</h2>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <input
                    className="field-input flex-1"
                    onChange={(e) => setNewMerchantName(e.target.value)}
                    placeholder={fr.admin.merchantName}
                    required
                    value={newMerchantName}
                  />
                  <input
                    className="field-input flex-1"
                    onChange={(e) => setNewMerchantSlug(e.target.value)}
                    pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
                    placeholder={fr.admin.merchantSlug}
                    required
                    value={newMerchantSlug}
                  />
                  <button className="button-primary" disabled={isCreatingMerchant} type="submit">
                    {isCreatingMerchant ? fr.admin.merchantCreating : fr.admin.merchantCreate}
                  </button>
                </div>
              </form>

              <section className="card-surface space-y-4">
                <h2 className="text-lg font-semibold">{fr.admin.merchantsTitle}</h2>
                {merchants.length === 0 ? (
                  <p className="text-sm text-slate-500">{fr.admin.merchantEmpty}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 text-xs text-slate-500">
                        <tr>
                          <th className="py-2 pr-4">{fr.admin.merchantName}</th>
                          <th className="py-2 pr-4">{fr.admin.merchantSlug}</th>
                          <th className="py-2 pr-4">{fr.admin.merchantCardsCount}</th>
                          <th className="py-2 pr-4">{fr.admin.merchantMembersCount}</th>
                          <th className="py-2">{fr.admin.merchantStatus}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {merchants.map((merchant) => (
                          <tr key={merchant.id}>
                            <td className="py-3 pr-4 font-medium">{merchant.name}</td>
                            <td className="py-3 pr-4 text-slate-600">{merchant.slug}</td>
                            <td className="py-3 pr-4">{merchant.cards_count}</td>
                            <td className="py-3 pr-4">{merchant.members_count}</td>
                            <td className="py-3">
                              <select
                                aria-label={fr.admin.merchantStatus}
                                className="field-input min-h-9 py-1 text-sm"
                                onChange={(e) =>
                                  void handleUpdateMerchantStatus(merchant.id, e.target.value)
                                }
                                value={merchant.status}
                              >
                                {(["draft", "active", "paused", "archived"] as const).map((s) => (
                                  <option key={s} value={s}>
                                    {formatMerchantStatus(s)}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          ) : null}

          {activeTab === "customers" ? (
            <div className="space-y-6">
              <section className="card-surface space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold">{fr.admin.customersTitle}</h2>
                  <form
                    className="flex flex-wrap gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void loadCustomers(customerSearch);
                    }}
                  >
                    <input
                      className="field-input min-h-10 py-1.5"
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder={fr.admin.customersSearchPlaceholder}
                      value={customerSearch}
                    />
                    <button className="button-primary min-h-10 py-1.5" type="submit">
                      {fr.cashier.search}
                    </button>
                  </form>
                </div>
                {customers.length === 0 ? (
                  <p className="text-sm text-slate-500">{fr.admin.customersEmpty}</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {customers.map((customer) => (
                      <li
                        key={customer.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {customer.display_name || customer.email || customer.id.slice(0, 8)}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {customer.email ?? "—"} · {customer.cards_count}{" "}
                            {fr.admin.merchantCardsCount.toLocaleLowerCase("fr-FR")}
                          </p>
                        </div>
                        <button
                          className="button-secondary min-h-9 py-1 text-xs"
                          onClick={() => void handleOpenCustomer(customer.id)}
                          type="button"
                        >
                          {fr.admin.customerDetailTitle}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {selectedCustomer ? (
                <section className="card-surface space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold">{fr.admin.customerDetailTitle}</h2>
                    <button
                      className="button-secondary min-h-9 py-1 text-xs"
                      onClick={() => setSelectedCustomer(null)}
                      type="button"
                    >
                      {fr.admin.customerDetailClose}
                    </button>
                  </div>

                  <p className="text-sm text-slate-600">
                    {fr.admin.customerPasskeysCount} : {selectedCustomer.passkeys_count}
                  </p>

                  <form className="grid gap-4 sm:grid-cols-3" onSubmit={handleSaveCustomer}>
                    <label className="field-label">
                      {fr.admin.fieldDisplayName}
                      <input
                        className="field-input"
                        onChange={(e) => setEditCustomerName(e.target.value)}
                        value={editCustomerName}
                      />
                    </label>
                    <label className="field-label">
                      {fr.admin.fieldEmail}
                      <input
                        className="field-input"
                        onChange={(e) => setEditCustomerEmail(e.target.value)}
                        type="email"
                        value={editCustomerEmail}
                      />
                    </label>
                    <label className="field-label">
                      {fr.admin.fieldPhone}
                      <input
                        className="field-input"
                        onChange={(e) => setEditCustomerPhone(e.target.value)}
                        value={editCustomerPhone}
                      />
                    </label>
                    <div className="flex flex-wrap gap-2 sm:col-span-3">
                      <button className="button-primary" disabled={isSavingCustomer} type="submit">
                        {fr.admin.customerSave}
                      </button>
                      <button
                        className="button-danger"
                        onClick={() => void handleDeleteCustomer(selectedCustomer.customer.id)}
                        type="button"
                      >
                        {fr.admin.customerDelete}
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-700">
                      {fr.admin.customerCardsTitle}
                    </h3>
                    {selectedCustomer.cards.length === 0 ? (
                      <p className="text-sm text-slate-500">{fr.admin.customerNoCards}</p>
                    ) : (
                      <ul className="divide-y divide-slate-100 text-sm">
                        {selectedCustomer.cards.map((card) => (
                          <li key={card.id} className="flex flex-wrap justify-between gap-2 py-2">
                            <span className="font-medium">
                              {card.merchant_name ?? card.merchant_id.slice(0, 8)}
                            </span>
                            <span className="text-slate-600">
                              {card.stamps_count} {fr.cashier.stamps} ·{" "}
                              {card.last_visit_at
                                ? new Date(card.last_visit_at).toLocaleString("fr-FR")
                                : fr.owner.neverVisited}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {activeTab === "payments" ? (
            <div className="space-y-6">
              <form className="card-surface space-y-4" onSubmit={handleCreatePayment}>
                <h2 className="text-lg font-semibold">{fr.admin.paymentCreateTitle}</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="field-label">
                    {fr.admin.paymentMerchant}
                    <select
                      className="field-input"
                      onChange={(e) => setPaymentMerchantId(e.target.value)}
                      required
                      value={paymentMerchantId}
                    >
                      {merchants.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field-label">
                    {fr.admin.paymentAmount}
                    <input
                      className="field-input"
                      min="0.01"
                      onChange={(e) => setPaymentAmountEur(e.target.value)}
                      required
                      step="0.01"
                      type="number"
                      value={paymentAmountEur}
                    />
                  </label>
                  <label className="field-label">
                    {fr.admin.paymentStatus}
                    <select
                      className="field-input"
                      onChange={(e) =>
                        setPaymentStatus(e.target.value as "pending" | "paid" | "overdue")
                      }
                      value={paymentStatus}
                    >
                      <option value="paid">{fr.admin.paymentStatusPaid}</option>
                      <option value="pending">{fr.admin.paymentStatusPending}</option>
                      <option value="overdue">{fr.admin.paymentStatusOverdue}</option>
                    </select>
                  </label>
                  <label className="field-label">
                    {fr.admin.paymentPeriodStart}
                    <input
                      className="field-input"
                      onChange={(e) => setPaymentPeriodStart(e.target.value)}
                      type="date"
                      value={paymentPeriodStart}
                    />
                  </label>
                  <label className="field-label">
                    {fr.admin.paymentPeriodEnd}
                    <input
                      className="field-input"
                      onChange={(e) => setPaymentPeriodEnd(e.target.value)}
                      type="date"
                      value={paymentPeriodEnd}
                    />
                  </label>
                  <label className="field-label">
                    {fr.admin.paymentReference}
                    <input
                      className="field-input"
                      onChange={(e) => setPaymentReference(e.target.value)}
                      value={paymentReference}
                    />
                  </label>
                  <label className="field-label sm:col-span-2 lg:col-span-3">
                    {fr.admin.paymentNote}
                    <input
                      className="field-input"
                      onChange={(e) => setPaymentNote(e.target.value)}
                      value={paymentNote}
                    />
                  </label>
                </div>
                <button className="button-primary" disabled={isCreatingPayment} type="submit">
                  {isCreatingPayment ? fr.admin.paymentCreating : fr.admin.paymentCreate}
                </button>
              </form>

              <section className="card-surface space-y-4">
                <h2 className="text-lg font-semibold">{fr.admin.paymentsTitle}</h2>
                {payments.length === 0 ? (
                  <p className="text-sm text-slate-500">{fr.admin.paymentEmpty}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 text-xs text-slate-500">
                        <tr>
                          <th className="py-2 pr-4">{fr.admin.paymentMerchant}</th>
                          <th className="py-2 pr-4">{fr.admin.paymentAmount}</th>
                          <th className="py-2 pr-4">{fr.admin.paymentStatus}</th>
                          <th className="py-2 pr-4">{fr.admin.paymentReference}</th>
                          <th className="py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {payments.map((payment) => (
                          <tr key={payment.id}>
                            <td className="py-3 pr-4 font-medium">
                              {payment.merchant_name ?? payment.merchant_id.slice(0, 8)}
                            </td>
                            <td className="py-3 pr-4">
                              {formatAmount(payment.amount_cents, payment.currency)}
                            </td>
                            <td className="py-3 pr-4">{formatPaymentStatus(payment.status)}</td>
                            <td className="py-3 pr-4 text-slate-600">
                              {payment.reference ?? "—"}
                            </td>
                            <td className="py-3 text-right">
                              {payment.status !== "paid" ? (
                                <button
                                  className="button-secondary min-h-8 py-1 text-xs"
                                  onClick={() => void handleMarkPaymentPaid(payment.id)}
                                  type="button"
                                >
                                  {fr.admin.paymentMarkPaid}
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
