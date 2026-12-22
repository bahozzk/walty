import { NextResponse } from "next/server";
import { clearCustomerSessionCookie, revokeCurrentCustomerSession } from "@/lib/auth/customer-session";

export async function POST() {
  await revokeCurrentCustomerSession();
  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  clearCustomerSessionCookie(response);
  return response;
}
