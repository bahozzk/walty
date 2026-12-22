import { NextResponse } from "next/server";
import { authenticateStaff } from "@/lib/supabase/staff";
import { fr } from "@/lib/i18n";

export async function GET(request: Request) {
  const auth = await authenticateStaff(request);
  if (!auth) {
    return NextResponse.json(
      { error: fr.cashier.loginRequired },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const [profileRes, membershipsRes, userRes] = await Promise.all([
    auth.admin
      .from("profiles")
      .select("is_platform_admin")
      .eq("id", auth.userId)
      .maybeSingle(),
    auth.admin
      .from("merchant_members")
      .select("merchant_id, role")
      .eq("user_id", auth.userId)
      .eq("is_active", true),
    auth.admin.auth.admin.getUserById(auth.userId),
  ]);

  if (profileRes.error || membershipsRes.error) {
    return NextResponse.json(
      { error: fr.cashier.permissionCheckError },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const isPlatformAdmin = Boolean(profileRes.data?.is_platform_admin);
  const memberships = membershipsRes.data ?? [];
  const isOwner = memberships.some((m) => m.role === "owner");
  const isCashier = memberships.some((m) => m.role === "cashier");
  const appMeta = (userRes.data?.user?.app_metadata ?? {}) as Record<string, unknown>;
  const mustChangePassword = appMeta.must_change_password === true;

  const role = isPlatformAdmin
    ? "admin"
    : isOwner
      ? "owner"
      : isCashier
        ? "cashier"
        : "none";

  const defaultPath = isPlatformAdmin ? "/admin" : isOwner ? "/owner" : "/pro";

  return NextResponse.json(
    {
      role,
      isPlatformAdmin,
      isOwner,
      defaultPath,
      mustChangePassword,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
