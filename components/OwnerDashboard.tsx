"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Gift,
  LayoutDashboard,
  Printer,
  QrCode,
  Search,
  Settings,
  Users,
  UserCog,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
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

type OwnerTab = "overview" | "staff" | "customers" | "settings" | "qr";

interface OwnerMerchant {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  status: string;
  logo_url: string | null;
  primary_color: string;
  accent_color: string;
  text_color: string;
  stamp_target: number;
  reward_title: string;
  reward_description: string | null;
  address: string | null;
  city: string | null;
  postal_code: string | null;
  country: string;
  phone: string | null;
  website_url: string | null;
  google_review_url: string | null;
}

interface StaffMember {
  id: string;
  merchant_id: string;
  user_id: string;
  role: string;
  is_active: boolean;
  created_at: string;
  email: string | null;
  full_name: string | null;
}

interface OwnerCustomer {
  card_id: string;
  merchant_id: string;
  customer_id: string | null;
  customer_display_name: string | null;
  token_preview: string;
  stamps_count: number;
  total_stamps_lifetime: number;
  rewards_available: number;
  rewards_redeemed: number;
  last_visit_at: string | null;
  status: string;
  created_at: string;
}

interface ToastState {
  message: string;
  tone: PillTone;
}

function getCardStatusLabel(status: string): string {
  switch (status) {
    case "active":
      return fr.owner.statusActive;
    case "blocked":
      return fr.owner.statusBlocked;
    case "archived":
      return fr.owner.statusArchived;
    default:
      return status;
  }
}

function getCardStatusTone(status: string): PillTone {
  switch (status) {
    case "active":
      return "success";
    case "blocked":
      return "danger";
    default:
      return "neutral";
  }
}

function getPublicBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (typeof window !== "undefined") return window.location.origin;
  return "";
}

