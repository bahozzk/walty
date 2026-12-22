import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppUrl } from "@/lib/config/env";
import { fr } from "@/lib/i18n";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSaveUrl } from "@/lib/wallet/google";

const slugSchema = z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).min(2).max(80);

const registrationSchema = z
  .object({
    slug: slugSchema.optional(),
    merchantSlug: slugSchema.optional(),
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().max(80).optional(),
    postalCode: z.string().trim().regex(/^\d{5}$/).optional(),
    email: z.string().trim().email().max(254).optional(),
    existingToken: z.string().trim().regex(/^[a-z0-9_-]{8,128}$/i).optional(),
    walletPlatform: z.enum(["google", "web_fallback"]).default("google"),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.slug && !data.merchantSlug) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Merchant slug is required.",
        path: ["slug"],
      });
    }
    if (!data.existingToken && !data.firstName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "First name is required for new cards.",
        path: ["firstName"],
      });
    }
  });

function generateCardToken(): string {
  return `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
}

function getBrandClassPrefix(): string {
  return fr.brand.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "app";
}

function buildDisplayName(firstName?: string, lastName?: string): string {
  return [firstName, lastName].filter(Boolean).join(" ").trim().slice(0, 120);
}

export async function POST(request: Request) {
  const parsed = registrationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: fr.errors.invalidRegistration }, { status: 400 });
  }

  const resolvedSlug = parsed.data.slug ?? parsed.data.merchantSlug;
  if (!resolvedSlug) {
    return NextResponse.json({ error: fr.errors.invalidRegistration }, { status: 400 });
  }

  let appUrl: string;
  try {
    appUrl = getAppUrl();
    if (!URL.canParse(appUrl)) {
      throw new Error("Invalid app URL.");
    }
  } catch {
    return NextResponse.json({ error: fr.api.appUrlNotConfigured }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data: merchant, error: merchantError } = await admin
    .from("merchants")
    .select("id, slug, name, primary_color, stamp_target, reward_title, google_wallet_class_id, logo_url")
    .eq("slug", resolvedSlug)
    .eq("status", "active")
    .maybeSingle();

  if (merchantError) {
    console.error("Unable to load merchant for registration.", merchantError);
    return NextResponse.json({ error: fr.api.cardCreateError }, { status: 500 });
  }
  if (!merchant) {
    return NextResponse.json({ error: fr.api.merchantUnavailable }, { status: 404 });
  }

  const displayName = buildDisplayName(parsed.data.firstName, parsed.data.lastName);
  const normalizedEmail = parsed.data.email?.toLowerCase();
  const isGoogleWallet = parsed.data.walletPlatform === "google";
  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID?.trim();

  if (isGoogleWallet && !issuerId) {
    return NextResponse.json({ error: fr.api.walletNotConfigured }, { status: 503 });
  }

  let card: {
    id: string;
    token: string;
    stamps_count: number;
    google_wallet_object_id: string | null;
  } | null = null;
  let customerId: string | null = null;
  let resolvedFirstName = parsed.data.firstName ?? "";

  // Reuse an existing active card when a matching token is supplied (never create a duplicate).
  if (parsed.data.existingToken) {
    const { data: existingCard, error: existingCardError } = await admin
      .from("loyalty_cards")
      .select("id, token, stamps_count, google_wallet_object_id, customer_id")
      .eq("merchant_id", merchant.id)
      .eq("token", parsed.data.existingToken)
      .eq("status", "active")
      .maybeSingle();

    if (existingCardError) {
      console.error("Unable to check existing loyalty card by token.", existingCardError);
      return NextResponse.json({ error: fr.api.cardCreateError }, { status: 500 });
    }
    if (!existingCard) {
      return NextResponse.json({ error: fr.cashier.cardMissing }, { status: 404 });
    }
    card = existingCard;
    customerId = existingCard.customer_id;

    if (!resolvedFirstName && customerId) {
      const { data: existingCustomer } = await admin
        .from("customers")
        .select("display_name")
        .eq("id", customerId)
        .maybeSingle();
      const firstWord = existingCustomer?.display_name?.trim().split(/\s+/)[0];
      if (firstWord) {
        resolvedFirstName = firstWord;
      }
    }
  }

  // Reuse existing customer (and their card for this merchant) when email matches.
  if (!card && normalizedEmail) {
    const { data: existingCustomer, error: customerLookupError } = await admin
      .from("customers")
      .select("id")
      .eq("email", normalizedEmail)
      .maybeSingle();

    if (customerLookupError) {
      console.error("Unable to look up customer by email.", customerLookupError);
      return NextResponse.json({ error: fr.api.cardCreateError }, { status: 500 });
    }

    if (existingCustomer) {
      customerId = existingCustomer.id;

      const { data: existingCard, error: cardLookupError } = await admin
        .from("loyalty_cards")
        .select("id, token, stamps_count, google_wallet_object_id")
        .eq("merchant_id", merchant.id)
        .eq("customer_id", customerId)
        .maybeSingle();

      if (cardLookupError) {
        console.error("Unable to look up existing card for customer.", cardLookupError);
        return NextResponse.json({ error: fr.api.cardCreateError }, { status: 500 });
      }
      if (existingCard) {
        card = existingCard;
      }
    }
  }

  const isNewCard = !card;
  const cardToken = card?.token ?? generateCardToken();
  const objectId =
    card?.google_wallet_object_id ??
    (isGoogleWallet && issuerId ? `${issuerId}.${crypto.randomUUID().replaceAll("-", "")}` : null);
  let saveUrl: string | undefined;

  if (isGoogleWallet && issuerId && objectId) {
    try {
      saveUrl = createSaveUrl({
        issuerName: fr.brand.legalName,
        classId:
          merchant.google_wallet_class_id ??
          `${issuerId}.${getBrandClassPrefix()}_${merchant.slug.replace(/-/g, "_")}`,
        objectId,
        businessName: merchant.name,
        firstName: resolvedFirstName || "Client",
        qrToken: cardToken,
        currentStamps: card?.stamps_count ?? 0,
        stampsRequired: merchant.stamp_target,
        rewardLabel: merchant.reward_title,
        brandColor: merchant.primary_color,
        logoUrl: merchant.logo_url,
      });
    } catch (error) {
      console.error("Unable to sign the Google Wallet save URL.", error);
      return NextResponse.json({ error: fr.errors.walletUnavailable }, { status: 503 });
    }
  }

  if (isNewCard) {
    if (!customerId) {
      const { data: newCustomer, error: customerInsertError } = await admin
        .from("customers")
        .insert({
          display_name: displayName,
          email: normalizedEmail ?? null,
          locale: "fr",
          last_seen_at: new Date().toISOString(),
        })
        .select("id")
        .single();

      if (customerInsertError || !newCustomer) {
        console.error("Unable to create customer.", customerInsertError);
        return NextResponse.json({ error: fr.api.cardCreateError }, { status: 500 });
      }
      customerId = newCustomer.id;
    }

    const { data: insertedCard, error: insertError } = await admin
      .from("loyalty_cards")
      .insert({
        merchant_id: merchant.id,
        customer_id: customerId,
        token: cardToken,
        google_wallet_object_id: objectId,
      })
      .select("id, token, stamps_count, google_wallet_object_id")
      .single();

    if (insertError || !insertedCard) {
      console.error("Unable to create loyalty card.", insertError);
      return NextResponse.json({ error: fr.api.cardCreateError }, { status: 500 });
    }
    card = insertedCard;

    const { error: eventError } = await admin.from("stamp_events").insert({
      card_id: insertedCard.id,
      merchant_id: merchant.id,
      event_type: "card_created",
      stamps_delta: 0,
      rewards_delta: 0,
      stamps_after: 0,
      rewards_after: 0,
      source: isGoogleWallet ? "wallet" : "web",
    });

    if (eventError) {
      console.error("Unable to record card_created stamp event.", eventError);
    }
  } else if (card && isGoogleWallet && objectId && !card.google_wallet_object_id) {
    const { error: updateError } = await admin
      .from("loyalty_cards")
      .update({ google_wallet_object_id: objectId })
      .eq("id", card.id);

    if (updateError) {
      console.error("Unable to attach Google Wallet object ID to existing card.", updateError);
    }
  }

  return NextResponse.json({
    saveUrl,
    cardUrl: new URL(`/card/${card!.token}`, appUrl).toString(),
  });
}
