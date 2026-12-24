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

interface AppletConfigMeta {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function readAppletConfigMeta(): AppletConfigMeta {
  try {
    const raw = readFileSync(resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as AppletConfigMeta;
    return {
      projectId: parsed.projectId?.trim() || undefined,
      firestoreDatabaseId: parsed.firestoreDatabaseId?.trim() || undefined,
    };
  } catch {
    return {};
  }
}

function readDefaultFirestoreDatabaseId(): string | undefined {
  return readAppletConfigMeta().firestoreDatabaseId;
}

function stripWrappingQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizePrivateKey(raw: string): string {
  return stripWrappingQuotes(raw)
    .replace(/\\\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n')
    .trim();
}

function sanitizeLogMessage(raw: string): string {
  // Never emit anything resembling a JWT or PEM key in logs.
  return raw
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, '[REDACTED_TOKEN]')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED_KEY]')
    .slice(0, 260);
}

function readUnsafeJwtMeta(token: string): {
  partCount: number;
  aud: string | null;
  issMatchesExpectedPrefix: boolean;
  alg: string | null;
  expiredLocally: boolean | null;
} {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { partCount: parts.length, aud: null, issMatchesExpectedPrefix: false, alg: null, expiredLocally: null };
  }
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as { alg?: unknown };
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      aud?: unknown;
      iss?: unknown;
      exp?: unknown;
    };
    const aud = typeof payload.aud === 'string' ? payload.aud : null;
    const iss = typeof payload.iss === 'string' ? payload.iss : '';
    const alg = typeof header.alg === 'string' ? header.alg : null;
    const expSec = typeof payload.exp === 'number' ? payload.exp : null;
    const expiredLocally = expSec !== null ? expSec * 1000 <= Date.now() : null;
    return {
      partCount: parts.length,
      aud,
      issMatchesExpectedPrefix: iss.startsWith('https://securetoken.google.com/'),
      alg,
      expiredLocally,
    };
  } catch {
    return { partCount: parts.length, aud: null, issMatchesExpectedPrefix: false, alg: null, expiredLocally: null };
  }
}

function logAuthDiagnostic(stage: string, details: Record<string, unknown>): void {
  // Temporary safe server-side diagnostic log: never contains tokens, emails, UIDs, or secrets.
  console.log(`[auth-diag:${stage}]`, JSON.stringify(details));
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

function getResolvedAdminProjectId(): string {
  return stripWrappingQuotes(process.env.FIREBASE_PROJECT_ID || '');
}

function getFirebaseAdminApp(): App {
  const existing = getApps().find((item) => item.name === ADMIN_APP_NAME);
  if (existing) return existing;

  const missing = getMissingFirebaseAdminVars();
  if (missing.length > 0) {
    throw makeConfigError(missing);
  }

  const projectId = getResolvedAdminProjectId();
  const clientEmail = stripWrappingQuotes(process.env.FIREBASE_CLIENT_EMAIL!);
  const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY!);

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
    stripWrappingQuotes(process.env.FIREBASE_FIRESTORE_DATABASE_ID || '') ||
    readDefaultFirestoreDatabaseId();
  return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
}

function readAuthorizationHeader(req: { headers?: unknown }): string | null {
  const headers = req?.headers;
  if (!headers) return null;
  if (typeof (headers as { get?: unknown }).get === 'function') {
    const val = (headers as { get: (k: string) => string | null }).get('authorization');
    return typeof val === 'string' && val.trim() ? val.trim() : null;
  }
  const record = headers as Record<string, unknown>;
  const raw = record.authorization ?? record.Authorization;
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (Array.isArray(raw) && typeof raw[0] === 'string' && raw[0].trim()) return raw[0].trim();
  return null;
}

function extractBearerToken(authorizationHeader: string | null): string {
  if (!authorizationHeader) return '';
  const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader);
  return match ? match[1].trim() : '';
}

