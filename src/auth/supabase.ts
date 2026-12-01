/** The browser Supabase client, created on first use (never during server render). */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getConfig } from "@/config";

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!client) {
    const { supabaseUrl, supabaseAnonKey } = getConfig();
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return client;
}

/** Tests only: forget the client so each test starts signed out. */
export function resetSupabaseForTests(): void {
  client = null;
}
