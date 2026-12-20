import { NextResponse } from "next/server";
import { fr } from "@/lib/i18n";
import { createSaveUrl } from "@/lib/wallet/google";

export const runtime = "nodejs";

export async function GET() {
  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!issuerId || !appUrl) {
    return NextResponse.json(
      { error: "Missing Google Wallet issuer or application URL configuration." },
      { status: 503 },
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
    return NextResponse.redirect(createSaveUrl(input));
  } catch (error) {
    console.error("Unable to create the Google Wallet test save URL.", error);
    return NextResponse.json(
      { error: "Unable to create a Google Wallet test card. Check the server configuration." },
      { status: 503 },
    );
  }
}