function classifyFirebaseVerifyError(
  err: unknown,
  meta: { adminProjectId: string; appletProjectId: string | null; tokenAud: string | null }
): { status: number; code: string; error: string; retryable: boolean } {
  const rawCode =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const rawMsg = err instanceof Error ? err.message : String(err);
  const lowerMsg = rawMsg.toLowerCase();

  // Explicit project mismatch check (e.g. Vercel FIREBASE_PROJECT_ID differs from frontend project)
  if (
    rawCode === 'auth/project-mismatch' ||
    lowerMsg.includes('incorrect "aud"') ||
    lowerMsg.includes('incorrect "iss"') ||
    lowerMsg.includes('audience') ||
    (meta.tokenAud && meta.adminProjectId && meta.tokenAud !== meta.adminProjectId)
  ) {
    return {
      status: 503,
      code: 'auth/project-mismatch',
      error: `Firebase project mismatch: server FIREBASE_PROJECT_ID ("${meta.adminProjectId || 'unset'}") does not match the frontend ID token project ("${meta.tokenAud || meta.appletProjectId || 'unknown'}"). Set FIREBASE_PROJECT_ID and service account credentials for the exact same Firebase project in Vercel.`,
      retryable: false,
    };
  }

  // IAM / permission error (common when checkRevoked=true lacks roles/firebaseauth.viewer or Starter Tier)
  if (
    rawCode === 'auth/insufficient-permission' ||
    lowerMsg.includes('insufficient permission') ||
    lowerMsg.includes('permission_denied') ||
    lowerMsg.includes('caller does not have permission')
  ) {
    return {
      status: 503,
      code: 'auth/insufficient-permission',
      error:
        'Firebase Admin lacks permission to verify token revocation status. Grant the "Firebase Authentication Viewer" (roles/firebaseauth.viewer) IAM role to your Vercel service account in Google Cloud, then redeploy.',
      retryable: false,
    };
  }

  // Invalid service account key / PEM / certificate
  if (
    rawCode === 'app/invalid-credential' ||
    rawCode === 'auth/invalid-credential' ||
    lowerMsg.includes('private key') ||
    lowerMsg.includes('pem') ||
    lowerMsg.includes('invalid_grant') ||
    lowerMsg.includes('credential')
  ) {
    return {
      status: 503,
      code: rawCode || 'auth/invalid-credential',
      error:
        'Firebase Admin service account credentials are invalid on the server. Verify FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY (no extra quotes, proper line breaks) in Vercel environment variables.',
      retryable: false,
    };
  }

  // Genuine token errors -> HTTP 401
  if (rawCode === 'auth/id-token-expired') {
    return {
      status: 401,
      code: rawCode,
      error: 'Your Firebase sign-in token expired. Please try again to refresh your session.',
      retryable: true,
    };
  }
  if (rawCode === 'auth/id-token-revoked') {
    return {
      status: 401,
      code: rawCode,
      error: 'Your sign-in session was revoked. Please sign out and sign in again.',
      retryable: false,
    };
  }
  if (rawCode === 'auth/user-disabled') {
    return {
      status: 401,
      code: rawCode,
      error: 'This account has been disabled.',
      retryable: false,
    };
  }
  if (
    rawCode === 'auth/invalid-id-token' ||
    (rawCode === 'auth/argument-error' &&
      (lowerMsg.includes('decoding firebase id token') ||
        lowerMsg.includes('must be a non-empty string') ||
        lowerMsg.includes('invalid jwt') ||
        lowerMsg.includes('signature')))
  ) {
    return {
      status: 401,
      code: rawCode || 'auth/invalid-id-token',
      error: 'Invalid Firebase ID token. Please sign out and sign in again.',
      retryable: true,
    };
  }

  // Unknown server-side error (network timeout, Google cert fetch error, etc.) -> NOT 401
  return {
    status: 503,
    code: rawCode || 'auth/verification-unavailable',
    error: `Unable to verify Firebase ID token on the server (${rawCode || 'verification-unavailable'}). Check Vercel runtime logs for [auth-diag:verify_failed].`,
    retryable: false,
  };
}

