import "server-only";

import { NextResponse } from "next/server";
import { fr } from "@/lib/i18n";
import { authenticateStaff, type AuthenticatedStaff } from "./staff";

export interface AuthorizedOwnerOrAdmin extends AuthenticatedStaff {
  isPlatformAdmin: boolean;
  ownerMerchantIds: string[];
}

export interface AuthorizedPlatformAdmin extends AuthenticatedStaff {
  isPlatformAdmin: true;
}

export type GuardResult<T> =
  | { ok: true; context: T }
  | { ok: false; response: NextResponse };

export function noStoreJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

async function resolveIsPlatformAdmin(auth: AuthenticatedStaff): Promise<boolean | null> {
  const { data, error } = await auth.admin
    .from("profiles")
    .select("is_platform_admin")
    .eq("id", auth.userId)
    .maybeSingle();

  if (error) {
    console.error("Unable to verify platform admin status.", error);
    return null;
  }
  return Boolean(data?.is_platform_admin);
}

/**
 * Requires an authenticated Supabase user who is either:
 * - a platform admin, OR
 * - an active `owner` member of at least one merchant (and of `merchantId` if provided).
 */
export async function requireOwnerOrAdmin(
  request: Request,
  merchantId?: string | null,
): Promise<GuardResult<AuthorizedOwnerOrAdmin>> {
  const auth = await authenticateStaff(request);
  if (!auth) {
    return { ok: false, response: noStoreJson({ error: fr.cashier.loginRequired }, 401) };
  }

  const [isPlatformAdmin, membershipResult] = await Promise.all([
    resolveIsPlatformAdmin(auth),
    auth.userClient
      .from("merchant_members")
      .select("merchant_id")
      .eq("user_id", auth.userId)
      .eq("is_active", true)
      .eq("role", "owner"),
  ]);

  if (isPlatformAdmin === null) {
    return { ok: false, response: noStoreJson({ error: fr.cashier.permissionCheckError }, 500) };
  }

  const { data: memberships, error: membershipError } = membershipResult;
  if (membershipError) {
    console.error("Unable to load owner memberships.", membershipError);
    return { ok: false, response: noStoreJson({ error: fr.cashier.permissionCheckError }, 500) };
  }

  const ownerMerchantIds = (memberships ?? []).map((row) => row.merchant_id);

  if (merchantId) {
    if (!isPlatformAdmin && !ownerMerchantIds.includes(merchantId)) {
      return { ok: false, response: noStoreJson({ error: fr.cashier.forbidden }, 403) };
    }
  } else if (!isPlatformAdmin && ownerMerchantIds.length === 0) {
    return { ok: false, response: noStoreJson({ error: fr.cashier.forbidden }, 403) };
  }

  return {
    ok: true,
    context: {
      ...auth,
      isPlatformAdmin,
      ownerMerchantIds,
    },
  };
}

/**
 * Requires an authenticated Supabase user with `is_platform_admin() = true`.
 */
export async function requirePlatformAdmin(
  request: Request,
): Promise<GuardResult<AuthorizedPlatformAdmin>> {
  const auth = await authenticateStaff(request);
  if (!auth) {
    return { ok: false, response: noStoreJson({ error: fr.cashier.loginRequired }, 401) };
  }

  const isPlatformAdmin = await resolveIsPlatformAdmin(auth);
  if (isPlatformAdmin === null) {
    return { ok: false, response: noStoreJson({ error: fr.cashier.permissionCheckError }, 500) };
  }

  if (!isPlatformAdmin) {
    return { ok: false, response: noStoreJson({ error: fr.admin.forbidden }, 403) };
  }

  return {
    ok: true,
    context: {
      ...auth,
      isPlatformAdmin: true,
    },
  };
}
