import { randomUUID } from 'node:crypto';
import {
  getAdminFirestore,
  getSupabaseStoragePublicUrl,
  isConfigError,
  verifyOwnerOrAdminRequest,
} from '../../server/firebaseAdmin.js';
import { getSupabaseAdminClient } from '../../server/supabaseAdmin.js';
import { fetchActualSupabasePlanQuota } from '../../server/supabaseQuota.js';
import {
  MAX_APP_STORAGE_BYTES,
  RESERVATION_TTL_MS,
  RESERVATIONS_COLLECTION,
} from '../../server/storageLimits.js';

const BUCKET = 'form-fit-media';
const PRIVATE_DRAFT_BUCKET = 'form-fit-private-drafts';
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB individual file limit
const ALL_FOLDERS = ['products', 'payment-qr', 'banners', 'categories', 'other', 'trash'] as const;
const ALLOWED_FOLDERS = new Set<string>(['products', 'payment-qr', 'banners', 'categories', 'other']);

const ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

const ALLOWED_EXTENSIONS_BY_MIME: Record<string, Set<string>> = {
  'image/jpeg': new Set(['jpg', 'jpeg']),
  'image/png': new Set(['png']),
  'image/webp': new Set(['webp']),
  'image/avif': new Set(['avif']),
};

function sanitizeFileStem(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const withoutExt = raw.replace(/\.[^/.]+$/, '');
  return withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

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

async function getConfiguredQuotaBytes(): Promise<number | null> {
  const envQuota = Number(process.env.SUPABASE_STORAGE_QUOTA_BYTES);
  if (Number.isFinite(envQuota) && envQuota > 0) return envQuota;
  try {
    const settingsSnap = await getAdminFirestore().collection('settings').doc('store').get();
    if (settingsSnap.exists) {
      const q = Number(settingsSnap.data()?.storageQuotaBytes);
      if (Number.isFinite(q) && q > 0) return q;
    }
  } catch {
    // Non-fatal: do not invent a quota when unavailable.
  }
  return null;
}

async function computeCurrentBucketBytes(
  supabaseAdmin: ReturnType<typeof getSupabaseAdminClient>,
  targetBucket: string
): Promise<number> {
  let total = 0;
  for (const folder of ALL_FOLDERS) {
    let offset = 0;
    const pageSize = 100;
    while (offset < 10000) {
      const { data, error } = await supabaseAdmin.storage.from(targetBucket).list(folder, {
        limit: pageSize,
        offset,
      });
      if (error || !data || data.length === 0) break;
      for (const item of data) {
        if (!item.name || item.name === '.emptyFolderPlaceholder' || item.id === null) continue;
        total += Number((item.metadata as { size?: number } | null)?.size) || 0;
      }
      if (data.length < pageSize) break;
      offset += pageSize;
    }
  }
  return total;
}

async function reserveStorageBytesAtomic(
  reservationId: string,
  bytes: number,
  combinedUsedBytes: number,
  effectiveLimitBytes: number,
  actorUid: string
): Promise<{ ok: boolean; reservedBytes: number }> {
  const db = getAdminFirestore();
  const now = Date.now();
  const colRef = db.collection(RESERVATIONS_COLLECTION);
  const resRef = colRef.doc(reservationId);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(colRef.limit(250));
    let activeReserved = 0;
    const expiredRefs: FirebaseFirestore.DocumentReference[] = [];
    for (const d of snap.docs) {
      const data = d.data() as { bytes?: number; expiresAtMs?: number };
      const exp = Number(data.expiresAtMs) || 0;
      if (exp <= now) {
        expiredRefs.push(d.ref);
      } else {
        activeReserved += Math.max(0, Number(data.bytes) || 0);
      }
    }
    for (const ref of expiredRefs) {
      tx.delete(ref);
    }

    if (combinedUsedBytes + activeReserved + bytes > effectiveLimitBytes) {
      return { ok: false, reservedBytes: activeReserved };
    }

    tx.set(resRef, {
      bytes,
      expiresAtMs: now + RESERVATION_TTL_MS,
      actorUid,
    });
    return { ok: true, reservedBytes: activeReserved + bytes };
  });
}

async function releaseReservationSafe(reservationId: string): Promise<void> {
  try {
    await getAdminFirestore().collection(RESERVATIONS_COLLECTION).doc(reservationId).delete();
  } catch {
    // TTL expiration cleans up stale reservations automatically
  }
}

