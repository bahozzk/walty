import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateStaff } from "@/lib/supabase/staff";
import { fr } from "@/lib/i18n";

const changePasswordSchema = z.object({
  newPassword: z.string().min(8).max(128),
});

export async function POST(request: Request) {
  const auth = await authenticateStaff(request);
  if (!auth) {
    return NextResponse.json(
      { error: fr.cashier.loginRequired },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: fr.login.changePasswordError },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: fr.login.passwordTooShort },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const existingUser = await auth.admin.auth.admin.getUserById(auth.userId);
  if (existingUser.error || !existingUser.data?.user) {
    return NextResponse.json(
      { error: fr.login.changePasswordError },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const currentAppMetadata = (existingUser.data.user.app_metadata ?? {}) as Record<string, unknown>;
  const { error: updateError } = await auth.admin.auth.admin.updateUserById(auth.userId, {
    password: parsed.data.newPassword,
    app_metadata: {
      ...currentAppMetadata,
      must_change_password: false,
    },
  });

  if (updateError) {
    console.error("Failed to update staff password.", updateError);
    return NextResponse.json(
      { error: fr.login.changePasswordError },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { ok: true },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
