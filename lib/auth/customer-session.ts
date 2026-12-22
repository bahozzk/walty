import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const CUSTOMER_SESSION_COOKIE = "customer_session";
const sessionTtlMs = 90 * 24 * 60 * 60 * 1000; // 90 days (matches DB default)

export interface CustomerSessionRecord {
  sessionId: string;
  customerId: string;
}

export function hashSessionToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export async function createCustomerSession(customerId: string): Promise<{
  rawToken: string;
  expiresAt: string;
}> {
  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + sessionTtlMs).toISOString();

  const admin = createAdminClient();
  const { error } = await admin.from("customer_sessions").insert({
    customer_id: customerId,
    token_hash: tokenHash,
    expires_at: expiresAt,
    last_used_at: now.toISOString(),
  });

  if (error) {
    throw new Error(`Unable to create customer session: ${error.message}`);
  }

  return { rawToken, expiresAt };
}

export function attachCustomerSessionCookie(
  response: NextResponse,
  rawToken: string,
  expiresAt: string,
): void {
  response.cookies.set(CUSTOMER_SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export function clearCustomerSessionCookie(response: NextResponse): void {
  response.cookies.set(CUSTOMER_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getCustomerSession(): Promise<CustomerSessionRecord | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value?.trim();
  if (!rawToken) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);
  const nowIso = new Date().toISOString();
  const admin = createAdminClient();

  const { data: session, error } = await admin
    .from("customer_sessions")
    .select("id, customer_id")
    .eq("token_hash", tokenHash)
    .is("revoked_at", null)
    .gt("expires_at", nowIso)
    .maybeSingle();

  if (error || !session) {
    return null;
  }

  // Best-effort touch of last_used_at without blocking response.
  void admin
    .from("customer_sessions")
    .update({ last_used_at: nowIso })
    .eq("id", session.id);

  return {
    sessionId: session.id,
    customerId: session.customer_id,
  };
}

export async function revokeCurrentCustomerSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value?.trim();
  if (!rawToken) {
    return;
  }

  const tokenHash = hashSessionToken(rawToken);
  const admin = createAdminClient();

  await admin
    .from("customer_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("token_hash", tokenHash)
    .is("revoked_at", null);
}
