"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPublicSupabaseConfig } from "@/lib/config/env";
import type { Database } from "./database.types";

let client: SupabaseClient<Database> | undefined;

export function createClient(): SupabaseClient<Database> {
  if (!client) {
    const { url, anonKey } = getPublicSupabaseConfig();
    client = createBrowserClient<Database>(url, anonKey);
  }

  return client;
}
