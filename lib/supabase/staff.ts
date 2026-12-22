import "server-only";

import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getPublicSupabaseConfig } from "@/lib/config/env";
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

export function createUserClient(accessToken: string): SupabaseClient<Database> {
  const { url, anonKey } = getPublicSupabaseConfig();

  return createSupabaseClient<Database>(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export interface AuthenticatedStaff {
  userClient: SupabaseClient<Database>;
  admin: SupabaseClient<Database>;
  userId: string;
}

export async function authenticateStaff(request: Request): Promise<AuthenticatedStaff | null> {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();

  if (!token) {
    return null;
  }

  let url: string;
  let anonKey: string;
  try {
    ({ url, anonKey } = getPublicSupabaseConfig());
  } catch {
    return null;
  }

  const publicClient = getAuthClient(url, anonKey);
  const { data, error } = await publicClient.auth.getUser(token);

  if (error || !data.user) {
    return null;
  }

  return {
    userClient: createUserClient(token),
    admin: createAdminClient(),
    userId: data.user.id,
  };
}
