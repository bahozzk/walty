"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  Search,
  Store,
  Users,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fr } from "@/lib/i18n";
import { AppShell } from "./AppShell";
import {
  ConfirmBar,
  EmptyState,
  InlineToast,
  KpiCard,
  SkeletonCard,
  StatusPill,
  formatRelativeFr,
  type PillTone,
} from "./UiPrimitives";

type AdminTab = "overview" | "merchants" | "customers" | "payments";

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

interface ToastState {
  message: string;
  tone: PillTone;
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

function getPaymentStatusTone(status: string): PillTone {
  switch (status) {
    case "paid":
      return "success";
    case "pending":
      return "warning";
    case "overdue":
      return "danger";
    case "refunded":
      return "info";
    default:
      return "neutral";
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

function getMerchantStatusTone(status: string): PillTone {
  switch (status) {
    case "active":
      return "success";
    case "paused":
      return "warning";
    case "archived":
      return "danger";
    default:
      return "neutral";
  }
}

function formatAmount(cents: number, currency: string): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency,
  }).format(cents / 100);
}

function getPublicBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (typeof window !== "undefined") return window.location.origin;
  return "";
}

function isPaymentsMigrationError(status: number, message: string | undefined): boolean {
  if (status === 404 || status === 501) return true;
  const hay = (message ?? "").toLowerCase();
  return (
    hay.includes("merchant_payments") ||
    hay.includes("does not exist") ||
    hay.includes("pgrst205") ||
    hay.includes("schema cache")
  );
}

