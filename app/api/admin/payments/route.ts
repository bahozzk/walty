import { z } from "zod";
import { fr } from "@/lib/i18n";
import { noStoreJson, requirePlatformAdmin } from "@/lib/supabase/guards";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const currencyRegex = /^[A-Z]{3}$/;
const paymentStatuses = ["pending", "paid", "overdue", "refunded", "cancelled"] as const;

const createPaymentSchema = z.object({
  merchant_id: z.string().regex(uuidRegex),
  amount_cents: z.number().int().positive().max(100_000_000),
  currency: z.string().trim().toUpperCase().regex(currencyRegex).optional().default("EUR"),
  status: z.enum(paymentStatuses).optional().default("pending"),
  period_start: z.string().trim().max(20).nullable().optional(),
  period_end: z.string().trim().max(20).nullable().optional(),
  paid_at: z.string().trim().max(40).nullable().optional(),
  reference: z.string().trim().max(120).nullable().optional(),
  note: z.string().trim().max(400).nullable().optional(),
});

const updatePaymentSchema = z.object({
  id: z.string().regex(uuidRegex),
  status: z.enum(paymentStatuses).optional(),
  paid_at: z.string().trim().max(40).nullable().optional(),
  reference: z.string().trim().max(120).nullable().optional(),
  note: z.string().trim().max(400).nullable().optional(),
});

const paymentColumns =
  "id, merchant_id, amount_cents, currency, status, period_start, period_end, paid_at, reference, note, created_by, created_at, updated_at";

export interface AdminPaymentDto {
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
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export async function GET(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const merchantId = url.searchParams.get("merchantId")?.trim() || null;
  if (merchantId && !uuidRegex.test(merchantId)) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const { admin } = guard.context;
  let query = admin
    .from("merchant_payments")
    .select(paymentColumns)
    .order("created_at", { ascending: false })
    .limit(200);

  if (merchantId) {
    query = query.eq("merchant_id", merchantId);
  }

  const { data: payments, error: paymentsError } = await query;
  if (paymentsError) {
    console.error("Unable to load merchant payments.", paymentsError);
    return noStoreJson({ error: fr.admin.paymentLoadError }, 500);
  }

  const rows = payments ?? [];
  const merchantIds = Array.from(new Set(rows.map((p) => p.merchant_id)));
  const merchantNames = new Map<string, string>();
  if (merchantIds.length > 0) {
    const { data: merchants } = await admin
      .from("merchants")
      .select("id, name")
      .in("id", merchantIds);

    for (const m of merchants ?? []) {
      merchantNames.set(m.id, m.name);
    }
  }

  const result: AdminPaymentDto[] = rows.map((row) => ({
    ...row,
    merchant_name: merchantNames.get(row.merchant_id) ?? null,
  }));

  return noStoreJson({ payments: result });
}

export async function POST(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const rawBody = await request.json().catch(() => null);
  const parsed = createPaymentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const { status } = parsed.data;
  const paidAt =
    parsed.data.paid_at !== undefined
      ? parsed.data.paid_at || null
      : status === "paid"
        ? new Date().toISOString()
        : null;

  const { data, error } = await guard.context.admin
    .from("merchant_payments")
    .insert({
      merchant_id: parsed.data.merchant_id,
      amount_cents: parsed.data.amount_cents,
      currency: parsed.data.currency,
      status,
      period_start: parsed.data.period_start || null,
      period_end: parsed.data.period_end || null,
      paid_at: paidAt,
      reference: parsed.data.reference || null,
      note: parsed.data.note || null,
      created_by: guard.context.userId,
    })
    .select(paymentColumns)
    .single();

  if (error || !data) {
    console.error("Unable to create merchant payment.", error);
    return noStoreJson({ error: fr.admin.paymentSaveError }, 500);
  }

  return noStoreJson({ payment: data }, 201);
}

export async function PATCH(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const rawBody = await request.json().catch(() => null);
  const parsed = updatePaymentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const { id, status, paid_at, reference, note } = parsed.data;
  const updatePayload: Partial<{
    status: string;
    paid_at: string | null;
    reference: string | null;
    note: string | null;
  }> = {};
  if (status !== undefined) {
    updatePayload.status = status;
    if (status === "paid" && paid_at === undefined) {
      updatePayload.paid_at = new Date().toISOString();
    }
  }
  if (paid_at !== undefined) updatePayload.paid_at = paid_at || null;
  if (reference !== undefined) updatePayload.reference = reference || null;
  if (note !== undefined) updatePayload.note = note || null;

  if (Object.keys(updatePayload).length === 0) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const { data, error } = await guard.context.admin
    .from("merchant_payments")
    .update(updatePayload)
    .eq("id", id)
    .select(paymentColumns)
    .maybeSingle();

  if (error) {
    console.error("Unable to update merchant payment.", error);
    return noStoreJson({ error: fr.admin.paymentSaveError }, 500);
  }

  if (!data) {
    return noStoreJson({ error: fr.admin.notFound }, 404);
  }

  return noStoreJson({ payment: data });
}
