import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_REDIRECT_PREFIXES = ["/pro", "/owner", "/admin", "/"];

function sanitizeNextPath(rawNext: string | null, origin: string): string {
  if (!rawNext) return "/pro";
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return "/pro";
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, origin);
  } catch {
    return "/pro";
  }

  if (parsed.origin !== origin) {
    return "/pro";
  }

  const normalized = `${parsed.pathname}${parsed.search}${parsed.hash}`;
  if (
    parsed.pathname === "/" ||
    ALLOWED_REDIRECT_PREFIXES.some(
      (prefix) => prefix !== "/" && (parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`)),
    )
  ) {
    return normalized;
  }

  return "/pro";
}

function buildRedirectOrigin(request: Request, fallbackOrigin: string): string {
  const isLocalEnv = process.env.NODE_ENV === "development";
  if (isLocalEnv) return fallbackOrigin;

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwardedHost && /^[a-z0-9.-]+(?::\d+)?$/i.test(forwardedHost)) {
    return `https://${forwardedHost}`;
  }
  return fallbackOrigin;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const safeNext = sanitizeNextPath(searchParams.get("next"), origin);
  const redirectOrigin = buildRedirectOrigin(request, origin);

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(`${redirectOrigin}${safeNext}`);
      }
    } catch {
      // Fall through to safe error redirect below
    }
  }

  const errorTarget = new URL(safeNext, redirectOrigin);
  errorTarget.searchParams.set("auth_error", "callback");
  return NextResponse.redirect(errorTarget.toString());
}
