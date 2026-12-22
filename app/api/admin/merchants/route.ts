import { randomInt } from "node:crypto";
import { z } from "zod";
import { STAMP_ICON_KEYS } from "@/lib/constants/stamp-icons";
import { fr } from "@/lib/i18n";
import { noStoreJson, requirePlatformAdmin } from "@/lib/supabase/guards";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;
const merchantStatuses = ["draft", "active", "paused", "archived"] as const;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((val) => (val === undefined ? undefined : val === "" ? null : val));

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .optional()
  .refine(
    (val) => {
      if (val === undefined || val === null || val === "") return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "Invalid URL" },
  )
  .transform((val) => (val === undefined ? undefined : val === "" ? null : val));

const createMerchantSchema = z.object({
  slug: z.string().trim().toLowerCase().min(2).max(80).regex(slugRegex).optional(),
  name: z.string().trim().min(1).max(120),
  category: optionalText(80),
  status: z.enum(merchantStatuses).optional().default("draft"),
  stamp_target: z.number().int().min(2).max(50).optional().default(10),
  reward_title: z.string().trim().min(1).max(140).optional().default("1 produit offert"),
  primary_color: z.string().regex(hexColorRegex).optional().default("#171717"),
  accent_color: z.string().regex(hexColorRegex).optional().default("#0F766E"),
  text_color: z.string().regex(hexColorRegex).optional().default("#FFFFFF"),
});

const updateMerchantSchema = z.object({
  id: z.string().regex(uuidRegex),
  slug: z.string().trim().toLowerCase().min(2).max(80).regex(slugRegex).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  status: z.enum(merchantStatuses).optional(),
  category: optionalText(80),
  logo_url: optionalUrl,
  primary_color: z.string().regex(hexColorRegex).optional(),
  accent_color: z.string().regex(hexColorRegex).optional(),
  text_color: z.string().regex(hexColorRegex).optional(),
  stamp_icon: z.enum(STAMP_ICON_KEYS).optional(),
  stamp_target: z.number().int().min(2).max(50).optional(),
  reward_title: z.string().trim().min(1).max(140).optional(),
  reward_description: optionalText(400),
  address: optionalText(200),
  city: optionalText(100),
  postal_code: optionalText(20),
  phone: optionalText(40),
  website_url: optionalUrl,
  google_review_url: optionalUrl,
});

const baseMerchantColumns =
  "id, slug, name, category, status, logo_url, primary_color, accent_color, text_color, stamp_target, reward_title, reward_description, address, city, postal_code, country, phone, website_url, google_review_url, created_at, updated_at";
const merchantColumnsWithIcon = `${baseMerchantColumns}, stamp_icon`;

function slugifyName(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || `commerce-${randomInt(1000, 9999)}`;
}

function isMissingStampIconError(message: string | undefined): boolean {
  return (message ?? "").toLowerCase().includes("stamp_icon");
}

export interface AdminMerchantDto {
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
  created_at: string;
  updated_at: string;
  cards_count: number;
  members_count: number;
}

export async function GET(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const { admin } = guard.context;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;
  let stampIconMissing = false;

  let merchantsRes = await db
    .from("merchants")
    .select(merchantColumnsWithIcon)
    .order("created_at", { ascending: false })
    .limit(200);

  if (merchantsRes.error && isMissingStampIconError(merchantsRes.error.message)) {
    stampIconMissing = true;
    merchantsRes = await db
      .from("merchants")
      .select(baseMerchantColumns)
      .order("created_at", { ascending: false })
      .limit(200);
  }

  if (merchantsRes.error) {
    console.error("Unable to load merchants for admin.", merchantsRes.error);
    return noStoreJson({ error: fr.admin.merchantLoadError }, 500);
  }

  const rows = (merchantsRes.data ?? []) as Omit<AdminMerchantDto, "cards_count" | "members_count">[];
  const merchantIds = rows.map((m) => m.id);

  const cardCounts = new Map<string, number>();
  const memberCounts = new Map<string, number>();

  if (merchantIds.length > 0) {
    const [{ data: cardRows }, { data: memberRows }] = await Promise.all([
      admin.from("loyalty_cards").select("merchant_id").in("merchant_id", merchantIds),
      admin
        .from("merchant_members")
        .select("merchant_id")
        .in("merchant_id", merchantIds)
        .eq("is_active", true),
    ]);

    for (const row of cardRows ?? []) {
      cardCounts.set(row.merchant_id, (cardCounts.get(row.merchant_id) ?? 0) + 1);
    }
    for (const row of memberRows ?? []) {
      memberCounts.set(row.merchant_id, (memberCounts.get(row.merchant_id) ?? 0) + 1);
    }
  }

  const result: AdminMerchantDto[] = rows.map((m) => ({
    ...m,
    stamp_icon: m.stamp_icon ?? "check",
    cards_count: cardCounts.get(m.id) ?? 0,
    members_count: memberCounts.get(m.id) ?? 0,
  }));

  return noStoreJson({ merchants: result, stampIconMissing });
}

