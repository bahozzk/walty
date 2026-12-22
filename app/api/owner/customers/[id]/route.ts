import { fr } from "@/lib/i18n";
import { noStoreJson, requireOwnerOrAdmin } from "@/lib/supabase/guards";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id || !uuidRegex.test(id)) {
    return noStoreJson({ error: fr.owner.invalidPayload }, 400);
  }

  const guard = await requireOwnerOrAdmin(request);
  if (!guard.ok) return guard.response;

  const { admin, isPlatformAdmin, ownerMerchantIds } = guard.context;

  // Verify the card belongs to a merchant this owner manages
  const { data: card, error: lookupError } = await admin
    .from("loyalty_cards")
    .select("id, merchant_id")
    .eq("id", id)
    .maybeSingle();

  if (lookupError) {
    console.error("Unable to look up card for deletion.", lookupError);
    return noStoreJson({ error: fr.cashier.deleteError }, 500);
  }

  if (!card) {
    return noStoreJson({ error: fr.cashier.cardMissing }, 404);
  }

  if (!isPlatformAdmin && !ownerMerchantIds.includes(card.merchant_id)) {
    return noStoreJson({ error: fr.cashier.forbidden }, 403);
  }

  const { error: deleteError } = await admin
    .from("loyalty_cards")
    .delete()
    .eq("id", card.id)
    .eq("merchant_id", card.merchant_id);

  if (deleteError) {
    console.error("Unable to delete loyalty card.", deleteError);
    return noStoreJson({ error: fr.cashier.deleteError }, 500);
  }

  return noStoreJson({ deleted: true });
}
