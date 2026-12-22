import { z } from "zod";
import { fr } from "@/lib/i18n";
import { noStoreJson, requireOwnerOrAdmin } from "@/lib/supabase/guards";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;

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

const updateMerchantSchema = z.object({
  merchantId: z.string().regex(uuidRegex),
  name: z.string().trim().min(1).max(120).optional(),
  category: optionalText(80),
  logo_url: optionalUrl,
  primary_color: z.string().regex(hexColorRegex).optional(),
  accent_color: z.string().regex(hexColorRegex).optional(),
  text_color: z.string().regex(hexColorRegex).optional(),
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

const merchantSelectColumns =
  "id, slug, name, category, status, logo_url, primary_color, accent_color, text_color, stamp_target, reward_title, reward_description, address, city, postal_code, country, phone, website_url, google_review_url, created_at, updated_at";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const requestedMerchantId = url.searchParams.get("merchantId")?.trim() || null;

  if (requestedMerchantId && !uuidRegex.test(requestedMerchantId)) {
    return noStoreJson({ error: fr.owner.invalidPayload }, 400);
  }

  const guard = await requireOwnerOrAdmin(request, requestedMerchantId);
  if (!guard.ok) return guard.response;

  const { admin, isPlatformAdmin, ownerMerchantIds } = guard.context;

  let query = admin
    .from("merchants")
    .select(merchantSelectColumns)
    .order("name", { ascending: true })
    .limit(100);

  if (requestedMerchantId) {
    query = query.eq("id", requestedMerchantId);
  } else if (!isPlatformAdmin) {
    query = query.in("id", ownerMerchantIds);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Unable to load owner merchants.", error);
    return noStoreJson({ error: fr.owner.merchantLoadError }, 500);
  }

  return noStoreJson({
    merchants: data ?? [],
    isPlatformAdmin,
  });
}

export async function PATCH(request: Request) {
  const rawBody = await request.json().catch(() => null);
  const parsed = updateMerchantSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.owner.invalidPayload }, 400);
  }

  const { merchantId, ...fields } = parsed.data;
  const guard = await requireOwnerOrAdmin(request, merchantId);
  if (!guard.ok) return guard.response;

  const updatePayload: Partial<{
    name: string;
    category: string | null;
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
    phone: string | null;
    website_url: string | null;
    google_review_url: string | null;
  }> = {};
  if (fields.name !== undefined) updatePayload.name = fields.name;
  if (fields.category !== undefined) updatePayload.category = fields.category;
  if (fields.logo_url !== undefined) updatePayload.logo_url = fields.logo_url;
  if (fields.primary_color !== undefined) updatePayload.primary_color = fields.primary_color;
  if (fields.accent_color !== undefined) updatePayload.accent_color = fields.accent_color;
  if (fields.text_color !== undefined) updatePayload.text_color = fields.text_color;
  if (fields.stamp_target !== undefined) updatePayload.stamp_target = fields.stamp_target;
  if (fields.reward_title !== undefined) updatePayload.reward_title = fields.reward_title;
  if (fields.reward_description !== undefined)
    updatePayload.reward_description = fields.reward_description;
  if (fields.address !== undefined) updatePayload.address = fields.address;
  if (fields.city !== undefined) updatePayload.city = fields.city;
  if (fields.postal_code !== undefined) updatePayload.postal_code = fields.postal_code;
  if (fields.phone !== undefined) updatePayload.phone = fields.phone;
  if (fields.website_url !== undefined) updatePayload.website_url = fields.website_url;
  if (fields.google_review_url !== undefined)
    updatePayload.google_review_url = fields.google_review_url;

  if (Object.keys(updatePayload).length === 0) {
    return noStoreJson({ error: fr.owner.invalidPayload }, 400);
  }

  const { data, error } = await guard.context.admin
    .from("merchants")
    .update(updatePayload)
    .eq("id", merchantId)
    .select(merchantSelectColumns)
    .maybeSingle();

  if (error) {
    console.error("Unable to update merchant settings.", error);
    return noStoreJson({ error: fr.owner.merchantSaveError }, 500);
  }

  if (!data) {
    return noStoreJson({ error: fr.admin.notFound }, 404);
  }

  return noStoreJson({ merchant: data });
}
