import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/customer-session";
import { createAdminClient } from "@/lib/supabase/admin";

const profileSchema = z
  .object({
    email: z
      .union([z.string().trim().toLowerCase().email().max(254), z.null()])
      .optional(),
    display_name: z.string().trim().min(1).max(120).optional(),
  })
  .strict()
  .refine((data) => data.email !== undefined || data.display_name !== undefined, {
    message: "At least one field must be provided.",
  });

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function PATCH(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return noStoreJson({ error: "Authentication required." }, 401);
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = profileSchema.safeParse(rawBody);
  if (!parsed.success) {
    return noStoreJson({ error: "Invalid profile payload." }, 400);
  }

  const updatePayload: {
    email?: string | null;
    display_name?: string;
    updated_at: string;
  } = {
    updated_at: new Date().toISOString(),
  };

  if (parsed.data.email !== undefined) {
    updatePayload.email = parsed.data.email;
  }
  if (parsed.data.display_name !== undefined) {
    updatePayload.display_name = parsed.data.display_name;
  }

  const admin = createAdminClient();
  const { data: customer, error } = await admin
    .from("customers")
    .update(updatePayload)
    .eq("id", session.customerId)
    .select("id, display_name, email")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return noStoreJson({ error: "Email is already bound to another account." }, 409);
    }
    console.error("Unable to update customer profile.", error);
    return noStoreJson({ error: "Unable to update profile." }, 500);
  }
  if (!customer) {
    return noStoreJson({ error: "Customer not found." }, 404);
  }

  return noStoreJson({
    customer: {
      id: customer.id,
      display_name: customer.display_name,
      email: customer.email,
    },
  });
}
