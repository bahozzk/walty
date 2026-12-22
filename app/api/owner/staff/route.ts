import { z } from "zod";
import { fr } from "@/lib/i18n";
import { noStoreJson, requireOwnerOrAdmin } from "@/lib/supabase/guards";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const addStaffSchema = z.object({
  merchantId: z.string().regex(uuidRegex),
  email: z.string().trim().toLowerCase().max(254).regex(emailRegex),
  role: z.enum(["owner", "cashier"]),
});

const updateStaffSchema = z.object({
  merchantId: z.string().regex(uuidRegex),
  memberId: z.string().regex(uuidRegex),
  role: z.enum(["owner", "cashier"]).optional(),
  is_active: z.boolean().optional(),
});

const deleteStaffSchema = z.object({
  merchantId: z.string().regex(uuidRegex),
  memberId: z.string().regex(uuidRegex),
});

export interface StaffMemberDto {
  id: string;
  merchant_id: string;
  user_id: string;
  role: string;
  is_active: boolean;
  created_at: string;
  email: string | null;
  full_name: string | null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const merchantId = url.searchParams.get("merchantId")?.trim() || null;

  if (!merchantId || !uuidRegex.test(merchantId)) {
    return noStoreJson({ error: fr.owner.invalidPayload }, 400);
  }

  const guard = await requireOwnerOrAdmin(request, merchantId);
  if (!guard.ok) return guard.response;

  const { admin } = guard.context;
  const { data: members, error: membersError } = await admin
    .from("merchant_members")
    .select("id, merchant_id, user_id, role, is_active, created_at")
    .eq("merchant_id", merchantId)
    .order("created_at", { ascending: true });

  if (membersError) {
    console.error("Unable to load merchant staff.", membersError);
    return noStoreJson({ error: fr.owner.staffLoadError }, 500);
  }

  const rows = members ?? [];
  const userIds = Array.from(new Set(rows.map((m) => m.user_id)));

  const profileMap = new Map<string, { email: string | null; full_name: string | null }>();
  if (userIds.length > 0) {
    const { data: profiles, error: profilesError } = await admin
      .from("profiles")
      .select("id, email, full_name")
      .in("id", userIds);

    if (profilesError) {
      console.error("Unable to load staff profiles.", profilesError);
      return noStoreJson({ error: fr.owner.staffLoadError }, 500);
    }

    for (const profile of profiles ?? []) {
      profileMap.set(profile.id, { email: profile.email, full_name: profile.full_name });
    }
  }

  const staff: StaffMemberDto[] = rows.map((row) => {
    const profile = profileMap.get(row.user_id);
    return {
      ...row,
      email: profile?.email ?? null,
      full_name: profile?.full_name ?? null,
    };
  });

  return noStoreJson({ staff });
}

import { randomInt } from "node:crypto";

const TEMP_PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateReadableTempPassword(): string {
  let chars = "";
  for (let i = 0; i < 8; i++) {
    chars += TEMP_PASSWORD_ALPHABET[randomInt(0, TEMP_PASSWORD_ALPHABET.length)];
  }
  return `${chars.slice(0, 4)}-${chars.slice(4)}`;
}

export async function POST(request: Request) {
  const rawBody = await request.json().catch(() => null);
  const parsed = addStaffSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.owner.invalidPayload }, 400);
  }

  const { merchantId, email, role } = parsed.data;
  const guard = await requireOwnerOrAdmin(request, merchantId);
  if (!guard.ok) return guard.response;

  const { admin } = guard.context;
  const { data: existingProfile, error: profileError } = await admin
    .from("profiles")
    .select("id, email, full_name")
    .eq("email", email)
    .maybeSingle();

  if (profileError) {
    console.error("Unable to look up profile by email.", profileError);
    return noStoreJson({ error: fr.owner.staffSaveError }, 500);
  }

  let targetUserId: string;
  let targetEmail: string | null = email;
  let targetFullName: string | null = null;
  let tempPassword: string | null = null;

  if (existingProfile) {
    targetUserId = existingProfile.id;
    targetEmail = existingProfile.email;
    targetFullName = existingProfile.full_name;
  } else {
    tempPassword = generateReadableTempPassword();
    const { data: createdUser, error: createUserError } = await admin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      app_metadata: {
        must_change_password: true,
      },
    });

    if (createUserError || !createdUser?.user) {
      console.error("Unable to auto-provision staff auth user.", createUserError);
      return noStoreJson({ error: fr.owner.staffSaveError }, 500);
    }

    targetUserId = createdUser.user.id;
    targetEmail = createdUser.user.email ?? email;

    // Ensure profile row exists cleanly (ignore duplicate if trigger already created it)
    const { error: profileUpsertError } = await admin.from("profiles").upsert(
      {
        id: targetUserId,
        email: targetEmail,
      },
      { onConflict: "id" },
    );

    if (profileUpsertError) {
      console.error("Unable to ensure profile row for new staff user.", profileUpsertError);
    }
  }

  const { data: member, error: upsertError } = await admin
    .from("merchant_members")
    .upsert(
      {
        merchant_id: merchantId,
        user_id: targetUserId,
        role,
        is_active: true,
      },
      { onConflict: "merchant_id,user_id" },
    )
    .select("id, merchant_id, user_id, role, is_active, created_at")
    .single();

  if (upsertError || !member) {
    console.error("Unable to add merchant staff member.", upsertError);
    return noStoreJson({ error: fr.owner.staffSaveError }, 500);
  }

  const staffMember: StaffMemberDto = {
    ...member,
    email: targetEmail,
    full_name: targetFullName,
  };

  return noStoreJson(
    {
      member: staffMember,
      ...(tempPassword ? { tempPassword } : {}),
    },
    201,
  );
}