export interface VerifiedServerUser {
  uid: string;
  email: string;
  decoded: DecodedIdToken;
}

/**
 * Verifies the caller's Firebase ID token for signed-in customer endpoints
 * without requiring admin or staff role membership.
 */
export async function verifySignedInRequest(req: {
  headers?: unknown;
}): Promise<
  | { ok: true; user: VerifiedServerUser }
  | { ok: false; status: number; error: string; code?: string; retryable?: boolean }
> {
  const authHeader = readAuthorizationHeader(req);
  const token = extractBearerToken(authHeader);
  const appletProjectId = readAppletConfigMeta().projectId || null;
  const adminProjectId = getResolvedAdminProjectId();

  if (!authHeader || !token) {
    return {
      ok: false,
      status: 401,
      code: 'auth/missing-token',
      retryable: true,
      error: 'Authentication required. Please sign in and retry.',
    };
  }

  const jwtMeta = readUnsafeJwtMeta(token);
  if (jwtMeta.partCount !== 3) {
    return {
      ok: false,
      status: 401,
      code: 'auth/invalid-id-token',
      retryable: true,
      error: 'Malformed Authorization Bearer token. Please sign in again.',
    };
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    return {
      ok: true,
      user: {
        uid: decoded.uid,
        email: (decoded.email || '').toLowerCase(),
        decoded,
      },
    };
  } catch (err) {
    if (isConfigError(err)) {
      return { ok: false, status: 503, code: 'CONFIG_MISSING', retryable: false, error: err.message };
    }
    const classified = classifyFirebaseVerifyError(err, {
      adminProjectId,
      appletProjectId,
      tokenAud: jwtMeta.aud,
    });
    return {
      ok: false,
      status: classified.status,
      code: classified.code,
      retryable: classified.retryable,
      error: classified.error,
    };
  }
}

/**
 * Verifies the caller's Firebase ID token and enforces owner/admin authorization
 * on the server. Returns `{ ok: true, admin }` on success or `{ ok: false, status, error, code, retryable }`.
 */
export async function verifyOwnerOrAdminRequest(req: {
  headers?: unknown;
}): Promise<
  | { ok: true; admin: VerifiedServerAdmin }
  | { ok: false; status: number; error: string; code?: string; retryable?: boolean }
