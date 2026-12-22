import {
  generateRegistrationOptions,
  type AuthenticatorTransport,
} from "@simplewebauthn/server";
import { isoUint8Array } from "@simplewebauthn/server/helpers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/customer-session";
import { getPasskeyRelyingParty, storeWebAuthnChallenge } from "@/lib/auth/passkey";
import { createAdminClient } from "@/lib/supabase/admin";

const optionsSchema = z
  .object({
    displayName: z.string().trim().min(1).max(120).optional(),
    cardToken: z.string().trim().regex(/^[a-z0-9_-]{8,128}$/i).optional(),
  })
  .strict()
  .default({});

export async function POST(request: Request) {
  const rawBody = await request.json().catch(() => ({}));
  const parsed = optionsSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid registration options request." }, { status: 400 });
  }

  let rp;
  try {
    rp = getPasskeyRelyingParty();
  } catch {
    return NextResponse.json({ error: "WebAuthn is not configured." }, { status: 503 });
  }

  const admin = createAdminClient();
  const session = await getCustomerSession();
  const sessionCustomerId = session?.customerId ?? null;

  let linkedCardId: string | null = null;
  let effectiveCustomerId: string | null = sessionCustomerId;
  if (parsed.data.cardToken) {
    const { data: card, error: cardError } = await admin
      .from("loyalty_cards")
      .select("id, customer_id, status")
      .eq("token", parsed.data.cardToken)
      .maybeSingle();

    if (cardError) {
      console.error("Unable to load loyalty card for passkey registration.", cardError);
      return NextResponse.json({ error: "Unable to verify loyalty card." }, { status: 500 });
    }
    if (!card || card.status !== "active") {
      return NextResponse.json({ error: "Loyalty card not found." }, { status: 404 });
    }
    if (card.customer_id && card.customer_id !== sessionCustomerId) {
      const { count: passkeyCount, error: passkeyCountError } = await admin
        .from("passkey_credentials")
        .select("id", { count: "exact", head: true })
        .eq("customer_id", card.customer_id);

      if (passkeyCountError) {
        console.error("Unable to check existing passkeys for loyalty card.", passkeyCountError);
        return NextResponse.json({ error: "Unable to verify loyalty card." }, { status: 500 });
      }
      if ((passkeyCount ?? 0) > 0) {
        return NextResponse.json({ error: "Card is already linked to another account." }, { status: 403 });
      }
      effectiveCustomerId = card.customer_id;
    }
    linkedCardId = card.id;
  }

  let existingDisplayName: string | null = null;
  let excludeCredentials: { id: string; transports?: AuthenticatorTransport[] }[] = [];

  if (effectiveCustomerId) {
    const [{ data: customer }, { data: credentials }] = await Promise.all([
      admin.from("customers").select("display_name").eq("id", effectiveCustomerId).maybeSingle(),
      admin
        .from("passkey_credentials")
        .select("credential_id, transports")
        .eq("customer_id", effectiveCustomerId),
    ]);

    existingDisplayName = customer?.display_name ?? null;
    excludeCredentials = (credentials ?? []).map((cred) => ({
      id: cred.credential_id,
      ...(cred.transports ? { transports: cred.transports as AuthenticatorTransport[] } : {}),
    }));
  }

  const webAuthnUserId = effectiveCustomerId ?? crypto.randomUUID();
  const resolvedDisplayName = parsed.data.displayName ?? existingDisplayName ?? "Client";
  const resolvedUserName = effectiveCustomerId ?? parsed.data.cardToken ?? resolvedDisplayName;

  const options = await generateRegistrationOptions({
    rpName: rp.rpName,
    rpID: rp.rpID,
    userID: isoUint8Array.fromUTF8String(webAuthnUserId),
    userName: resolvedUserName,
    userDisplayName: resolvedDisplayName,
    attestationType: "none",
    excludeCredentials,
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "preferred",
    },
  });

  await storeWebAuthnChallenge({
    challenge: options.challenge,
    purpose: "register",
    rpId: rp.rpID,
    customerId: effectiveCustomerId,
    metadata: {
      displayName: parsed.data.displayName ?? existingDisplayName ?? null,
      cardId: linkedCardId,
    },
  });

  return NextResponse.json(options, {
    headers: { "Cache-Control": "no-store" },
  });
}
