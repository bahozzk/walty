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

export async function PATCH() {
  return noStoreJson({ error: fr.admin.forbidden }, 403);
}
