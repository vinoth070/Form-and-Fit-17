/**
 * Server-Side Firebase Admin Authentication & Authorization Helper
 *
 * SECURITY BOUNDARY:
 * - SERVER ONLY. Never import this file from src/ or any browser module.
 * - Verifies Firebase ID tokens cryptographically with firebase-admin.
 * - Checks owner/admin role authoritatively on the server (never trusts client roles).
 * - Never prints or returns secret credentials or private keys.
 */

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: server/firebaseAdmin.ts must never execute in a browser context.');
}

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export const BOOTSTRAPPED_OWNER_EMAIL = 'formandfit17@gmail.com';
const ADMIN_APP_NAME = 'form-fit-admin';

function readDefaultFirestoreDatabaseId(): string | undefined {
  try {
    const raw = readFileSync(resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { firestoreDatabaseId?: string };
    return parsed.firestoreDatabaseId?.trim() || undefined;
  } catch {
    return undefined;
  }
}

export interface FirebaseAdminConfigError extends Error {
  code: 'CONFIG_MISSING';
  missingVars: string[];
}

export interface VerifiedServerAdmin {
  uid: string;
  email: string;
  role: 'owner' | 'admin';
  decoded: DecodedIdToken;
}

function getMissingFirebaseAdminVars(): string[] {
  const missing: string[] = [];
  if (!process.env.FIREBASE_PROJECT_ID?.trim()) missing.push('FIREBASE_PROJECT_ID');
  if (!process.env.FIREBASE_CLIENT_EMAIL?.trim()) missing.push('FIREBASE_CLIENT_EMAIL');
  if (!process.env.FIREBASE_PRIVATE_KEY?.trim()) missing.push('FIREBASE_PRIVATE_KEY');
  return missing;
}

function makeConfigError(missingVars: string[]): FirebaseAdminConfigError {
  const err = new Error(
    `Firebase Admin server configuration is missing: ${missingVars.join(', ')}.`
  ) as FirebaseAdminConfigError;
  err.code = 'CONFIG_MISSING';
  err.missingVars = missingVars;
  return err;
}

export function isConfigError(err: unknown): err is { code: string; message: string; missingVars?: string[] } {
  return Boolean(
    err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: unknown }).code === 'CONFIG_MISSING'
  );
}

function getFirebaseAdminApp(): App {
  const existing = getApps().find((item) => item.name === ADMIN_APP_NAME);
  if (existing) return existing;

  const missing = getMissingFirebaseAdminVars();
  if (missing.length > 0) {
    throw makeConfigError(missing);
  }

  const projectId = process.env.FIREBASE_PROJECT_ID!.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL!.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, '\n').trim();

  if (!privateKey.includes('PRIVATE KEY')) {
    const err = new Error(
      'FIREBASE_PRIVATE_KEY does not appear to be a valid PEM private key.'
    ) as FirebaseAdminConfigError;
    err.code = 'CONFIG_MISSING';
    err.missingVars = ['FIREBASE_PRIVATE_KEY'];
    throw err;
  }

  return initializeApp(
    {
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId,
    },
    ADMIN_APP_NAME
  );
}

export function getAdminAuth() {
  return getAuth(getFirebaseAdminApp());
}

export function getAdminFirestore(): Firestore {
  const app = getFirebaseAdminApp();
  const databaseId =
    process.env.FIREBASE_FIRESTORE_DATABASE_ID?.trim() ||
    readDefaultFirestoreDatabaseId();
  return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
}

function extractBearerToken(authorizationHeader: unknown): string {
  if (typeof authorizationHeader !== 'string') return '';
  if (!authorizationHeader.startsWith('Bearer ')) return '';
  return authorizationHeader.slice(7).trim();
}

/**
 * Verifies the caller's Firebase ID token and enforces owner/admin authorization
 * on the server. Returns `{ admin }` on success or `{ status, error }` on failure.
 */
export async function verifyOwnerOrAdminRequest(req: {
  headers?: Record<string, unknown>;
}): Promise<
  | { ok: true; admin: VerifiedServerAdmin }
  | { ok: false; status: number; error: string }
> {
  const token = extractBearerToken(req?.headers?.authorization);
  if (!token) {
    return { ok: false, status: 401, error: 'Authentication required. Please sign in.' };
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await getAdminAuth().verifyIdToken(token, true);
  } catch (err) {
    if (isConfigError(err)) {
      return { ok: false, status: 503, error: err.message };
    }
    return { ok: false, status: 401, error: 'Invalid or expired sign-in session. Please sign in again.' };
  }

  const email = (decoded.email || '').toLowerCase();
  if (decoded.email_verified !== true || !email) {
    return { ok: false, status: 403, error: 'Verified email account required for admin access.' };
  }

  if (email === BOOTSTRAPPED_OWNER_EMAIL) {
    return {
      ok: true,
      admin: {
        uid: decoded.uid,
        email,
        role: 'owner',
        decoded,
      },
    };
  }

  try {
    const db = getAdminFirestore();
    const roleSnap = await db.collection('staffRoles').doc(decoded.uid).get();
    if (!roleSnap.exists) {
      return { ok: false, status: 403, error: 'Owner or admin access required.' };
    }
    const roleData = roleSnap.data() as { role?: string; isActive?: boolean } | undefined;
    if (!roleData?.isActive || (roleData.role !== 'owner' && roleData.role !== 'admin')) {
      return { ok: false, status: 403, error: 'Owner or admin access required.' };
    }
    return {
      ok: true,
      admin: {
        uid: decoded.uid,
        email,
        role: roleData.role,
        decoded,
      },
    };
  } catch (err) {
    if (isConfigError(err)) {
      return { ok: false, status: 503, error: err.message };
    }
    console.error('Server role lookup failed:', err instanceof Error ? err.message : String(err));
    return { ok: false, status: 500, error: 'Unable to verify administrator role.' };
  }
}

export function getSupabaseStoragePublicUrl(bucket: string, storagePath: string): string | null {
  const baseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  if (!baseUrl) return null;
  const normalizedPath = storagePath
    .replace(/^\/+/, '')
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${baseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${normalizedPath}`;
}
