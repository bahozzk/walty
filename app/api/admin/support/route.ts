import { z } from "zod";
import { fr } from "@/lib/i18n";
import { noStoreJson, requirePlatformAdmin } from "@/lib/supabase/guards";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const supportStatuses = ["open", "in_progress", "resolved", "closed"] as const;

const updateSupportSchema = z.object({
  id: z.string().regex(uuidRegex),
  status: z.enum(supportStatuses),
});

interface SupportRequestRow {
  id: string;
  merchant_id: string | null;
  user_id: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

function isMissingSupportTable(message: string | undefined): boolean {
  const hay = (message ?? "").toLowerCase();
  return (
    hay.includes("support_requests") &&
    (hay.includes("does not exist") || hay.includes("schema cache") || hay.includes("pgrst205"))
  );
}

export async function GET(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const { admin } = guard.context;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;

  const { data, error } = await db
    .from("support_requests")
    .select("id, merchant_id, user_id, category, subject, message, status, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    if (isMissingSupportTable(error.message)) {
      return noStoreJson({ requests: [], migrationMissing: true }, 200);
    }
    console.error("Unable to load support requests for admin.", error);
    return noStoreJson({ error: fr.supportRequest.error }, 500);
  }

  const rows = (data ?? []) as SupportRequestRow[];
  const merchantIds = Array.from(
    new Set(rows.map((r) => r.merchant_id).filter((id): id is string => Boolean(id))),
  );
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
    requests: rows.map((r) => ({
      ...r,
      merchant_name: r.merchant_id ? (merchantNames.get(r.merchant_id) ?? null) : null,
    })),
    migrationMissing: false,
  });
}

export async function PATCH(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const rawBody = await request.json().catch(() => null);
  const parsed = updateSupportSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.admin.invalidPayload }, 400);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = guard.context.admin as any;
  const { data, error } = await db
    .from("support_requests")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id)
    .select("id, merchant_id, user_id, category, subject, message, status, created_at")
    .maybeSingle();

  if (error) {
    if (isMissingSupportTable(error.message)) {
      return noStoreJson(
        { error: fr.supportRequest.migrationMissing, migrationMissing: true },
        503,
      );
    }
    console.error("Unable to update support request.", error);
    return noStoreJson({ error: fr.supportRequest.error }, 500);
  }

  if (!data) {
    return noStoreJson({ error: fr.admin.notFound }, 404);
  }

  return noStoreJson({ request: data });
}
