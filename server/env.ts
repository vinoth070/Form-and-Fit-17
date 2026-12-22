/**
 * Server-Side Environment Loader & Strict Validator
 *
 * SECURITY BOUNDARY:
 * - SERVER ONLY. Never import this file from src/ or any browser module.
 * - Canonical variables:
 *     Public/App:  SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, PUBLIC_SITE_URL,
 *                  HOST_WHATSAPP_NUMBER, STORE_CURRENCY
 *     Server-Only: SUPABASE_SECRET_KEY
 *     Firebase:    VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN,
 *                  VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_APP_ID
 * - Backward-compatible aliases (mapped internally, never logged):
 *     SUPABASE_ANON_KEY         -> SUPABASE_PUBLISHABLE_KEY
 *     SUPABASE_SERVICE_ROLE_KEY -> SUPABASE_SECRET_KEY
 */

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: server/env.ts must only be imported in trusted server-side code.');
}

export type ServerKeySource = 'canonical' | 'legacy_alias' | 'missing';

export interface ServerConfigReportItem {
  name: string;
  scope: 'public' | 'server_only' | 'firebase_public';
  source: ServerKeySource;
  valid: boolean;
  message: string;
}

export interface ServerSupabaseEnv {
  url: string;
  publishableKey: string;
  publishableKeySource: ServerKeySource;
  secretKey: string;
  secretKeySource: ServerKeySource;
  publicSiteUrl: string;
  hostWhatsappNumber: string;
  storeCurrency: string;
}

const SUPPORTED_CURRENCIES = new Set(['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD']);

function readEnv(key: string): string {
  const val = process.env[key];
  return typeof val === 'string' ? val.trim() : '';
}

function isValidHttpsUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && u.hostname.length > 0;
  } catch {
    return false;
  }
}

export function isValidPublishableKeyFormat(key: string): boolean {
  if (!key) return false;
  if (key.startsWith('sb_publishable_') && key.length >= 20) return true;
  if (key.startsWith('eyJ') && key.split('.').length === 3) return true;
  return false;
}

export function isValidSecretKeyFormat(key: string): boolean {
  if (!key) return false;
  if (key.startsWith('sb_secret_') && key.length >= 20) return true;
  if (key.startsWith('eyJ') && key.split('.').length === 3) return true;
  return false;
}

