import { NextResponse } from "next/server";
import { fr } from "@/lib/i18n";
import { authenticateStaff } from "@/lib/supabase/staff";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tokenRegex = /^[a-z0-9_-]{8,128}$/i;
const maxQueryLength = 80;
const maxReturnedCards = 50;

export interface MerchantSummaryDto {
  id: string;
  slug: string;
  name: string;
  primary_color: string;
  stamp_target: number;
  reward_title: string;
}

export interface MerchantCardDto {
  id: string;
  merchant_id: string;
  token: string;
  stamps_count: number;
  rewards_available: number;
  rewards_redeemed: number;
  last_visit_at: string | null;
  status: string;
  customer_display_name: string | null;
}

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  const auth = await authenticateStaff(request);
  if (!auth) {
    return noStoreJson({ error: fr.cashier.loginRequired }, 401);
  }

  const url = new URL(request.url);
  const requestedMerchantId = url.searchParams.get("merchantId")?.trim() || null;
  const rawToken = url.searchParams.get("token")?.trim() || null;
  const rawQuery = (url.searchParams.get("q") ?? "").trim().slice(0, maxQueryLength);

  if (requestedMerchantId && !uuidRegex.test(requestedMerchantId)) {
    return noStoreJson({ error: fr.cashier.invalidAction }, 400);
  }
  if (rawToken && !tokenRegex.test(rawToken)) {
    return noStoreJson({ error: fr.cashier.noResults }, 400);
  }

  const [
    { data: isAdminData, error: adminCheckError },
    { data: memberships, error: membershipError },
  ] = await Promise.all([
    auth.userClient.rpc("is_platform_admin"),
    auth.userClient
      .from("merchant_members")
      .select("merchant_id")
      .eq("user_id", auth.userId)
      .eq("is_active", true)
      .in("role", ["owner", "cashier"]),
  ]);

  if (adminCheckError) {
    console.error("Unable to verify platform admin status.", adminCheckError);
    return noStoreJson({ error: fr.cashier.permissionCheckError }, 500);
  }
  if (membershipError) {
    console.error("Unable to load merchant memberships.", membershipError);
    return noStoreJson({ error: fr.cashier.permissionCheckError }, 500);
  }

  const isPlatformAdmin = Boolean(isAdminData);
  const memberMerchantIds = (memberships ?? []).map((row) => row.merchant_id);

  let authorizedMerchantIds: string[];
  if (requestedMerchantId) {
    if (!isPlatformAdmin && !memberMerchantIds.includes(requestedMerchantId)) {
      return noStoreJson({ error: fr.cashier.forbidden }, 403);
    }
    authorizedMerchantIds = [requestedMerchantId];
  } else if (memberMerchantIds.length > 0) {
    authorizedMerchantIds = memberMerchantIds;
  } else if (isPlatformAdmin) {
    const { data: allMerchants, error: allMerchantsError } = await auth.admin
      .from("merchants")
      .select("id")
      .limit(100);

    if (allMerchantsError) {
      console.error("Unable to load merchants for platform admin.", allMerchantsError);
      return noStoreJson({ error: fr.cashier.searchError }, 500);
    }
    authorizedMerchantIds = (allMerchants ?? []).map((m) => m.id);
  } else {
    return noStoreJson({ merchants: [], cards: [] });
  }

  if (authorizedMerchantIds.length === 0) {
    return noStoreJson({ merchants: [], cards: [] });
  }

  let cardQuery = auth.admin
    .from("loyalty_cards")
    .select(
      "id, merchant_id, token, stamps_count, rewards_available, rewards_redeemed, last_visit_at, status, customer_id",
    )
    .in("merchant_id", authorizedMerchantIds)
    .order("last_visit_at", { ascending: false, nullsFirst: false })
    .limit(rawToken ? 1 : 200);

  if (rawToken) {
    cardQuery = cardQuery.eq("token", rawToken);
  }

  const [
    { data: merchantsData, error: merchantsError },
    { data: cardsData, error: cardsError },
  ] = await Promise.all([
    auth.admin
      .from("merchants")
      .select("id, slug, name, primary_color, stamp_target, reward_title")
      .in("id", authorizedMerchantIds),
    cardQuery,
  ]);

  if (merchantsError) {
    console.error("Unable to load merchant summaries.", merchantsError);
    return noStoreJson({ error: fr.cashier.searchError }, 500);
  }

  if (cardsError) {
    console.error("Unable to load loyalty cards for merchant.", cardsError);
    return noStoreJson({ error: fr.cashier.searchError }, 500);
  }

  const merchants: MerchantSummaryDto[] = (merchantsData ?? []).map((m) => ({
    id: m.id,
    slug: m.slug,
    name: m.name,
    primary_color: m.primary_color,
    stamp_target: m.stamp_target,
    reward_title: m.reward_title,
  }));

  const rawCards = cardsData ?? [];
  const customerIds = Array.from(
    new Set(rawCards.map((c) => c.customer_id).filter((id): id is string => Boolean(id))),
  );

  const customerNames = new Map<string, string | null>();
  if (customerIds.length > 0) {
    const { data: customersData, error: customersError } = await auth.admin
      .from("customers")
      .select("id, display_name")
      .in("id", customerIds);

    if (customersError) {
      console.error("Unable to load customer display names.", customersError);
      return noStoreJson({ error: fr.cashier.searchError }, 500);
    }
    for (const customer of customersData ?? []) {
      customerNames.set(customer.id, customer.display_name);
    }
  }

  const normalizedQuery = rawQuery.toLocaleLowerCase("fr-FR");
  const mappedCards: MerchantCardDto[] = rawCards.map((c) => ({
    id: c.id,
    merchant_id: c.merchant_id,
    token: c.token,
    stamps_count: c.stamps_count,
    rewards_available: c.rewards_available,
    rewards_redeemed: c.rewards_redeemed,
    last_visit_at: c.last_visit_at,
    status: c.status,
    customer_display_name: c.customer_id ? (customerNames.get(c.customer_id) ?? null) : null,
  }));

  const filteredCards = normalizedQuery
    ? mappedCards.filter((card) => {
        const displayName = (card.customer_display_name ?? "").toLocaleLowerCase("fr-FR");
        const token = card.token.toLocaleLowerCase("fr-FR");
        const id = card.id.toLocaleLowerCase("fr-FR");
        return (
          displayName.includes(normalizedQuery) ||
          token.includes(normalizedQuery) ||
          id.includes(normalizedQuery)
        );
      })
    : mappedCards;

  return noStoreJson({
    merchants,
    cards: filteredCards.slice(0, maxReturnedCards),
  });
}
