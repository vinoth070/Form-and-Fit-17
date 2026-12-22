/**
 * Browser-safe public environment configuration reader & validator.
 *
 * SECURITY BOUNDARY:
 * - Reads ONLY public VITE_* variables and existing firebase-applet-config.json.
 * - NEVER reads, imports, accepts, or persists server-only secret keys.
 * - Supports safe backward-compatible alias mapping for legacy public key names
 *   (VITE_SUPABASE_ANON_KEY -> VITE_SUPABASE_PUBLISHABLE_KEY).
 */

import firebaseAppletConfig from '../../firebase-applet-config.json';

export type ConfigSource = 'canonical' | 'legacy_alias' | 'applet_config' | 'missing';

export interface EnvCheckItem {
  canonicalName: string;
  scope: 'public' | 'server_only' | 'firebase_public';
  status: 'configured' | 'legacy_alias' | 'missing' | 'invalid' | 'server_managed';
  note: string;
}

export interface PublicSupabaseConfig {
  url: string;
  publishableKey: string;
  urlSource: ConfigSource;
  keySource: ConfigSource;
}

export interface PublicAppConfig {
  supabase: PublicSupabaseConfig | null;
  publicSiteUrl: string;
  hostWhatsappNumber: string;
  storeCurrency: string;
  firebase: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    appId: string;
    source: ConfigSource;
  };
  validationErrors: string[];
  checklist: EnvCheckItem[];
}

const SUPPORTED_CURRENCIES = new Set(['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD']);
const LEGACY_JWT_PREFIX = 'eyJ';
const PUBLISHABLE_KEY_PREFIX = 'sb_publishable_';

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isValidHttpsUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function isValidPublishableKeyFormat(key: string): boolean {
  if (!key) return false;
  // Support new Supabase Publishable Key format and legacy anon JWT during transition.
  if (key.startsWith(PUBLISHABLE_KEY_PREFIX) && key.length >= 20) return true;
  if (key.startsWith(LEGACY_JWT_PREFIX) && key.split('.').length === 3) return true;
  return false;
}

