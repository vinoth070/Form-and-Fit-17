/**
 * Public Browser Supabase Client (RLS-Scoped ONLY)
 *
 * Uses ONLY SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY (with legacy alias fallback
 * VITE_SUPABASE_ANON_KEY -> VITE_SUPABASE_PUBLISHABLE_KEY).
 *
 * NEVER uses or imports SUPABASE_SECRET_KEY.
 * Returns null gracefully if external Supabase environment variables are not configured,
 * allowing the live Firebase storefront to run without dummy credentials.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getPublicAppConfig } from './envConfig';

let cachedPublicClient: SupabaseClient | null | undefined;

export function getPublicSupabaseClient(): SupabaseClient | null {
  if (cachedPublicClient !== undefined) return cachedPublicClient;

  const { supabase } = getPublicAppConfig();
  if (!supabase) {
    cachedPublicClient = null;
    return null;
  }

  cachedPublicClient = createClient(supabase.url, supabase.publishableKey, {
    auth: {
      // Firebase Auth handles user sessions; this public client is strictly for RLS-governed public reads.
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        'X-Client-Info': 'form-and-fit-public-web',
      },
    },
  });

  return cachedPublicClient;
}

/**
 * Helper to resolve a public URL for an object in the public product media bucket.
 * Requires no secret key and works for unauthenticated visitors across all devices.
 */
export function getPublicProductImageUrl(
  storagePath: string,
  bucket = 'form-fit-media'
): string | null {
  if (!storagePath) return null;
  if (/^https:\/\//i.test(storagePath) || storagePath.startsWith('/')) {
    return storagePath;
  }
  const client = getPublicSupabaseClient();
  if (!client) return null;
  const normalized = storagePath.replace(/^\/+/, '');
  const { data } = client.storage.from(bucket).getPublicUrl(normalized);
  return data?.publicUrl || null;
}

export function isSupabasePublicConfigured(): boolean {
  return Boolean(getPublicAppConfig().supabase);
}
