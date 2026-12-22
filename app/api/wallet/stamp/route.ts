import { after, NextResponse } from "next/server";
import { z } from "zod";
import { getAppUrl } from "@/lib/config/env";
import { fr } from "@/lib/i18n";
import { authenticateStaff } from "@/lib/supabase/staff";
import { buildCardImageUrl, deleteCard, sendNotification, updateCard } from "@/lib/wallet/google";

const actionSchema = z.object({
  cardId: z.string().uuid(),
  action: z.enum(["stamp_add", "stamp_remove", "reward_redeem", "delete", "stamp", "undo", "reward_claim"]),
  amount: z.number().int().min(1).max(50).default(1),
  note: z.string().trim().max(240).optional(),
  source: z.enum(["web", "pos_scan", "qr_self", "admin", "wallet"]).default("pos_scan"),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
}).strict();

type StampRpcEventType = "stamp_add" | "stamp_remove" | "reward_redeem";

interface ApplyStampEventResult {
  duplicate: boolean;
  event_id: string;
  card_id: string;
  stamps_count: number;
  rewards_available: number;
  rewards_redeemed: number;
  stamp_target: number;
  rewards_earned_now: number;
}

function mapActionToEventType(action: Exclude<z.infer<typeof actionSchema>["action"], "delete">): StampRpcEventType {
  switch (action) {
    case "stamp":
      return "stamp_add";
    case "undo":
      return "stamp_remove";
    case "reward_claim":
      return "reward_redeem";
    default:
      return action;
  }
}

function mapRpcError(message: string): { status: number; text: string } | undefined {
  const normalized = message.trim().toLowerCase();
  const errors: Record<string, { status: number; text: string }> = {
    forbidden: { status: 403, text: fr.cashier.forbidden },
    card_not_found: { status: 404, text: fr.cashier.cardMissing },
    merchant_not_found: { status: 404, text: fr.api.merchantUnavailable },
    card_not_active: { status: 409, text: fr.cashier.actionError },
    not_enough_rewards: { status: 409, text: fr.cashier.rewardNotReady },
    idempotency_key_conflict: { status: 409, text: fr.cashier.duplicateWarning },
    invalid_event_type: { status: 400, text: fr.cashier.invalidAction },
    invalid_amount: { status: 400, text: fr.cashier.invalidAction },
    invalid_source: { status: 400, text: fr.cashier.invalidAction },
  };
  return errors[normalized];
}

