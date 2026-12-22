export interface PublicSupabaseConfig {
  url: string;
  anonKey: string;
}

export interface WebAuthnConfig {
  rpId: string;
  origin: string;
}

function normalizeOrigin(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Invalid URL configuration.");
  }
  return parsed.origin;
}

export function getPublicSupabaseConfig(): PublicSupabaseConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    throw new Error("Missing public Supabase configuration.");
  }

  return { url, anonKey };
}

export function getAppUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) {
    throw new Error("Missing NEXT_PUBLIC_APP_URL configuration.");
  }
  return raw.replace(/\/+$/, "");
}

export function getWebAuthnConfig(): WebAuthnConfig {
  const rawOrigin = process.env.WEBAUTHN_ORIGIN?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!rawOrigin) {
    throw new Error("Missing WEBAUTHN_ORIGIN or NEXT_PUBLIC_APP_URL configuration.");
  }

  const origin = normalizeOrigin(rawOrigin);
  const rpId = process.env.WEBAUTHN_RP_ID?.trim() || new URL(origin).hostname;

  return { rpId, origin };
}