function isBucketMissingError(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes('bucket not found') || lower.includes('does not exist') || lower.includes('not found');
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
  if (!body) {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  const folder = typeof body.folder === 'string' ? body.folder.trim() : '';
  const contentType = typeof body.contentType === 'string' ? body.contentType.trim().toLowerCase() : '';
  const rawSize = Number(body.sizeBytes);
  const rawVisibility = typeof body.visibility === 'string' ? body.visibility.trim().toLowerCase() : 'published';

  if (rawVisibility !== 'draft' && rawVisibility !== 'published') {
    return res.status(400).json({ error: 'Invalid visibility value. Expected "draft" or "published".' });
  }

  if (!ALLOWED_FOLDERS.has(folder)) {
    return res.status(400).json({
      error: 'Invalid storage folder. Allowed folders: products, payment-qr, banners, categories, other.',
    });
  }

  const isPrivateDraft = folder !== 'payment-qr' && rawVisibility === 'draft';
  const targetBucket = isPrivateDraft ? PRIVATE_DRAFT_BUCKET : BUCKET;

  const extension = ALLOWED_TYPES[contentType];
  if (!extension) {
    return res.status(400).json({
      error: 'Unsupported image type. Allowed types: JPEG, PNG, WEBP, AVIF.',
    });
  }

  if (typeof body.fileName === 'string' && body.fileName.includes('.')) {
    const rawExt = body.fileName.split('.').pop()?.trim().toLowerCase() || '';
    const allowedExts = ALLOWED_EXTENSIONS_BY_MIME[contentType];
    if (rawExt && allowedExts && !allowedExts.has(rawExt)) {
      return res.status(400).json({
        error: `File extension ".${rawExt}" does not match image type "${contentType}".`,
      });
    }
  }

  if (!Number.isFinite(rawSize) || rawSize <= 0) {
    return res.status(400).json({ error: 'Valid positive image file size (sizeBytes) is required.' });
  }
  if (rawSize > MAX_UPLOAD_BYTES) {
    return res.status(400).json({ error: 'Image exceeds the 10 MB maximum upload limit.' });
  }

  const stem = sanitizeFileStem(body.fileName);
  const fileName = stem ? `${randomUUID()}-${stem}.${extension}` : `${randomUUID()}.${extension}`;
  const path = `${folder}/${fileName}`;
  const reservationId = `${targetBucket}__${folder}__${fileName}`.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 160);
  let reserved = false;

  try {
    const supabaseAdmin = getSupabaseAdminClient();

    // If uploading a private draft image, confirm the private bucket exists so drafts are never exposed publicly.
    let privateBucketExists = false;
    try {
      const { data: privateBucketInfo, error: privateBucketErr } =
        await supabaseAdmin.storage.getBucket(PRIVATE_DRAFT_BUCKET);
      if (!privateBucketErr && privateBucketInfo) {
        privateBucketExists = true;
        if (isPrivateDraft && privateBucketInfo.public === true) {
          return res.status(503).json({
            code: 'PRIVATE_BUCKET_PUBLIC',
            error:
              'Security check blocked upload: bucket "form-fit-private-drafts" is currently marked public in Supabase. Set it to private (public = false) before uploading draft images.',
          });
        }
      }
    } catch {
      privateBucketExists = false;
    }

    if (isPrivateDraft && !privateBucketExists) {
      return res.status(503).json({
        code: 'PRIVATE_BUCKET_MISSING',
        error:
          'Private draft bucket "form-fit-private-drafts" is not created yet in Supabase. Run supabase/migrations/005_draft_media_privacy_plan.sql in Supabase SQL Editor to keep draft images strictly private.',
      });
    }

    // Enforce the shared 700 MiB application safety cap AND any stricter provider quota
    const [planQuota, configuredQuotaBytes] = await Promise.all([
      fetchActualSupabasePlanQuota(),
      getConfiguredQuotaBytes(),
    ]);
    const actualProviderLimitBytes =
      planQuota.providerQuotaAvailable && planQuota.providerQuotaBytes && planQuota.providerQuotaBytes > 0
        ? planQuota.providerQuotaBytes
        : null;

    let effectiveLimitBytes = MAX_APP_STORAGE_BYTES;
    let effectiveLimitSource: 'supabase_plan' | 'app_cap_700mib' | 'manual_quota' = 'app_cap_700mib';
    if (actualProviderLimitBytes !== null && actualProviderLimitBytes < effectiveLimitBytes) {
      effectiveLimitBytes = actualProviderLimitBytes;
      effectiveLimitSource = 'supabase_plan';
    }
    if (configuredQuotaBytes !== null && configuredQuotaBytes > 0 && configuredQuotaBytes < effectiveLimitBytes) {
      effectiveLimitBytes = configuredQuotaBytes;
      effectiveLimitSource = 'manual_quota';
    }

    const [publicUsed, privateUsed] = await Promise.all([
      computeCurrentBucketBytes(supabaseAdmin, BUCKET),
      privateBucketExists
        ? computeCurrentBucketBytes(supabaseAdmin, PRIVATE_DRAFT_BUCKET)
        : Promise.resolve(0),
    ]);
    const combinedUsedBytes = publicUsed + privateUsed;

    const reserveRes = await reserveStorageBytesAtomic(
      reservationId,
      rawSize,
      combinedUsedBytes,
      effectiveLimitBytes,
      authResult.admin.uid
    );
    const remainingBytes = Math.max(0, effectiveLimitBytes - combinedUsedBytes - reserveRes.reservedBytes);

    if (!reserveRes.ok) {
      const limitLabel =
        effectiveLimitSource === 'supabase_plan'
          ? `your Supabase ${planQuota.providerPlan || ''} plan limit`.replace(/\s+/g, ' ')
          : effectiveLimitSource === 'manual_quota'
          ? 'your configured Store Settings quota'
          : 'the 700 MiB application storage safety cap';
      return res.status(409).json({
        error: `Upload blocked: this image (${(rawSize / (1024 * 1024)).toFixed(2)} MB) would exceed ${limitLabel} (${(effectiveLimitBytes / (1024 * 1024)).toFixed(0)} MiB). Remaining available: ${(remainingBytes / (1024 * 1024)).toFixed(2)} MB.`,
        usedBytes: combinedUsedBytes,
        combinedUsedBytes,
        reservedBytes: reserveRes.reservedBytes,
        remainingBytes,
        maxAppStorageBytes: MAX_APP_STORAGE_BYTES,
        configuredQuotaBytes,
        ...(actualProviderLimitBytes !== null ? { providerQuotaBytes: actualProviderLimitBytes } : {}),
        enforcedLimitSource: effectiveLimitSource,
      });
    }
    reserved = true;

    const { data, error } = await supabaseAdmin.storage
      .from(targetBucket)
      .createSignedUploadUrl(path);

    if (error || !data) {
      if (reserved) await releaseReservationSafe(reservationId);
      const errMsg = error?.message || 'empty response';
      console.error('Supabase createSignedUploadUrl failed:', errMsg);
      if (isPrivateDraft && isBucketMissingError(errMsg)) {
        return res.status(503).json({
          code: 'PRIVATE_BUCKET_MISSING',
          error:
            'Private draft bucket "form-fit-private-drafts" is not available yet in Supabase. Run supabase/migrations/005_draft_media_privacy_plan.sql first.',
        });
      }
      return res.status(502).json({
        error: `Unable to authorize upload with Supabase Storage. Confirm bucket "${targetBucket}" exists and server key is valid.`,
      });
    }

    let publicUrl: string | null = null;
    if (!isPrivateDraft) {
      const { data: pubData } = supabaseAdmin.storage.from(targetBucket).getPublicUrl(path);
      publicUrl = pubData?.publicUrl || getSupabaseStoragePublicUrl(targetBucket, path);
    }

    return res.status(200).json({
      bucket: targetBucket,
      folder,
      path,
      storagePath: path,
      fileName,
      reservationId,
      token: data.token,
      signedUrl: data.signedUrl,
      publicUrl,
      isPrivate: isPrivateDraft,
      maxBytes: MAX_UPLOAD_BYTES,
      maxAppStorageBytes: MAX_APP_STORAGE_BYTES,
      combinedUsedBytes,
      remainingBytes: Math.max(0, remainingBytes),
      ...(configuredQuotaBytes !== null ? { configuredQuotaBytes } : {}),
    });
  } catch (err) {
    if (reserved) await releaseReservationSafe(reservationId);
    if (isConfigError(err)) {
      return res.status(503).json({ error: err.message });
    }
    const msg = err instanceof Error ? err.message : 'Unable to authorize image upload.';
    const isEnvError = msg.includes('configuration invalid or missing') || msg.includes('missing');
    console.error('Storage upload authorization failed:', msg);
    return res.status(isEnvError ? 503 : 500).json({
      error: isEnvError
        ? msg
        : 'Unable to authorize image upload. Check server storage configuration.',
    });
  }
}