export async function POST(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const rawBody = await request.json().catch(() => null);
  const parsed = createMerchantSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const { admin } = guard.context;
  const candidateSlug = parsed.data.slug ?? slugifyName(parsed.data.name);

  let insertResult = await admin
    .from("merchants")
    .insert({
      slug: candidateSlug,
      name: parsed.data.name,
      category: parsed.data.category ?? null,
      status: parsed.data.status,
      stamp_target: parsed.data.stamp_target,
      reward_title: parsed.data.reward_title,
      primary_color: parsed.data.primary_color,
      accent_color: parsed.data.accent_color,
      text_color: parsed.data.text_color,
    })
    .select(baseMerchantColumns)
    .single();

  // If auto-generated slug collided, retry once with a random 4-digit suffix
  if (!parsed.data.slug && insertResult.error?.code === "23505") {
    const retrySlug = `${candidateSlug.slice(0, 55)}-${randomInt(1000, 9999)}`;
    insertResult = await admin
      .from("merchants")
      .insert({
        slug: retrySlug,
        name: parsed.data.name,
        category: parsed.data.category ?? null,
        status: parsed.data.status,
        stamp_target: parsed.data.stamp_target,
        reward_title: parsed.data.reward_title,
        primary_color: parsed.data.primary_color,
        accent_color: parsed.data.accent_color,
        text_color: parsed.data.text_color,
      })
      .select(baseMerchantColumns)
      .single();
  }

  if (insertResult.error || !insertResult.data) {
    console.error("Unable to create merchant.", insertResult.error);
    return noStoreJson(
      { error: fr.admin.merchantSaveError },
      insertResult.error?.code === "23505" ? 409 : 500,
    );
  }

  return noStoreJson(
    {
      merchant: {
        ...insertResult.data,
        stamp_icon: "check",
        cards_count: 0,
        members_count: 0,
      } satisfies AdminMerchantDto,
    },
    201,
  );
}

export async function PATCH(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const rawBody = await request.json().catch(() => null);
  const parsed = updateMerchantSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const { id, ...fields } = parsed.data;
  const updatePayload: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) updatePayload[key] = value;
  }

  if (Object.keys(updatePayload).length === 0) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = guard.context.admin as any;
  let stampIconMissing = false;

  let updateRes = await db
    .from("merchants")
    .update(updatePayload)
    .eq("id", id)
    .select(merchantColumnsWithIcon)
    .maybeSingle();

  if (updateRes.error && isMissingStampIconError(updateRes.error.message)) {
    stampIconMissing = true;
    const withoutIcon = { ...updatePayload };
    delete withoutIcon.stamp_icon;
    if (Object.keys(withoutIcon).length === 0) {
      return noStoreJson(
        { error: fr.adminMerchant.stampIconMissingBanner, stampIconMissing: true },
        503,
      );
    }
    updateRes = await db
      .from("merchants")
      .update(withoutIcon)
      .eq("id", id)
      .select(baseMerchantColumns)
      .maybeSingle();
  }

  if (updateRes.error) {
    console.error("Unable to update merchant.", updateRes.error);
    return noStoreJson(
      { error: fr.admin.merchantSaveError },
      updateRes.error.code === "23505" ? 409 : 500,
    );
  }

  if (!updateRes.data) {
    return noStoreJson({ error: fr.admin.notFound }, 404);
  }

  return noStoreJson({
    merchant: { ...updateRes.data, stamp_icon: updateRes.data.stamp_icon ?? "check" },
    stampIconMissing,
  });
}

const deleteMerchantSchema = z.object({
  id: z.string().regex(uuidRegex),
});

export async function DELETE(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const rawBody = await request.json().catch(() => null);
  const parsed = deleteMerchantSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const { data, error } = await guard.context.admin
    .from("merchants")
    .delete()
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Unable to delete merchant.", { code: error.code, error });
    return noStoreJson({ error: fr.adminMerchant.deleteError }, 500);
  }

  if (!data) {
    return noStoreJson({ error: fr.admin.notFound }, 404);
  }

  return noStoreJson({ deleted: true, id: data.id });
}
