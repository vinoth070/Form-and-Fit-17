import {
  getSupabaseStoragePublicUrl,
  isConfigError,
  verifyOwnerOrAdminRequest,
} from '../../server/firebaseAdmin.js';
import { getSupabaseAdminClient } from '../../server/supabaseAdmin.js';

const PUBLIC_BUCKET = 'form-fit-media';
const PRIVATE_DRAFT_BUCKET = 'form-fit-private-drafts';
const SAFE_PROMOTABLE_PATH_RE = /^(products|banners|categories|other)\/[a-zA-Z0-9._-]+$/;
const SIGNED_URL_TTL_SECONDS = 3600;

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

function guessMimeType(path: string, blobType?: string): string {
  if (blobType && blobType.startsWith('image/')) return blobType;
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.avif')) return 'image/avif';
  return 'image/jpeg';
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
  const storagePath = normalizeStoragePath(body?.storagePath || body?.path);
  const direction = typeof body?.direction === 'string' ? body.direction.trim().toLowerCase() : '';

  if (direction !== 'publish' && direction !== 'unpublish') {
    return res.status(400).json({ error: 'Invalid direction. Expected "publish" or "unpublish".' });
  }

  if (!SAFE_PROMOTABLE_PATH_RE.test(storagePath) || storagePath.includes('..')) {
    return res.status(400).json({
      error: 'Invalid media image path. Expected "<products|banners|categories|other>/<filename>".',
    });
  }

  const sourceBucket = direction === 'publish' ? PRIVATE_DRAFT_BUCKET : PUBLIC_BUCKET;
  const targetBucket = direction === 'publish' ? PUBLIC_BUCKET : PRIVATE_DRAFT_BUCKET;

  try {
    const supabaseAdmin = getSupabaseAdminClient();

    // Confirm the private draft bucket exists and is strictly private before moving images.
    const { data: privateInfo, error: privateErr } =
      await supabaseAdmin.storage.getBucket(PRIVATE_DRAFT_BUCKET);
    if (privateErr || !privateInfo) {
      return res.status(503).json({
        code: 'PRIVATE_BUCKET_MISSING',
        error:
          'Private draft bucket "form-fit-private-drafts" is not created yet in Supabase. Run supabase/migrations/005_draft_media_privacy_plan.sql first.',
      });
    }
    if (privateInfo.public === true) {
      return res.status(503).json({
        code: 'PRIVATE_BUCKET_PUBLIC',
        error:
          'Bucket "form-fit-private-drafts" must be private (public = false) before moving images.',
      });
    }

    // Download source bytes; if already moved to target, handle idempotently without failing.
    const { data: downloaded, error: dlErr } = await supabaseAdmin.storage
      .from(sourceBucket)
      .download(storagePath);

    if (dlErr || !downloaded) {
      const { data: targetCheck } = await supabaseAdmin.storage
        .from(targetBucket)
        .createSignedUrl(storagePath, 60);
      if (targetCheck?.signedUrl) {
        if (direction === 'publish') {
          const { data: pubData } = supabaseAdmin.storage.from(PUBLIC_BUCKET).getPublicUrl(storagePath);
          const publicUrl = pubData?.publicUrl || getSupabaseStoragePublicUrl(PUBLIC_BUCKET, storagePath);
          return res.status(200).json({
            bucket: PUBLIC_BUCKET,
            path: storagePath,
            storagePath,
            publicUrl,
            signedUrl: null,
            isPrivate: false,
            alreadyInTarget: true,
          });
        }
        const { data: signed } = await supabaseAdmin.storage
          .from(PRIVATE_DRAFT_BUCKET)
          .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
        return res.status(200).json({
          bucket: PRIVATE_DRAFT_BUCKET,
          path: storagePath,
          storagePath,
          publicUrl: null,
          signedUrl: signed?.signedUrl || null,
          isPrivate: true,
          alreadyInTarget: true,
        });
      }
      return res.status(404).json({
        error: `Image "${storagePath}" was not found in "${sourceBucket}".`,
      });
    }

    const bytes = Buffer.from(await downloaded.arrayBuffer());
    const contentType = guessMimeType(storagePath, downloaded.type);

    const { error: uploadErr } = await supabaseAdmin.storage
      .from(targetBucket)
      .upload(storagePath, bytes, {
        contentType,
        cacheControl: direction === 'publish' ? '31536000' : '300',
        upsert: true,
      });

    if (uploadErr) {
      console.error(`Failed to copy ${storagePath} to ${targetBucket}:`, uploadErr.message);
      return res.status(502).json({
        error: `Unable to move image to "${targetBucket}". Existing file was preserved safely.`,
      });
    }

    // Remove source copy ONLY after verified upload to target succeeded.
    const { error: removeErr } = await supabaseAdmin.storage.from(sourceBucket).remove([storagePath]);
    if (removeErr) {
      console.error(`Warning: failed to remove old copy from ${sourceBucket}:`, removeErr.message);
      if (direction === 'unpublish') {
        return res.status(502).json({
          error:
            'Image was copied to private draft storage, but the old public copy could not be removed automatically. Please verify and remove the public copy.',
          copiedToPrivate: true,
        });
      }
    }

    if (direction === 'publish') {
      const { data: pubData } = supabaseAdmin.storage.from(PUBLIC_BUCKET).getPublicUrl(storagePath);
      const publicUrl = pubData?.publicUrl || getSupabaseStoragePublicUrl(PUBLIC_BUCKET, storagePath);
      return res.status(200).json({
        bucket: PUBLIC_BUCKET,
        path: storagePath,
        storagePath,
        publicUrl,
        signedUrl: null,
        isPrivate: false,
      });
    }

    const { data: signed } = await supabaseAdmin.storage
      .from(PRIVATE_DRAFT_BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

    return res.status(200).json({
      bucket: PRIVATE_DRAFT_BUCKET,
      path: storagePath,
      storagePath,
      publicUrl: null,
      signedUrl: signed?.signedUrl || null,
      isPrivate: true,
    });
  } catch (err) {
    if (isConfigError(err)) {
      return res.status(503).json({ error: err.message });
    }
    const msg = err instanceof Error ? err.message : 'Unable to move product image between buckets.';
    console.error('Storage promote route failed:', msg);
    return res.status(500).json({ error: 'Unable to update product image visibility.' });
  }
}
