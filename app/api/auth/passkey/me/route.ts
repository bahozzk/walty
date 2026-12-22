import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/auth/customer-session";
import { createAdminClient } from "@/lib/supabase/admin";

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET() {
  const session = await getCustomerSession();
  if (!session) {
    return noStoreJson({ error: "Authentication required." }, 401);
  }

  const admin = createAdminClient();
  const [{ data: customer, error: customerError }, { data: cards, error: cardsError }] = await Promise.all([
    admin
      .from("customers")
      .select("id, display_name, email")
      .eq("id", session.customerId)
      .maybeSingle(),
    admin
      .from("loyalty_cards")
      .select("token, merchant_id, stamps_count, rewards_available, rewards_redeemed")
      .eq("customer_id", session.customerId)
      .eq("status", "active"),
  ]);

  if (customerError || cardsError || !customer) {
    console.error("Unable to load authenticated customer profile.", customerError ?? cardsError);
    return noStoreJson({ error: "Unable to load customer session." }, 500);
  }

  return noStoreJson({
    customer: {
      id: customer.id,
      display_name: customer.display_name,
      email: customer.email,
    },
    cards: (cards ?? []).map((card) => ({
      token: card.token,
      merchant_id: card.merchant_id,
      stamps_count: card.stamps_count,
      rewards_available: card.rewards_available,
      rewards_redeemed: card.rewards_redeemed,
    })),
  });
}
