import { z } from "zod";
import { fr } from "@/lib/i18n";
import { noStoreJson, requirePlatformAdmin } from "@/lib/supabase/guards";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;
const merchantStatuses = ["draft", "active", "paused", "archived"] as const;

const createMerchantSchema = z.object({
  slug: z.string().trim().toLowerCase().min(2).max(80).regex(slugRegex),
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().max(80).nullable().optional(),
  status: z.enum(merchantStatuses).optional().default("active"),
  stamp_target: z.number().int().min(2).max(50).optional().default(10),
  reward_title: z.string().trim().min(1).max(140).optional().default("1 produit offert"),
  primary_color: z.string().regex(hexColorRegex).optional().default("#111827"),
  accent_color: z.string().regex(hexColorRegex).optional().default("#F59E0B"),
  text_color: z.string().regex(hexColorRegex).optional().default("#FFFFFF"),
});

const updateMerchantSchema = z.object({
  id: z.string().regex(uuidRegex),
  name: z.string().trim().min(1).max(120).optional(),
  status: z.enum(merchantStatuses).optional(),
  stamp_target: z.number().int().min(2).max(50).optional(),
  reward_title: z.string().trim().min(1).max(140).optional(),
});

const merchantColumns =
  "id, slug, name, category, status, primary_color, accent_color, text_color, stamp_target, reward_title, city, postal_code, country, created_at, updated_at";

export interface AdminMerchantDto {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  status: string;
  primary_color: string;
  accent_color: string;
  text_color: string;
  stamp_target: number;
  reward_title: string;
  city: string | null;
  postal_code: string | null;
  country: string;
  created_at: string;
  updated_at: string;
  cards_count: number;
  members_count: number;
}

export async function GET(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const { admin } = guard.context;
  const { data: merchants, error: merchantsError } = await admin
    .from("merchants")
    .select(merchantColumns)
    .order("created_at", { ascending: false })
    .limit(200);

  if (merchantsError) {
    console.error("Unable to load merchants for admin.", merchantsError);
    return noStoreJson({ error: fr.admin.merchantLoadError }, 500);
  }

  const rows = merchants ?? [];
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
    cards_count: cardCounts.get(m.id) ?? 0,
    members_count: memberCounts.get(m.id) ?? 0,
  }));

  return noStoreJson({ merchants: result });
}

export async function POST(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const rawBody = await request.json().catch(() => null);
  const parsed = createMerchantSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const { data, error } = await guard.context.admin
    .from("merchants")
    .insert({
      slug: parsed.data.slug,
      name: parsed.data.name,
      category: parsed.data.category ?? null,
      status: parsed.data.status,
      stamp_target: parsed.data.stamp_target,
      reward_title: parsed.data.reward_title,
      primary_color: parsed.data.primary_color,
      accent_color: parsed.data.accent_color,
      text_color: parsed.data.text_color,
    })
    .select(merchantColumns)
    .single();

  if (error || !data) {
    console.error("Unable to create merchant.", error);
    return noStoreJson({ error: fr.admin.merchantSaveError }, error?.code === "23505" ? 409 : 500);
  }

  return noStoreJson(
    {
      merchant: {
        ...data,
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
  const updatePayload: Partial<{
    name: string;
    status: string;
    stamp_target: number;
    reward_title: string;
  }> = {};
  if (fields.name !== undefined) updatePayload.name = fields.name;
  if (fields.status !== undefined) updatePayload.status = fields.status;
  if (fields.stamp_target !== undefined) updatePayload.stamp_target = fields.stamp_target;
  if (fields.reward_title !== undefined) updatePayload.reward_title = fields.reward_title;

  if (Object.keys(updatePayload).length === 0) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  const { data, error } = await guard.context.admin
    .from("merchants")
    .update(updatePayload)
    .eq("id", id)
    .select(merchantColumns)
    .maybeSingle();

  if (error) {
    console.error("Unable to update merchant.", error);
    return noStoreJson({ error: fr.admin.merchantSaveError }, 500);
  }

  if (!data) {
    return noStoreJson({ error: fr.admin.notFound }, 404);
  }

  return noStoreJson({ merchant: data });
}
