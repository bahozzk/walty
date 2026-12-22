import {
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
} from "@simplewebauthn/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { attachCustomerSessionCookie, createCustomerSession } from "@/lib/auth/customer-session";
import {
  consumeWebAuthnChallenge,
  decodePublicKey,
  extractChallengeFromClientData,
  getPasskeyRelyingParty,
} from "@/lib/auth/passkey";
import { createAdminClient } from "@/lib/supabase/admin";

const loginVerifySchema = z
  .object({
    response: z
      .object({
        id: z.string().min(1),
        rawId: z.string().min(1),
        type: z.literal("public-key"),
        response: z
          .object({
            clientDataJSON: z.string().min(1),
            authenticatorData: z.string().min(1),
            signature: z.string().min(1),
            userHandle: z.string().nullable().optional(),
          })
          .passthrough(),
      })
      .passthrough(),
  })
  .strict();

export async function POST(request: Request) {
  const parsed = loginVerifySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid authentication verification payload." }, { status: 400 });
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
    purpose: "authenticate",
    rpId: rp.rpID,
  });

  if (!consumed) {
    return NextResponse.json({ error: "Challenge is invalid, expired, or already used." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: passkey, error: passkeyError } = await admin
    .from("passkey_credentials")
    .select("id, customer_id, credential_id, public_key, counter, transports")
    .eq("credential_id", parsed.data.response.id)
    .maybeSingle();

  if (passkeyError || !passkey) {
    return NextResponse.json({ error: "Passkey not recognized." }, { status: 401 });
  }

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: parsed.data.response as unknown as AuthenticationResponseJSON,
      expectedChallenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      credential: {
        id: passkey.credential_id,
        publicKey: decodePublicKey(passkey.public_key),
        counter: passkey.counter,
        ...(passkey.transports ? { transports: passkey.transports as AuthenticatorTransport[] } : {}),
      },
    });
  } catch (error) {
    console.error("Passkey authentication verification failed.", error);
    return NextResponse.json({ error: "Passkey authentication failed." }, { status: 401 });
  }

  if (!verification.verified) {
    return NextResponse.json({ error: "Passkey authentication failed." }, { status: 401 });
  }

  const nowIso = new Date().toISOString();
  const [{ error: counterError }, { data: customer }] = await Promise.all([
    admin
      .from("passkey_credentials")
      .update({
        counter: verification.authenticationInfo.newCounter,
        last_used_at: nowIso,
      })
      .eq("id", passkey.id),
    admin
      .from("customers")
      .update({ last_seen_at: nowIso })
      .eq("id", passkey.customer_id)
      .select("id, display_name")
      .maybeSingle(),
  ]);

  if (counterError) {
    console.error("Unable to update passkey counter.", counterError);
  }

  const { rawToken, expiresAt } = await createCustomerSession(passkey.customer_id);
  const response = NextResponse.json(
    {
      verified: true,
      customer: {
        id: passkey.customer_id,
        display_name: customer?.display_name ?? null,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
  attachCustomerSessionCookie(response, rawToken, expiresAt);
  return response;
}