function isValidInternationalPhone(raw: string): boolean {
  if (!raw) return false;
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

/**
 * Resolve canonical + backward-compatible alias env vars without printing any values.
 */
export function resolveServerEnv(): {
  env: ServerSupabaseEnv;
  errors: string[];
  report: ServerConfigReportItem[];
} {
  const url = readEnv('SUPABASE_URL');

  const canonicalPub = readEnv('SUPABASE_PUBLISHABLE_KEY');
  const legacyPub = readEnv('SUPABASE_ANON_KEY');
  const publishableKey = canonicalPub || legacyPub;
  const publishableKeySource: ServerKeySource = canonicalPub
    ? 'canonical'
    : legacyPub
    ? 'legacy_alias'
    : 'missing';

  const canonicalSecret = readEnv('SUPABASE_SECRET_KEY');
  const legacySecret = readEnv('SUPABASE_SERVICE_ROLE_KEY');
  const secretKey = canonicalSecret || legacySecret;
  const secretKeySource: ServerKeySource = canonicalSecret
    ? 'canonical'
    : legacySecret
    ? 'legacy_alias'
    : 'missing';

  const publicSiteUrl = readEnv('PUBLIC_SITE_URL') || readEnv('APP_URL');
  const hostWhatsappNumber = readEnv('HOST_WHATSAPP_NUMBER');
  const storeCurrency = (readEnv('STORE_CURRENCY') || 'INR').toUpperCase();

  const fbApiKey = readEnv('VITE_FIREBASE_API_KEY');
  const fbAuthDomain = readEnv('VITE_FIREBASE_AUTH_DOMAIN');
  const fbProjectId = readEnv('VITE_FIREBASE_PROJECT_ID');
  const fbAppId = readEnv('VITE_FIREBASE_APP_ID');

  const errors: string[] = [];

  const urlValid = isValidHttpsUrl(url);
  if (!url) errors.push('Missing required environment variable: SUPABASE_URL');
  else if (!urlValid) errors.push('Invalid SUPABASE_URL: must be a valid https:// project URL.');

  const pubValid = isValidPublishableKeyFormat(publishableKey);
  if (!publishableKey) {
    errors.push('Missing required environment variable: SUPABASE_PUBLISHABLE_KEY (legacy alias: SUPABASE_ANON_KEY).');
  } else if (!pubValid) {
    errors.push('Invalid SUPABASE_PUBLISHABLE_KEY format (expected sb_publishable_... key).');
  }

  const secretValid = isValidSecretKeyFormat(secretKey);
  if (!secretKey) {
    errors.push('Missing required server-only variable: SUPABASE_SECRET_KEY (legacy alias: SUPABASE_SERVICE_ROLE_KEY).');
  } else if (!secretValid) {
    errors.push('Invalid SUPABASE_SECRET_KEY format (expected sb_secret_... key).');
  }

  const siteUrlValid = Boolean(publicSiteUrl) && isValidHttpsUrl(publicSiteUrl);
  if (publicSiteUrl && !siteUrlValid) {
    errors.push('Invalid PUBLIC_SITE_URL: must be a valid https:// URL.');
  }

  const waValid = Boolean(hostWhatsappNumber) && isValidInternationalPhone(hostWhatsappNumber);
  if (hostWhatsappNumber && !waValid) {
    errors.push('Invalid HOST_WHATSAPP_NUMBER: expected 10-15 digits in international format.');
  }

  const currencyValid = SUPPORTED_CURRENCIES.has(storeCurrency);
  if (!currencyValid) {
    errors.push('Invalid STORE_CURRENCY: expected a supported ISO currency code (e.g., INR).');
  }

  const report: ServerConfigReportItem[] = [
    {
      name: 'SUPABASE_URL',
      scope: 'public',
      source: url ? 'canonical' : 'missing',
      valid: urlValid,
      message: urlValid ? 'Valid HTTPS URL.' : url ? 'Invalid HTTPS URL.' : 'Missing.',
    },
    {
      name: 'SUPABASE_PUBLISHABLE_KEY',
      scope: 'public',
      source: publishableKeySource,
      valid: pubValid,
      message:
        pubValid && publishableKeySource === 'legacy_alias'
          ? 'Valid (mapped from legacy SUPABASE_ANON_KEY).'
          : pubValid
          ? 'Valid canonical publishable key.'
          : publishableKey
          ? 'Unexpected key format.'
          : 'Missing.',
    },
    {
      name: 'SUPABASE_SECRET_KEY',
      scope: 'server_only',
      source: secretKeySource,
      valid: secretValid,
      message:
        secretValid && secretKeySource === 'legacy_alias'
          ? 'Valid (mapped from legacy SUPABASE_SERVICE_ROLE_KEY).'
          : secretValid
          ? 'Valid canonical server secret key.'
          : secretKey
          ? 'Unexpected key format.'
          : 'Missing.',
    },
    {
      name: 'PUBLIC_SITE_URL',
      scope: 'public',
      source: readEnv('PUBLIC_SITE_URL') ? 'canonical' : readEnv('APP_URL') ? 'legacy_alias' : 'missing',
      valid: siteUrlValid,
      message: siteUrlValid ? 'Valid HTTPS URL.' : publicSiteUrl ? 'Invalid HTTPS URL.' : 'Missing.',
    },
    {
      name: 'HOST_WHATSAPP_NUMBER',
      scope: 'public',
      source: hostWhatsappNumber ? 'canonical' : 'missing',
      valid: waValid,
      message: waValid ? 'Valid international format.' : hostWhatsappNumber ? 'Invalid format.' : 'Missing.',
    },
    {
      name: 'STORE_CURRENCY',
      scope: 'public',
      source: readEnv('STORE_CURRENCY') ? 'canonical' : 'missing',
      valid: currencyValid,
      message: currencyValid ? `Configured (${storeCurrency}).` : 'Unsupported currency code.',
    },
    {
      name: 'VITE_FIREBASE_API_KEY',
      scope: 'firebase_public',
      source: fbApiKey ? 'canonical' : 'missing',
      valid: Boolean(fbApiKey),
      message: fbApiKey ? 'Set in env.' : 'Not set in env (using firebase-applet-config.json in app).',
    },
    {
      name: 'VITE_FIREBASE_AUTH_DOMAIN',
      scope: 'firebase_public',
      source: fbAuthDomain ? 'canonical' : 'missing',
      valid: Boolean(fbAuthDomain),
      message: fbAuthDomain ? 'Set in env.' : 'Not set in env (using firebase-applet-config.json in app).',
    },
    {
      name: 'VITE_FIREBASE_PROJECT_ID',
      scope: 'firebase_public',
      source: fbProjectId ? 'canonical' : 'missing',
      valid: Boolean(fbProjectId),
      message: fbProjectId ? 'Set in env.' : 'Not set in env (using firebase-applet-config.json in app).',
    },
    {
      name: 'VITE_FIREBASE_APP_ID',
      scope: 'firebase_public',
      source: fbAppId ? 'canonical' : 'missing',
      valid: Boolean(fbAppId),
      message: fbAppId ? 'Set in env.' : 'Not set in env (using firebase-applet-config.json in app).',
    },
  ];

  return {
    env: {
      url,
      publishableKey,
      publishableKeySource,
      secretKey,
      secretKeySource,
      publicSiteUrl,
      hostWhatsappNumber,
      storeCurrency,
    },
    errors,
    report,
  };
}

/**
 * Throws a safe, descriptive error naming only missing/invalid variable names (never values).
 */
export function assertServerSupabasePublicEnv(): Pick<ServerSupabaseEnv, 'url' | 'publishableKey' | 'publishableKeySource'> {
  const { env } = resolveServerEnv();
  const missing: string[] = [];
  if (!isValidHttpsUrl(env.url)) missing.push('SUPABASE_URL');
  if (!isValidPublishableKeyFormat(env.publishableKey)) missing.push('SUPABASE_PUBLISHABLE_KEY');
  if (missing.length > 0) {
    throw new Error(`Supabase public configuration invalid or missing: ${missing.join(', ')}`);
  }
  return {
    url: env.url,
    publishableKey: env.publishableKey,
    publishableKeySource: env.publishableKeySource,
  };
}

export function assertServerSupabaseAdminEnv(): Pick<ServerSupabaseEnv, 'url' | 'secretKey' | 'secretKeySource'> {
  const { env } = resolveServerEnv();
  const missing: string[] = [];
  if (!isValidHttpsUrl(env.url)) missing.push('SUPABASE_URL');
  if (!isValidSecretKeyFormat(env.secretKey)) missing.push('SUPABASE_SECRET_KEY');
  if (missing.length > 0) {
    throw new Error(`Supabase server-only configuration invalid or missing: ${missing.join(', ')}`);
  }
  return {
    url: env.url,
    secretKey: env.secretKey,
    secretKeySource: env.secretKeySource,
  };
}