function isValidInternationalPhone(raw: string): boolean {
  if (!raw) return false;
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

function isValidCurrency(raw: string): boolean {
  if (!raw) return false;
  return SUPPORTED_CURRENCIES.has(raw.toUpperCase());
}

/**
 * Resolve browser-safe public environment configuration without exposing any secret values.
 */
export function getPublicAppConfig(): PublicAppConfig {
  const env = import.meta.env as Record<string, string | undefined>;
  const validationErrors: string[] = [];

  // Firebase config: prefer explicit VITE_FIREBASE_* env vars, preserving firebase-applet-config.json.
  const fbApiKey = clean(env.VITE_FIREBASE_API_KEY) || clean(firebaseAppletConfig.apiKey);
  const fbAuthDomain = clean(env.VITE_FIREBASE_AUTH_DOMAIN) || clean(firebaseAppletConfig.authDomain);
  const fbProjectId = clean(env.VITE_FIREBASE_PROJECT_ID) || clean(firebaseAppletConfig.projectId);
  const fbAppId = clean(env.VITE_FIREBASE_APP_ID) || clean(firebaseAppletConfig.appId);
  const fbHasAllEnv = Boolean(
    clean(env.VITE_FIREBASE_API_KEY) &&
      clean(env.VITE_FIREBASE_AUTH_DOMAIN) &&
      clean(env.VITE_FIREBASE_PROJECT_ID) &&
      clean(env.VITE_FIREBASE_APP_ID)
  );
  const fbComplete = Boolean(fbApiKey && fbAuthDomain && fbProjectId && fbAppId);
  const fbSource: ConfigSource = fbHasAllEnv ? 'canonical' : fbComplete ? 'applet_config' : 'missing';

  if (!fbComplete) {
    validationErrors.push('Firebase public configuration is incomplete (check VITE_FIREBASE_* variables).');
  }

  // Supabase public config (canonical new key with legacy alias fallback).
  const supabaseUrl = clean(env.VITE_SUPABASE_URL);
  const urlSource: ConfigSource = supabaseUrl ? 'canonical' : 'missing';

  const canonicalPubKey = clean(env.VITE_SUPABASE_PUBLISHABLE_KEY);
  const legacyAnonKey = clean(env.VITE_SUPABASE_ANON_KEY);
  const publishableKey = canonicalPubKey || legacyAnonKey;
  const keySource: ConfigSource = canonicalPubKey
    ? 'canonical'
    : legacyAnonKey
    ? 'legacy_alias'
    : 'missing';

  let supabase: PublicSupabaseConfig | null = null;
  let urlStatus: EnvCheckItem['status'] = 'missing';
  let keyStatus: EnvCheckItem['status'] = 'missing';

  if (supabaseUrl) {
    if (isValidHttpsUrl(supabaseUrl)) {
      urlStatus = 'configured';
    } else {
      urlStatus = 'invalid';
      validationErrors.push('SUPABASE_URL must be a valid HTTPS project URL.');
    }
  }

  if (publishableKey) {
    if (!isValidPublishableKeyFormat(publishableKey)) {
      keyStatus = 'invalid';
      validationErrors.push('SUPABASE_PUBLISHABLE_KEY does not match the expected publishable key format.');
    } else {
      keyStatus = keySource === 'legacy_alias' ? 'legacy_alias' : 'configured';
    }
  }

  if (urlStatus === 'configured' && (keyStatus === 'configured' || keyStatus === 'legacy_alias')) {
    supabase = {
      url: supabaseUrl,
      publishableKey,
      urlSource,
      keySource,
    };
  }

  // Storefront metadata public vars
  const publicSiteUrl = clean(env.VITE_PUBLIC_SITE_URL) || (typeof window !== 'undefined' ? window.location.origin : '');
  const hostWhatsappNumber = clean(env.VITE_HOST_WHATSAPP_NUMBER);
  const storeCurrency = (clean(env.VITE_STORE_CURRENCY) || 'INR').toUpperCase();

  const siteUrlStatus: EnvCheckItem['status'] = clean(env.VITE_PUBLIC_SITE_URL)
    ? isValidHttpsUrl(clean(env.VITE_PUBLIC_SITE_URL))
      ? 'configured'
      : 'invalid'
    : 'configured';

  const whatsappStatus: EnvCheckItem['status'] = hostWhatsappNumber
    ? isValidInternationalPhone(hostWhatsappNumber)
      ? 'configured'
      : 'invalid'
    : 'missing';

  const currencyStatus: EnvCheckItem['status'] = isValidCurrency(storeCurrency) ? 'configured' : 'invalid';

  if (siteUrlStatus === 'invalid') {
    validationErrors.push('PUBLIC_SITE_URL must be a valid HTTPS URL.');
  }
  if (whatsappStatus === 'invalid') {
    validationErrors.push('HOST_WHATSAPP_NUMBER must be a valid international phone number (10-15 digits).');
  }
  if (currencyStatus === 'invalid') {
    validationErrors.push('STORE_CURRENCY must be a supported ISO currency code (e.g., INR).');
  }

  const checklist: EnvCheckItem[] = [
    {
      canonicalName: 'SUPABASE_URL',
      scope: 'public',
      status: urlStatus,
      note:
        urlStatus === 'configured'
          ? 'Valid HTTPS URL configured (public).'
          : urlStatus === 'invalid'
          ? 'Must be a valid https:// project URL.'
          : 'Not set in browser env (active preview uses Firebase).',
    },
    {
      canonicalName: 'SUPABASE_PUBLISHABLE_KEY',
      scope: 'public',
      status: keyStatus,
      note:
        keyStatus === 'configured'
          ? 'New Publishable Key configured (public RLS-scoped).'
          : keyStatus === 'legacy_alias'
          ? 'Using legacy alias VITE_SUPABASE_ANON_KEY — rename to VITE_SUPABASE_PUBLISHABLE_KEY.'
          : keyStatus === 'invalid'
          ? 'Invalid publishable key format.'
          : 'Not set in browser env (active preview uses Firebase).',
    },
    {
      canonicalName: 'SUPABASE_SECRET_KEY',
      scope: 'server_only',
      status: 'server_managed',
      note: 'Server-only secret. Never exposed, entered, or saved in the browser or Vite env.',
    },
    {
      canonicalName: 'PUBLIC_SITE_URL',
      scope: 'public',
      status: siteUrlStatus,
      note:
        clean(env.VITE_PUBLIC_SITE_URL)
          ? siteUrlStatus === 'configured'
            ? 'Valid public HTTPS origin set.'
            : 'Invalid HTTPS URL.'
          : 'Defaults safely to active browser origin.',
    },
    {
      canonicalName: 'HOST_WHATSAPP_NUMBER',
      scope: 'public',
      status: whatsappStatus,
      note:
        whatsappStatus === 'configured'
          ? 'Valid international WhatsApp number configured.'
          : whatsappStatus === 'invalid'
          ? 'Must be 10-15 digits with country code.'
          : 'Managed in Storefront Settings below.',
    },
    {
      canonicalName: 'STORE_CURRENCY',
      scope: 'public',
      status: currencyStatus,
      note: currencyStatus === 'configured' ? `Active currency: ${storeCurrency}.` : 'Unsupported currency code.',
    },
    {
      canonicalName: 'VITE_FIREBASE_API_KEY',
      scope: 'firebase_public',
      status: fbApiKey ? 'configured' : 'missing',
      note: fbSource === 'applet_config' ? 'Active via firebase-applet-config.json.' : fbApiKey ? 'Active via env.' : 'Missing.',
    },
    {
      canonicalName: 'VITE_FIREBASE_AUTH_DOMAIN',
      scope: 'firebase_public',
      status: fbAuthDomain ? 'configured' : 'missing',
      note: fbSource === 'applet_config' ? 'Active via firebase-applet-config.json.' : fbAuthDomain ? 'Active via env.' : 'Missing.',
    },
    {
      canonicalName: 'VITE_FIREBASE_PROJECT_ID',
      scope: 'firebase_public',
      status: fbProjectId ? 'configured' : 'missing',
      note: fbSource === 'applet_config' ? 'Active via firebase-applet-config.json.' : fbProjectId ? 'Active via env.' : 'Missing.',
    },
    {
      canonicalName: 'VITE_FIREBASE_APP_ID',
      scope: 'firebase_public',
      status: fbAppId ? 'configured' : 'missing',
      note: fbSource === 'applet_config' ? 'Active via firebase-applet-config.json.' : fbAppId ? 'Active via env.' : 'Missing.',
    },
  ];

  return {
    supabase,
    publicSiteUrl,
    hostWhatsappNumber,
    storeCurrency,
    firebase: {
      apiKey: fbApiKey,
      authDomain: fbAuthDomain,
      projectId: fbProjectId,
      appId: fbAppId,
      source: fbSource,
    },
    validationErrors,
    checklist,
  };
}