export function AdminDashboard() {
  const supabase = useMemo(() => createClient(), []);
  const [sessionToken, setSessionToken] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");

  const [merchants, setMerchants] = useState<AdminMerchant[]>([]);
  const [newMerchantSlug, setNewMerchantSlug] = useState("");
  const [newMerchantName, setNewMerchantName] = useState("");
  const [isCreatingMerchant, setIsCreatingMerchant] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerDetail | null>(null);
  const [editCustomerName, setEditCustomerName] = useState("");
  const [editCustomerEmail, setEditCustomerEmail] = useState("");
  const [editCustomerPhone, setEditCustomerPhone] = useState("");
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  const [confirmDeleteCustomerId, setConfirmDeleteCustomerId] = useState<string | null>(null);

  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [paymentsMissingTable, setPaymentsMissingTable] = useState(false);
  const [paymentMerchantId, setPaymentMerchantId] = useState("");
  const [paymentAmountEur, setPaymentAmountEur] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<"pending" | "paid" | "overdue">("paid");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [paymentPeriodStart, setPaymentPeriodStart] = useState("");
  const [paymentPeriodEnd, setPaymentPeriodEnd] = useState("");
  const [isCreatingPayment, setIsCreatingPayment] = useState(false);

  const setStatus = useCallback((message: string, tone: PillTone = "info") => {
    if (!message) {
      setToast(null);
      return;
    }
    setToast({ message, tone });
  }, []);

  const resetState = useCallback(() => {
    setMerchants([]);
    setCustomers([]);
    setSelectedCustomer(null);
    setPayments([]);
    setPaymentsMissingTable(false);
    setIsForbidden(false);
    setCustomerSearch("");
    setConfirmDeleteCustomerId(null);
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
        resetState();
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [resetState, setStatus, supabase]);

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
      setStatus(payload.error ?? fr.admin.merchantLoadError, "danger");
      return;
    }

    const list = payload.merchants ?? [];
    setMerchants(list);
    setPaymentMerchantId((current) => current || list[0]?.id || "");
  }, [sessionToken, setStatus]);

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
        setStatus(payload.error ?? fr.admin.customersLoadError, "danger");
        return;
      }

      setCustomers(payload.customers ?? []);
    },
    [sessionToken, setStatus],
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
      if (isPaymentsMigrationError(response.status, payload.error)) {
        setPaymentsMissingTable(true);
        setPayments([]);
        return;
      }
      setStatus(payload.error ?? fr.admin.paymentLoadError, "danger");
      return;
    }

    setPaymentsMissingTable(false);
    setPayments(payload.payments ?? []);
  }, [sessionToken, setStatus]);

  useEffect(() => {
    if (!sessionToken) return;
    void loadMerchants();
    void loadCustomers("");
    void loadPayments();
  }, [loadCustomers, loadMerchants, loadPayments, sessionToken]);

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSigningIn(true);
    setStatus("");
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setStatus(fr.cashier.invalidCredentials, "danger");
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
    if (error) setStatus(fr.cashier.authError, "danger");
  }

  async function handleCreateMerchant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionToken) return;
    setIsCreatingMerchant(true);
    setStatus("");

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
      setStatus(payload.error ?? fr.admin.merchantSaveError, "danger");
      return;
    }

    setNewMerchantSlug("");
    setNewMerchantName("");
    setStatus(fr.admin.merchantCreated, "success");
    await loadMerchants();
  }

  async function handleUpdateMerchantStatus(merchantId: string, nextStatus: string) {
    if (!sessionToken) return;
    setStatus("");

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
      setStatus(payload.error ?? fr.admin.merchantSaveError, "danger");
      return;
    }

    setStatus(fr.admin.merchantUpdated, "success");
    await loadMerchants();
  }

  async function handleCopySlugLink(slug: string) {
    const base = getPublicBaseUrl();
    const url = base ? `${base}/${slug}` : `/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      setStatus(fr.common.linkCopied, "success");
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      setStatus(fr.errors.generic, "warning");
    }
  }

  async function handleOpenCustomer(customerId: string) {
    if (!sessionToken) return;
    setStatus("");
    setConfirmDeleteCustomerId(null);
    const response = await fetch(`/api/admin/customers/${encodeURIComponent(customerId)}`, {
      headers: { Authorization: `Bearer ${sessionToken}` },
      cache: "no-store",
    });

    const payload = (await response.json().catch(() => ({}))) as CustomerDetail & {
      error?: string;
    };

    if (!response.ok || !payload.customer) {
      setStatus(payload.error ?? fr.admin.customersLoadError, "danger");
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
    setStatus("");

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
      setStatus(payload.error ?? fr.admin.customerSaveError, "danger");
      return;
    }

    setStatus(fr.admin.customerSaved, "success");
    await Promise.all([
      loadCustomers(customerSearch),
      handleOpenCustomer(selectedCustomer.customer.id),
    ]);
  }

  async function handleDeleteCustomer(customerId: string) {
    if (!sessionToken) return;
    setConfirmDeleteCustomerId(null);
    setStatus("");

    const response = await fetch(`/api/admin/customers/${encodeURIComponent(customerId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${sessionToken}` },
    });

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setStatus(payload.error ?? fr.admin.customerSaveError, "danger");
      return;
    }

    setSelectedCustomer(null);
    setStatus(fr.admin.customerDeleted, "success");
    await loadCustomers(customerSearch);
  }

  async function handleCreatePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionToken || !paymentMerchantId) return;

    const parsedAmount = Number.parseFloat(paymentAmountEur.replace(",", "."));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setStatus(fr.admin.invalidPayload, "warning");
      return;
    }

    setIsCreatingPayment(true);
    setStatus("");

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
      if (isPaymentsMigrationError(response.status, payload.error)) {
        setPaymentsMissingTable(true);
        return;
      }
      setStatus(payload.error ?? fr.admin.paymentSaveError, "danger");
      return;
    }

    setPaymentAmountEur("");
    setPaymentReference("");
    setPaymentNote("");
    setPaymentPeriodStart("");
    setPaymentPeriodEnd("");
    setStatus(fr.admin.paymentCreated, "success");
    await loadPayments();
  }

  async function handleMarkPaymentPaid(paymentId: string) {
    if (!sessionToken) return;
    setStatus("");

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
      setStatus(payload.error ?? fr.admin.paymentSaveError, "danger");
      return;
    }

    setStatus(fr.admin.paymentUpdated, "success");
    await loadPayments();
  }

  if (isLoading) {
    return (
      <AppShell area="admin" subtitle={fr.brand.legalName} title={fr.admin.title}>
        <div className="space-y-4">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={3} />
        </div>
      </AppShell>
    );
  }

  if (!sessionToken) {
    return (
      <AppShell area="admin" subtitle={fr.brand.legalName} title={fr.admin.title}>
        <form className="card-surface mx-auto max-w-md space-y-5" onSubmit={handleSignIn}>
          <div>
            <h2 className="text-xl font-semibold text-[var(--text)]">{fr.cashier.signInTitle}</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{fr.admin.subtitle}</p>
          </div>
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
          {toast ? (
            <InlineToast
              message={toast.message}
              onDismiss={() => setToast(null)}
              tone={toast.tone}
            />
          ) : null}
          <button className="button-primary w-full" disabled={isSigningIn} type="submit">
            {isSigningIn ? fr.cashier.signingIn : fr.cashier.signInPassword}
          </button>
        </form>
      </AppShell>
    );
  }

  const activeMerchantsCount = merchants.filter((m) => m.status === "active").length;
  const totalCardsCount = merchants.reduce((sum, m) => sum + (m.cards_count || 0), 0);
  const totalPaidCents = payments
    .filter((p) => p.status === "paid")
    .reduce((sum, p) => sum + (p.amount_cents || 0), 0);

  const tabs: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "overview", label: fr.common.overviewTab, icon: LayoutDashboard },
    { id: "merchants", label: fr.admin.tabMerchants, icon: Store },
    { id: "customers", label: fr.admin.tabCustomers, icon: Users },
    { id: "payments", label: fr.admin.tabPayments, icon: CreditCard },
  ];

  return (
    <AppShell
      area="admin"
      onSignOut={() => void handleSignOut()}
      subtitle={fr.admin.subtitle}
      title={fr.admin.title}
    >
      <div className="space-y-5">
        {isForbidden ? (
          <InlineToast message={fr.admin.forbidden} tone="danger" />
        ) : (
          <>
            <nav
              aria-label={fr.admin.title}
              className="card-surface flex gap-1.5 overflow-x-auto p-3"
            >
              {tabs.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-sm font-medium transition ${
                      active
                        ? "bg-blue-700 text-white dark:bg-blue-600"
                        : "bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                    onClick={() => {
                      setStatus("");
                      setActiveTab(id);
                    }}
                    type="button"
                  >
                    <Icon aria-hidden="true" size={15} />
                    {label}
                  </button>
                );
              })}
            </nav>

            {toast ? (
              <InlineToast
                message={toast.message}
                onDismiss={() => setToast(null)}
                tone={toast.tone}
              />
            ) : null}

            {/* Overview Tab */}
            {activeTab === "overview" ? (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <KpiCard
                    hint={`${activeMerchantsCount} ${fr.common.kpiActiveMerchants.toLocaleLowerCase("fr-FR")}`}
                    label={fr.common.kpiMerchants}
                    value={merchants.length}
                  />
                  <KpiCard label={fr.common.kpiCards} value={totalCardsCount} />
                  <KpiCard label={fr.common.kpiCustomers} value={customers.length} />
                  <KpiCard
                    label={fr.common.kpiPaymentsTotal}
                    value={paymentsMissingTable ? "—" : formatAmount(totalPaidCents, "EUR")}
                  />
                </div>
                {paymentsMissingTable ? (
                  <InlineToast message={fr.common.paymentsMigrationMissing} tone="warning" />
                ) : null}
              </div>
            ) : null}

            {/* Merchants Tab */}
            {activeTab === "merchants" ? (
              <div className="space-y-5">
                <form className="card-surface space-y-4" onSubmit={handleCreateMerchant}>
                  <h2 className="text-base font-semibold text-[var(--text)]">
                    {fr.admin.merchantCreateTitle}
                  </h2>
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
                  <h2 className="text-base font-semibold text-[var(--text)]">
                    {fr.admin.merchantsTitle}
                  </h2>
                  {merchants.length === 0 ? (
                    <EmptyState title={fr.admin.merchantEmpty} />
                  ) : (
                    <>
                      {/* Desktop Table */}
                      <div className="hidden overflow-x-auto md:block">
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
                            <tr>
                              <th className="py-2.5 pr-4">{fr.admin.merchantName}</th>
                              <th className="py-2.5 pr-4">{fr.admin.merchantSlug}</th>
                              <th className="py-2.5 pr-4">{fr.admin.merchantCardsCount}</th>
                              <th className="py-2.5 pr-4">{fr.admin.merchantMembersCount}</th>
                              <th className="py-2.5 pr-4">{fr.admin.merchantStatus}</th>
                              <th className="py-2.5 text-right">{fr.common.openPage}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border)]">
                            {merchants.map((merchant) => (
                              <tr key={merchant.id}>
                                <td className="py-3 pr-4 font-semibold text-[var(--text)]">
                                  {merchant.name}
                                </td>
                                <td className="py-3 pr-4 font-mono text-xs text-[var(--text-muted)]">
                                  /{merchant.slug}
                                </td>
                                <td className="tabular-nums py-3 pr-4">{merchant.cards_count}</td>
                                <td className="tabular-nums py-3 pr-4">{merchant.members_count}</td>
                                <td className="py-3 pr-4">
                                  <div className="flex items-center gap-2">
                                    <StatusPill tone={getMerchantStatusTone(merchant.status)}>
                                      {formatMerchantStatus(merchant.status)}
                                    </StatusPill>
                                    <select
                                      aria-label={fr.admin.merchantStatus}
                                      className="field-input min-h-9 py-1 text-xs"
                                      onChange={(e) =>
                                        void handleUpdateMerchantStatus(merchant.id, e.target.value)
                                      }
                                      value={merchant.status}
                                    >
                                      {(["draft", "active", "paused", "archived"] as const).map(
                                        (s) => (
                                          <option key={s} value={s}>
                                            {formatMerchantStatus(s)}
                                          </option>
                                        ),
                                      )}
                                    </select>
                                  </div>
                                </td>
                                <td className="py-3 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      aria-label={fr.common.copyLink}
                                      className="button-secondary min-h-9 px-2.5 py-1 text-xs"
                                      onClick={() => void handleCopySlugLink(merchant.slug)}
                                      type="button"
                                    >
                                      {copiedSlug === merchant.slug ? (
                                        <Check aria-hidden="true" size={14} />
                                      ) : (
                                        <Copy aria-hidden="true" size={14} />
                                      )}
                                    </button>
                                    <Link
                                      aria-label={fr.common.openPage}
                                      className="button-secondary min-h-9 px-2.5 py-1 text-xs"
                                      href={`/${merchant.slug}`}
                                      target="_blank"
                                    >
                                      <ExternalLink aria-hidden="true" size={14} />
                                    </Link>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Cards */}
                      <ul className="space-y-3 md:hidden">
                        {merchants.map((merchant) => (
                          <li key={merchant.id} className="card-elevated space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[var(--text)]">
                                  {merchant.name}
                                </p>
                                <p className="font-mono text-xs text-[var(--text-muted)]">
                                  /{merchant.slug}
                                </p>
                              </div>
                              <StatusPill tone={getMerchantStatusTone(merchant.status)}>
                                {formatMerchantStatus(merchant.status)}
                              </StatusPill>
                            </div>
                            <div className="flex flex-wrap gap-4 text-xs text-[var(--text-muted)]">
                              <span className="tabular-nums">
                                {fr.admin.merchantCardsCount} :{" "}
                                <strong className="text-[var(--text)]">
                                  {merchant.cards_count}
                                </strong>
                              </span>
                              <span className="tabular-nums">
                                {fr.admin.merchantMembersCount} :{" "}
                                <strong className="text-[var(--text)]">
                                  {merchant.members_count}
                                </strong>
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                aria-label={fr.admin.merchantStatus}
                                className="field-input min-h-9 flex-1 py-1 text-xs"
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
                              <button
                                className="button-secondary min-h-9 px-3 py-1 text-xs"
                                onClick={() => void handleCopySlugLink(merchant.slug)}
                                type="button"
                              >
                                {copiedSlug === merchant.slug ? (
                                  <Check aria-hidden="true" size={14} />
                                ) : (
                                  <Copy aria-hidden="true" size={14} />
                                )}
                              </button>
                              <Link
                                className="button-secondary min-h-9 px-3 py-1 text-xs"
                                href={`/${merchant.slug}`}
                                target="_blank"
                              >
                                <ExternalLink aria-hidden="true" size={14} />
                              </Link>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </section>
              </div>
            ) : null}

            {/* Customers Tab */}
            {activeTab === "customers" ? (
              <div className="space-y-5">
                <section className="card-surface space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-base font-semibold text-[var(--text)]">
                      {fr.admin.customersTitle}
                    </h2>
                    <form
                      className="flex w-full gap-2 sm:w-auto"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void loadCustomers(customerSearch);
                      }}
                    >
                      <div className="relative flex-1 sm:w-64">
                        <Search
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                          size={15}
                        />
                        <input
                          className="field-input min-h-10 w-full py-1.5 pl-9 text-sm"
                          onChange={(e) => setCustomerSearch(e.target.value)}
                          placeholder={fr.admin.customersSearchPlaceholder}
                          value={customerSearch}
                        />
                      </div>
                      <button className="button-primary min-h-10 py-1.5 text-sm" type="submit">
                        {fr.cashier.search}
                      </button>
                    </form>
                  </div>
                  {customers.length === 0 ? (
                    <EmptyState title={fr.admin.customersEmpty} />
                  ) : (
                    <ul className="divide-y divide-[var(--border)]">
                      {customers.map((customer) => (
                        <li
                          key={customer.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[var(--text)]">
                              {customer.display_name || customer.email || customer.id.slice(0, 8)}
                            </p>
                            <p className="truncate text-xs text-[var(--text-muted)]">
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
                      <h2 className="text-base font-semibold text-[var(--text)]">
                        {fr.admin.customerDetailTitle}
                      </h2>
                      <button
                        className="button-secondary min-h-9 px-3 py-1 text-xs"
                        onClick={() => {
                          setSelectedCustomer(null);
                          setConfirmDeleteCustomerId(null);
                        }}
                        type="button"
                      >
                        <X aria-hidden="true" size={14} />
                        {fr.admin.customerDetailClose}
                      </button>
                    </div>

                    <p className="text-sm text-[var(--text-muted)]">
                      {fr.admin.customerPasskeysCount} :{" "}
                      <strong className="tabular-nums text-[var(--text)]">
                        {selectedCustomer.passkeys_count}
                      </strong>
                    </p>

                    {confirmDeleteCustomerId === selectedCustomer.customer.id ? (
                      <ConfirmBar
                        confirmLabel={fr.admin.customerDelete}
                        danger
                        message={fr.admin.customerDeleteConfirm}
                        onCancel={() => setConfirmDeleteCustomerId(null)}
                        onConfirm={() => void handleDeleteCustomer(selectedCustomer.customer.id)}
                      />
                    ) : null}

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
                        <button
                          className="button-primary"
                          disabled={isSavingCustomer}
                          type="submit"
                        >
                          {fr.admin.customerSave}
                        </button>
                        <button
                          className="button-danger"
                          onClick={() => setConfirmDeleteCustomerId(selectedCustomer.customer.id)}
                          type="button"
                        >
                          {fr.admin.customerDelete}
                        </button>
                      </div>
                    </form>

                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-[var(--text)]">
                        {fr.admin.customerCardsTitle}
                      </h3>
                      {selectedCustomer.cards.length === 0 ? (
                        <EmptyState title={fr.admin.customerNoCards} />
                      ) : (
                        <ul className="divide-y divide-[var(--border)] text-sm">
                          {selectedCustomer.cards.map((card) => (
                            <li
                              key={card.id}
                              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                            >
                              <span className="font-medium text-[var(--text)]">
                                {card.merchant_name ?? card.merchant_id.slice(0, 8)}
                              </span>
                              <span className="text-xs text-[var(--text-muted)]">
                                <span className="tabular-nums font-semibold text-[var(--text)]">
                                  {card.stamps_count}
                                </span>{" "}
                                {fr.cashier.stamps} ·{" "}
                                {card.last_visit_at
                                  ? `${formatRelativeFr(card.last_visit_at)} (${new Date(
                                      card.last_visit_at,
                                    ).toLocaleDateString("fr-FR")})`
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

            {/* Payments Tab */}
            {activeTab === "payments" ? (
              <div className="space-y-5">
                {paymentsMissingTable ? (
                  <InlineToast message={fr.common.paymentsMigrationMissing} tone="warning" />
                ) : null}

                <form className="card-surface space-y-4" onSubmit={handleCreatePayment}>
                  <h2 className="text-base font-semibold text-[var(--text)]">
                    {fr.admin.paymentCreateTitle}
                  </h2>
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
                  <button
                    className="button-primary"
                    disabled={isCreatingPayment || paymentsMissingTable}
                    type="submit"
                  >
                    {isCreatingPayment ? fr.admin.paymentCreating : fr.admin.paymentCreate}
                  </button>
                </form>

                <section className="card-surface space-y-4">
                  <h2 className="text-base font-semibold text-[var(--text)]">
                    {fr.admin.paymentsTitle}
                  </h2>
                  {payments.length === 0 ? (
                    <EmptyState title={fr.admin.paymentEmpty} />
                  ) : (
                    <>
                      {/* Desktop Table */}
                      <div className="hidden overflow-x-auto md:block">
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
                            <tr>
                              <th className="py-2.5 pr-4">{fr.admin.paymentMerchant}</th>
                              <th className="py-2.5 pr-4">{fr.admin.paymentAmount}</th>
                              <th className="py-2.5 pr-4">{fr.admin.paymentStatus}</th>
                              <th className="py-2.5 pr-4">{fr.admin.paymentReference}</th>
                              <th className="py-2.5" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border)]">
                            {payments.map((payment) => (
                              <tr key={payment.id}>
                                <td className="py-3 pr-4 font-medium text-[var(--text)]">
                                  {payment.merchant_name ?? payment.merchant_id.slice(0, 8)}
                                </td>
                                <td className="tabular-nums py-3 pr-4 font-semibold">
                                  {formatAmount(payment.amount_cents, payment.currency)}
                                </td>
                                <td className="py-3 pr-4">
                                  <StatusPill tone={getPaymentStatusTone(payment.status)}>
                                    {formatPaymentStatus(payment.status)}
                                  </StatusPill>
                                </td>
                                <td className="py-3 pr-4 text-[var(--text-muted)]">
                                  {payment.reference ?? "—"}
                                </td>
                                <td className="py-3 text-right">
                                  {payment.status !== "paid" ? (
                                    <button
                                      className="button-secondary min-h-9 py-1 text-xs"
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

                      {/* Mobile Cards */}
                      <ul className="space-y-3 md:hidden">
                        {payments.map((payment) => (
                          <li key={payment.id} className="card-elevated space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <span className="truncate font-semibold text-[var(--text)]">
                                {payment.merchant_name ?? payment.merchant_id.slice(0, 8)}
                              </span>
                              <StatusPill tone={getPaymentStatusTone(payment.status)}>
                                {formatPaymentStatus(payment.status)}
                              </StatusPill>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-sm">
                              <span className="tabular-nums font-bold text-[var(--text)]">
                                {formatAmount(payment.amount_cents, payment.currency)}
                              </span>
                              <span className="text-xs text-[var(--text-muted)]">
                                {payment.reference ?? "—"}
                              </span>
                            </div>
                            {payment.status !== "paid" ? (
                              <button
                                className="button-secondary min-h-9 w-full py-1 text-xs"
                                onClick={() => void handleMarkPaymentPaid(payment.id)}
                                type="button"
                              >
                                {fr.admin.paymentMarkPaid}
                              </button>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </section>
              </div>
            ) : null}
          </>
        )}
      </div>
    </AppShell>
  );
}
