import { z } from "zod";
import { fr } from "@/lib/i18n";
import { noStoreJson, requirePlatformAdmin } from "@/lib/supabase/guards";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((val) => (val === undefined ? undefined : val === "" ? null : val));

const updateCustomerSchema = z.object({
  display_name: optionalText(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .nullable()
    .optional()
    .refine(
      (val) => val === undefined || val === null || val === "" || emailRegex.test(val),
      { message: "Invalid email" },
    )
    .transform((val) => (val === undefined ? undefined : val === "" ? null : val)),
  phone: optionalText(40),
  locale: z.string().trim().min(2).max(10).optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!uuidRegex.test(id)) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const { admin } = guard.context;
  const { data: customer, error: customerError } = await admin
    .from("customers")
    .select("id, display_name, email, phone, locale, last_seen_at, created_at, updated_at")
    .eq("id", id)
    .maybeSingle();

  if (customerError) {
    console.error("Unable to load customer detail for admin.", customerError);
    return noStoreJson({ error: fr.admin.customersLoadError }, 500);
  }

  if (!customer) {
    return noStoreJson({ error: fr.admin.notFound }, 404);
  }

  const [{ data: cards, error: cardsError }, { count: passkeysCount, error: passkeysError }] =
    await Promise.all([
      admin
        .from("loyalty_cards")
        .select(
          "id, merchant_id, stamps_count, total_stamps_lifetime, rewards_available, rewards_redeemed, last_visit_at, status, created_at",
        )
        .eq("customer_id", id)
        .order("last_visit_at", { ascending: false, nullsFirst: false }),
      admin
        .from("passkey_credentials")
        .select("id", { count: "exact", head: true })
        .eq("customer_id", id),
    ]);

  if (cardsError || passkeysError) {
    console.error("Unable to load customer related data.", { cardsError, passkeysError });
    return noStoreJson({ error: fr.admin.customersLoadError }, 500);
  }

  const cardRows = cards ?? [];
  const merchantIds = Array.from(new Set(cardRows.map((c) => c.merchant_id)));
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

  return noStoreJson({
    customer,
    passkeys_count: passkeysCount ?? 0,
    cards: cardRows.map((c) => ({
      ...c,
      merchant_name: merchantNames.get(c.merchant_id) ?? null,
    })),
  });
}

export async function PATCH(request: Request, context: RouteContext) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!uuidRegex.test(id)) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = updateCustomerSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const updatePayload: Partial<{
    display_name: string | null;
    email: string | null;
    phone: string | null;
    locale: string;
  }> = {};
  if (parsed.data.display_name !== undefined) updatePayload.display_name = parsed.data.display_name;
  if (parsed.data.email !== undefined) updatePayload.email = parsed.data.email;
  if (parsed.data.phone !== undefined) updatePayload.phone = parsed.data.phone;
  if (parsed.data.locale !== undefined) updatePayload.locale = parsed.data.locale;

  if (Object.keys(updatePayload).length === 0) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const { data, error } = await guard.context.admin
    .from("customers")
    .update(updatePayload)
    .eq("id", id)
    .select("id, display_name, email, phone, locale, last_seen_at, created_at, updated_at")
    .maybeSingle();

  if (error) {
    console.error("Unable to update customer for admin.", error);
    return noStoreJson(
      { error: fr.admin.customerSaveError },
      error.code === "23505" ? 409 : 500,
    );
  }

  if (!data) {
    return noStoreJson({ error: fr.admin.notFound }, 404);
  }

  return noStoreJson({ customer: data });
}

export async function DELETE(request: Request, context: RouteContext) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!uuidRegex.test(id)) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const { data, error } = await guard.context.admin
    .from("customers")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Unable to delete customer for admin.", error);
    return noStoreJson({ error: fr.admin.customerSaveError }, 500);
  }

  if (!data) {
    return noStoreJson({ error: fr.admin.notFound }, 404);
  }

  return noStoreJson({ deleted: true });
}
