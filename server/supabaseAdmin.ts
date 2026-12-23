/**
 * Privileged Server-Only Supabase Admin Client
 *
 * CRITICAL SECURITY RULES:
 * - Uses SUPABASE_URL + SUPABASE_SECRET_KEY (legacy fallback: SUPABASE_SERVICE_ROLE_KEY).
 * - NEVER import this module from src/, Vite browser code, HTML, or client bundles.
 * - Because the Secret Key bypasses RLS, EVERY caller MUST verify authentication and
 *   authorization (e.g. verified owner/admin role) BEFORE invoking database or storage mutations.
 */

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: server/supabaseAdmin.ts must never execute in a browser context.');
}

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { assertServerSupabaseAdminEnv } from './env.js';

let cachedAdminClient: SupabaseClient | null = null;

export function getSupabaseAdminClient(): SupabaseClient {
  if (cachedAdminClient) return cachedAdminClient;

  const { url, secretKey } = assertServerSupabaseAdminEnv();
  cachedAdminClient = createClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        'X-Client-Info': 'form-and-fit-server-admin',
      },
    },
  });

  return cachedAdminClient;
}

export interface VerifiedAdminContext {
  authUid: string;
  email: string;
  role: 'owner' | 'admin' | 'catalogue_manager' | 'order_manager';
}

/**
 * Mandatory authorization guard to run before any privileged operation using the Secret Key.
 * Rejects unauthenticated, inactive, or non-staff accounts.
 */
export async function assertAuthorizedAdmin(
  adminClient: SupabaseClient,
  verifiedAuthUid: string,
  allowedRoles: Array<VerifiedAdminContext['role']> = ['owner', 'admin', 'catalogue_manager', 'order_manager']
): Promise<VerifiedAdminContext> {
  if (!verifiedAuthUid || typeof verifiedAuthUid !== 'string') {
    throw new Error('Unauthorized: verified caller identity is required.');
  }

  const { data, error } = await adminClient
    .from('profiles')
    .select('auth_uid, email, role, is_active')
    .eq('auth_uid', verifiedAuthUid)
    .single();

  if (error || !data || !data.is_active) {
    throw new Error('Forbidden: active staff account required.');
  }

  const role = data.role as VerifiedAdminContext['role'];
  if (!allowedRoles.includes(role)) {
    throw new Error('Forbidden: insufficient role permissions for this operation.');
  }

  return {
    authUid: data.auth_uid,
    email: data.email,
    role,
  };
}
