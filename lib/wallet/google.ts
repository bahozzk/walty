import "server-only";

import { createHash } from "node:crypto";
import { GoogleAuth } from "google-auth-library";
import jwt from "jsonwebtoken";
import { fr } from "@/lib/i18n";
import type { WalletCardUpdate, WalletProvider } from "./types";

const walletApi = "https://walletobjects.googleapis.com/walletobjects/v1";
const walletScope = "https://www.googleapis.com/auth/wallet_object.issuer";
const tokenRefreshBufferMs = 60_000;
const fallbackTokenTtlMs = 50 * 60_000;
const walletRequestTimeoutMs = 10_000;
const defaultLogoUrl = "https://placehold.co/660x660/2855d9/FFFFFF/png?text=W";

interface CachedToken {
  credentialKey: string;
  token: string;
  expiresAt: number;
}

interface CardImageParams {
  currentStamps: number;
  stampsRequired: number;
  businessName: string;
  brandColor: string;
}

let cachedAuth: { credentialKey: string; auth: GoogleAuth } | null = null;
let cachedToken: CachedToken | null = null;
let inFlightToken: { credentialKey: string; promise: Promise<string> } | null = null;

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
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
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

function buildCredentialKey(clientEmail: string, privateKey: string): string {
  return createHash("sha256")
    .update(clientEmail)
    .update("\0")
    .update(privateKey)
    .digest("hex");
}

export function buildCardImageUrl(input: CardImageParams, appUrl = getAppUrl()): string {
  const url = new URL("/api/card-image", appUrl);
  url.searchParams.set("count", String(input.currentStamps));
  url.searchParams.set("total", String(input.stampsRequired));
  url.searchParams.set("name", input.businessName);
  url.searchParams.set("brand", input.businessName);
  url.searchParams.set("color", input.brandColor);
  url.searchParams.set("v", String(Date.now()));
  return url.toString();
}

function clearTokenCache(credentialKey?: string, failedToken?: string) {
  if (!credentialKey || cachedAuth?.credentialKey === credentialKey) {
    cachedAuth = null;
  }
  if (
    !credentialKey ||
    (cachedToken?.credentialKey === credentialKey && (!failedToken || cachedToken.token === failedToken))
  ) {
    cachedToken = null;
  }
}

async function getAccessToken(forceRefresh = false): Promise<{ token: string; credentialKey: string }> {
  const clientEmail = getClientEmail();
  const privateKey = getPrivateKey();
  const credentialKey = buildCredentialKey(clientEmail, privateKey);
  const now = Date.now();

  if (
    !forceRefresh &&
    cachedToken &&
    cachedToken.credentialKey === credentialKey &&
    now < cachedToken.expiresAt - tokenRefreshBufferMs
  ) {
    return { token: cachedToken.token, credentialKey };
  }

  if (!forceRefresh && inFlightToken && inFlightToken.credentialKey === credentialKey) {
    return { token: await inFlightToken.promise, credentialKey };
  }

  if (forceRefresh || !cachedAuth || cachedAuth.credentialKey !== credentialKey) {
    cachedAuth = {
      credentialKey,
      auth: new GoogleAuth({
        credentials: {
          client_email: clientEmail,
          private_key: privateKey,
        },
        scopes: [walletScope],
      }),
    };
    cachedToken = null;
  }

  const auth = cachedAuth.auth;
  const promise = (async () => {
    const client = await auth.getClient();
    const response = await client.getAccessToken();
    const token = response.token;

    if (!token) {
      throw new Error("Google Wallet authentication did not return an access token.");
    }

    const rawExpiry =
      (response.res?.data as { expiry_date?: number; expires_in?: number } | undefined)?.expiry_date ??
      ("credentials" in client ? client.credentials.expiry_date : undefined);
    const expiresInSeconds = (response.res?.data as { expires_in?: number } | undefined)?.expires_in;
    const expiresAt =
      typeof rawExpiry === "number" && Number.isFinite(rawExpiry) && rawExpiry > Date.now()
        ? rawExpiry
        : typeof expiresInSeconds === "number" && Number.isFinite(expiresInSeconds) && expiresInSeconds > 0
          ? Date.now() + expiresInSeconds * 1000
          : Date.now() + fallbackTokenTtlMs;

    if (cachedAuth?.credentialKey === credentialKey) {
      cachedToken = { credentialKey, token, expiresAt };
    }
    return token;
  })();

  inFlightToken = { credentialKey, promise };
  try {
    return { token: await promise, credentialKey };
  } finally {
    if (inFlightToken?.promise === promise) {
      inFlightToken = null;
    }
  }
}

async function walletRequest(
  url: string,
  method: "PATCH" | "POST",
  body?: object,
  allowNotFound = false,
  retried = false,
) {
  const { token: accessToken, credentialKey } = await getAccessToken(retried);
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(walletRequestTimeoutMs),
  });

  if (response.status === 401 && !retried) {
    void response.body?.cancel();
    clearTokenCache(credentialKey, accessToken);
    await walletRequest(url, method, body, allowNotFound, true);
    return;
  }

  if (!response.ok && !(allowNotFound && response.status === 404)) {
    const details = await response.text();
    throw new Error(`Google Wallet API request failed (${response.status}): ${details}`);
  }
}

export const googleWalletProvider: WalletProvider = {
  createSaveUrl(input) {
    const heroImage = buildCardImageUrl(input);
    const logoUrl =
      input.logoUrl && /^https:\/\//i.test(input.logoUrl)
        ? input.logoUrl
        : defaultLogoUrl;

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
        alternateText: input.firstName.trim().toLocaleUpperCase("fr-FR"),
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
    // Google Wallet loyaltyObject has no REST DELETE method; mark the pass EXPIRED via PATCH.
    await walletRequest(
      `${walletApi}/loyaltyObject/${encodeURIComponent(getQualifiedObjectId(objectId))}`,
      "PATCH",
      { state: "EXPIRED" },
      true,
    );
  },
};

export const createSaveUrl = googleWalletProvider.createSaveUrl.bind(googleWalletProvider);
export const updateCard = googleWalletProvider.updateCard.bind(googleWalletProvider);
export const sendNotification = googleWalletProvider.sendNotification.bind(googleWalletProvider);
export const deleteCard = googleWalletProvider.deleteCard.bind(googleWalletProvider);
