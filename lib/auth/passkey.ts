import "server-only";

import { getWebAuthnConfig } from "@/lib/config/env";
import { fr } from "@/lib/i18n";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";

const challengeTtlMs = 5 * 60 * 1000; // 5 minutes

export type WebAuthnChallengePurpose = "register" | "authenticate";

export interface PasskeyRelyingParty {
  rpID: string;
  origin: string;
  rpName: string;
}

export interface ConsumedChallenge {
  id: string;
  customer_id: string | null;
  metadata: Json;
}

export function getPasskeyRelyingParty(): PasskeyRelyingParty {
  const { rpId, origin } = getWebAuthnConfig();
  return {
    rpID: rpId,
    origin,
    rpName: fr.brand.name,
  };
}

export function encodePublicKey(publicKey: Uint8Array): string {
  return Buffer.from(publicKey).toString("base64url");
}

export function decodePublicKey(encoded: string): Uint8Array<ArrayBuffer> {
  const buf = Buffer.from(encoded, "base64url");
  const copy = new Uint8Array(buf.byteLength);
  copy.set(buf);
  return copy;
}

export async function storeWebAuthnChallenge(input: {
  challenge: string;
  purpose: WebAuthnChallengePurpose;
  rpId: string;
  customerId?: string | null;
  metadata?: Record<string, Json | undefined>;
}): Promise<void> {
  const admin = createAdminClient();
  const expiresAt = new Date(Date.now() + challengeTtlMs).toISOString();

  const { error } = await admin.from("webauthn_challenges").insert({
    challenge: input.challenge,
    purpose: input.purpose,
    rp_id: input.rpId,
    customer_id: input.customerId ?? null,
    metadata: input.metadata ?? {},
    expires_at: expiresAt,
  });

  if (error) {
    throw new Error(`Unable to store WebAuthn challenge: ${error.message}`);
  }
}

export async function consumeWebAuthnChallenge(input: {
  challenge: string;
  purpose: WebAuthnChallengePurpose;
  rpId: string;
}): Promise<ConsumedChallenge | null> {
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  // Atomic single-use consumption: only succeeds if unused, unexpired, and matching purpose + rp_id.
  const { data, error } = await admin
    .from("webauthn_challenges")
    .update({ used_at: nowIso })
    .eq("challenge", input.challenge)
    .eq("purpose", input.purpose)
    .eq("rp_id", input.rpId)
    .is("used_at", null)
    .gt("expires_at", nowIso)
    .select("id, customer_id, metadata")
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data;
}

export function extractChallengeFromClientData(clientDataJSON: string): string | null {
  try {
    const decoded = JSON.parse(Buffer.from(clientDataJSON, "base64url").toString("utf8")) as {
      challenge?: unknown;
    };
    return typeof decoded.challenge === "string" && decoded.challenge.length > 0
      ? decoded.challenge
      : null;
  } catch {
    return null;
  }
}
