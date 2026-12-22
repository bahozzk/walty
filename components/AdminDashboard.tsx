"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  LifeBuoy,
  Pencil,
  Search,
  Store,
  Users,
  X,
} from "lucide-react";
import {
  STAMP_ICON_KEYS,
  STAMP_ICON_MAP,
  normalizeStampIcon,
  type StampIconKey,
} from "@/lib/constants/stamp-icons";
import { fr } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { AppShell } from "./AppShell";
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

type AdminTab = "overview" | "merchants" | "customers" | "payments" | "support";

interface AdminMerchant {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  status: string;
  logo_url?: string | null;
  primary_color?: string;
  accent_color?: string;
  text_color?: string;
  stamp_icon?: string | null;
  stamp_target: number;
  reward_title: string;
  reward_description?: string | null;
  address?: string | null;
  city?: string | null;
  postal_code?: string | null;
  phone?: string | null;
  website_url?: string | null;
  google_review_url?: string | null;
  cards_count: number;
  members_count: number;
  created_at: string;
}

interface MerchantDraft {
  id: string;
  name: string;
  slug: string;
  category: string;
  status: string;
  logo_url: string;
  primary_color: string;
  accent_color: string;
  text_color: string;
  stamp_icon: StampIconKey;
  stamp_target: number;
  reward_title: string;
  reward_description: string;
  address: string;
  city: string;
  postal_code: string;
  phone: string;
  website_url: string;
  google_review_url: string;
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

interface SupportRequestItem {
  id: string;
  merchant_id: string | null;
  merchant_name?: string | null;
  user_id: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

interface ToastState {
  message: string;
  tone: PillTone;
}

function toMerchantDraft(merchant: AdminMerchant): MerchantDraft {
  return {
    id: merchant.id,
    name: merchant.name ?? "",
    slug: merchant.slug ?? "",
    category: merchant.category ?? "",
    status: merchant.status ?? "draft",
    logo_url: merchant.logo_url ?? "",
    primary_color: merchant.primary_color || "#171717",
    accent_color: merchant.accent_color || "#0F766E",
    text_color: merchant.text_color || "#FFFFFF",
    stamp_icon: normalizeStampIcon(merchant.stamp_icon),
    stamp_target: merchant.stamp_target ?? 10,
    reward_title: merchant.reward_title ?? "",
    reward_description: merchant.reward_description ?? "",
    address: merchant.address ?? "",
    city: merchant.city ?? "",
    postal_code: merchant.postal_code ?? "",
    phone: merchant.phone ?? "",
    website_url: merchant.website_url ?? "",
    google_review_url: merchant.google_review_url ?? "",
  };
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

function formatSupportCategory(category: string): string {
  switch (category) {
    case "branding":
      return fr.supportRequest.categoryBranding;
    case "reward":
      return fr.supportRequest.categoryReward;
    case "colors":
      return fr.supportRequest.categoryColors;
    case "info":
      return fr.supportRequest.categoryInfo;
    default:
      return fr.supportRequest.categoryOther;
  }
}

function formatSupportStatus(status: string): string {
  switch (status) {
    case "in_progress":
      return "En cours";
    case "resolved":
      return "Résolu";
    case "closed":
      return "Fermé";
    default:
      return "Ouvert";
  }
}

function getSupportStatusTone(status: string): PillTone {
  switch (status) {
    case "resolved":
      return "success";
    case "in_progress":
      return "warning";
    case "closed":
      return "neutral";
    default:
      return "info";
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
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");

  // Merchants & 2-step editor drawer
  const [merchants, setMerchants] = useState<AdminMerchant[]>([]);
  const [stampIconMissing, setStampIconMissing] = useState(false);
  const [newMerchantName, setNewMerchantName] = useState("");
  const [isCreatingMerchant, setIsCreatingMerchant] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [editingMerchant, setEditingMerchant] = useState<MerchantDraft | null>(null);
  const [isSavingMerchant, setIsSavingMerchant] = useState(false);
  const [deleteSlugConfirm, setDeleteSlugConfirm] = useState("");
  const [isDeletingMerchant, setIsDeletingMerchant] = useState(false);

  // Customers & instant slide-over drawer
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerDetail | null>(null);
  const [isLoadingCustomerDetail, setIsLoadingCustomerDetail] = useState(false);
  const [editCustomerName, setEditCustomerName] = useState("");
  const [editCustomerEmail, setEditCustomerEmail] = useState("");
  const [editCustomerPhone, setEditCustomerPhone] = useState("");
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  const [confirmDeleteCustomerId, setConfirmDeleteCustomerId] = useState<string | null>(null);

  // Payments (kept intact)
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

  // Support requests
  const [supportRequests, setSupportRequests] = useState<SupportRequestItem[]>([]);
  const [supportMissingTable, setSupportMissingTable] = useState(false);
  const [updatingSupportId, setUpdatingSupportId] = useState<string | null>(null);

  const setStatus = useCallback((message: string, tone: PillTone = "info") => {
    if (!message) {
      setToast(null);
      return;
    }
    setToast({ message, tone });
  }, []);

  const resetState = useCallback(() => {
    setMerchants([]);
    setEditingMerchant(null);
    setStampIconMissing(false);
    setCustomers([]);
    setSelectedCustomer(null);
    setIsLoadingCustomerDetail(false);
    setPayments([]);
    setPaymentsMissingTable(false);
    setSupportRequests([]);
    setSupportMissingTable(false);
    setIsForbidden(false);
    setMustChangePassword(false);
    setCustomerSearch("");
    setConfirmDeleteCustomerId(null);
  }, []);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setStatus(fr.cashier.authError, "danger");
      setSessionToken(data.session?.access_token ?? "");
      setMustChangePassword(data.session?.user?.app_metadata?.must_change_password === true);
      setIsLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setSessionToken(session?.access_token ?? "");
      setMustChangePassword(session?.user?.app_metadata?.must_change_password === true);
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
      stampIconMissing?: boolean;
      error?: string;
    };

    if (!response.ok) {
      setStatus(payload.error ?? fr.admin.merchantLoadError, "danger");
      return;
    }

    const list = payload.merchants ?? [];
    setMerchants(list);
    if (typeof payload.stampIconMissing === "boolean") {
      setStampIconMissing(payload.stampIconMissing);
    }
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

  const loadSupportRequests = useCallback(async () => {
    if (!sessionToken) return;
    const response = await fetch("/api/admin/support", {
      headers: { Authorization: `Bearer ${sessionToken}` },
      cache: "no-store",
    });

    if (response.status === 403) {
      setIsForbidden(true);
      return;
    }

    if (response.status === 404) {
      setSupportMissingTable(true);
      setSupportRequests([]);
      return;
    }

    const payload = (await response.json().catch(() => ({}))) as {
      requests?: SupportRequestItem[];
      migrationMissing?: boolean;
      error?: string;
    };

    if (!response.ok) {
      setSupportMissingTable(true);
      setSupportRequests([]);
      return;
    }

    setSupportMissingTable(Boolean(payload.migrationMissing));
    setSupportRequests(payload.requests ?? []);
  }, [sessionToken]);

  useEffect(() => {
    if (!sessionToken || mustChangePassword) return;
    void loadMerchants();
    void loadCustomers("");
    void loadPayments();
    void loadSupportRequests();
  }, [loadCustomers, loadMerchants, loadPayments, loadSupportRequests, mustChangePassword, sessionToken]);

  async function handleSignOut() {
    resetState();
    const { error } = await supabase.auth.signOut();
    if (error) setStatus(fr.cashier.authError, "danger");
  }

  // Step 1 of 2-step merchant creation: name only -> creates draft -> opens full editor drawer
  async function handleCreateMerchant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionToken || !newMerchantName.trim()) return;
    setIsCreatingMerchant(true);
    setStatus("");

    const response = await fetch("/api/admin/merchants", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        name: newMerchantName.trim(),
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      merchant?: AdminMerchant;
      error?: string;
    };
    setIsCreatingMerchant(false);

    if (!response.ok || !payload.merchant) {
      setStatus(payload.error ?? fr.admin.merchantSaveError, "danger");
      return;
    }

    setNewMerchantName("");
    setMerchants((prev) => [payload.merchant!, ...prev]);
    setPaymentMerchantId((current) => current || payload.merchant!.id);
    setEditingMerchant(toMerchantDraft(payload.merchant));
    setStatus(fr.admin.merchantCreated, "success");
  }

