import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clearCustomerSessionCookie,
  getCustomerSession,
  revokeCurrentCustomerSession,
} from "@/lib/auth/customer-session";
import { createAdminClient } from "@/lib/supabase/admin";

const idSchema = z.string().uuid();

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCustomerSession();
  if (!session) {
    return noStoreJson({ error: "Authentication required." }, 401);
  }

  const { id } = await context.params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) {
    return noStoreJson({ error: "Invalid credential ID." }, 400);
  }

  const admin = createAdminClient();
  const { data: deleted, error: deleteError } = await admin
    .from("passkey_credentials")
    .delete()
    .eq("id", parsedId.data)
    .eq("customer_id", session.customerId)
    .select("id")
    .maybeSingle();

  if (deleteError) {
    console.error("Unable to delete passkey credential.", deleteError);
    return noStoreJson({ error: "Unable to delete passkey." }, 500);
  }
  if (!deleted) {
    return noStoreJson({ error: "Passkey not found." }, 404);
  }

  const { count: remainingCount, error: countError } = await admin
    .from("passkey_credentials")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", session.customerId);

  if (countError) {
    console.error("Unable to count remaining passkey credentials.", countError);
    return noStoreJson({ deleted: true, sessionCleared: false });
  }

  const sessionCleared = (remainingCount ?? 0) === 0;
  if (sessionCleared) {
    await revokeCurrentCustomerSession();
    const response = noStoreJson({ deleted: true, sessionCleared: true });
    clearCustomerSessionCookie(response);
    return response;
  }

  return noStoreJson({ deleted: true, sessionCleared: false });
}