export async function PATCH(request: Request) {
  const rawBody = await request.json().catch(() => null);
  const parsed = updateStaffSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.owner.invalidPayload }, 400);
  }

  const { merchantId, memberId, role, is_active } = parsed.data;
  if (role === undefined && is_active === undefined) {
    return noStoreJson({ error: fr.owner.invalidPayload }, 400);
  }

  const guard = await requireOwnerOrAdmin(request, merchantId);
  if (!guard.ok) return guard.response;

  const { admin, userId, isPlatformAdmin } = guard.context;
  const { data: existing, error: existingError } = await admin
    .from("merchant_members")
    .select("id, user_id, role, is_active")
    .eq("id", memberId)
    .eq("merchant_id", merchantId)
    .maybeSingle();

  if (existingError) {
    console.error("Unable to load staff member for update.", existingError);
    return noStoreJson({ error: fr.owner.staffSaveError }, 500);
  }

  if (!existing) {
    return noStoreJson({ error: fr.admin.notFound }, 404);
  }

  if (
    !isPlatformAdmin &&
    existing.user_id === userId &&
    (is_active === false || (role !== undefined && role !== "owner"))
  ) {
    return noStoreJson({ error: fr.owner.staffSelfGuard }, 400);
  }

  const updates: { role?: string; is_active?: boolean } = {};
  if (role !== undefined) updates.role = role;
  if (is_active !== undefined) updates.is_active = is_active;

  const { data: updated, error: updateError } = await admin
    .from("merchant_members")
    .update(updates)
    .eq("id", memberId)
    .eq("merchant_id", merchantId)
    .select("id, merchant_id, user_id, role, is_active, created_at")
    .single();

  if (updateError || !updated) {
    console.error("Unable to update merchant staff member.", updateError);
    return noStoreJson({ error: fr.owner.staffSaveError }, 500);
  }

  return noStoreJson({ member: updated });
}

export async function DELETE(request: Request) {
  const rawBody = await request.json().catch(() => null);
  const parsed = deleteStaffSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: fr.owner.invalidPayload }, 400);
  }

  const { merchantId, memberId } = parsed.data;
  const guard = await requireOwnerOrAdmin(request, merchantId);
  if (!guard.ok) return guard.response;

  const { admin, userId, isPlatformAdmin } = guard.context;
  const { data: existing, error: existingError } = await admin
    .from("merchant_members")
    .select("id, user_id")
    .eq("id", memberId)
    .eq("merchant_id", merchantId)
    .maybeSingle();

  if (existingError) {
    console.error("Unable to load staff member for deletion.", existingError);
    return noStoreJson({ error: fr.owner.staffSaveError }, 500);
  }

  if (!existing) {
    return noStoreJson({ error: fr.admin.notFound }, 404);
  }

  if (!isPlatformAdmin && existing.user_id === userId) {
    return noStoreJson({ error: fr.owner.staffSelfGuard }, 400);
  }

  const { error: deleteError } = await admin
    .from("merchant_members")
    .delete()
    .eq("id", memberId)
    .eq("merchant_id", merchantId);

  if (deleteError) {
    console.error("Unable to remove merchant staff member.", deleteError);
    return noStoreJson({ error: fr.owner.staffSaveError }, 500);
  }

  return noStoreJson({ deleted: true });
}
