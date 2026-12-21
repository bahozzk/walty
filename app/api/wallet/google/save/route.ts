import { NextResponse } from "next/server";
import { z } from "zod";
import { fr } from "@/lib/i18n";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSaveUrl } from "@/lib/wallet/google";

const registrationSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]{2,80}$/),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  postalCode: z.string().trim().regex(/^\d{5}$/),
  walletPlatform: z.enum(["google", "web_fallback"]).default("google"),
}).strict();

export async function POST(request: Request) {
  const parsed = registrationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: fr.errors.invalidRegistration }, { status: 400 });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!appUrl || !URL.canParse(appUrl)) {
    return NextResponse.json({ error: fr.api.appUrlNotConfigured }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data: merchant, error: merchantError } = await admin
    .from("merchants")
    .select("id, slug, business_name, brand_color, stamps_required, reward_label, google_class_id, logo_url")
    .eq("slug", parsed.data.slug)
    .maybeSingle();

  if (merchantError) {
    console.error("Unable to load merchant for registration.", merchantError);
    return NextResponse.json({ error: fr.api.cardCreateError }, { status: 500 });
  }
  if (!merchant) {
    return NextResponse.json({ error: fr.api.merchantUnavailable }, { status: 404 });
  }

  const qrToken = crypto.randomUUID();
  let objectId: string | null = null;
  let saveUrl: string | undefined;

  if (parsed.data.walletPlatform === "google") {
    const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID;
    if (!issuerId) {
      return NextResponse.json({ error: fr.api.walletNotConfigured }, { status: 503 });
    }

    objectId = `${issuerId}.${crypto.randomUUID().replaceAll("-", "")}`;
    try {
      saveUrl = createSaveUrl({
        issuerName: fr.brand.legalName,
        classId: merchant.google_class_id ?? `${issuerId}.walty_${merchant.slug.replace(/-/g, "_")}`,
        objectId,
        businessName: merchant.business_name,
        firstName: parsed.data.firstName,
        qrToken,
        currentStamps: 0,
        stampsRequired: merchant.stamps_required,
        rewardLabel: merchant.reward_label,
        brandColor: merchant.brand_color,
        logoUrl: merchant.logo_url,
      });
    } catch (error) {
      console.error("Unable to sign the Google Wallet save URL.", error);
      return NextResponse.json({ error: fr.errors.walletUnavailable }, { status: 503 });
    }
  }

  const { data: card, error: insertError } = await admin
    .from("loyalty_cards")
    .insert({
      merchant_id: merchant.id,
      first_name: parsed.data.firstName,
      last_name: parsed.data.lastName,
      postal_code: parsed.data.postalCode,
      qr_token: qrToken,
      wallet_platform: parsed.data.walletPlatform,
      google_object_id: objectId,
    })
    .select("qr_token")
    .single();

  if (insertError || !card) {
    console.error("Unable to create loyalty card.", insertError);
    return NextResponse.json({ error: fr.api.cardCreateError }, { status: 500 });
  }

  return NextResponse.json({
    saveUrl,
    cardUrl: new URL(`/card/${card.qr_token}`, appUrl).toString(),
  });
}
