import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { NextResponse } from "next/server";
import { getPasskeyRelyingParty, storeWebAuthnChallenge } from "@/lib/auth/passkey";

export async function POST() {
  let rp;
  try {
    rp = getPasskeyRelyingParty();
  } catch {
    return NextResponse.json({ error: "WebAuthn is not configured." }, { status: 503 });
  }

  // Empty allowCredentials enables discoverable (passwordless) passkey sign-in.
  const options = await generateAuthenticationOptions({
    rpID: rp.rpID,
    userVerification: "preferred",
    allowCredentials: [],
  });

  await storeWebAuthnChallenge({
    challenge: options.challenge,
    purpose: "authenticate",
    rpId: rp.rpID,
  });

  return NextResponse.json(options, {
    headers: { "Cache-Control": "no-store" },
  });
}