  async function handleSaveMerchantEditor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionToken || !editingMerchant) return;
    setIsSavingMerchant(true);
    setStatus("");

    const response = await fetch("/api/admin/merchants", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        id: editingMerchant.id,
        name: editingMerchant.name.trim(),
        slug: editingMerchant.slug.trim().toLowerCase(),
        category: editingMerchant.category.trim() || null,
        status: editingMerchant.status,
        logo_url: editingMerchant.logo_url.trim() || null,
        primary_color: editingMerchant.primary_color,
        accent_color: editingMerchant.accent_color,
        text_color: editingMerchant.text_color,
        stamp_icon: editingMerchant.stamp_icon,
        stamp_target: Number(editingMerchant.stamp_target) || 10,
        reward_title: editingMerchant.reward_title.trim(),
        reward_description: editingMerchant.reward_description.trim() || null,
        address: editingMerchant.address.trim() || null,
        city: editingMerchant.city.trim() || null,
        postal_code: editingMerchant.postal_code.trim() || null,
        phone: editingMerchant.phone.trim() || null,
        website_url: editingMerchant.website_url.trim() || null,
        google_review_url: editingMerchant.google_review_url.trim() || null,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      merchant?: Partial<AdminMerchant>;
      stampIconMissing?: boolean;
      error?: string;
    };
    setIsSavingMerchant(false);

