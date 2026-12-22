import { verifyRegistrationResponse, type RegistrationResponseJSON } from "@simplewebauthn/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachCustomerSessionCookie,
  createCustomerSession,
  getCustomerSession,
} from "@/lib/auth/customer-session";
import {
  consumeWebAuthnChallenge,
  encodePublicKey,
  extractChallengeFromClientData,
  getPasskeyRelyingParty,
} from "@/lib/auth/passkey";
import { createAdminClient } from "@/lib/supabase/admin";

const verifySchema = z
  .object({
    response: z
      .object({
        id: z.string().min(1),
        rawId: z.string().min(1),
        type: z.literal("public-key"),
        response: z
          .object({
            clientDataJSON: z.string().min(1),
            attestationObject: z.string().min(1),
            transports: z.array(z.string()).optional(),
          })
          .passthrough(),
      })
      .passthrough(),
    friendlyName: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export async function POST(request: Request) {
  const parsed = verifySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid registration verification payload." }, { status: 400 });
  }

  let rp;
  try {
    rp = getPasskeyRelyingParty();
  } catch {
    return NextResponse.json({ error: "WebAuthn is not configured." }, { status: 503 });
  }

  const expectedChallenge = extractChallengeFromClientData(parsed.data.response.response.clientDataJSON);
  if (!expectedChallenge) {
    return NextResponse.json({ error: "Invalid client data challenge." }, { status: 400 });
  }

  const consumed = await consumeWebAuthnChallenge({
    challenge: expectedChallenge,
    purpose: "register",
    rpId: rp.rpID,
  });

  if (!consumed) {
    return NextResponse.json({ error: "Challenge is invalid, expired, or already used." }, { status: 400 });
  }

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: parsed.data.response as unknown as RegistrationResponseJSON,
      expectedChallenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
    });
  } catch (error) {
    console.error("Passkey registration verification failed.", error);
    return NextResponse.json({ error: "Passkey verification failed." }, { status: 400 });
  }

  if (!verification.verified || !verification.registrationInfo) {
    return NextResponse.json({ error: "Passkey verification failed." }, { status: 400 });
  }

  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const { data: duplicateCredential } = await admin
    .from("passkey_credentials")
    .select("id")
    .eq("credential_id", credential.id)
    .maybeSingle();

  if (duplicateCredential) {
    return NextResponse.json({ error: "This passkey is already registered." }, { status: 409 });
  }

  const metadata =
    consumed.metadata && typeof consumed.metadata === "object" && !Array.isArray(consumed.metadata)
      ? (consumed.metadata as { displayName?: string | null; cardId?: string | null })
      : {};

  let customerId = consumed.customer_id;
  let customerDisplayName: string | null = metadata.displayName ?? null;

  if (customerId) {
    const session = await getCustomerSession();
    if (!session || session.customerId !== customerId) {
      const { count: passkeyCount, error: passkeyCountError } = await admin
        .from("passkey_credentials")
        .select("id", { count: "exact", head: true })
        .eq("customer_id", customerId);

      if (passkeyCountError) {
        console.error("Unable to check existing passkeys during verification.", passkeyCountError);
        return NextResponse.json({ error: "Unable to verify loyalty card." }, { status: 500 });
      }
      if ((passkeyCount ?? 0) > 0) {
        return NextResponse.json({ error: "Card is already linked to another account." }, { status: 403 });
      }
    }

    const { data: existingCustomer, error: customerError } = await admin
      .from("customers")
      .update({ last_seen_at: nowIso })
      .eq("id", customerId)
      .select("id, display_name")
      .maybeSingle();

    if (customerError || !existingCustomer) {
      return NextResponse.json({ error: "Customer account not found." }, { status: 404 });
    }
    customerDisplayName = existingCustomer.display_name;
  } else {
    const { data: createdCustomer, error: createCustomerError } = await admin
      .from("customers")
      .insert({
        display_name: customerDisplayName,
        locale: "fr",
        last_seen_at: nowIso,
      })
      .select("id, display_name")
      .single();

    if (createCustomerError || !createdCustomer) {
      console.error("Unable to create customer during passkey registration.", createCustomerError);
      return NextResponse.json({ error: "Unable to create customer account." }, { status: 500 });
    }
    customerId = createdCustomer.id;
    customerDisplayName = createdCustomer.display_name;
  }

  const { error: credInsertError } = await admin.from("passkey_credentials").insert({
    customer_id: customerId,
    credential_id: credential.id,
    public_key: encodePublicKey(credential.publicKey),
    counter: credential.counter,
    device_type: credentialDeviceType,
    backed_up: credentialBackedUp,
    transports: credential.transports ?? null,
    friendly_name: parsed.data.friendlyName ?? null,
    last_used_at: nowIso,
  });

  if (credInsertError) {
    console.error("Unable to save passkey credential.", credInsertError);
    return NextResponse.json({ error: "Unable to save passkey credential." }, { status: 500 });
  }

  // Link card ONLY if it currently has no customer_id (prevents card takeover).
  if (metadata.cardId) {
    const { error: linkError } = await admin
      .from("loyalty_cards")
      .update({ customer_id: customerId })
      .eq("id", metadata.cardId)
      .eq("status", "active")
      .is("customer_id", null);

    if (linkError) {
      console.error("Unable to link loyalty card after passkey registration.", linkError);
    }
  }

  const { rawToken, expiresAt } = await createCustomerSession(customerId);
  const response = NextResponse.json(
    {
      verified: true,
      customer: {
        id: customerId,
        display_name: customerDisplayName,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
  attachCustomerSessionCookie(response, rawToken, expiresAt);
  return response;
}
