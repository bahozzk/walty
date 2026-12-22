import "server-only";

import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { createAdminClient } from "./admin";

let cachedAuthClient: { key: string; client: SupabaseClient<Database> } | null = null;

function getAuthClient(url: string, anonKey: string): SupabaseClient<Database> {
  const cacheKey = `${url}|${anonKey}`;
  if (cachedAuthClient && cachedAuthClient.key === cacheKey) {
    return cachedAuthClient.client;
  }

  const client = createSupabaseClient<Database>(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  cachedAuthClient = { key: cacheKey, client };
  return client;
}

export async function authenticateStaff(request: Request) {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!token || !url || !anonKey) {
    return null;
  }

  const publicClient = getAuthClient(url, anonKey);
  const { data, error } = await publicClient.auth.getUser(token);

  if (error || !data.user) {
    return null;
  }

  return {
    admin: createAdminClient(),
    userId: data.user.id,
  };
}
