import "server-only";

import { GoogleAuth } from "google-auth-library";
import jwt from "jsonwebtoken";
import { fr } from "@/lib/i18n";
import type { WalletCardInput, WalletCardUpdate, WalletProvider } from "./types";

const walletApi = "https://walletobjects.googleapis.com/walletobjects/v1";
const walletScope = "https://www.googleapis.com/auth/wallet_object.issuer";

function getIssuerId(): string {
  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID;
  if (!issuerId) {
    throw new Error("Missing GOOGLE_WALLET_ISSUER_ID.");
  }
  return issuerId;
}

function getQualifiedObjectId(objectId: string): string {
  const issuerId = getIssuerId();
  return objectId.startsWith(`${issuerId}.`) ? objectId : `${issuerId}.${objectId}`;
}

function getPrivateKey(): string {
  const privateKey = process.env.GOOGLE_WALLET_PRIVATE_KEY;
  if (!privateKey) {
    throw new Error("Missing GOOGLE_WALLET_PRIVATE_KEY.");
  }
  return privateKey.replace(/\\n/g, "\n");
}

function getAppUrl(): string {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) {
    throw new Error("Missing NEXT_PUBLIC_APP_URL.");
  }
  return appUrl;
}

function getClientEmail(): string {
  const clientEmail = process.env.GOOGLE_WALLET_CLIENT_EMAIL;
  if (!clientEmail) {
    throw new Error("Missing GOOGLE_WALLET_CLIENT_EMAIL.");
  }
  return clientEmail;
}

function getHeroImageUrl(input: WalletCardInput): string {
  const url = new URL("/api/card-image", getAppUrl());
  url.searchParams.set("count", String(input.currentStamps));
  url.searchParams.set("total", String(input.stampsRequired));
  url.searchParams.set("name", input.businessName);
  url.searchParams.set("brand", input.businessName);
  url.searchParams.set("color", input.brandColor);
  url.searchParams.set("v", String(Date.now()));
  return url.toString();
}

async function getAccessToken(): Promise<string> {
  const auth = new GoogleAuth({
    credentials: {
      client_email: getClientEmail(),
      private_key: getPrivateKey(),
    },
    scopes: [walletScope],
  });
  const client = await auth.getClient();
  const token = await client.getAccessToken();

  if (!token.token) {
    throw new Error("Google Wallet authentication did not return an access token.");
  }

  return token.token;
}

async function walletRequest(
  url: string,
  method: "PATCH" | "POST" | "DELETE",
  body?: object,
  allowNotFound = false,
) {
  const accessToken = await getAccessToken();
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });

  if (!response.ok && !(allowNotFound && response.status === 404)) {
    const details = await response.text();
    throw new Error(`Google Wallet API request failed (${response.status}): ${details}`);
  }
}

export const googleWalletProvider: WalletProvider = {
  createSaveUrl(input) {
    const heroImage = getHeroImageUrl(input);
    const logoUrl =
      input.logoUrl && /^https:\/\//i.test(input.logoUrl)
        ? input.logoUrl
        : "https://placehold.co/660x660/2855d9/FFFFFF/png?text=W";

    const loyaltyClass = {
      id: input.classId,
      issuerName: input.issuerName || fr.brand.legalName,
      programName: input.businessName,
      reviewStatus: "UNDER_REVIEW",
      hexBackgroundColor: input.brandColor,
      programLogo: {
        sourceUri: { uri: logoUrl },
        contentDescription: {
          defaultValue: { language: "fr", value: input.businessName },
        },
      },
    };

    const loyaltyObject = {
      id: input.objectId,
      classId: input.classId,
      state: "ACTIVE",
      accountId: input.qrToken,
      accountName: input.firstName,
      loyaltyPoints: {
        label: input.rewardLabel,
        balance: { string: `${input.currentStamps}/${input.stampsRequired}` },
      },
      barcode: {
        type: "QR_CODE",
        value: input.qrToken,
        alternateText: `${input.currentStamps} / ${input.stampsRequired}`,
      },
      heroImage: {
        sourceUri: { uri: heroImage },
        contentDescription: {
          defaultValue: { language: "fr", value: input.businessName },
        },
      },
    };

    const token = jwt.sign(
      {
        iss: getClientEmail(),
        aud: "google",
        origins: [],
        typ: "savetowallet",
        payload: {
          loyaltyClasses: [loyaltyClass],
          loyaltyObjects: [loyaltyObject],
        },
      },
      getPrivateKey(),
      { algorithm: "RS256" },
    );

    return `https://pay.google.com/gp/v/save/${token}`;
  },

  async updateCard(objectId: string, payload: WalletCardUpdate) {
    await walletRequest(
      `${walletApi}/loyaltyObject/${encodeURIComponent(getQualifiedObjectId(objectId))}`,
      "PATCH",
      payload,
    );
  },

  async sendNotification(objectId: string, header: string, body: string) {
    await walletRequest(
      `${walletApi}/loyaltyObject/${encodeURIComponent(getQualifiedObjectId(objectId))}/addMessage`,
      "POST",
      {
        message: {
          header,
          body,
          messageType: "TEXT_AND_NOTIFY",
        },
      },
    );
  },

  async deleteCard(objectId: string) {
    await walletRequest(
      `${walletApi}/loyaltyObject/${encodeURIComponent(getQualifiedObjectId(objectId))}`,
      "DELETE",
      undefined,
      true,
    );
  },
};

export const createSaveUrl = googleWalletProvider.createSaveUrl.bind(googleWalletProvider);
export const updateCard = googleWalletProvider.updateCard.bind(googleWalletProvider);
export const sendNotification = googleWalletProvider.sendNotification.bind(googleWalletProvider);
export const deleteCard = googleWalletProvider.deleteCard.bind(googleWalletProvider);