export function OwnerDashboard() {
  const supabase = useMemo(() => createClient(), []);
  const [sessionToken, setSessionToken] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [activeTab, setActiveTab] = useState<OwnerTab>("overview");

  const [merchants, setMerchants] = useState<OwnerMerchant[]>([]);
  const [selectedMerchantId, setSelectedMerchantId] = useState("");
  const [isForbidden, setIsForbidden] = useState(false);

  const [merchantForm, setMerchantForm] = useState<OwnerMerchant | null>(null);
  const [isSavingMerchant, setIsSavingMerchant] = useState(false);

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [staffEmail, setStaffEmail] = useState("");
  const [staffRole, setStaffRole] = useState<"cashier" | "owner">("cashier");
  const [isAddingStaff, setIsAddingStaff] = useState(false);
  const [staffBusyId, setStaffBusyId] = useState<string | null>(null);
  const [pendingRemoveStaff, setPendingRemoveStaff] = useState<StaffMember | null>(null);

  const [customers, setCustomers] = useState<OwnerCustomer[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const setStatus = useCallback((message: string, tone: PillTone = "info") => {
    if (!message) {
      setToast(null);
      return;
    }
    setToast({ message, tone });
  }, []);

  const resetState = useCallback(() => {
    setMerchants([]);
    setSelectedMerchantId("");
    setMerchantForm(null);
    setStaff([]);
    setCustomers([]);
    setIsForbidden(false);
    setCustomerSearch("");
    setPendingRemoveStaff(null);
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
    const response = await fetch("/api/owner/merchant", {
      headers: { Authorization: `Bearer ${sessionToken}` },
      cache: "no-store",
    });

    if (response.status === 403) {
      setIsForbidden(true);
      setMerchants([]);
      return;
    }

    const payload = (await response.json().catch(() => ({}))) as {
      merchants?: OwnerMerchant[];
      error?: string;
    };

    if (!response.ok) {
      setStatus(payload.error ?? fr.owner.merchantLoadError, "danger");
      return;
    }

    const list = payload.merchants ?? [];
    setMerchants(list);
    setSelectedMerchantId((current) => {
      if (current && list.some((m) => m.id === current)) return current;
      return list[0]?.id ?? "";
    });
  }, [sessionToken, setStatus]);

  useEffect(() => {
    if (!sessionToken) return;
    void loadMerchants();
  }, [loadMerchants, sessionToken]);

  useEffect(() => {
    const selected = merchants.find((m) => m.id === selectedMerchantId) ?? null;
    setMerchantForm(selected ? { ...selected } : null);
  }, [merchants, selectedMerchantId]);

  const loadStaff = useCallback(async () => {
    if (!sessionToken || !selectedMerchantId) return;
    const response = await fetch(
      `/api/owner/staff?merchantId=${encodeURIComponent(selectedMerchantId)}`,
      {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: "no-store",
      },
    );
    const payload = (await response.json().catch(() => ({}))) as {
      staff?: StaffMember[];
      error?: string;
    };
    if (!response.ok) {
      setStatus(payload.error ?? fr.owner.staffLoadError, "danger");
      return;
    }
    setStaff(payload.staff ?? []);
  }, [selectedMerchantId, sessionToken, setStatus]);

  const loadCustomers = useCallback(
    async (query = "") => {
      if (!sessionToken || !selectedMerchantId) return;
      setIsLoadingCustomers(true);
      const params = new URLSearchParams({ merchantId: selectedMerchantId });
      if (query.trim()) params.set("q", query.trim());
      const response = await fetch(`/api/owner/customers?${params.toString()}`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: "no-store",
      });
      const payload = (await response.json().catch(() => ({}))) as {
        customers?: OwnerCustomer[];
        error?: string;
      };
      setIsLoadingCustomers(false);
      if (!response.ok) {
        setStatus(payload.error ?? fr.owner.customersLoadError, "danger");
        return;
      }
      setCustomers(payload.customers ?? []);
    },
    [selectedMerchantId, sessionToken, setStatus],
  );

  useEffect(() => {
    if (!sessionToken || !selectedMerchantId) return;
    if (activeTab === "staff") {
      void loadStaff();
    } else if (activeTab === "customers" || activeTab === "overview") {
      void loadCustomers(activeTab === "customers" ? customerSearch : "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedMerchantId, sessionToken]);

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

  async function handleSaveMerchant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!merchantForm || !sessionToken) return;
    setIsSavingMerchant(true);
    setStatus("");

    const response = await fetch("/api/owner/merchant", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        merchantId: merchantForm.id,
        name: merchantForm.name,
        category: merchantForm.category ?? "",
        reward_title: merchantForm.reward_title,
        reward_description: merchantForm.reward_description ?? "",
        stamp_target: Number(merchantForm.stamp_target),
        primary_color: merchantForm.primary_color,
        accent_color: merchantForm.accent_color,
        text_color: merchantForm.text_color,
        address: merchantForm.address ?? "",
        city: merchantForm.city ?? "",
        postal_code: merchantForm.postal_code ?? "",
        phone: merchantForm.phone ?? "",
        website_url: merchantForm.website_url ?? "",
        google_review_url: merchantForm.google_review_url ?? "",
        logo_url: merchantForm.logo_url ?? "",
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      merchant?: OwnerMerchant;
      error?: string;
    };
    setIsSavingMerchant(false);

    if (!response.ok || !payload.merchant) {
      setStatus(payload.error ?? fr.owner.merchantSaveError, "danger");
      return;
    }

    const updated = payload.merchant;
    setMerchants((current) => current.map((m) => (m.id === updated.id ? updated : m)));
    setStatus(fr.owner.merchantSaved, "success");
  }

  async function handleAddStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedMerchantId || !sessionToken) return;
    setIsAddingStaff(true);
    setStatus("");

    const response = await fetch("/api/owner/staff", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        merchantId: selectedMerchantId,
        email: staffEmail.trim(),
        role: staffRole,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      member?: StaffMember;
      error?: string;
    };
    setIsAddingStaff(false);

    if (!response.ok) {
      setStatus(payload.error ?? fr.owner.staffSaveError, "danger");
      return;
    }

    setStaffEmail("");
    setStatus(fr.owner.staffAdded, "success");
    await loadStaff();
  }

  async function handleToggleStaffActive(member: StaffMember) {
    if (!selectedMerchantId || !sessionToken) return;
    setStaffBusyId(member.id);
    setStatus("");

    const response = await fetch("/api/owner/staff", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        merchantId: selectedMerchantId,
        memberId: member.id,
        is_active: !member.is_active,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    setStaffBusyId(null);

    if (!response.ok) {
      setStatus(payload.error ?? fr.owner.staffSaveError, "danger");
      return;
    }

    setStatus(fr.owner.staffUpdated, "success");
    await loadStaff();
  }

  async function handleChangeStaffRole(member: StaffMember, nextRole: "owner" | "cashier") {
    if (!selectedMerchantId || !sessionToken || member.role === nextRole) return;
    setStaffBusyId(member.id);
    setStatus("");

    const response = await fetch("/api/owner/staff", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        merchantId: selectedMerchantId,
        memberId: member.id,
        role: nextRole,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    setStaffBusyId(null);

    if (!response.ok) {
      setStatus(payload.error ?? fr.owner.staffSaveError, "danger");
      return;
    }

    setStatus(fr.owner.staffUpdated, "success");
    await loadStaff();
  }

  async function handleRemoveStaff(member: StaffMember) {
    if (!selectedMerchantId || !sessionToken) return;
    setStaffBusyId(member.id);
    setPendingRemoveStaff(null);
    setStatus("");

    const response = await fetch("/api/owner/staff", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        merchantId: selectedMerchantId,
        memberId: member.id,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    setStaffBusyId(null);

    if (!response.ok) {
      setStatus(payload.error ?? fr.owner.staffSaveError, "danger");
      return;
    }

    setStatus(fr.owner.staffRemoved, "success");
    await loadStaff();
  }

  async function handleCopyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setStatus(fr.common.linkCopied, "success");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setStatus(fr.errors.generic, "warning");
    }
  }

  if (isLoading) {
    return (
      <AppShell area="owner" subtitle={fr.brand.legalName} title={fr.owner.title}>
        <div className="space-y-4">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={3} />
        </div>
      </AppShell>
    );
  }

  if (!sessionToken) {
    return (
      <AppShell area="owner" subtitle={fr.brand.legalName} title={fr.owner.title}>
        <form className="card-surface mx-auto max-w-md space-y-5" onSubmit={handleSignIn}>
          <div>
            <h2 className="text-xl font-semibold text-[var(--text)]">{fr.cashier.signInTitle}</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{fr.owner.subtitle}</p>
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

  const activeMerchant = merchants.find((m) => m.id === selectedMerchantId) ?? null;
  const totalCards = customers.length;
  const totalStamps = customers.reduce((sum, c) => sum + (c.total_stamps_lifetime || 0), 0);
  const totalRewardsRedeemed = customers.reduce((sum, c) => sum + (c.rewards_redeemed || 0), 0);
  const publicBaseUrl = getPublicBaseUrl();
  const publicMerchantUrl = activeMerchant
    ? publicBaseUrl
      ? `${publicBaseUrl}/${activeMerchant.slug}`
      : `/${activeMerchant.slug}`
    : "";

  const tabs: { id: OwnerTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "overview", label: fr.common.overviewTab, icon: LayoutDashboard },
    { id: "staff", label: fr.owner.tabStaff, icon: UserCog },
    { id: "customers", label: fr.owner.tabCustomers, icon: Users },
    { id: "settings", label: fr.common.settingsTab, icon: Settings },
    { id: "qr", label: fr.common.qrTab, icon: QrCode },
  ];

  return (
    <AppShell
      area="owner"
      onSignOut={() => void handleSignOut()}
      subtitle={fr.owner.subtitle}
      title={fr.owner.title}
    >
      <div className="space-y-5">
        {isForbidden ? (
          <InlineToast message={fr.owner.forbidden} tone="danger" />
        ) : merchants.length === 0 ? (
          <EmptyState title={fr.owner.noMerchants} />
        ) : (
          <>
            {/* Merchant Selector & Tab Bar */}
            <div className="no-print card-surface space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex flex-wrap items-center gap-2.5 text-sm font-medium text-[var(--text)]">
                  <span className="text-[var(--text-muted)]">{fr.owner.selectMerchant}</span>
                  <select
                    className="field-input min-h-10 py-1.5 text-sm font-semibold"
                    onChange={(event) => {
                      setSelectedMerchantId(event.target.value);
                      setPendingRemoveStaff(null);
                    }}
                    value={selectedMerchantId}
                  >
                    {merchants.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>

                {publicMerchantUrl ? (
                  <Link
                    className="button-secondary min-h-10 px-3 text-xs"
                    href={`/${activeMerchant?.slug ?? ""}`}
                    target="_blank"
                  >
                    <ExternalLink aria-hidden="true" size={14} />
                    {fr.common.openPage}
                  </Link>
                ) : null}
              </div>

              <nav
                aria-label={fr.owner.title}
                className="flex gap-1.5 overflow-x-auto pb-1"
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
            </div>

            {toast ? (
              <InlineToast
                message={toast.message}
                onDismiss={() => setToast(null)}
                tone={toast.tone}
              />
            ) : null}

            {/* Overview Tab */}
            {activeTab === "overview" && activeMerchant ? (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-3">
                  <KpiCard label={fr.common.kpiCards} value={totalCards} />
                  <KpiCard label={fr.common.kpiStamps} value={totalStamps} />
                  <KpiCard label={fr.common.kpiRewards} value={totalRewardsRedeemed} />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <section className="card-surface space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-semibold text-[var(--text)]">
                        {activeMerchant.name}
                      </h2>
                      <StatusPill
                        tone={activeMerchant.status === "active" ? "success" : "neutral"}
                      >
                        {getCardStatusLabel(activeMerchant.status)}
                      </StatusPill>
                    </div>
                    <p className="text-sm text-[var(--text-muted)]">
                      {fr.card.reward} :{" "}
                      <strong className="text-[var(--text)]">{activeMerchant.reward_title}</strong>{" "}
                      ({activeMerchant.stamp_target} {fr.card.stamps})
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <button
                        className="button-primary min-h-10 text-xs"
                        onClick={() => setActiveTab("qr")}
                        type="button"
                      >
                        <QrCode aria-hidden="true" size={15} />
                        {fr.common.qrTab}
                      </button>
                      <button
                        className="button-secondary min-h-10 text-xs"
                        onClick={() => setActiveTab("settings")}
                        type="button"
                      >
                        <Settings aria-hidden="true" size={15} />
                        {fr.common.settingsTab}
                      </button>
                      <Link className="button-secondary min-h-10 text-xs" href="/pro">
                        {fr.owner.navCashier}
                      </Link>
                    </div>
                  </section>

                  <section className="card-surface space-y-3">
                    <h2 className="text-base font-semibold text-[var(--text)]">
                      {fr.common.previewLabel}
                    </h2>
                    <MiniCardPreview
                      accentColor={activeMerchant.accent_color}
                      name={activeMerchant.name}
                      primaryColor={activeMerchant.primary_color}
                      rewardTitle={activeMerchant.reward_title}
                      stampTarget={activeMerchant.stamp_target}
                      textColor={activeMerchant.text_color}
                    />
                  </section>
                </div>
              </div>
            ) : null}

            {/* Settings Tab with Live Mini Loyalty Card Preview */}
            {activeTab === "settings" && merchantForm ? (
              <div className="grid gap-6 lg:grid-cols-3">
                <form
                  className="card-surface space-y-5 lg:col-span-2"
                  onSubmit={handleSaveMerchant}
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="field-label">
                      {fr.owner.fieldName}
                      <input
                        className="field-input"
                        onChange={(e) => setMerchantForm({ ...merchantForm, name: e.target.value })}
                        required
                        value={merchantForm.name}
                      />
                    </label>
                    <label className="field-label">
                      {fr.owner.fieldCategory}
                      <input
                        className="field-input"
                        onChange={(e) =>
                          setMerchantForm({ ...merchantForm, category: e.target.value })
                        }
                        value={merchantForm.category ?? ""}
                      />
                    </label>
                    <label className="field-label">
                      {fr.owner.fieldRewardTitle}
                      <input
                        className="field-input"
                        onChange={(e) =>
                          setMerchantForm({ ...merchantForm, reward_title: e.target.value })
                        }
                        required
                        value={merchantForm.reward_title}
                      />
                    </label>
                    <label className="field-label">
                      {fr.owner.fieldStampTarget}
                      <input
                        className="field-input"
                        max={50}
                        min={2}
                        onChange={(e) =>
                          setMerchantForm({
                            ...merchantForm,
                            stamp_target: Number(e.target.value) || 2,
                          })
                        }
                        required
                        type="number"
                        value={merchantForm.stamp_target}
                      />
                    </label>
                    <label className="field-label sm:col-span-2">
                      {fr.owner.fieldRewardDescription}
                      <input
                        className="field-input"
                        onChange={(e) =>
                          setMerchantForm({ ...merchantForm, reward_description: e.target.value })
                        }
                        value={merchantForm.reward_description ?? ""}
                      />
                    </label>
                    <label className="field-label">
                      {fr.owner.fieldPrimaryColor}
                      <div className="flex items-center gap-2">
                        <input
                          aria-label={fr.owner.fieldPrimaryColor}
                          className="h-11 w-12 shrink-0 cursor-pointer rounded-xl border border-[var(--border)] bg-transparent p-1"
                          onChange={(e) =>
                            setMerchantForm({ ...merchantForm, primary_color: e.target.value })
                          }
                          type="color"
                          value={
                            /^#[0-9A-Fa-f]{6}$/.test(merchantForm.primary_color)
                              ? merchantForm.primary_color
                              : "#2563eb"
                          }
                        />
                        <input
                          className="field-input flex-1"
                          onChange={(e) =>
                            setMerchantForm({ ...merchantForm, primary_color: e.target.value })
                          }
                          pattern="^#[0-9A-Fa-f]{6}$"
                          required
                          value={merchantForm.primary_color}
                        />
                      </div>
                    </label>
                    <label className="field-label">
                      {fr.owner.fieldAccentColor}
                      <div className="flex items-center gap-2">
                        <input
                          aria-label={fr.owner.fieldAccentColor}
                          className="h-11 w-12 shrink-0 cursor-pointer rounded-xl border border-[var(--border)] bg-transparent p-1"
                          onChange={(e) =>
                            setMerchantForm({ ...merchantForm, accent_color: e.target.value })
                          }
                          type="color"
                          value={
                            /^#[0-9A-Fa-f]{6}$/.test(merchantForm.accent_color)
                              ? merchantForm.accent_color
                              : "#f59e0b"
                          }
                        />
                        <input
                          className="field-input flex-1"
                          onChange={(e) =>
                            setMerchantForm({ ...merchantForm, accent_color: e.target.value })
                          }
                          pattern="^#[0-9A-Fa-f]{6}$"
                          required
                          value={merchantForm.accent_color}
                        />
                      </div>
                    </label>
                    <label className="field-label">
                      {fr.owner.fieldTextColor}
                      <div className="flex items-center gap-2">
                        <input
                          aria-label={fr.owner.fieldTextColor}
                          className="h-11 w-12 shrink-0 cursor-pointer rounded-xl border border-[var(--border)] bg-transparent p-1"
                          onChange={(e) =>
                            setMerchantForm({ ...merchantForm, text_color: e.target.value })
                          }
                          type="color"
                          value={
                            /^#[0-9A-Fa-f]{6}$/.test(merchantForm.text_color)
                              ? merchantForm.text_color
                              : "#ffffff"
                          }
                        />
                        <input
                          className="field-input flex-1"
                          onChange={(e) =>
                            setMerchantForm({ ...merchantForm, text_color: e.target.value })
                          }
                          pattern="^#[0-9A-Fa-f]{6}$"
                          required
                          value={merchantForm.text_color}
                        />
                      </div>
                    </label>
                    <label className="field-label">
                      {fr.owner.fieldPhone}
                      <input
                        className="field-input"
                        onChange={(e) =>
                          setMerchantForm({ ...merchantForm, phone: e.target.value })
                        }
                        value={merchantForm.phone ?? ""}
                      />
                    </label>
                    <label className="field-label sm:col-span-2">
                      {fr.owner.fieldAddress}
                      <input
                        className="field-input"
                        onChange={(e) =>
                          setMerchantForm({ ...merchantForm, address: e.target.value })
                        }
                        value={merchantForm.address ?? ""}
                      />
                    </label>
                    <label className="field-label">
                      {fr.owner.fieldPostalCode}
                      <input
                        className="field-input"
                        onChange={(e) =>
                          setMerchantForm({ ...merchantForm, postal_code: e.target.value })
                        }
                        value={merchantForm.postal_code ?? ""}
                      />
                    </label>
                    <label className="field-label">
                      {fr.owner.fieldCity}
                      <input
                        className="field-input"
                        onChange={(e) => setMerchantForm({ ...merchantForm, city: e.target.value })}
                        value={merchantForm.city ?? ""}
                      />
                    </label>
                    <label className="field-label">
                      {fr.owner.fieldWebsiteUrl}
                      <input
                        className="field-input"
                        onChange={(e) =>
                          setMerchantForm({ ...merchantForm, website_url: e.target.value })
                        }
                        type="url"
                        value={merchantForm.website_url ?? ""}
                      />
                    </label>
                    <label className="field-label">
                      {fr.owner.fieldGoogleReviewUrl}
                      <input
                        className="field-input"
                        onChange={(e) =>
                          setMerchantForm({ ...merchantForm, google_review_url: e.target.value })
                        }
                        type="url"
                        value={merchantForm.google_review_url ?? ""}
                      />
                    </label>
                    <label className="field-label sm:col-span-2">
                      {fr.owner.fieldLogoUrl}
                      <input
                        className="field-input"
                        onChange={(e) =>
                          setMerchantForm({ ...merchantForm, logo_url: e.target.value })
                        }
                        type="url"
                        value={merchantForm.logo_url ?? ""}
                      />
                    </label>
                  </div>
                  <button className="button-primary" disabled={isSavingMerchant} type="submit">
                    {isSavingMerchant ? fr.owner.merchantSaving : fr.owner.merchantSave}
                  </button>
                </form>

                {/* Live Mini Loyalty Card Preview */}
                <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
                  <div className="card-surface space-y-3">
                    <h2 className="text-sm font-semibold text-[var(--text)]">
                      {fr.common.previewLabel}
                    </h2>
                    <MiniCardPreview
                      accentColor={merchantForm.accent_color}
                      name={merchantForm.name}
                      primaryColor={merchantForm.primary_color}
                      rewardTitle={merchantForm.reward_title}
                      stampTarget={merchantForm.stamp_target}
                      textColor={merchantForm.text_color}
                    />
                  </div>
                </aside>
              </div>
            ) : null}

            {/* Staff Tab */}
            {activeTab === "staff" ? (
              <div className="space-y-5">
                <form className="card-surface space-y-4" onSubmit={handleAddStaff}>
                  <h2 className="text-base font-semibold text-[var(--text)]">
                    {fr.owner.staffAddTitle}
                  </h2>
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <input
                      className="field-input flex-1"
                      onChange={(e) => setStaffEmail(e.target.value)}
                      placeholder={fr.owner.staffEmail}
                      required
                      type="email"
                      value={staffEmail}
                    />
                    <select
                      aria-label={fr.owner.staffRole}
                      className="field-input"
                      onChange={(e) => setStaffRole(e.target.value as "cashier" | "owner")}
                      value={staffRole}
                    >
                      <option value="cashier">{fr.owner.roleCashier}</option>
                      <option value="owner">{fr.owner.roleOwner}</option>
                    </select>
                    <button className="button-primary" disabled={isAddingStaff} type="submit">
                      {isAddingStaff ? fr.owner.staffAdding : fr.owner.staffAdd}
                    </button>
                  </div>
                </form>

                {pendingRemoveStaff ? (
                  <ConfirmBar
                    busy={staffBusyId === pendingRemoveStaff.id}
                    confirmLabel={fr.owner.staffRemove}
                    danger
                    message={`${fr.owner.staffRemoveConfirm} (${
                      pendingRemoveStaff.full_name ||
                      pendingRemoveStaff.email ||
                      pendingRemoveStaff.user_id.slice(0, 8)
                    })`}
                    onCancel={() => setPendingRemoveStaff(null)}
                    onConfirm={() => void handleRemoveStaff(pendingRemoveStaff)}
                  />
                ) : null}

                <section className="card-surface space-y-4">
                  <h2 className="text-base font-semibold text-[var(--text)]">
                    {fr.owner.staffTitle}
                  </h2>
                  {staff.length === 0 ? (
                    <EmptyState title={fr.owner.staffEmpty} />
                  ) : (
                    <ul className="divide-y divide-[var(--border)]">
                      {staff.map((member) => {
                        const busy = staffBusyId === member.id;
                        return (
                          <li
                            key={member.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate font-medium text-[var(--text)]">
                                  {member.full_name || member.email || member.user_id.slice(0, 8)}
                                </p>
                                <StatusPill tone={member.is_active ? "success" : "neutral"}>
                                  {member.is_active ? fr.owner.staffActive : fr.owner.staffInactive}
                                </StatusPill>
                              </div>
                              <p className="truncate text-xs text-[var(--text-muted)]">
                                {member.email ?? "—"}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                aria-label={fr.owner.staffRole}
                                className="field-input min-h-9 py-1 text-sm"
                                disabled={busy}
                                onChange={(e) =>
                                  void handleChangeStaffRole(
                                    member,
                                    e.target.value as "owner" | "cashier",
                                  )
                                }
                                value={member.role}
                              >
                                <option value="cashier">{fr.owner.roleCashier}</option>
                                <option value="owner">{fr.owner.roleOwner}</option>
                              </select>
                              <button
                                className="button-secondary min-h-9 py-1 text-xs"
                                disabled={busy}
                                onClick={() => void handleToggleStaffActive(member)}
                                type="button"
                              >
                                {member.is_active
                                  ? fr.owner.staffDeactivate
                                  : fr.owner.staffActivate}
                              </button>
                              <button
                                className="button-danger min-h-9 py-1 text-xs"
                                disabled={busy}
                                onClick={() => setPendingRemoveStaff(member)}
                                type="button"
                              >
                                {fr.owner.staffRemove}
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            ) : null}

            {/* Customers Tab */}
            {activeTab === "customers" ? (
              <section className="card-surface space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-[var(--text)]">
                    {fr.owner.customersTitle}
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
                        placeholder={fr.owner.customersSearchPlaceholder}
                        value={customerSearch}
                      />
                    </div>
                    <button className="button-primary min-h-10 py-1.5 text-sm" type="submit">
                      {fr.cashier.search}
                    </button>
                  </form>
                </div>

                {isLoadingCustomers ? (
                  <SkeletonCard lines={4} />
                ) : customers.length === 0 ? (
                  <EmptyState title={fr.owner.customersEmpty} />
                ) : (
                  <>
                    {/* Desktop table */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
                          <tr>
                            <th className="py-2.5 pr-4">{fr.owner.colCustomer}</th>
                            <th className="py-2.5 pr-4">{fr.owner.colStamps}</th>
                            <th className="py-2.5 pr-4">{fr.owner.colLifetime}</th>
                            <th className="py-2.5 pr-4">{fr.owner.colRewards}</th>
                            <th className="py-2.5 pr-4">{fr.owner.colLastVisit}</th>
                            <th className="py-2.5">{fr.owner.colStatus}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)]">
                          {customers.map((row) => (
                            <tr key={row.card_id}>
                              <td className="py-3 pr-4 font-medium text-[var(--text)]">
                                {row.customer_display_name || row.token_preview}
                              </td>
                              <td className="tabular-nums py-3 pr-4">{row.stamps_count}</td>
                              <td className="tabular-nums py-3 pr-4">
                                {row.total_stamps_lifetime}
                              </td>
                              <td className="tabular-nums py-3 pr-4">
                                {row.rewards_available} / {row.rewards_redeemed}
                              </td>
                              <td className="py-3 pr-4 text-[var(--text-muted)]">
                                {row.last_visit_at ? (
                                  <span>
                                    <strong className="font-medium text-[var(--text)]">
                                      {formatRelativeFr(row.last_visit_at)}
                                    </strong>{" "}
                                    <span className="tabular-nums text-xs">
                                      ({new Date(row.last_visit_at).toLocaleDateString("fr-FR")})
                                    </span>
                                  </span>
                                ) : (
                                  fr.owner.neverVisited
                                )}
                              </td>
                              <td className="py-3">
                                <StatusPill tone={getCardStatusTone(row.status)}>
                                  {getCardStatusLabel(row.status)}
                                </StatusPill>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile cards */}
                    <ul className="space-y-3 md:hidden">
                      {customers.map((row) => (
                        <li key={row.card_id} className="card-elevated space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-semibold text-[var(--text)]">
                              {row.customer_display_name || row.token_preview}
                            </span>
                            <StatusPill tone={getCardStatusTone(row.status)}>
                              {getCardStatusLabel(row.status)}
                            </StatusPill>
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
                            <span className="tabular-nums">
                              {fr.owner.colStamps} :{" "}
                              <strong className="text-[var(--text)]">{row.stamps_count}</strong>
                            </span>
                            <span className="tabular-nums">
                              {fr.owner.colLifetime} :{" "}
                              <strong className="text-[var(--text)]">
                                {row.total_stamps_lifetime}
                              </strong>
                            </span>
                            <span className="tabular-nums">
                              {fr.owner.colRewards} :{" "}
                              <strong className="text-[var(--text)]">
                                {row.rewards_available}/{row.rewards_redeemed}
                              </strong>
                            </span>
                          </div>
                          <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                            <Clock aria-hidden="true" size={12} />
                            {row.last_visit_at
                              ? `${formatRelativeFr(row.last_visit_at)} (${new Date(
                                  row.last_visit_at,
                                ).toLocaleDateString("fr-FR")})`
                              : fr.owner.neverVisited}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            ) : null}

            {/* QR Comptoir (Printable A5/A4 Stand) */}
            {activeTab === "qr" && activeMerchant ? (
              <div className="space-y-5">
                <div className="no-print card-surface flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-[var(--text)]">
                      {fr.common.qrTab}
                    </h2>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                      {publicMerchantUrl}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="button-secondary min-h-10 text-xs"
                      onClick={() => void handleCopyUrl(publicMerchantUrl)}
                      type="button"
                    >
                      {copiedLink ? (
                        <Check aria-hidden="true" size={15} />
                      ) : (
                        <Copy aria-hidden="true" size={15} />
                      )}
                      {copiedLink ? fr.common.linkCopied : fr.common.copyLink}
                    </button>
                    <button
                      className="button-primary min-h-10 text-xs"
                      onClick={() => window.print()}
                      type="button"
                    >
                      <Printer aria-hidden="true" size={15} />
                      {fr.common.printPoster}
                    </button>
                  </div>
                </div>

                {/* Printable poster card (renders on screen AND cleanly in @media print) */}
                <div className="print-poster mx-auto flex max-w-md flex-col items-center gap-6 rounded-3xl border border-[var(--border)] bg-white p-8 text-center text-slate-900 shadow-sm">
                  <div className="space-y-2">
                    <span
                      className="inline-block rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide"
                      style={{
                        backgroundColor: activeMerchant.primary_color || "#2563eb",
                        color: activeMerchant.text_color || "#ffffff",
                      }}
                    >
                      {fr.common.posterTitle}
                    </span>
                    <h3 className="text-2xl font-bold tracking-tight text-slate-900">
                      {activeMerchant.name}
                    </h3>
                    <p className="text-sm font-medium text-slate-700">{fr.common.posterCta}</p>
                  </div>

                  <div className="qr-safe-box">
                    <QRCodeSVG
                      bgColor="#FFFFFF"
                      fgColor="#000000"
                      level="M"
                      size={220}
                      value={publicMerchantUrl || `/${activeMerchant.slug}`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-sm font-semibold text-slate-900">
                      <Gift aria-hidden="true" className="mr-1.5 inline" size={16} />
                      {activeMerchant.reward_title}
                    </p>
                    <p className="text-xs text-slate-600">{fr.common.posterHint}</p>
                    <p className="pt-2 font-mono text-[11px] text-slate-500">{publicMerchantUrl}</p>
                  </div>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </AppShell>
  );
}

function MiniCardPreview({
  name,
  primaryColor,
  accentColor,
  textColor,
  stampTarget,
  rewardTitle,
}: {
  name: string;
  primaryColor: string;
  accentColor: string;
  textColor: string;
  stampTarget: number;
  rewardTitle: string;
}) {
  const safePrimary = /^#[0-9A-Fa-f]{6}$/.test(primaryColor) ? primaryColor : "#2563eb";
  const safeAccent = /^#[0-9A-Fa-f]{6}$/.test(accentColor) ? accentColor : "#f59e0b";
  const safeText = /^#[0-9A-Fa-f]{6}$/.test(textColor) ? textColor : "#ffffff";
  const clampedTarget = Math.max(2, Math.min(20, Number(stampTarget) || 10));
  const previewFilled = Math.min(3, clampedTarget - 1);

  return (
    <div
      className="rounded-2xl p-5 shadow-md transition-colors duration-200"
      style={{ backgroundColor: safePrimary, color: safeText }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider opacity-80">
            {fr.brand.name}
          </p>
          <p className="truncate text-lg font-bold">{name || fr.home.demoBusiness}</p>
        </div>
        <span
          className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-slate-950"
          style={{ backgroundColor: safeAccent }}
        >
          {previewFilled}/{clampedTarget}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {Array.from({ length: clampedTarget }).map((_, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            className="size-4 rounded-full border transition-all"
            style={{
              backgroundColor: idx < previewFilled ? safeAccent : "transparent",
              borderColor: idx < previewFilled ? safeAccent : "rgba(255,255,255,0.45)",
            }}
          />
        ))}
      </div>

      <p className="mt-4 truncate text-xs font-medium opacity-90">
        {fr.card.reward} : {rewardTitle || "—"}
      </p>
    </div>
  );
}
