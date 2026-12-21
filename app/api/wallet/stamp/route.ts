import { after, NextResponse } from "next/server";
import { z } from "zod";
import { fr } from "@/lib/i18n";
import { authenticateStaff } from "@/lib/supabase/staff";
import { buildCardImageUrl, deleteCard, sendNotification, updateCard } from "@/lib/wallet/google";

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

  if (parsed.data.action === "delete") {
    const { data: card, error: cardError } = await auth.admin
      .from("loyalty_cards")
      .select("id, merchant_id, wallet_platform, google_object_id")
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

    if (card.wallet_platform === "google" && card.google_object_id) {
      try {
        await deleteCard(card.google_object_id);
      } catch (error) {
        console.error("Unable to expire Google Wallet object for loyalty card.", error);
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

  // apply_loyalty_event atomically locks the card, verifies staff membership, validates rules, and writes stamp_events.
  const { data: updatedRows, error: updateError } = await auth.admin.rpc("apply_loyalty_event", {
    p_card_id: parsed.data.cardId,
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

  const updatedCard = Array.isArray(updatedRows) ? updatedRows[0] : updatedRows;
  if (!updatedCard) {
    return NextResponse.json({ error: fr.cashier.stampSaveError }, { status: 500 });
  }

  const shouldSyncGoogleWallet =
    updatedCard.wallet_platform === "google" && Boolean(updatedCard.google_object_id);
  let walletSyncQueued = false;

  if (shouldSyncGoogleWallet) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (!appUrl || !URL.canParse(appUrl)) {
      console.error("Card updated but NEXT_PUBLIC_APP_URL is missing or invalid for Google Wallet sync.", {
        cardId: updatedCard.id,
      });
    } else {
      const { id: cardId, merchant_id: merchantId, google_object_id: googleObjectId, current_stamps: currentStamps } = updatedCard;
      const action = parsed.data.action;

      after(async () => {
        try {
          const { data: merchant, error: merchantError } = await auth.admin
            .from("merchants")
            .select("business_name, brand_color, stamps_required, reward_label")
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
              currentStamps,
              stampsRequired: merchant.stamps_required,
              businessName: merchant.business_name,
              brandColor: merchant.brand_color,
            },
            appUrl,
          );

          await updateCard(googleObjectId, {
            loyaltyPoints: {
              label: merchant.reward_label,
              balance: { string: `${currentStamps}/${merchant.stamps_required}` },
            },
            heroImage: {
              sourceUri: { uri: heroImageUrl },
              contentDescription: {
                defaultValue: { language: "fr", value: merchant.business_name },
              },
            },
          });

          if (action === "stamp" && currentStamps === merchant.stamps_required) {
            await sendNotification(
              googleObjectId,
              fr.wallet.milestoneHeader,
              fr.wallet.milestoneBody.replace("{businessName}", () => merchant.business_name),
            );
          }
        } catch (error) {
          console.error("Card updated but background Google Wallet sync failed.", {
            cardId,
            action,
            error,
          });
        }
      });

      walletSyncQueued = true;
    }
  }

  return NextResponse.json({
    card: updatedCard,
    walletSync: walletSyncQueued ? "queued" : "none",
  });
}
