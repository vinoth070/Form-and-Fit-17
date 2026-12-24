/**
 * Shared Application Storage Safety Cap (Server-Side)
 *
 * IMPORTANT:
 * This 700 MiB ceiling is an APPLICATION-LEVEL SAFETY CAP, not a guarantee
 * of the provider's Supabase billing quota. Always display the live provider
 * quota separately when accessible from the Supabase Management API.
 */
export const MAX_APP_STORAGE_BYTES = 700 * 1024 * 1024; // 734,003,200 bytes (700 MiB)
export const MAX_APP_STORAGE_LABEL = '700 MiB (approx. 700 MB safety cap)';

export const STORAGE_WARN_THRESHOLD_PCT = 80;
export const STORAGE_CRITICAL_THRESHOLD_PCT = 90;
export const STORAGE_FULL_THRESHOLD_PCT = 100;

export const RESERVATION_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const RESERVATIONS_COLLECTION = 'storageQuotaReservations';