    if (typeof payload.stampIconMissing === "boolean") {
      setStampIconMissing(payload.stampIconMissing);
    }

    if (!response.ok) {
      setStatus(payload.error ?? fr.admin.merchantSaveError, "danger");
      return;
    }

    if (payload.merchant) {
      setMerchants((prev) =>
        prev.map((m) => (m.id === editingMerchant.id ? { ...m, ...payload.merchant } : m)),
      );
    }
    setEditingMerchant(null);
    setDeleteSlugConfirm("");
    setStatus(fr.admin.merchantUpdated, "success");
    void loadMerchants();
  }

  async function handleDeleteMerchant() {
    if (!sessionToken || !editingMerchant) return;
    if (deleteSlugConfirm.trim() !== editingMerchant.slug) return;
    setIsDeletingMerchant(true);
    setStatus("");

    const response = await fetch("/api/admin/merchants", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ id: editingMerchant.id }),
    });

    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    setIsDeletingMerchant(false);

    if (!response.ok) {
      setStatus(payload.error ?? fr.adminMerchant.deleteError, "danger");
      return;
    }

    const deletedId = editingMerchant.id;
    setMerchants((prev) => prev.filter((m) => m.id !== deletedId));
    setEditingMerchant(null);
    setDeleteSlugConfirm("");
    setStatus(fr.adminMerchant.deleted, "success");
    void loadMerchants();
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

    setMerchants((prev) =>
      prev.map((m) => (m.id === merchantId ? { ...m, status: nextStatus } : m)),
    );
    setStatus(fr.admin.merchantUpdated, "success");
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

  // Instant customer drawer preview: populate summary immediately, fetch details in background
  async function handleOpenCustomer(customer: AdminCustomer) {
    if (!sessionToken) return;
    setStatus("");
    setConfirmDeleteCustomerId(null);

    setSelectedCustomer({
      customer: {
        id: customer.id,
        display_name: customer.display_name,
        email: customer.email,
        phone: customer.phone,
        locale: customer.locale,
        last_seen_at: customer.last_seen_at,
        created_at: customer.created_at,
      },
      passkeys_count: 0,
      cards: [],
    });
    setEditCustomerName(customer.display_name ?? "");
    setEditCustomerEmail(customer.email ?? "");
    setEditCustomerPhone(customer.phone ?? "");
    setIsLoadingCustomerDetail(true);

    const response = await fetch(`/api/admin/customers/${encodeURIComponent(customer.id)}`, {
      headers: { Authorization: `Bearer ${sessionToken}` },
      cache: "no-store",
    });

    setIsLoadingCustomerDetail(false);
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
    const existingRow = customers.find((c) => c.id === selectedCustomer.customer.id);
    await Promise.all([
      loadCustomers(customerSearch),
      existingRow ? handleOpenCustomer(existingRow) : Promise.resolve(),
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

  async function handleUpdateSupportStatus(requestId: string, nextStatus: string) {
    if (!sessionToken) return;
    setUpdatingSupportId(requestId);
    setStatus("");

    const response = await fetch("/api/admin/support", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ id: requestId, status: nextStatus }),
    });

    setUpdatingSupportId(null);
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setStatus(payload.error ?? fr.supportRequest.error, "danger");
      return;
    }

    setSupportRequests((prev) =>
      prev.map((item) => (item.id === requestId ? { ...item, status: nextStatus } : item)),
    );
    setStatus("Statut de la demande mis à jour.", "success");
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
        <StaffAuthCard
          nextPath="/admin"
          onSignedIn={(token) => setSessionToken(token)}
          subtitle={fr.admin.subtitle}
        />
      </AppShell>
    );
  }

  if (mustChangePassword) {
    return (
      <AppShell
        area="admin"
        onSignOut={() => void handleSignOut()}
        subtitle={fr.login.mustChangeSubtitle}
        title={fr.login.mustChangeTitle}
      >
        <ForcePasswordChange
          onCompleted={() => {
            setMustChangePassword(false);
            void supabase.auth.refreshSession();
          }}
          onSignOut={() => void handleSignOut()}
          sessionToken={sessionToken}
        />
      </AppShell>
    );
  }

  const activeMerchantsCount = merchants.filter((m) => m.status === "active").length;
  const totalCardsCount = merchants.reduce((sum, m) => sum + (m.cards_count || 0), 0);
  const totalPaidCents = payments
    .filter((p) => p.status === "paid")
    .reduce((sum, p) => sum + (p.amount_cents || 0), 0);
  const openSupportCount = supportRequests.filter((r) => r.status === "open").length;

  const tabs: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "overview", label: fr.common.overviewTab, icon: LayoutDashboard },
    { id: "merchants", label: fr.admin.tabMerchants, icon: Store },
    { id: "customers", label: fr.admin.tabCustomers, icon: Users },
    { id: "payments", label: fr.admin.tabPayments, icon: CreditCard },
    { id: "support", label: fr.adminMerchant.supportTab, icon: LifeBuoy },
  ];

  const PreviewIcon = editingMerchant
    ? STAMP_ICON_MAP[normalizeStampIcon(editingMerchant.stamp_icon)].Icon
    : STAMP_ICON_MAP.check.Icon;
  const previewTarget = Math.min(Math.max(editingMerchant?.stamp_target ?? 10, 2), 12);
  const previewFilled = Math.min(4, Math.max(1, previewTarget - 2));

  return (
    <AppShell
      area="admin"
      onSignOut={() => void handleSignOut()}
      role={isForbidden ? undefined : "admin"}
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
              className="card-surface tab-strip p-3"
            >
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
                    {id === "support" && openSupportCount > 0 ? (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                          active
                            ? "bg-black/20 text-current"
                            : "bg-[var(--walty-accent-soft)] text-[var(--walty-accent)]"
                        }`}
                      >
                        {openSupportCount}
                      </span>
                    ) : null}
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
                {supportMissingTable ? (
                  <InlineToast message={fr.supportRequest.migrationMissing} tone="warning" />
                ) : null}
              </div>
            ) : null}

            {/* Merchants Tab */}
            {activeTab === "merchants" ? (
              <div className="space-y-5">
                {/* Step 1: Name-only creation -> opens full editor drawer */}
                <form className="card-surface space-y-3" onSubmit={handleCreateMerchant}>
                  <div>
                    <h2 className="text-base font-semibold text-[var(--text)]">
                      {fr.adminMerchant.createStep1Title}
                    </h2>
                    <p className="mt-0.5 text-sm text-[var(--text-muted)]">
                      {fr.adminMerchant.createStep1Subtitle}
                    </p>
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <input
                      className="field-input flex-1"
                      onChange={(e) => setNewMerchantName(e.target.value)}
                      placeholder={fr.admin.merchantName}
                      required
                      value={newMerchantName}
                    />
                    <button className="button-primary" disabled={isCreatingMerchant} type="submit">
                      {isCreatingMerchant
                        ? fr.admin.merchantCreating
                        : fr.adminMerchant.createStep1Cta}
                    </button>
                  </div>
                </form>

                <section className="card-surface space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-[var(--text)]">
                      {fr.admin.merchantsTitle}
                    </h2>
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">
                      {merchants.length} {fr.admin.tabMerchants.toLocaleLowerCase("fr-FR")}
                    </span>
                  </div>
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
                            {merchants.map((merchant) => {
                              const IconComp =
                                STAMP_ICON_MAP[normalizeStampIcon(merchant.stamp_icon)].Icon;
                              return (
                                <tr key={merchant.id}>
                                  <td className="py-3 pr-4">
                                    <div className="flex items-center gap-2.5">
                                      <span
                                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)]"
                                        style={{
                                          backgroundColor: merchant.accent_color || "#0F766E",
                                          color: merchant.text_color || "#FFFFFF",
                                        }}
                                      >
                                        <IconComp aria-hidden="true" size={14} />
                                      </span>
                                      <span className="font-semibold text-[var(--text)]">
                                        {merchant.name}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3 pr-4 font-mono text-xs text-[var(--text-muted)]">
                                    /{merchant.slug}
                                  </td>
                                  <td className="tabular-nums py-3 pr-4">{merchant.cards_count}</td>
                                  <td className="tabular-nums py-3 pr-4">
                                    {merchant.members_count}
                                  </td>
                                  <td className="py-3 pr-4">
                                    <div className="flex items-center gap-2">
                                      <StatusPill tone={getMerchantStatusTone(merchant.status)}>
                                        {formatMerchantStatus(merchant.status)}
                                      </StatusPill>
                                      <select
                                        aria-label={fr.admin.merchantStatus}
                                        className="field-input min-h-9 py-1 text-xs"
                                        onChange={(e) =>
                                          void handleUpdateMerchantStatus(
                                            merchant.id,
                                            e.target.value,
                                          )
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
                                        className="button-secondary min-h-9 px-2.5 py-1 text-xs"
                                        onClick={() => setEditingMerchant(toMerchantDraft(merchant))}
                                        type="button"
                                      >
                                        <Pencil aria-hidden="true" size={13} />
                                        {fr.adminMerchant.editButton}
                                      </button>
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
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Cards */}
                      <ul className="space-y-3 md:hidden">
                        {merchants.map((merchant) => {
                          const IconComp =
                            STAMP_ICON_MAP[normalizeStampIcon(merchant.stamp_icon)].Icon;
                          return (
                            <li key={merchant.id} className="card-elevated space-y-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span
                                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)]"
                                    style={{
                                      backgroundColor: merchant.accent_color || "#0F766E",
                                      color: merchant.text_color || "#FFFFFF",
                                    }}
                                  >
                                    <IconComp aria-hidden="true" size={14} />
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-[var(--text)]">
                                      {merchant.name}
                                    </p>
                                    <p className="font-mono text-xs text-[var(--text-muted)]">
                                      /{merchant.slug}
                                    </p>
                                  </div>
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
                                  onClick={() => setEditingMerchant(toMerchantDraft(merchant))}
                                  type="button"
                                >
                                  <Pencil aria-hidden="true" size={13} />
                                  {fr.adminMerchant.editButton}
                                </button>
                                <button
                                  aria-label={fr.common.copyLink}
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
                                  aria-label={fr.common.openPage}
                                  className="button-secondary min-h-9 px-3 py-1 text-xs"
                                  href={`/${merchant.slug}`}
                                  target="_blank"
                                >
                                  <ExternalLink aria-hidden="true" size={14} />
                                </Link>
                              </div>
                            </li>
                          );
                        })}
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
                            onClick={() => void handleOpenCustomer(customer)}
                            type="button"
                          >
                            {fr.admin.customerDetailTitle}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            ) : null}

            {/* Payments Tab (untouched) */}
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

            {/* Support Tab */}
            {activeTab === "support" ? (
              <div className="space-y-5">
                {supportMissingTable ? (
                  <InlineToast message={fr.supportRequest.migrationMissing} tone="warning" />
                ) : null}

                <section className="card-surface space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-[var(--text)]">
                      {fr.supportRequest.title}
                    </h2>
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">
                      {supportRequests.length}
                    </span>
                  </div>

                  {supportRequests.length === 0 ? (
                    <EmptyState title={fr.supportRequest.empty} />
                  ) : (
                    <ul className="space-y-3">
                      {supportRequests.map((req) => (
                        <li key={req.id} className="card-elevated space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-[var(--text)]">
                                  {req.subject}
                                </span>
                                <StatusPill tone={getSupportStatusTone(req.status)}>
                                  {formatSupportStatus(req.status)}
                                </StatusPill>
                                <StatusPill tone="neutral">
                                  {formatSupportCategory(req.category)}
                                </StatusPill>
                              </div>
                              <p className="text-xs text-[var(--text-muted)]">
                                {req.merchant_name ??
                                  merchants.find((m) => m.id === req.merchant_id)?.name ??
                                  "—"}{" "}
                                · {formatRelativeFr(req.created_at)}
                              </p>
                            </div>
                            <select
                              aria-label={fr.admin.paymentStatus}
                              className="field-input min-h-9 py-1 text-xs"
                              disabled={updatingSupportId === req.id}
                              onChange={(e) =>
                                void handleUpdateSupportStatus(req.id, e.target.value)
                              }
                              value={req.status}
                            >
                              <option value="open">Ouvert</option>
                              <option value="in_progress">En cours</option>
                              <option value="resolved">Résolu</option>
                              <option value="closed">Fermé</option>
                            </select>
                          </div>
                          <p className="whitespace-pre-wrap text-sm text-[var(--text)]">
                            {req.message}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Merchant Full Editor Drawer (Step 2 of creation & editing existing merchants) */}
      {editingMerchant ? (
        <div
          aria-modal="true"
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
          role="dialog"
        >
          <div className="animate-drawer-in flex h-full w-full max-w-2xl flex-col border-l border-[var(--border)] bg-[var(--surface)] shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-[var(--text)]">
                  {fr.adminMerchant.editDrawerTitle}
                </h2>
                <p className="truncate font-mono text-xs text-[var(--text-muted)]">
                  /{editingMerchant.slug || "—"}
                </p>
              </div>
              <button
                aria-label={fr.common.close}
                className="button-secondary min-h-9 px-2.5 py-1 text-xs"
                onClick={() => {
                  setEditingMerchant(null);
                  setDeleteSlugConfirm("");
                }}
                type="button"
              >
                <X aria-hidden="true" size={16} />
                {fr.common.close}
              </button>
            </div>

            <form
              className="flex-1 space-y-6 overflow-y-auto overscroll-contain p-5"
              id="admin-merchant-editor-form"
              onSubmit={handleSaveMerchantEditor}
            >
              {stampIconMissing ? (
                <InlineToast message={fr.adminMerchant.stampIconMissingBanner} tone="warning" />
              ) : null}

              {/* Live Mini Card Preview */}
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                  {fr.common.previewLabel}
                </p>
                <div
                  className="rounded-2xl border border-[var(--border)] p-4 shadow-sm transition-colors"
                  style={{
                    backgroundColor: editingMerchant.primary_color,
                    color: editingMerchant.text_color,
                  }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold">
                        {editingMerchant.name || fr.admin.merchantName}
                      </p>
                      <p className="truncate text-xs opacity-80">
                        {editingMerchant.reward_title || fr.owner.fieldRewardTitle}
                      </p>
                    </div>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums"
                      style={{
                        backgroundColor: editingMerchant.accent_color,
                        color: editingMerchant.text_color,
                      }}
                    >
                      {previewFilled} / {editingMerchant.stamp_target}
                    </span>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {Array.from({ length: previewTarget }).map((_, idx) => {
                      const filled = idx < previewFilled;
                      return (
                        <span
                          key={idx}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors"
                          style={
                            filled
                              ? {
                                  backgroundColor: editingMerchant.accent_color,
                                  borderColor: editingMerchant.accent_color,
                                  color: editingMerchant.text_color,
                                }
                              : {
                                  backgroundColor: "transparent",
                                  borderColor: "currentColor",
                                  opacity: 0.35,
                                }
                          }
                        >
                          {filled ? <PreviewIcon aria-hidden="true" size={14} /> : null}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Stamp Icon Visual Picker */}
              <div className="space-y-2">
                <p className="text-sm font-medium text-[var(--text)]">{fr.stampIcons.label}</p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {STAMP_ICON_KEYS.map((key) => {
                    const { Icon, label } = STAMP_ICON_MAP[key];
                    const selected = editingMerchant.stamp_icon === key;
                    return (
                      <button
                        key={key}
                        className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border p-2 text-xs font-medium transition ${
                          selected
                            ? "border-[var(--walty-accent)] bg-[var(--walty-accent-soft)] text-[var(--walty-accent)]"
                            : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:text-[var(--text)]"
                        }`}
                        onClick={() =>
                          setEditingMerchant((prev) =>
                            prev ? { ...prev, stamp_icon: key } : prev,
                          )
                        }
                        type="button"
                      >
                        <Icon aria-hidden="true" size={18} />
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Identity & Status */}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="field-label">
                  {fr.owner.fieldName}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, name: e.target.value } : prev,
                      )
                    }
                    required
                    value={editingMerchant.name}
                  />
                </label>
                <label className="field-label">
                  {fr.admin.merchantSlug}
                  <input
                    className="field-input font-mono text-sm"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, slug: e.target.value } : prev,
                      )
                    }
                    pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
                    required
                    value={editingMerchant.slug}
                  />
                </label>
                <label className="field-label">
                  {fr.owner.fieldCategory}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, category: e.target.value } : prev,
                      )
                    }
                    value={editingMerchant.category}
                  />
                </label>
                <label className="field-label">
                  {fr.admin.merchantStatus}
                  <select
                    className="field-input"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, status: e.target.value } : prev,
                      )
                    }
                    value={editingMerchant.status}
                  >
                    {(["draft", "active", "paused", "archived"] as const).map((s) => (
                      <option key={s} value={s}>
                        {formatMerchantStatus(s)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Colors */}
              <div className="grid gap-4 sm:grid-cols-3">
                {(
                  [
                    ["primary_color", fr.owner.fieldPrimaryColor],
                    ["accent_color", fr.owner.fieldAccentColor],
                    ["text_color", fr.owner.fieldTextColor],
                  ] as const
                ).map(([field, label]) => (
                  <label key={field} className="field-label">
                    {label}
                    <div className="flex items-center gap-2">
                      <input
                        className="h-11 w-12 shrink-0 cursor-pointer rounded-lg border border-[var(--border)] bg-transparent p-1"
                        onChange={(e) =>
                          setEditingMerchant((prev) =>
                            prev ? { ...prev, [field]: e.target.value } : prev,
                          )
                        }
                        type="color"
                        value={editingMerchant[field]}
                      />
                      <input
                        className="field-input min-w-0 flex-1 font-mono text-xs uppercase"
                        onChange={(e) =>
                          setEditingMerchant((prev) =>
                            prev ? { ...prev, [field]: e.target.value } : prev,
                          )
                        }
                        pattern="^#[0-9A-Fa-f]{6}$"
                        required
                        value={editingMerchant[field]}
                      />
                    </div>
                  </label>
                ))}
              </div>

              {/* Loyalty Program */}
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="field-label">
                  {fr.owner.fieldStampTarget}
                  <input
                    className="field-input tabular-nums"
                    max={50}
                    min={2}
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev
                          ? { ...prev, stamp_target: Number.parseInt(e.target.value, 10) || 10 }
                          : prev,
                      )
                    }
                    required
                    type="number"
                    value={editingMerchant.stamp_target}
                  />
                </label>
                <label className="field-label sm:col-span-2">
                  {fr.owner.fieldRewardTitle}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, reward_title: e.target.value } : prev,
                      )
                    }
                    required
                    value={editingMerchant.reward_title}
                  />
                </label>
                <label className="field-label sm:col-span-3">
                  {fr.owner.fieldRewardDescription}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, reward_description: e.target.value } : prev,
                      )
                    }
                    value={editingMerchant.reward_description}
                  />
                </label>
              </div>

              {/* Contact & Location */}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="field-label sm:col-span-2">
                  {fr.owner.fieldAddress}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, address: e.target.value } : prev,
                      )
                    }
                    value={editingMerchant.address}
                  />
                </label>
                <label className="field-label">
                  {fr.owner.fieldCity}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, city: e.target.value } : prev,
                      )
                    }
                    value={editingMerchant.city}
                  />
                </label>
                <label className="field-label">
                  {fr.owner.fieldPostalCode}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, postal_code: e.target.value } : prev,
                      )
                    }
                    value={editingMerchant.postal_code}
                  />
                </label>
                <label className="field-label">
                  {fr.owner.fieldPhone}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, phone: e.target.value } : prev,
                      )
                    }
                    value={editingMerchant.phone}
                  />
                </label>
                <label className="field-label">
                  {fr.owner.fieldLogoUrl}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, logo_url: e.target.value } : prev,
                      )
                    }
                    placeholder="https://..."
                    type="url"
                    value={editingMerchant.logo_url}
                  />
                </label>
                <label className="field-label">
                  {fr.owner.fieldWebsiteUrl}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, website_url: e.target.value } : prev,
                      )
                    }
                    placeholder="https://..."
                    type="url"
                    value={editingMerchant.website_url}
                  />
                </label>
                <label className="field-label">
                  {fr.owner.fieldGoogleReviewUrl}
                  <input
                    className="field-input"
                    onChange={(e) =>
                      setEditingMerchant((prev) =>
                        prev ? { ...prev, google_review_url: e.target.value } : prev,
                      )
                    }
                    placeholder="https://..."
                    type="url"
                    value={editingMerchant.google_review_url}
                  />
                </label>
              </div>

              {/* Danger Zone: inline slug-confirmed merchant deletion */}
              <div className="space-y-3 rounded-2xl border border-red-500/30 bg-[var(--danger-bg)] p-4">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--danger)]">
                    {fr.adminMerchant.deleteSectionTitle}
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
                    {fr.adminMerchant.deleteWarning}
                  </p>
                </div>
                <label className="field-label text-xs">
                  {fr.adminMerchant.deleteConfirmLabel.replace("{slug}", editingMerchant.slug)}
                  <input
                    autoComplete="off"
                    className="field-input font-mono text-sm"
                    onChange={(e) => setDeleteSlugConfirm(e.target.value)}
                    placeholder={editingMerchant.slug}
                    value={deleteSlugConfirm}
                  />
                </label>
                <button
                  className="button-danger w-full sm:w-auto"
                  disabled={
                    isDeletingMerchant ||
                    deleteSlugConfirm.trim() !== editingMerchant.slug
                  }
                  onClick={() => void handleDeleteMerchant()}
                  type="button"
                >
                  {isDeletingMerchant
                    ? fr.adminMerchant.deleting
                    : fr.adminMerchant.deleteButton}
                </button>
              </div>
            </form>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4">
              <button
                className="button-secondary"
                onClick={() => {
                  setEditingMerchant(null);
                  setDeleteSlugConfirm("");
                }}
                type="button"
              >
                {fr.common.cancel}
              </button>
              <button
                className="button-primary"
                disabled={isSavingMerchant}
                form="admin-merchant-editor-form"
                type="submit"
              >
                {isSavingMerchant ? fr.adminMerchant.savingChanges : fr.adminMerchant.saveChanges}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Instant Customer Detail Drawer */}
      {selectedCustomer ? (
        <div
          aria-modal="true"
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
          role="dialog"
        >
          <div className="animate-drawer-in flex h-full w-full max-w-lg flex-col border-l border-[var(--border)] bg-[var(--surface)] shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-[var(--text)]">
                  {selectedCustomer.customer.display_name ||
                    selectedCustomer.customer.email ||
                    selectedCustomer.customer.id.slice(0, 8)}
                </h2>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {selectedCustomer.customer.email ?? fr.admin.customerDetailTitle}
                </p>
              </div>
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

            <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain p-5">
              <p className="text-sm text-[var(--text-muted)]">
                {fr.admin.customerPasskeysCount} :{" "}
                <strong className="tabular-nums text-[var(--text)]">
                  {isLoadingCustomerDetail ? "…" : selectedCustomer.passkeys_count}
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

              <form className="space-y-4" onSubmit={handleSaveCustomer}>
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
                <div className="flex flex-wrap gap-2">
                  <button className="button-primary" disabled={isSavingCustomer} type="submit">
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

              <div className="space-y-2 border-t border-[var(--border)] pt-4">
                <h3 className="text-sm font-semibold text-[var(--text)]">
                  {fr.admin.customerCardsTitle}
                </h3>
                {isLoadingCustomerDetail ? (
                  <SkeletonCard lines={2} />
                ) : selectedCustomer.cards.length === 0 ? (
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
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