export async function POST(request: Request) {
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: fr.cashier.invalidAction }, { status: 400 });
  }

  const auth = await authenticateStaff(request);
  if (!auth) {
    return NextResponse.json({ error: fr.cashier.loginRequired }, { status: 401 });
  }

  if (parsed.data.action === "delete") {
    const { data: card, error: cardError } = await auth.admin
      .from("loyalty_cards")
      .select("id, merchant_id, google_wallet_object_id")
      .eq("id", parsed.data.cardId)
      .maybeSingle();

    if (cardError) {
      console.error("Unable to load loyalty card for cashier delete.", cardError);
      return NextResponse.json({ error: fr.cashier.cardLoadError }, { status: 500 });
    }
    if (!card) {
      return NextResponse.json({ error: fr.cashier.cardMissing }, { status: 404 });
    }

    const [{ data: isAdmin, error: adminErr }, { data: isMember, error: memberErr }] = await Promise.all([
      auth.userClient.rpc("is_platform_admin"),
      auth.userClient.rpc("is_merchant_member", {
        p_merchant_id: card.merchant_id,
        p_roles: ["owner", "cashier"],
      }),
    ]);

    if (adminErr || memberErr) {
      console.error("Unable to verify cashier merchant membership.", adminErr ?? memberErr);
      return NextResponse.json({ error: fr.cashier.permissionCheckError }, { status: 500 });
    }
    if (!isAdmin && !isMember) {
      return NextResponse.json({ error: fr.cashier.forbidden }, { status: 403 });
    }

    if (card.google_wallet_object_id) {
      try {
        await deleteCard(card.google_wallet_object_id);
      } catch (error) {
        console.error("Unable to expire Google Wallet object for loyalty card.", error);
        return NextResponse.json({ error: fr.cashier.walletDeleteError }, { status: 502 });
      }
    }

    const { error: deleteError } = await auth.admin
      .from("loyalty_cards")
      .delete()
      .eq("id", card.id)
      .eq("merchant_id", card.merchant_id);

    if (deleteError) {
      console.error("Unable to delete loyalty card.", deleteError);
      return NextResponse.json({ error: fr.cashier.deleteError }, { status: 500 });
    }
    return NextResponse.json({ deleted: true });
  }

  const eventType = mapActionToEventType(parsed.data.action);

  // Run apply_stamp_event with the user-scoped client so Postgres enforces RLS/membership and records auth.uid().
  const { data: rpcData, error: rpcError } = await auth.userClient.rpc("apply_stamp_event", {
    p_card_id: parsed.data.cardId,
    p_event_type: eventType,
    p_amount: parsed.data.amount,
    p_note: parsed.data.note,
    p_source: parsed.data.source,
    p_idempotency_key: parsed.data.idempotencyKey,
  });

  if (rpcError) {
    const knownError = mapRpcError(rpcError.message);
    if (knownError) {
      return NextResponse.json({ error: knownError.text }, { status: knownError.status });
    }
    console.error("Unable to apply stamp event.", rpcError);
    return NextResponse.json({ error: fr.cashier.stampSaveError }, { status: 500 });
  }

  const rpcResult = rpcData as unknown as ApplyStampEventResult | null;
  if (!rpcResult) {
    return NextResponse.json({ error: fr.cashier.stampSaveError }, { status: 500 });
  }

  const { data: updatedCard, error: cardReloadError } = await auth.admin
    .from("loyalty_cards")
    .select(
      "id, merchant_id, token, stamps_count, rewards_available, rewards_redeemed, last_visit_at, status, customer_id, google_wallet_object_id",
    )
    .eq("id", rpcResult.card_id)
    .single();

  if (cardReloadError || !updatedCard) {
    console.error("Stamp event applied but card reload failed.", cardReloadError);
    return NextResponse.json({ error: fr.cashier.stampSaveError }, { status: 500 });
  }

  let customerDisplayName: string | null = null;
  if (updatedCard.customer_id) {
    const { data: customer } = await auth.admin
      .from("customers")
      .select("display_name")
      .eq("id", updatedCard.customer_id)
      .maybeSingle();
    customerDisplayName = customer?.display_name ?? null;
  }

  const shouldSyncGoogleWallet = !rpcResult.duplicate && Boolean(updatedCard.google_wallet_object_id);
  let walletSyncQueued = false;

  if (shouldSyncGoogleWallet && updatedCard.google_wallet_object_id) {
    let appUrl = "";
    try {
      appUrl = getAppUrl();
    } catch {
      console.error("Card updated but NEXT_PUBLIC_APP_URL is missing for Google Wallet sync.", {
        cardId: updatedCard.id,
      });
    }

    if (appUrl && URL.canParse(appUrl)) {
      const cardId = updatedCard.id;
      const merchantId = updatedCard.merchant_id;
      const googleObjectId = updatedCard.google_wallet_object_id;
      const stampsCount = updatedCard.stamps_count;
      const rewardsEarnedNow = rpcResult.rewards_earned_now;

      after(async () => {
        try {
          const { data: merchant, error: merchantError } = await auth.admin
            .from("merchants")
            .select("name, primary_color, stamp_target, reward_title")
            .eq("id", merchantId)
            .single();

          if (merchantError || !merchant) {
            console.error("Card updated but merchant data for wallet sync is unavailable.", {
              cardId,
              merchantId,
              error: merchantError,
            });
            return;
          }

          const heroImageUrl = buildCardImageUrl(
            {
              currentStamps: stampsCount,
              stampsRequired: merchant.stamp_target,
              businessName: merchant.name,
              brandColor: merchant.primary_color,
            },
            appUrl,
          );

          await updateCard(googleObjectId, {
            loyaltyPoints: {
              label: merchant.reward_title,
              balance: { string: `${stampsCount}/${merchant.stamp_target}` },
            },
            heroImage: {
              sourceUri: { uri: heroImageUrl },
              contentDescription: {
                defaultValue: { language: "fr", value: merchant.name },
              },
            },
          });

          if (eventType === "stamp_add" && rewardsEarnedNow > 0) {
            await sendNotification(
              googleObjectId,
              fr.wallet.milestoneHeader,
              fr.wallet.milestoneBody.replace("{businessName}", () => merchant.name),
            );
          }
        } catch (error) {
          console.error("Card updated but background Google Wallet sync failed.", {
            cardId,
            eventType,
            error,
          });
        }
      });

      walletSyncQueued = true;
    }
  }

  return NextResponse.json({
    card: {
      id: updatedCard.id,
      merchant_id: updatedCard.merchant_id,
      token: updatedCard.token,
      stamps_count: updatedCard.stamps_count,
      rewards_available: updatedCard.rewards_available,
      rewards_redeemed: updatedCard.rewards_redeemed,
      last_visit_at: updatedCard.last_visit_at,
      status: updatedCard.status,
      customer_display_name: customerDisplayName,
    },
    result: rpcResult,
    walletSyncQueued,
  });
}
