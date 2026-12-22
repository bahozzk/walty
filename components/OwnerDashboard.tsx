"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { fr } from "@/lib/i18n";

type OwnerTab = "merchant" | "staff" | "customers";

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

export function OwnerDashboard() {
  const supabase = useMemo(() => createClient(), []);
  const [sessionToken, setSessionToken] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [activeTab, setActiveTab] = useState<OwnerTab>("merchant");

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

  const [customers, setCustomers] = useState<OwnerCustomer[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);

  const resetState = useCallback(() => {
    setMerchants([]);
    setSelectedMerchantId("");
    setMerchantForm(null);
    setStaff([]);
    setCustomers([]);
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
      setStatusMessage(payload.error ?? fr.owner.merchantLoadError);
      return;
    }

    const list = payload.merchants ?? [];
    setMerchants(list);
    setSelectedMerchantId((current) => {
      if (current && list.some((m) => m.id === current)) return current;
      return list[0]?.id ?? "";
    });
  }, [sessionToken]);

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
      setStatusMessage(payload.error ?? fr.owner.staffLoadError);
      return;
    }
    setStaff(payload.staff ?? []);
  }, [selectedMerchantId, sessionToken]);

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
        setStatusMessage(payload.error ?? fr.owner.customersLoadError);
        return;
      }
      setCustomers(payload.customers ?? []);
    },
    [selectedMerchantId, sessionToken],
  );

  useEffect(() => {
    if (!sessionToken || !selectedMerchantId) return;
    if (activeTab === "staff") {
      void loadStaff();
    } else if (activeTab === "customers") {
      void loadCustomers(customerSearch);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedMerchantId, sessionToken]);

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

  async function handleSaveMerchant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!merchantForm || !sessionToken) return;
    setIsSavingMerchant(true);
    setStatusMessage("");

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
      setStatusMessage(payload.error ?? fr.owner.merchantSaveError);
      return;
    }

    const updated = payload.merchant;
    setMerchants((current) => current.map((m) => (m.id === updated.id ? updated : m)));
    setStatusMessage(fr.owner.merchantSaved);
  }

  async function handleAddStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedMerchantId || !sessionToken) return;
    setIsAddingStaff(true);
    setStatusMessage("");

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
      setStatusMessage(payload.error ?? fr.owner.staffSaveError);
      return;
    }

    setStaffEmail("");
    setStatusMessage(fr.owner.staffAdded);
    await loadStaff();
  }

  async function handleToggleStaffActive(member: StaffMember) {
    if (!selectedMerchantId || !sessionToken) return;
    setStaffBusyId(member.id);
    setStatusMessage("");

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
      setStatusMessage(payload.error ?? fr.owner.staffSaveError);
      return;
    }

    setStatusMessage(fr.owner.staffUpdated);
    await loadStaff();
  }

  async function handleChangeStaffRole(member: StaffMember, nextRole: "owner" | "cashier") {
    if (!selectedMerchantId || !sessionToken || member.role === nextRole) return;
    setStaffBusyId(member.id);
    setStatusMessage("");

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
      setStatusMessage(payload.error ?? fr.owner.staffSaveError);
      return;
    }

    setStatusMessage(fr.owner.staffUpdated);
    await loadStaff();
  }

  async function handleRemoveStaff(member: StaffMember) {
    if (!selectedMerchantId || !sessionToken) return;
    if (!window.confirm(fr.owner.staffRemoveConfirm)) return;
    setStaffBusyId(member.id);
    setStatusMessage("");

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
      setStatusMessage(payload.error ?? fr.owner.staffSaveError);
      return;
    }

    setStatusMessage(fr.owner.staffRemoved);
    await loadStaff();
  }

  if (isLoading) {
    return <p className="text-sm text-slate-600">{fr.owner.loading}</p>;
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
        <p className="text-sm text-slate-600">{fr.owner.subtitle}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Link className="button-secondary" href="/pro">
            {fr.owner.navCashier}
          </Link>
          <button className="button-secondary" onClick={() => void handleSignOut()} type="button">
            {fr.cashier.signOut}
          </button>
        </div>
      </div>

      {isForbidden ? (
        <p role="alert" className="card-surface text-sm text-red-700">
          {fr.owner.forbidden}
        </p>
      ) : merchants.length === 0 ? (
        <p role="status" className="card-surface text-sm text-slate-600">
          {fr.owner.noMerchants}
        </p>
      ) : (
        <>
          <div className="card-surface flex flex-wrap items-center justify-between gap-4">
            <label className="flex flex-wrap items-center gap-3 text-sm font-medium text-slate-700">
              {fr.owner.selectMerchant}
              <select
                className="field-input min-h-10 py-1.5"
                onChange={(event) => setSelectedMerchantId(event.target.value)}
                value={selectedMerchantId}
              >
                {merchants.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>

            <nav className="flex flex-wrap gap-2">
              {(["merchant", "staff", "customers"] as const).map((tab) => {
                const label =
                  tab === "merchant"
                    ? fr.owner.tabMerchant
                    : tab === "staff"
                      ? fr.owner.tabStaff
                      : fr.owner.tabCustomers;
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
          </div>

          {statusMessage ? (
            <p role="status" className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-800">
              {statusMessage}
            </p>
          ) : null}

          {activeTab === "merchant" && merchantForm ? (
            <form className="card-surface space-y-5" onSubmit={handleSaveMerchant}>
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
                    onChange={(e) => setMerchantForm({ ...merchantForm, category: e.target.value })}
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
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setMerchantForm({ ...merchantForm, primary_color: e.target.value })
                    }
                    pattern="^#[0-9A-Fa-f]{6}$"
                    required
                    value={merchantForm.primary_color}
                  />
                </label>
                <label className="field-label">
                  {fr.owner.fieldAccentColor}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setMerchantForm({ ...merchantForm, accent_color: e.target.value })
                    }
                    pattern="^#[0-9A-Fa-f]{6}$"
                    required
                    value={merchantForm.accent_color}
                  />
                </label>
                <label className="field-label">
                  {fr.owner.fieldTextColor}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setMerchantForm({ ...merchantForm, text_color: e.target.value })
                    }
                    pattern="^#[0-9A-Fa-f]{6}$"
                    required
                    value={merchantForm.text_color}
                  />
                </label>
                <label className="field-label">
                  {fr.owner.fieldPhone}
                  <input
                    className="field-input"
                    onChange={(e) => setMerchantForm({ ...merchantForm, phone: e.target.value })}
                    value={merchantForm.phone ?? ""}
                  />
                </label>
                <label className="field-label sm:col-span-2">
                  {fr.owner.fieldAddress}
                  <input
                    className="field-input"
                    onChange={(e) => setMerchantForm({ ...merchantForm, address: e.target.value })}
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
                    onChange={(e) => setMerchantForm({ ...merchantForm, logo_url: e.target.value })}
                    type="url"
                    value={merchantForm.logo_url ?? ""}
                  />
                </label>
              </div>
              <button className="button-primary" disabled={isSavingMerchant} type="submit">
                {isSavingMerchant ? fr.owner.merchantSaving : fr.owner.merchantSave}
              </button>
            </form>
          ) : null}

          {activeTab === "staff" ? (
            <div className="space-y-6">
              <form className="card-surface space-y-4" onSubmit={handleAddStaff}>
                <h2 className="text-lg font-semibold">{fr.owner.staffAddTitle}</h2>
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

              <section className="card-surface space-y-4">
                <h2 className="text-lg font-semibold">{fr.owner.staffTitle}</h2>
                {staff.length === 0 ? (
                  <p className="text-sm text-slate-500">{fr.owner.staffEmpty}</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {staff.map((member) => {
                      const busy = staffBusyId === member.id;
                      return (
                        <li
                          key={member.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {member.full_name || member.email || member.user_id.slice(0, 8)}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {member.email ?? "—"} ·{" "}
                              {member.is_active ? fr.owner.staffActive : fr.owner.staffInactive}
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
                              {member.is_active ? fr.owner.staffDeactivate : fr.owner.staffActivate}
                            </button>
                            <button
                              className="button-danger min-h-9 py-1 text-xs"
                              disabled={busy}
                              onClick={() => void handleRemoveStaff(member)}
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

          {activeTab === "customers" ? (
            <section className="card-surface space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">{fr.owner.customersTitle}</h2>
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
                    placeholder={fr.owner.customersSearchPlaceholder}
                    value={customerSearch}
                  />
                  <button className="button-primary min-h-10 py-1.5" type="submit">
                    {fr.cashier.search}
                  </button>
                </form>
              </div>
              {isLoadingCustomers ? (
                <p className="text-sm text-slate-500">{fr.cashier.searching}</p>
              ) : customers.length === 0 ? (
                <p className="text-sm text-slate-500">{fr.owner.customersEmpty}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs text-slate-500">
                      <tr>
                        <th className="py-2 pr-4">{fr.owner.colCustomer}</th>
                        <th className="py-2 pr-4">{fr.owner.colStamps}</th>
                        <th className="py-2 pr-4">{fr.owner.colLifetime}</th>
                        <th className="py-2 pr-4">{fr.owner.colRewards}</th>
                        <th className="py-2 pr-4">{fr.owner.colLastVisit}</th>
                        <th className="py-2">{fr.owner.colStatus}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {customers.map((row) => (
                        <tr key={row.card_id}>
                          <td className="py-3 pr-4 font-medium">
                            {row.customer_display_name || row.token_preview}
                          </td>
                          <td className="py-3 pr-4">{row.stamps_count}</td>
                          <td className="py-3 pr-4">{row.total_stamps_lifetime}</td>
                          <td className="py-3 pr-4">
                            {row.rewards_available} / {row.rewards_redeemed}
                          </td>
                          <td className="py-3 pr-4 text-slate-600">
                            {row.last_visit_at
                              ? new Date(row.last_visit_at).toLocaleString("fr-FR")
                              : fr.owner.neverVisited}
                          </td>
                          <td className="py-3">{getCardStatusLabel(row.status)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
