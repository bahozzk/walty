"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Gift,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Minus,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  UserCog,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { createClient } from "@/lib/supabase/client";
import { fr } from "@/lib/i18n";
import { getStampIconMeta } from "@/lib/constants/stamp-icons";
import { AppShell, type StaffRole } from "./AppShell";
import { ForcePasswordChange } from "./ForcePasswordChange";
import { StaffAuthCard } from "./StaffAuthCard";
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

type OwnerTab = "overview" | "staff" | "customers" | "qr" | "support";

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
  stamp_icon?: string | null;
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
  token: string;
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
  const [staffRole, setStaffRole] = useState<StaffRole>("owner");
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [activeTab, setActiveTab] = useState<OwnerTab>("overview");

  const [merchants, setMerchants] = useState<OwnerMerchant[]>([]);
  const [selectedMerchantId, setSelectedMerchantId] = useState("");
  const [isForbidden, setIsForbidden] = useState(false);

  // Staff state
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [staffEmail, setStaffEmail] = useState("");
  const [staffRoleInput, setStaffRoleInput] = useState<"cashier" | "owner">("cashier");
  const [isAddingStaff, setIsAddingStaff] = useState(false);
  const [staffBusyId, setStaffBusyId] = useState<string | null>(null);
  const [pendingRemoveStaff, setPendingRemoveStaff] = useState<StaffMember | null>(null);
  const [tempPasswordModal, setTempPasswordModal] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const [copiedTempPwd, setCopiedTempPwd] = useState(false);

  // Customers state
  const [customers, setCustomers] = useState<OwnerCustomer[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [customerBusyId, setCustomerBusyId] = useState<string | null>(null);
  const [pendingDeleteCustomer, setPendingDeleteCustomer] = useState<OwnerCustomer | null>(null);
  const [createCustomerOpen, setCreateCustomerOpen] = useState(false);
  const [newFirstName, setNewFirstName] = useState("");
  const [newLastName, setNewLastName] = useState("");
  const [newPostalCode, setNewPostalCode] = useState("");
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);
  const [copiedCardId, setCopiedCardId] = useState<string | null>(null);

  // QR link copy
  const [copiedLink, setCopiedLink] = useState(false);

  // Support state
  const [supportCategory, setSupportCategory] = useState<
    "branding" | "reward" | "colors" | "info" | "other"
  >("colors");
  const [supportSubject, setSupportSubject] = useState("");
  const [supportMessage, setSupportMessage] = useState("");
  const [isSubmittingSupport, setIsSubmittingSupport] = useState(false);
  const [supportMigrationMissing, setSupportMigrationMissing] = useState(false);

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
    setStaff([]);
    setCustomers([]);
    setIsForbidden(false);
    setCustomerSearch("");
    setPendingRemoveStaff(null);
    setPendingDeleteCustomer(null);
    setTempPasswordModal(null);
    setMustChangePassword(false);
    setStaffRole("owner");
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

    const [meRes, merchantRes] = await Promise.all([
      fetch("/api/auth/staff/me", {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: "no-store",
      }),
      fetch("/api/owner/merchant", {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: "no-store",
      }),
    ]);

    if (meRes.ok) {
      const meData = (await meRes.json()) as {
        role?: StaffRole;
        mustChangePassword?: boolean;
      };
      if (meData.role) setStaffRole(meData.role);
      setMustChangePassword(Boolean(meData.mustChangePassword));
    }

    if (merchantRes.status === 403) {
      setIsForbidden(true);
      setMerchants([]);
      return;
    }

    const payload = (await merchantRes.json().catch(() => ({}))) as {
      merchants?: OwnerMerchant[];
      error?: string;
    };

    if (!merchantRes.ok) {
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
      const params = new URLSearchParams({ merchantId: selectedMerchantId, limit: "100" });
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

  async function handleSignOut() {
    resetState();
    const { error } = await supabase.auth.signOut();
    if (error) setStatus(fr.cashier.authError, "danger");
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
        role: staffRoleInput,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      member?: StaffMember;
      tempPassword?: string;
      error?: string;
    };
    setIsAddingStaff(false);

    if (!response.ok) {
      setStatus(payload.error ?? fr.owner.staffSaveError, "danger");
      return;
    }

    const addedEmail = staffEmail.trim();
    setStaffEmail("");
    if (payload.tempPassword) {
      setCopiedTempPwd(false);
      setTempPasswordModal({ email: addedEmail, password: payload.tempPassword });
    }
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

  async function handleCreateCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedMerchantId || !sessionToken) return;
    setIsCreatingCustomer(true);
    setStatus("");

    const response = await fetch("/api/owner/customers", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        merchantId: selectedMerchantId,
        firstName: newFirstName.trim(),
        lastName: newLastName.trim(),
        postalCode: newPostalCode.trim() || undefined,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      customer?: OwnerCustomer;
      error?: string;
    };
    setIsCreatingCustomer(false);

    if (!response.ok || !payload.customer) {
      setStatus(payload.error ?? fr.cardActions.customerCreateError, "danger");
      return;
    }

    setCustomers((current) => [payload.customer!, ...current]);
    setNewFirstName("");
    setNewLastName("");
    setNewPostalCode("");
    setCreateCustomerOpen(false);
    setStatus(fr.cardActions.customerCreated, "success");
  }

  async function handleCustomerAction(
    row: OwnerCustomer,
    action: "stamp_add" | "stamp_remove" | "reward_redeem",
  ) {
    if (!sessionToken || customerBusyId) return;
    setCustomerBusyId(row.card_id);
    setStatus("");

    try {
      const response = await fetch("/api/wallet/stamp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          cardId: row.card_id,
          action,
          amount: 1,
          source: "pos_scan",
          idempotencyKey: crypto.randomUUID(),
        }),
      });

      const result = (await response.json().catch(() => ({}))) as {
        card?: {
          stamps_count: number;
          total_stamps_lifetime?: number;
          rewards_available: number;
          rewards_redeemed: number;
          last_visit_at: string | null;
        };
        error?: string;
      };

      if (!response.ok || !result.card) {
        setStatus(result.error ?? fr.cashier.actionError, "danger");
        return;
      }

      setCustomers((current) =>
        current.map((c) =>
          c.card_id === row.card_id
            ? {
                ...c,
                stamps_count: result.card!.stamps_count,
                total_stamps_lifetime:
                  result.card!.total_stamps_lifetime ?? c.total_stamps_lifetime,
                rewards_available: result.card!.rewards_available,
                rewards_redeemed: result.card!.rewards_redeemed,
                last_visit_at: result.card!.last_visit_at,
              }
            : c,
        ),
      );
      setStatus(
        action === "stamp_add"
          ? fr.cashier.stamp
          : action === "stamp_remove"
            ? fr.cashier.undo
            : fr.cashier.reward,
        "success",
      );
    } finally {
      setCustomerBusyId(null);
    }
  }

  async function handleDeleteCustomer(row: OwnerCustomer) {
    if (!sessionToken) return;
    setCustomerBusyId(row.card_id);
    setPendingDeleteCustomer(null);
    setStatus("");

    const response = await fetch(`/api/owner/customers/${encodeURIComponent(row.card_id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${sessionToken}` },
    });

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    setCustomerBusyId(null);

    if (!response.ok) {
      setStatus(payload.error ?? fr.cashier.deleteError, "danger");
      return;
    }

    setCustomers((current) => current.filter((c) => c.card_id !== row.card_id));
    setStatus(fr.cardActions.cardDeleted, "success");
  }

  async function handleCopyCardLink(row: OwnerCustomer) {
    const base = getPublicBaseUrl();
    const url = base ? `${base}/card/${row.token}` : `/card/${row.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCardId(row.card_id);
      setStatus(fr.cardActions.linkCopied, "success");
      setTimeout(() => setCopiedCardId(null), 2000);
    } catch {
      setStatus(fr.errors.generic, "warning");
    }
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

  async function handleSubmitSupport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionToken || !selectedMerchantId) return;
    setIsSubmittingSupport(true);
    setStatus("");
    setSupportMigrationMissing(false);

    const response = await fetch("/api/owner/support", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        merchantId: selectedMerchantId,
        category: supportCategory,
        subject: supportSubject.trim(),
        message: supportMessage.trim(),
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
      migrationMissing?: boolean;
    };
    setIsSubmittingSupport(false);

    if (!response.ok) {
      if (payload.migrationMissing) {
        setSupportMigrationMissing(true);
      } else {
        setStatus(payload.error ?? fr.supportRequest.error, "danger");
      }
      return;
    }

    setSupportSubject("");
    setSupportMessage("");
    setStatus(fr.supportRequest.sent, "success");
  }

  if (isLoading) {
    return (
      <AppShell area="owner" role="owner" subtitle={fr.brand.legalName} title={fr.owner.title}>
        <div className="space-y-4">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={3} />
        </div>
      </AppShell>
    );
  }

  if (!sessionToken) {
    return (
      <AppShell area="owner" role="cashier" subtitle={fr.brand.legalName} title={fr.owner.title}>
        <StaffAuthCard
          nextPath="/owner"
          onSignedIn={(token) => setSessionToken(token)}
          subtitle={fr.owner.subtitle}
        />
      </AppShell>
    );
  }

  if (mustChangePassword) {
    return (
      <AppShell area="owner" role="cashier" subtitle={fr.brand.legalName} title={fr.owner.title}>
        <ForcePasswordChange
          onCompleted={() => setMustChangePassword(false)}
          onSignOut={() => void handleSignOut()}
          sessionToken={sessionToken}
        />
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
    { id: "qr", label: fr.common.qrTab, icon: QrCode },
    { id: "support", label: fr.supportRequest.tab, icon: LifeBuoy },
  ];

  return (
    <AppShell
      area="owner"
      onSignOut={() => void handleSignOut()}
      role={staffRole}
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
                      setPendingDeleteCustomer(null);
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

              <nav aria-label={fr.owner.title} className="flex gap-1.5 overflow-x-auto pb-1">
                {tabs.map(({ id, label, icon: Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-sm font-medium transition ${
                        active
                          ? "bg-[var(--walty-accent)] text-[var(--walty-accent-text)]"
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
                        onClick={() => setActiveTab("support")}
                        type="button"
                      >
                        <LifeBuoy aria-hidden="true" size={15} />
                        {fr.supportRequest.tab}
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
                      stampIcon={activeMerchant.stamp_icon}
                      stampTarget={activeMerchant.stamp_target}
                      textColor={activeMerchant.text_color}
                    />
                  </section>
                </div>
              </div>
            ) : null}

            {/* Staff Tab with Auto-Provisioning Temp Password Modal */}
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
                      onChange={(e) => setStaffRoleInput(e.target.value as "cashier" | "owner")}
                      value={staffRoleInput}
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

            {/* Customers Tab with Full CRUD */}
            {activeTab === "customers" ? (
              <section className="card-surface space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-[var(--text)]">
                    {fr.owner.customersTitle}
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <form
                      className="flex gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void loadCustomers(customerSearch);
                      }}
                    >
                      <div className="relative sm:w-56">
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
                      <button className="button-secondary min-h-10 py-1.5 text-sm" type="submit">
                        {fr.cashier.search}
                      </button>
                    </form>
                    <button
                      className="button-primary min-h-10 px-3.5 py-1.5 text-sm"
                      onClick={() => setCreateCustomerOpen(true)}
                      type="button"
                    >
                      <UserPlus aria-hidden="true" size={15} />
                      {fr.cardActions.newCustomer}
                    </button>
                  </div>
                </div>

                {pendingDeleteCustomer ? (
                  <ConfirmBar
                    busy={customerBusyId === pendingDeleteCustomer.card_id}
                    confirmLabel={fr.cardActions.deleteCard}
                    danger
                    message={`${fr.cardActions.deleteCardConfirm} (${
                      pendingDeleteCustomer.customer_display_name ||
                      pendingDeleteCustomer.token_preview
                    })`}
                    onCancel={() => setPendingDeleteCustomer(null)}
                    onConfirm={() => void handleDeleteCustomer(pendingDeleteCustomer)}
                  />
                ) : null}

                {isLoadingCustomers ? (
                  <SkeletonCard lines={4} />
                ) : customers.length === 0 ? (
                  <EmptyState title={fr.owner.customersEmpty} />
                ) : (
                  <ul className="space-y-2.5">
                    {customers.map((row) => {
                      const busy = customerBusyId === row.card_id;
                      return (
                        <li
                          key={row.card_id}
                          className="card-elevated flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate font-semibold text-[var(--text)]">
                                {row.customer_display_name || row.token_preview}
                              </span>
                              <StatusPill tone={getCardStatusTone(row.status)}>
                                {getCardStatusLabel(row.status)}
                              </StatusPill>
                              {row.rewards_available > 0 ? (
                                <StatusPill tone="success">
                                  <Gift aria-hidden="true" className="mr-1" size={11} />
                                  {row.rewards_available}
                                </StatusPill>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-[var(--text-muted)]">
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
                              <span className="inline-flex items-center gap-1">
                                <Clock aria-hidden="true" size={12} />
                                {row.last_visit_at
                                  ? `${formatRelativeFr(row.last_visit_at)} (${new Date(
                                      row.last_visit_at,
                                    ).toLocaleDateString("fr-FR")})`
                                  : fr.owner.neverVisited}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              aria-label={fr.cashier.stamp}
                              className="button-primary min-h-9 px-2.5 py-1 text-xs"
                              disabled={busy}
                              onClick={() => void handleCustomerAction(row, "stamp_add")}
                              type="button"
                            >
                              <Plus aria-hidden="true" size={14} />
                              {fr.cardActions.stampPlus}
                            </button>
                            <button
                              aria-label={fr.cashier.undo}
                              className="button-secondary min-h-9 px-2.5 py-1 text-xs"
                              disabled={busy || row.stamps_count <= 0}
                              onClick={() => void handleCustomerAction(row, "stamp_remove")}
                              type="button"
                            >
                              <Minus aria-hidden="true" size={14} />
                            </button>
                            <button
                              aria-label={fr.cashier.reward}
                              className="button-secondary min-h-9 px-2.5 py-1 text-xs"
                              disabled={busy || row.rewards_available <= 0}
                              onClick={() => void handleCustomerAction(row, "reward_redeem")}
                              type="button"
                            >
                              <Gift aria-hidden="true" size={14} />
                            </button>
                            <button
                              aria-label={fr.cardActions.copyCardLink}
                              className="button-secondary min-h-9 px-2.5 py-1 text-xs"
                              onClick={() => void handleCopyCardLink(row)}
                              type="button"
                            >
                              {copiedCardId === row.card_id ? (
                                <Check aria-hidden="true" size={14} />
                              ) : (
                                <Copy aria-hidden="true" size={14} />
                              )}
                            </button>
                            <button
                              aria-label={fr.cardActions.deleteCard}
                              className="button-danger min-h-9 px-2.5 py-1 text-xs"
                              disabled={busy}
                              onClick={() => setPendingDeleteCustomer(row)}
                              type="button"
                            >
                              <Trash2 aria-hidden="true" size={14} />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ) : null}

            {/* QR Comptoir */}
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

                <div className="print-poster mx-auto flex max-w-md flex-col items-center gap-6 rounded-3xl border border-[var(--border)] bg-white p-8 text-center text-neutral-900 shadow-sm">
                  <div className="space-y-2">
                    <span
                      className="inline-block rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide"
                      style={{
                        backgroundColor: activeMerchant.primary_color || "#171717",
                        color: activeMerchant.text_color || "#ffffff",
                      }}
                    >
                      {fr.common.posterTitle}
                    </span>
                    <h3 className="text-2xl font-bold tracking-tight text-neutral-900">
                      {activeMerchant.name}
                    </h3>
                    <p className="text-sm font-medium text-neutral-700">{fr.common.posterCta}</p>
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
                    <p className="text-sm font-semibold text-neutral-900">
                      <Gift aria-hidden="true" className="mr-1.5 inline" size={16} />
                      {activeMerchant.reward_title}
                    </p>
                    <p className="text-xs text-neutral-600">{fr.common.posterHint}</p>
                    <p className="pt-2 font-mono text-[11px] text-neutral-500">
                      {publicMerchantUrl}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Support Tab */}
            {activeTab === "support" ? (
              <form className="card-surface space-y-5" onSubmit={handleSubmitSupport}>
                <div>
                  <h2 className="text-base font-semibold text-[var(--text)]">
                    {fr.supportRequest.title}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                    {fr.supportRequest.subtitle}
                  </p>
                </div>

                {supportMigrationMissing ? (
                  <InlineToast message={fr.supportRequest.migrationMissing} tone="warning" />
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="field-label">
                    {fr.supportRequest.category}
                    <select
                      className="field-input"
                      onChange={(e) =>
                        setSupportCategory(
                          e.target.value as "branding" | "reward" | "colors" | "info" | "other",
                        )
                      }
                      value={supportCategory}
                    >
                      <option value="colors">{fr.supportRequest.categoryColors}</option>
                      <option value="reward">{fr.supportRequest.categoryReward}</option>
                      <option value="branding">{fr.supportRequest.categoryBranding}</option>
                      <option value="info">{fr.supportRequest.categoryInfo}</option>
                      <option value="other">{fr.supportRequest.categoryOther}</option>
                    </select>
                  </label>
                  <label className="field-label">
                    {fr.supportRequest.subject}
                    <input
                      className="field-input"
                      onChange={(e) => setSupportSubject(e.target.value)}
                      placeholder={fr.supportRequest.subjectPlaceholder}
                      required
                      value={supportSubject}
                    />
                  </label>
                  <label className="field-label sm:col-span-2">
                    {fr.supportRequest.message}
                    <textarea
                      className="field-input min-h-32 py-3"
                      onChange={(e) => setSupportMessage(e.target.value)}
                      placeholder={fr.supportRequest.messagePlaceholder}
                      required
                      value={supportMessage}
                    />
                  </label>
                </div>

                <button className="button-primary" disabled={isSubmittingSupport} type="submit">
                  {isSubmittingSupport ? fr.supportRequest.submitting : fr.supportRequest.submit}
                </button>
              </form>
            ) : null}
          </>
        )}
      </div>

      {/* Temp Password One-Time Modal */}
      {tempPasswordModal ? (
        <div
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
        >
          <div className="card-surface w-full max-w-md space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: "var(--walty-accent-soft)", color: "var(--walty-accent)" }}
                >
                  <KeyRound aria-hidden="true" size={18} />
                </span>
                <div>
                  <h3 className="text-base font-bold text-[var(--text)]">
                    {fr.tempPassword.modalTitle}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">{tempPasswordModal.email}</p>
                </div>
              </div>
              <button
                aria-label={fr.common.close}
                className="button-ghost min-h-9 px-2 py-1"
                onClick={() => setTempPasswordModal(null)}
                type="button"
              >
                <X aria-hidden="true" size={16} />
              </button>
            </div>

            <p className="text-sm text-[var(--text-muted)]">{fr.tempPassword.modalBody}</p>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3">
              <code className="font-mono text-lg font-bold tracking-widest text-[var(--text)]">
                {tempPasswordModal.password}
              </code>
              <button
                className="button-secondary min-h-9 px-3 py-1.5 text-xs"
                onClick={async () => {
                  await navigator.clipboard.writeText(tempPasswordModal.password);
                  setCopiedTempPwd(true);
                  setTimeout(() => setCopiedTempPwd(false), 2000);
                }}
                type="button"
              >
                {copiedTempPwd ? (
                  <Check aria-hidden="true" size={14} />
                ) : (
                  <Copy aria-hidden="true" size={14} />
                )}
                {copiedTempPwd ? fr.tempPassword.copied : fr.tempPassword.copy}
              </button>
            </div>

            <p className="text-xs font-medium text-[var(--warning)]">{fr.tempPassword.warning}</p>

            <button
              className="button-primary w-full"
              onClick={() => setTempPasswordModal(null)}
              type="button"
            >
              {fr.tempPassword.done}
            </button>
          </div>
        </div>
      ) : null}

      {/* Create Customer Modal */}
      {createCustomerOpen ? (
        <div
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
        >
          <form
            className="card-surface w-full max-w-md space-y-4"
            onSubmit={handleCreateCustomer}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[var(--text)]">
                {fr.cardActions.createCustomerTitle}
              </h3>
              <button
                aria-label={fr.common.close}
                className="button-ghost min-h-9 px-2 py-1"
                onClick={() => setCreateCustomerOpen(false)}
                type="button"
              >
                <X aria-hidden="true" size={16} />
              </button>
            </div>

            <label className="field-label">
              {fr.cardActions.firstName}
              <input
                className="field-input"
                onChange={(e) => setNewFirstName(e.target.value)}
                required
                value={newFirstName}
              />
            </label>
            <label className="field-label">
              {fr.cardActions.lastName}
              <input
                className="field-input"
                onChange={(e) => setNewLastName(e.target.value)}
                required
                value={newLastName}
              />
            </label>
            <label className="field-label">
              {fr.cardActions.postalCode}
              <input
                className="field-input"
                onChange={(e) => setNewPostalCode(e.target.value)}
                value={newPostalCode}
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                className="button-secondary"
                onClick={() => setCreateCustomerOpen(false)}
                type="button"
              >
                {fr.common.cancel}
              </button>
              <button className="button-primary" disabled={isCreatingCustomer} type="submit">
                {isCreatingCustomer
                  ? fr.cardActions.creatingCustomer
                  : fr.cardActions.createCustomerCta}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </AppShell>
  );
}

function MiniCardPreview({
  name,
  primaryColor,
  accentColor,
  textColor,
  stampIcon,
  stampTarget,
  rewardTitle,
}: {
  name: string;
  primaryColor: string;
  accentColor: string;
  textColor: string;
  stampIcon?: string | null;
  stampTarget: number;
  rewardTitle: string;
}) {
  const safePrimary = /^#[0-9A-Fa-f]{6}$/.test(primaryColor) ? primaryColor : "#171717";
  const safeAccent = /^#[0-9A-Fa-f]{6}$/.test(accentColor) ? accentColor : "#0f766e";
  const safeText = /^#[0-9A-Fa-f]{6}$/.test(textColor) ? textColor : "#ffffff";
  const clampedTarget = Math.max(2, Math.min(20, Number(stampTarget) || 10));
  const previewFilled = Math.min(3, clampedTarget - 1);
  const StampIcon = getStampIconMeta(stampIcon).Icon;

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
          className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-neutral-950"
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
            className="flex size-6 items-center justify-center rounded-full border transition-all"
            style={{
              backgroundColor: idx < previewFilled ? safeAccent : "transparent",
              borderColor: idx < previewFilled ? safeAccent : "rgba(255,255,255,0.45)",
              color: idx < previewFilled ? "#0a0a0a" : "transparent",
            }}
          >
            {idx < previewFilled ? <StampIcon size={12} strokeWidth={2.5} /> : null}
          </span>
        ))}
      </div>

      <p className="mt-4 truncate text-xs font-medium opacity-90">
        {fr.card.reward} : {rewardTitle || "—"}
      </p>
    </div>
  );
}
