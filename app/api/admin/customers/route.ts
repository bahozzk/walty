import { fr } from "@/lib/i18n";
import { noStoreJson, requirePlatformAdmin } from "@/lib/supabase/guards";

const maxQueryLength = 80;
const maxReturnedCustomers = 200;

export interface AdminCustomerDto {
  id: string;
  display_name: string | null;
  email: string | null;
  phone: string | null;
  locale: string;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
  cards_count: number;
}

export async function GET(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const rawQuery = (url.searchParams.get("q") ?? "").trim().slice(0, maxQueryLength);
  const normalizedQuery = rawQuery.toLocaleLowerCase("fr-FR");

  const { admin } = guard.context;
  const { data: customers, error: customersError } = await admin
    .from("customers")
    .select("id, display_name, email, phone, locale, last_seen_at, created_at, updated_at")
    .order("created_at", { ascending: false })
    .limit(500);

  if (customersError) {
    console.error("Unable to load customers for admin.", customersError);
    return noStoreJson({ error: fr.admin.customersLoadError }, 500);
  }

  const rows = customers ?? [];
  const filtered = normalizedQuery
    ? rows.filter((c) => {
        const displayName = (c.display_name ?? "").toLocaleLowerCase("fr-FR");
        const email = (c.email ?? "").toLocaleLowerCase("fr-FR");
        const phone = (c.phone ?? "").toLocaleLowerCase("fr-FR");
        return (
          displayName.includes(normalizedQuery) ||
          email.includes(normalizedQuery) ||
          phone.includes(normalizedQuery)
        );
      })
    : rows;

  const sliced = filtered.slice(0, maxReturnedCustomers);
  const customerIds = sliced.map((c) => c.id);

  const cardCounts = new Map<string, number>();
  if (customerIds.length > 0) {
    const { data: cardRows, error: cardsError } = await admin
      .from("loyalty_cards")
      .select("customer_id")
      .in("customer_id", customerIds);

    if (cardsError) {
      console.error("Unable to count customer cards for admin.", cardsError);
      return noStoreJson({ error: fr.admin.customersLoadError }, 500);
    }

    for (const row of cardRows ?? []) {
      if (row.customer_id) {
        cardCounts.set(row.customer_id, (cardCounts.get(row.customer_id) ?? 0) + 1);
      }
    }
  }

  const result: AdminCustomerDto[] = sliced.map((c) => ({
    ...c,
    cards_count: cardCounts.get(c.id) ?? 0,
  }));

  return noStoreJson({
    customers: result,
    total: filtered.length,
  });
}
