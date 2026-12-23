/**
 * Server-Side Public Supabase Client (RLS-Scoped)
 *
 * Uses SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY (legacy fallback: SUPABASE_ANON_KEY).
 * Does NOT bypass Row Level Security. Safe for public SSR catalog reads and public image URLs.
 */

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: server/supabasePublic.ts must only run on the server.');
}

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { assertServerSupabasePublicEnv } from './env.js';

let cachedServerPublicClient: SupabaseClient | null = null;

export function getServerPublicSupabaseClient(): SupabaseClient {
  if (cachedServerPublicClient) return cachedServerPublicClient;
  const { url, publishableKey } = assertServerSupabasePublicEnv();
  cachedServerPublicClient = createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        'X-Client-Info': 'form-and-fit-server-public',
      },
    },
  });
  return cachedServerPublicClient;
}
