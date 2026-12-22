import { NextResponse } from "next/server";
import { fr } from "@/lib/i18n";
import { noStoreJson, requirePlatformAdmin } from "@/lib/supabase/guards";
import { createSaveUrl } from "@/lib/wallet/google";

export async function GET(request: Request) {
  const guard = await requirePlatformAdmin(request);
  if (!guard.ok) return guard.response;

  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!issuerId || !appUrl) {
    return noStoreJson(
      { error: "Missing Google Wallet issuer or application URL configuration." },
      503,
    );
  }

  const objectId = `${issuerId}.${crypto.randomUUID().replaceAll("-", "")}`;
  const input = {
    issuerName: fr.brand.legalName,
    classId: `${issuerId}.walty_cafe_demo`,
    objectId,
    businessName: fr.wallet.testBusiness,
    firstName: fr.wallet.testFirstName,
    qrToken: crypto.randomUUID(),
    currentStamps: 3,
    stampsRequired: 10,
    rewardLabel: fr.wallet.testReward,
    brandColor: "#2855d9",
  };

  try {
    const response = NextResponse.redirect(createSaveUrl(input));
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("Unable to create the Google Wallet test save URL.", error);
    return noStoreJson(
      { error: "Unable to create a Google Wallet test card. Check the server configuration." },
      503,
    );
  }
}
