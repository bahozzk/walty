import { NextResponse } from "next/server";
import { z } from "zod";
import { fr } from "@/lib/i18n";
import { authenticateStaff } from "@/lib/supabase/staff";
import { deleteCard, sendNotification, updateCard } from "@/lib/wallet/google";

export const runtime = "nodejs";

const actionSchema = z.object({
  cardId: z.string().uuid(),
  action: z.enum(["stamp", "undo", "reward_claim", "delete"]),
}).strict();

function eventError(message: string) {
  const errors: Record<string, { status: number; text: string }> = {
    CARD_NOT_FOUND: { status: 404, text: fr.cashier.cardMissing },
    STAFF_FORBIDDEN: { status: 403, text: fr.cashier.forbidden },
    DUPLICATE_STAMP: { status: 409, text: fr.cashier.duplicateWarning },
    NO_STAMP_TO_UNDO: { status: 409, text: fr.cashier.noStampToUndo },
    REWARD_REQUIRED: { status: 409, text: fr.cashier.rewardRequired },
    REWARD_NOT_READY: { status: 409, text: fr.cashier.rewardNotReady },
  };
  return errors[message];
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

  const { data: card, error: cardError } = await auth.admin
    .from("loyalty_cards")
    .select("id, merchant_id, wallet_platform, google_object_id, current_stamps")
    .eq("id", parsed.data.cardId)
    .maybeSingle();

  if (cardError) {
    console.error("Unable to load loyalty card for cashier action.", cardError);
    return NextResponse.json({ error: fr.cashier.cardLoadError }, { status: 500 });
  }
  if (!card) {
    return NextResponse.json({ error: fr.cashier.cardMissing }, { status: 404 });
  }

  const { data: membership, error: membershipError } = await auth.admin
    .from("staff_users")
    .select("user_id")
    .eq("user_id", auth.userId)
    .eq("merchant_id", card.merchant_id)
    .maybeSingle();

  if (membershipError) {
    console.error("Unable to verify cashier merchant membership.", membershipError);
    return NextResponse.json({ error: fr.cashier.permissionCheckError }, { status: 500 });
  }
  if (!membership) {
    return NextResponse.json({ error: fr.cashier.forbidden }, { status: 403 });
  }

  if (parsed.data.action === "delete") {
    if (card.wallet_platform === "google" && card.google_object_id) {
      try {
        await deleteCard(card.google_object_id);
      } catch (error) {
        console.error("Unable to delete Google Wallet object for loyalty card.", error);
        return NextResponse.json({ error: fr.cashier.walletDeleteError }, { status: 502 });
      }
    }

    const { error } = await auth.admin
      .from("loyalty_cards")
      .delete()
      .eq("id", card.id)
      .eq("merchant_id", card.merchant_id);

    if (error) {
      console.error("Unable to delete loyalty card.", error);
      return NextResponse.json({ error: fr.cashier.deleteError }, { status: 500 });
    }
    return NextResponse.json({ deleted: true });
  }

  const { data: updatedRows, error: updateError } = await auth.admin.rpc("apply_loyalty_event", {
    p_card_id: card.id,
    p_staff_id: auth.userId,
    p_event_type: parsed.data.action,
  });

  if (updateError) {
    const knownError = eventError(updateError.message);
    if (knownError) {
      return NextResponse.json({ error: knownError.text }, { status: knownError.status });
    }
    console.error("Unable to apply loyalty event.", updateError);
    return NextResponse.json({ error: fr.cashier.stampSaveError }, { status: 500 });
  }

  const updatedCard = updatedRows?.[0];
  if (!updatedCard) {
    return NextResponse.json({ error: fr.cashier.stampSaveError }, { status: 500 });
  }

  if (card.wallet_platform === "google" && card.google_object_id) {
    const { data: merchant, error: merchantError } = await auth.admin
      .from("merchants")
      .select("business_name, brand_color, stamps_required, reward_label")
      .eq("id", card.merchant_id)
      .single();

    if (merchantError) {
      console.error("Card updated but merchant data for wallet synchronization is unavailable.", merchantError);
      return NextResponse.json({ card: updatedCard, error: fr.cashier.cardSyncError }, { status: 502 });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL;
    if (!appUrl) {
      return NextResponse.json({ card: updatedCard, error: fr.cashier.appUrlMissing }, { status: 503 });
    }
    const heroImage = new URL("/api/card-image", appUrl);
    heroImage.searchParams.set("count", String(updatedCard.current_stamps));
    heroImage.searchParams.set("total", String(merchant.stamps_required));
    heroImage.searchParams.set("name", merchant.business_name);
    heroImage.searchParams.set("brand", merchant.business_name);
    heroImage.searchParams.set("color", merchant.brand_color);
    heroImage.searchParams.set("v", String(Date.now()));

    try {
      await updateCard(card.google_object_id, {
        loyaltyPoints: {
          label: merchant.reward_label,
          balance: { string: `${updatedCard.current_stamps}/${merchant.stamps_required}` },
        },
        heroImage: { sourceUri: { uri: heroImage.toString() } },
      });

      if (parsed.data.action === "stamp" && updatedCard.current_stamps === merchant.stamps_required) {
        await sendNotification(
          card.google_object_id,
          fr.wallet.milestoneHeader,
          fr.wallet.milestoneBody.replace("{businessName}", merchant.business_name),
        );
      }
    } catch (error) {
      console.error("Card updated but Google Wallet synchronization failed.", error);
      return NextResponse.json({ card: updatedCard, error: fr.cashier.walletSyncError }, { status: 502 });
    }
  }

  return NextResponse.json({ card: updatedCard });
}