> {
  const authHeader = readAuthorizationHeader(req);
  const hasAuthHeader = Boolean(authHeader);
  const token = extractBearerToken(authHeader);
  const bearerExtracted = Boolean(token);
  const appletProjectId = readAppletConfigMeta().projectId || null;
  const adminProjectId = getResolvedAdminProjectId();

  if (!hasAuthHeader || !bearerExtracted) {
    logAuthDiagnostic('header_missing', {
      hasAuthHeader,
      bearerExtracted,
      adminProjectConfigured: Boolean(adminProjectId),
      adminMatchesAppletConfig: Boolean(adminProjectId && appletProjectId && adminProjectId === appletProjectId),
    });
    return {
      ok: false,
      status: 401,
      code: 'auth/missing-token',
      retryable: true,
      error: 'Authentication required. Missing Authorization Bearer token.',
    };
  }

  const jwtMeta = readUnsafeJwtMeta(token);
  if (jwtMeta.partCount !== 3) {
    logAuthDiagnostic('token_malformed', {
      hasAuthHeader,
      bearerExtracted,
      partCount: jwtMeta.partCount,
    });
    return {
      ok: false,
      status: 401,
      code: 'auth/invalid-id-token',
      retryable: true,
      error: 'Malformed Authorization Bearer token. Expected a valid Firebase ID token.',
    };
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await getAdminAuth().verifyIdToken(token, true);
    logAuthDiagnostic('verify_ok', {
      hasAuthHeader,
      bearerExtracted,
      adminMatchesAppletConfig: Boolean(adminProjectId && appletProjectId && adminProjectId === appletProjectId),
      tokenAudMatchesAdminProject: Boolean(jwtMeta.aud && adminProjectId && jwtMeta.aud === adminProjectId),
      emailVerified: decoded.email_verified === true,
    });
  } catch (err) {
    if (isConfigError(err)) {
      logAuthDiagnostic('config_missing', {
        missingVars: err.missingVars || [],
        adminMatchesAppletConfig: false,
      });
      return { ok: false, status: 503, code: 'CONFIG_MISSING', retryable: false, error: err.message };
    }
    const rawCode =
      err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : 'unknown';
    const rawMsg = err instanceof Error ? err.message : String(err);
    const classified = classifyFirebaseVerifyError(err, {
      adminProjectId,
      appletProjectId,
      tokenAud: jwtMeta.aud,
    });
    logAuthDiagnostic('verify_failed', {
      hasAuthHeader,
      bearerExtracted,
      firebaseErrorCode: rawCode,
      classifiedCode: classified.code,
      httpStatus: classified.status,
      retryable: classified.retryable,
      tokenAlg: jwtMeta.alg,
      issValidPrefix: jwtMeta.issMatchesExpectedPrefix,
      expiredLocally: jwtMeta.expiredLocally,
      adminProjectIdConfigured: Boolean(adminProjectId),
      adminMatchesAppletConfig: Boolean(adminProjectId && appletProjectId && adminProjectId === appletProjectId),
      tokenAudMatchesAdminProject: Boolean(jwtMeta.aud && adminProjectId && jwtMeta.aud === adminProjectId),
      safeErrorMessage: sanitizeLogMessage(rawMsg),
    });
    return {
      ok: false,
      status: classified.status,
      code: classified.code,
      retryable: classified.retryable,
      error: classified.error,
    };
  }

  const email = (decoded.email || '').toLowerCase();
  if (decoded.email_verified !== true || !email) {
    logAuthDiagnostic('permission_denied', {
      reason: 'email_not_verified_or_missing',
      emailVerified: decoded.email_verified === true,
    });
    return {
      ok: false,
      status: 403,
      code: 'auth/email-not-verified',
      retryable: false,
      error: 'Verified email account required for admin access.',
    };
  }

  if (email === BOOTSTRAPPED_OWNER_EMAIL) {
    logAuthDiagnostic('permission_ok', {
      role: 'owner',
      source: 'bootstrapped_owner',
    });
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
      logAuthDiagnostic('permission_denied', { reason: 'staff_role_doc_missing' });
      return {
        ok: false,
        status: 403,
        code: 'auth/admin-role-required',
        retryable: false,
        error: 'Owner or admin access required.',
      };
    }
    const roleData = roleSnap.data() as { role?: string; isActive?: boolean } | undefined;
    if (!roleData?.isActive || (roleData.role !== 'owner' && roleData.role !== 'admin')) {
      logAuthDiagnostic('permission_denied', {
        reason: 'staff_role_inactive_or_insufficient',
        isActive: Boolean(roleData?.isActive),
      });
      return {
        ok: false,
        status: 403,
        code: 'auth/admin-role-required',
        retryable: false,
        error: 'Owner or admin access required.',
      };
    }
    logAuthDiagnostic('permission_ok', {
      role: roleData.role,
      source: 'firestore_staff_roles',
    });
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
      return { ok: false, status: 503, code: 'CONFIG_MISSING', retryable: false, error: err.message };
    }
    const rawMsg = err instanceof Error ? err.message : String(err);
    logAuthDiagnostic('permission_lookup_failed', {
      safeErrorMessage: sanitizeLogMessage(rawMsg),
    });
    return {
      ok: false,
      status: 500,
      code: 'auth/role-lookup-failed',
      retryable: false,
      error: 'Unable to verify administrator role.',
    };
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
