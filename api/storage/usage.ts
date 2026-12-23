import {
  getAdminFirestore,
  getSupabaseStoragePublicUrl,
  isConfigError,
  verifyOwnerOrAdminRequest,
} from '../../server/firebaseAdmin.js';
import { getSupabaseAdminClient } from '../../server/supabaseAdmin.js';

const BUCKET = 'form-fit-media';
const FOLDERS = ['products', 'payment-qr', 'banners', 'categories', 'other'] as const;
type FolderName = (typeof FOLDERS)[number];

interface BucketObjectInfo {
  path: string;
  folder: FolderName;
  name: string;
  sizeBytes: number;
  mimeType: string;
  isImage: boolean;
  updatedAt: string | null;
  publicUrl: string | null;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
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

  try {
    const supabaseAdmin = getSupabaseAdminClient();
    let bucketPublic: boolean | null = null;
    try {
      const { data: bucketInfo } = await supabaseAdmin.storage.getBucket(BUCKET);
      if (bucketInfo && typeof bucketInfo.public === 'boolean') {
        bucketPublic = bucketInfo.public;
      }
    } catch {
      // Non-fatal: continue listing objects without assuming bucket visibility.
    }

    const byFolder: Record<
      FolderName,
      { count: number; imageCount: number; bytes: number; lastUpdated: string | null }
    > = {
      products: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
      'payment-qr': { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
      banners: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
      categories: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
      other: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
    };

    const objects: BucketObjectInfo[] = [];
    const folderErrors: string[] = [];
    let usedBytes = 0;
    let imageCount = 0;
    let truncated = false;
    let latestTimestampMs = 0;
    let latestTimestampIso: string | null = null;

    for (const folder of FOLDERS) {
      let offset = 0;
      const pageSize = 100;
      const maxPerFolder = 10000;
      let folderLatestMs = 0;
      while (offset < maxPerFolder) {
        const { data, error } = await supabaseAdmin.storage.from(BUCKET).list(folder, {
          limit: pageSize,
          offset,
          sortBy: { column: 'created_at', order: 'desc' },
        });
        if (error) {
          console.error(`Supabase list failed for folder "${folder}":`, error.message);
          folderErrors.push(folder);
          break;
        }
        if (!data || data.length === 0) break;

        for (const item of data) {
          if (!item.name || item.name === '.emptyFolderPlaceholder' || item.id === null) {
            continue;
          }
          const sizeBytes = Number((item.metadata as { size?: number } | null)?.size) || 0;
          const mimeType = String(
            (item.metadata as { mimetype?: string } | null)?.mimetype || 'application/octet-stream'
          );
          const isImage =
            mimeType.toLowerCase().startsWith('image/') ||
            /\.(jpe?g|png|webp|avif|gif|svg)$/i.test(item.name);
          const storagePath = `${folder}/${item.name}`;
          const updatedAt = item.updated_at || item.created_at || null;
          const itemMs = updatedAt ? Date.parse(updatedAt) : 0;
          if (itemMs && !Number.isNaN(itemMs)) {
            if (itemMs > folderLatestMs) {
              folderLatestMs = itemMs;
              byFolder[folder].lastUpdated = updatedAt;
            }
            if (itemMs > latestTimestampMs) {
              latestTimestampMs = itemMs;
              latestTimestampIso = updatedAt;
            }
          }

          let previewUrl: string | null = null;
          if (bucketPublic === false) {
            // Private bucket: provide short-lived admin-only signed URL for preview
            try {
              const { data: signed } = await supabaseAdmin.storage
                .from(BUCKET)
                .createSignedUrl(storagePath, 3600);
              previewUrl = signed?.signedUrl || null;
            } catch {
              previewUrl = null;
            }
          } else {
            const { data: pubData } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(storagePath);
            previewUrl = pubData?.publicUrl || getSupabaseStoragePublicUrl(BUCKET, storagePath);
          }

          usedBytes += sizeBytes;
          if (isImage) imageCount += 1;
          byFolder[folder].count += 1;
          if (isImage) byFolder[folder].imageCount += 1;
          byFolder[folder].bytes += sizeBytes;
          objects.push({
            path: storagePath,
            folder,
            name: item.name,
            sizeBytes,
            mimeType,
            isImage,
            updatedAt,
            publicUrl: previewUrl,
          });
        }

        if (data.length < pageSize) break;
        offset += pageSize;
        if (offset >= maxPerFolder) truncated = true;
      }
    }

    let configuredQuotaBytes: number | null = null;
    let quotaSource: 'env' | 'settings' | 'none' = 'none';
    const envQuotaRaw = Number(process.env.SUPABASE_STORAGE_QUOTA_BYTES);
    if (Number.isFinite(envQuotaRaw) && envQuotaRaw > 0) {
      configuredQuotaBytes = envQuotaRaw;
      quotaSource = 'env';
    } else {
      try {
        const settingsSnap = await getAdminFirestore().collection('settings').doc('store').get();
        if (settingsSnap.exists) {
          const q = Number(settingsSnap.data()?.storageQuotaBytes);
          if (Number.isFinite(q) && q > 0) {
            configuredQuotaBytes = q;
            quotaSource = 'settings';
          }
        }
      } catch {
        // Non-fatal; quota stays null so we never fabricate a value.
      }
    }

    const remainingBytes =
      configuredQuotaBytes !== null ? Math.max(0, configuredQuotaBytes - usedBytes) : null;
    const usagePercent =
      configuredQuotaBytes !== null
        ? Math.min(999, Number(((usedBytes / configuredQuotaBytes) * 100).toFixed(2)))
        : null;
    const generatedAt = new Date().toISOString();

    let privateDraftBucketAvailable = false;
    let privateDraftBucketIsPrivate = false;
    let privateDraftFileCount = 0;
    let privateDraftUsedBytes = 0;
    try {
      const { data: privateInfo, error: privateErr } =
        await supabaseAdmin.storage.getBucket('form-fit-private-drafts');
      if (!privateErr && privateInfo) {
        privateDraftBucketAvailable = true;
        privateDraftBucketIsPrivate = privateInfo.public === false;
        let privOffset = 0;
        const privPageSize = 100;
        const privMax = 10000;
        while (privOffset < privMax) {
          const { data: privateItems, error: privListErr } = await supabaseAdmin.storage
            .from('form-fit-private-drafts')
            .list('products', { limit: privPageSize, offset: privOffset });
          if (privListErr || !privateItems || privateItems.length === 0) break;
          for (const item of privateItems) {
            if (!item.name || item.name === '.emptyFolderPlaceholder' || item.id === null) continue;
            privateDraftFileCount += 1;
            privateDraftUsedBytes += Number((item.metadata as { size?: number } | null)?.size) || 0;
          }
          if (privateItems.length < privPageSize) break;
          privOffset += privPageSize;
        }
      }
    } catch {
      // Optional private draft bucket may not exist yet.
    }

    return res.status(200).json({
      bucket: BUCKET,
      bucketPublic,
      privateDraftBucketAvailable,
      privateDraftBucketIsPrivate,
      privateDraftFileCount,
      privateDraftUsedBytes,
      maxFileSizeBytes: 10 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
      usedBytes,
      fileCount: objects.length,
      imageCount,
      byFolder,
      configuredQuotaBytes,
      remainingBytes,
      usagePercent,
      quotaSource,
      providerQuotaAvailable: false,
      truncated,
      folderErrors,
      lastUpdated: latestTimestampIso || generatedAt,
      generatedAt,
      quotaNote:
        configuredQuotaBytes !== null
          ? quotaSource === 'env'
            ? 'Used storage reflects live objects in "form-fit-media". Total capacity is your configured SUPABASE_STORAGE_QUOTA_BYTES value (not auto-fetched from Supabase billing).'
            : 'Used storage reflects live objects in "form-fit-media". Total capacity is your configured Store Settings quota (not auto-fetched from Supabase billing).'
          : 'Used storage reflects live objects in "form-fit-media". Supabase Storage API does not expose plan quota — configure SUPABASE_STORAGE_QUOTA_BYTES in Vercel or enter your limit in Store Settings.',
      objects,
    });
  } catch (err) {
    if (isConfigError(err)) {
      return res.status(503).json({ error: err.message });
    }
    const msg = err instanceof Error ? err.message : 'Unable to fetch storage usage.';
    const isEnvError = msg.includes('configuration invalid or missing') || msg.includes('missing');
    console.error('Storage usage route failed:', msg);
    return res.status(isEnvError ? 503 : 500).json({
      error: isEnvError ? msg : 'Unable to fetch live Supabase storage usage.',
    });
  }
}
