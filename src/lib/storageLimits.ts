/**
 * Shared Application Storage Safety Cap (Client-Side Mirror)
 *
 * Explicitly labeled as an application safety cap — NOT a guaranteed
 * provider quota from Supabase billing.
 */
export const MAX_APP_STORAGE_BYTES = 700 * 1024 * 1024; // 734,003,200 bytes (700 MiB)
export const MAX_APP_STORAGE_LABEL = '700 MiB (application safety cap)';

export const STORAGE_WARN_THRESHOLD_PCT = 80;
export const STORAGE_CRITICAL_THRESHOLD_PCT = 90;
export const STORAGE_FULL_THRESHOLD_PCT = 100;

export function getStorageWarningLevel(percent: number): 'ok' | 'warn' | 'critical' | 'full' {
  if (!Number.isFinite(percent)) return 'ok';
  if (percent >= STORAGE_FULL_THRESHOLD_PCT) return 'full';
  if (percent >= STORAGE_CRITICAL_THRESHOLD_PCT) return 'critical';
  if (percent >= STORAGE_WARN_THRESHOLD_PCT) return 'warn';
  return 'ok';
}
