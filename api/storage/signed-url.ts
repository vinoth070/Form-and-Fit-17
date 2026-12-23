import {
  isConfigError,
  verifyOwnerOrAdminRequest,
} from '../../server/firebaseAdmin.js';
import { getSupabaseAdminClient } from '../../server/supabaseAdmin.js';

const PRIVATE_DRAFT_BUCKET = 'form-fit-private-drafts';
const PUBLIC_BUCKET = 'form-fit-media';
const ALLOWED_BUCKETS = new Set([PRIVATE_DRAFT_BUCKET, PUBLIC_BUCKET]);
const SAFE_STORAGE_PATH_RE = /^(products|payment-qr|banners|categories|other)\/[a-zA-Z0-9._-]+$/;
const SIGNED_URL_TTL_SECONDS = 3600; // 1 hour admin preview window

function parseJsonBody(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === 'object') return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return null;
}

function normalizeStoragePath(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input.trim().replace(/^\/+/, '');
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const authResult = await verifyOwnerOrAdminRequest(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json({
      error: authResult.error,
      ...(authResult.code ? { code: authResult.code } : {}),
      ...(authResult.retryable !== undefined ? { retryable: authResult.retryable } : {}),
    });
  }

  const body = parseJsonBody(req.body);
  const storagePath = normalizeStoragePath(body?.path);
  const requestedBucket =
    typeof body?.bucket === 'string' && body.bucket.trim()
      ? body.bucket.trim()
      : PRIVATE_DRAFT_BUCKET;

  if (!ALLOWED_BUCKETS.has(requestedBucket)) {
    return res.status(400).json({ error: 'Invalid storage bucket requested.' });
  }

  if (!SAFE_STORAGE_PATH_RE.test(storagePath) || storagePath.includes('..')) {
    return res.status(400).json({ error: 'Invalid storage path.' });
  }

  try {
    const supabaseAdmin = getSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.storage
      .from(requestedBucket)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

    if (error || !data?.signedUrl) {
      console.error('Supabase createSignedUrl failed:', error?.message || 'empty response');
      return res.status(404).json({
        error: 'Unable to create signed preview URL for this draft image.',
      });
    }

    return res.status(200).json({
      bucket: requestedBucket,
      path: storagePath,
      signedUrl: data.signedUrl,
      expiresInSeconds: SIGNED_URL_TTL_SECONDS,
    });
  } catch (err) {
    if (isConfigError(err)) {
      return res.status(503).json({ error: err.message });
    }
    const msg = err instanceof Error ? err.message : 'Unable to generate signed preview URL.';
    console.error('Storage signed-url route failed:', msg);
    return res.status(500).json({ error: 'Unable to generate signed preview URL.' });
  }
}
