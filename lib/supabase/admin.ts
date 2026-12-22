import "server-only";

import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getPublicSupabaseConfig } from "@/lib/config/env";
import type { Database } from "./database.types";

let cachedAdminClient: { key: string; client: SupabaseClient<Database> } | null = null;

export function createAdminClient(): SupabaseClient<Database> {
  const { url } = getPublicSupabaseConfig();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!serviceRoleKey) {
    throw new Error("Missing server-side Supabase service role configuration.");
  }

  const cacheKey = `${url}|${serviceRoleKey}`;
  if (cachedAdminClient && cachedAdminClient.key === cacheKey) {
    return cachedAdminClient.client;
  }

  const client = createSupabaseClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  cachedAdminClient = { key: cacheKey, client };
  return client;
}
