import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/auth/customer-session";
import { createAdminClient } from "@/lib/supabase/admin";

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET() {
  const session = await getCustomerSession();
  if (!session) {
    return noStoreJson({ error: "Authentication required." }, 401);
  }

  const admin = createAdminClient();
  const { data: credentials, error } = await admin
    .from("passkey_credentials")
    .select("id, friendly_name, device_type, backed_up, created_at, last_used_at")
    .eq("customer_id", session.customerId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Unable to load passkey credentials.", error);
    return noStoreJson({ error: "Unable to load passkeys." }, 500);
  }

  return noStoreJson({
    credentials: (credentials ?? []).map((cred) => ({
      id: cred.id,
      friendly_name: cred.friendly_name,
      device_type: cred.device_type,
      backed_up: cred.backed_up,
      created_at: cred.created_at,
      last_used_at: cred.last_used_at,
    })),
  });
}
