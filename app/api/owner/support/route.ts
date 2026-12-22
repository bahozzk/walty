import { z } from "zod";
import { fr } from "@/lib/i18n";
import { noStoreJson, requireOwnerOrAdmin } from "@/lib/supabase/guards";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const createSupportSchema = z.object({
  merchantId: z.string().regex(uuidRegex).nullable().optional(),
  category: z.enum(["branding", "reward", "colors", "info", "other"]).default("other"),
  subject: z.string().trim().min(2).max(160),
  message: z.string().trim().min(5).max(2000),
});

function isMissingSupportTable(message: string | undefined): boolean {
  const hay = (message ?? "").toLowerCase();
  return (
    hay.includes("support_requests") &&
    (hay.includes("does not exist") || hay.includes("schema cache") || hay.includes("pgrst205"))
  );
}

export async function GET(request: Request) {
  const guard = await requireOwnerOrAdmin(request);
  if (!guard.ok) return guard.response;

  const { admin, isPlatformAdmin, userId } = guard.context;
  // Use untyped query because support_requests is an additive Step 7 migration table
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;
  let query = db
    .from("support_requests")
    .select("id, merchant_id, user_id, category, subject, message, status, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (!isPlatformAdmin) {
    query = query.eq("user_id", userId);
  }

  const { data, error } = await query;
  if (error) {
    if (isMissingSupportTable(error.message)) {
      return noStoreJson({ requests: [], migrationMissing: true }, 200);
    }
    console.error("Unable to load support requests.", error);
    return noStoreJson({ error: fr.supportRequest.error }, 500);
  }

  return noStoreJson({ requests: data ?? [], migrationMissing: false });
}

export async function POST(request: Request) {
  const rawBody = await request.json().catch(() => null);
  const parsed = createSupportSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.owner.invalidPayload }, 400);
  }

  const { merchantId, category, subject, message } = parsed.data;
  const guard = await requireOwnerOrAdmin(request, merchantId ?? null);
  if (!guard.ok) return guard.response;

  const { admin, userId } = guard.context;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;
  const { data, error } = await db
    .from("support_requests")
    .insert({
      merchant_id: merchantId ?? null,
      user_id: userId,
      category,
      subject,
      message,
      status: "open",
    })
    .select("id, merchant_id, category, subject, message, status, created_at")
    .single();

  if (error) {
    if (isMissingSupportTable(error.message)) {
      return noStoreJson(
        { error: fr.supportRequest.migrationMissing, migrationMissing: true },
        503,
      );
    }
    console.error("Unable to save support request.", error);
    return noStoreJson({ error: fr.supportRequest.error }, 500);
  }

  return noStoreJson({ request: data }, 201);
}
