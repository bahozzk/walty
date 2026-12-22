import { fr } from "@/lib/i18n";
import { noStoreJson, requireOwnerOrAdmin } from "@/lib/supabase/guards";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maxQueryLength = 80;
const maxReturnedCustomers = 200;

export interface OwnerCustomerDto {
  card_id: string;
  merchant_id: string;
  customer_id: string | null;
  customer_display_name: string | null;
  token_preview: string;
  stamps_count: number;
  total_stamps_lifetime: number;
  rewards_available: number;
  rewards_redeemed: number;
  last_visit_at: string | null;
  status: string;
  created_at: string;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const merchantId = url.searchParams.get("merchantId")?.trim() || null;
  const rawQuery = (url.searchParams.get("q") ?? "").trim().slice(0, maxQueryLength);

  if (!merchantId || !uuidRegex.test(merchantId)) {
    return noStoreJson({ error: fr.owner.invalidPayload }, 400);
  }

  const guard = await requireOwnerOrAdmin(request, merchantId);
  if (!guard.ok) return guard.response;

  const { admin } = guard.context;
  const { data: cards, error: cardsError } = await admin
    .from("loyalty_cards")
    .select(
      "id, merchant_id, customer_id, token, stamps_count, total_stamps_lifetime, rewards_available, rewards_redeemed, last_visit_at, status, created_at",
    )
    .eq("merchant_id", merchantId)
    .order("last_visit_at", { ascending: false, nullsFirst: false })
    .limit(500);

  if (cardsError) {
    console.error("Unable to load merchant customers.", cardsError);
    return noStoreJson({ error: fr.owner.customersLoadError }, 500);
  }

  const rawCards = cards ?? [];
  const customerIds = Array.from(
    new Set(rawCards.map((c) => c.customer_id).filter((id): id is string => Boolean(id))),
  );

  const customerNames = new Map<string, string | null>();
  if (customerIds.length > 0) {
    const { data: customers, error: customersError } = await admin
      .from("customers")
      .select("id, display_name")
      .in("id", customerIds);

    if (customersError) {
      console.error("Unable to load customer names for owner.", customersError);
      return noStoreJson({ error: fr.owner.customersLoadError }, 500);
    }

    for (const customer of customers ?? []) {
      customerNames.set(customer.id, customer.display_name);
    }
  }

  const normalizedQuery = rawQuery.toLocaleLowerCase("fr-FR");
  const mapped: OwnerCustomerDto[] = rawCards.map((c) => ({
    card_id: c.id,
    merchant_id: c.merchant_id,
    customer_id: c.customer_id,
    customer_display_name: c.customer_id ? (customerNames.get(c.customer_id) ?? null) : null,
    token_preview: c.token.slice(0, 12),
    stamps_count: c.stamps_count,
    total_stamps_lifetime: c.total_stamps_lifetime,
    rewards_available: c.rewards_available,
    rewards_redeemed: c.rewards_redeemed,
    last_visit_at: c.last_visit_at,
    status: c.status,
    created_at: c.created_at,
  }));

  const filtered = normalizedQuery
    ? mapped.filter((row) => {
        const displayName = (row.customer_display_name ?? "").toLocaleLowerCase("fr-FR");
        const token = row.token_preview.toLocaleLowerCase("fr-FR");
        return displayName.includes(normalizedQuery) || token.includes(normalizedQuery);
      })
    : mapped;

  return noStoreJson({
    customers: filtered.slice(0, maxReturnedCustomers),
    total: filtered.length,
  });
}
