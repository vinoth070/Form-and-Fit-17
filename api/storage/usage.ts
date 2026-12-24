import {
  getAdminFirestore,
  getSupabaseStoragePublicUrl,
  isConfigError,
  verifyOwnerOrAdminRequest,
} from '../../server/firebaseAdmin.js';
import { getSupabaseAdminClient } from '../../server/supabaseAdmin.js';
import { fetchActualSupabasePlanQuota } from '../../server/supabaseQuota.js';
import { MAX_APP_STORAGE_BYTES, MAX_APP_STORAGE_LABEL } from '../../server/storageLimits.js';

const PUBLIC_BUCKET = 'form-fit-media';
const PRIVATE_DRAFT_BUCKET = 'form-fit-private-drafts';
const FOLDERS = ['products', 'payment-qr', 'banners', 'categories', 'other', 'trash'] as const;
type FolderName = (typeof FOLDERS)[number];

interface FolderStats {
  count: number;
  imageCount: number;
  bytes: number;
  lastUpdated: string | null;
}

interface BucketObjectInfo {
  bucket: string;
  isPrivate: boolean;
  path: string;
  folder: FolderName;
  name: string;
  sizeBytes: number;
  mimeType: string;
  isImage: boolean;
  updatedAt: string | null;
  publicUrl: string | null;
}

function emptyFolderMap(): Record<FolderName, FolderStats> {
  return {
    products: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
    'payment-qr': { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
    banners: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
    categories: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
    other: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
    trash: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
  };
}

async function scanBucketObjects(
  supabaseAdmin: ReturnType<typeof getSupabaseAdminClient>,
  bucketName: string,
  isPrivate: boolean
): Promise<{
  byFolder: Record<FolderName, FolderStats>;
  objects: BucketObjectInfo[];
  usedBytes: number;
  imageCount: number;
  truncated: boolean;
  folderErrors: string[];
  lastUpdated: string | null;
}> {
  const byFolder = emptyFolderMap();
  const objects: BucketObjectInfo[] = [];
  const folderErrors: string[] = [];
  let usedBytes = 0;
  let imageCount = 0;
  let truncated = false;
  let latestMs = 0;
  let latestIso: string | null = null;

  const pageSize = 100;
  const maxPerFolder = 10000;

  for (const folder of FOLDERS) {
    let offset = 0;
    let folderLatestMs = 0;

    while (offset < maxPerFolder) {
      const { data, error } = await supabaseAdmin.storage.from(bucketName).list(folder, {
        limit: pageSize,
        offset,
        sortBy: { column: 'created_at', order: 'desc' },
      });

      if (error) {
        console.error(`Supabase list failed for ${bucketName}/${folder}:`, error.message);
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
          if (itemMs > latestMs) {
            latestMs = itemMs;
            latestIso = updatedAt;
          }
        }

        // Avoid N+1 sequential createSignedUrl calls for private drafts during usage scans.
        // Private draft previews are requested on demand via /api/storage/signed-url.
        let previewUrl: string | null = null;
        if (!isPrivate) {
          const { data: pubData } = supabaseAdmin.storage.from(bucketName).getPublicUrl(storagePath);
          previewUrl = pubData?.publicUrl || getSupabaseStoragePublicUrl(bucketName, storagePath);
        }

        usedBytes += sizeBytes;
        if (isImage) imageCount += 1;
        byFolder[folder].count += 1;
        if (isImage) byFolder[folder].imageCount += 1;
        byFolder[folder].bytes += sizeBytes;

        objects.push({
          bucket: bucketName,
          isPrivate,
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

  // Also check bucket root for any legacy files not placed inside a standard folder.
  try {
    const { data: rootData, error: rootErr } = await supabaseAdmin.storage.from(bucketName).list('', {
      limit: 100,
      offset: 0,
    });
    if (!rootErr && Array.isArray(rootData)) {
      for (const item of rootData) {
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
        const storagePath = item.name;
        const updatedAt = item.updated_at || item.created_at || null;
        const itemMs = updatedAt ? Date.parse(updatedAt) : 0;
        if (itemMs && !Number.isNaN(itemMs)) {
          if (itemMs > latestMs) {
            latestMs = itemMs;
            latestIso = updatedAt;
          }
          const curFolderMs = byFolder.other.lastUpdated ? Date.parse(byFolder.other.lastUpdated) : 0;
          if (!curFolderMs || itemMs > curFolderMs) {
            byFolder.other.lastUpdated = updatedAt;
          }
        }
        let previewUrl: string | null = null;
        if (!isPrivate) {
          const { data: pubData } = supabaseAdmin.storage.from(bucketName).getPublicUrl(storagePath);
          previewUrl = pubData?.publicUrl || getSupabaseStoragePublicUrl(bucketName, storagePath);
        }
        usedBytes += sizeBytes;
        if (isImage) imageCount += 1;
        byFolder.other.count += 1;
        if (isImage) byFolder.other.imageCount += 1;
        byFolder.other.bytes += sizeBytes;
        objects.push({
          bucket: bucketName,
          isPrivate,
          path: storagePath,
          folder: 'other',
          name: item.name,
          sizeBytes,
          mimeType,
          isImage,
          updatedAt,
          publicUrl: previewUrl,
        });
      }
    }
  } catch {
    // Non-fatal; standard folders are already scanned.
  }

  return {
    byFolder,
    objects,
    usedBytes,
    imageCount,
    truncated,
    folderErrors,
    lastUpdated: latestIso,
  };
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
      const { data: bucketInfo } = await supabaseAdmin.storage.getBucket(PUBLIC_BUCKET);
      if (bucketInfo && typeof bucketInfo.public === 'boolean') {
        bucketPublic = bucketInfo.public;
      }
    } catch {
      // Non-fatal: continue scanning objects.
    }

    const publicScan = await scanBucketObjects(
      supabaseAdmin,
      PUBLIC_BUCKET,
      bucketPublic === false
    );

    let privateDraftBucketAvailable = false;
    let privateDraftBucketIsPrivate = false;
    let privateScan: Awaited<ReturnType<typeof scanBucketObjects>> = {
      byFolder: emptyFolderMap(),
      objects: [],
      usedBytes: 0,
      imageCount: 0,
      truncated: false,
      folderErrors: [],
      lastUpdated: null,
    };

    try {
      const { data: privateInfo, error: privateErr } =
        await supabaseAdmin.storage.getBucket(PRIVATE_DRAFT_BUCKET);
      if (!privateErr && privateInfo) {
        privateDraftBucketAvailable = true;
        privateDraftBucketIsPrivate = privateInfo.public === false;
        privateScan = await scanBucketObjects(supabaseAdmin, PRIVATE_DRAFT_BUCKET, true);
      }
    } catch {
      // Optional private draft bucket may not exist yet.
    }

    // Deduplicate combined totals strictly by bucket::path so files are never double-counted.
    const seenKeys = new Set<string>();
    let combinedUsedBytes = 0;
    let combinedFileCount = 0;
    let combinedImageCount = 0;
    for (const obj of [...publicScan.objects, ...privateScan.objects]) {
      const k = `${obj.bucket}::${obj.path}`;
      if (seenKeys.has(k)) continue;
      seenKeys.add(k);
      combinedUsedBytes += obj.sizeBytes;
      combinedFileCount += 1;
      if (obj.isImage) combinedImageCount += 1;
    }

    // Query actual Supabase organization plan storage allowance (returns unavailable if unauthorized).
    const planQuota = await fetchActualSupabasePlanQuota();
    const providerRemainingBytes =
      planQuota.providerQuotaAvailable && planQuota.providerQuotaBytes !== null
        ? Math.max(0, planQuota.providerQuotaBytes - combinedUsedBytes)
        : null;
    const providerUsagePercent =
      planQuota.providerQuotaAvailable &&
      planQuota.providerQuotaBytes !== null &&
      planQuota.providerQuotaBytes > 0
        ? Math.min(999, Number(((combinedUsedBytes / planQuota.providerQuotaBytes) * 100).toFixed(2)))
        : null;

    // Manually configured Store Settings / env quota (strictly NOT Supabase billing quota).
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

    const configuredRemainingBytes =
      configuredQuotaBytes !== null ? Math.max(0, configuredQuotaBytes - combinedUsedBytes) : null;
    const configuredUsagePercent =
      configuredQuotaBytes !== null && configuredQuotaBytes > 0
        ? Math.min(999, Number(((combinedUsedBytes / configuredQuotaBytes) * 100).toFixed(2)))
        : null;

    const generatedAt = new Date().toISOString();
    const pubMs = publicScan.lastUpdated ? Date.parse(publicScan.lastUpdated) : 0;
    const privMs = privateScan.lastUpdated ? Date.parse(privateScan.lastUpdated) : 0;
    const latestTimestampIso =
      pubMs >= privMs
        ? publicScan.lastUpdated || privateScan.lastUpdated || generatedAt
        : privateScan.lastUpdated || publicScan.lastUpdated || generatedAt;

    return res.status(200).json({
      bucket: PUBLIC_BUCKET,
      bucketPublic,
      usedBytes: publicScan.usedBytes,
      fileCount: publicScan.objects.length,
      imageCount: publicScan.imageCount,
      byFolder: publicScan.byFolder,
      objects: publicScan.objects,
      truncated: publicScan.truncated,
      folderErrors: publicScan.folderErrors,

      privateDraftBucket: PRIVATE_DRAFT_BUCKET,
      privateDraftBucketAvailable,
      privateDraftBucketIsPrivate,
      privateDraftUsedBytes: privateScan.usedBytes,
      privateDraftFileCount: privateScan.objects.length,
      privateDraftImageCount: privateScan.imageCount,
      privateDraftByFolder: privateScan.byFolder,
      privateDraftObjects: privateScan.objects,
      privateDraftTruncated: privateScan.truncated,
      privateDraftFolderErrors: privateScan.folderErrors,

      combinedUsedBytes,
      combinedFileCount,
      combinedImageCount,

      maxAppStorageBytes: MAX_APP_STORAGE_BYTES,
      maxAppStorageLabel: MAX_APP_STORAGE_LABEL,
      maxAppStorageRemainingBytes: Math.max(0, MAX_APP_STORAGE_BYTES - combinedUsedBytes),
      maxAppStorageUsagePercent: Math.min(
        999,
        Number(((combinedUsedBytes / MAX_APP_STORAGE_BYTES) * 100).toFixed(2))
      ),

      maxFileSizeBytes: 10 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],

      configuredQuotaBytes,
      configuredRemainingBytes,
      configuredUsagePercent,
      remainingBytes: Math.max(0, MAX_APP_STORAGE_BYTES - combinedUsedBytes),
      usagePercent: Math.min(
        999,
        Number(((combinedUsedBytes / MAX_APP_STORAGE_BYTES) * 100).toFixed(2))
      ),
      quotaSource,

      providerQuotaAvailable: planQuota.providerQuotaAvailable,
      providerQuotaBytes: planQuota.providerQuotaBytes,
      providerPlan: planQuota.providerPlan,
      providerQuotaIsIncludedLimit: planQuota.providerQuotaIsIncludedLimit,
      providerQuotaSource: planQuota.providerQuotaSource,
      providerRemainingBytes,
      providerUsagePercent,
      providerQuotaNote: planQuota.providerQuotaNote,

      lastUpdated: latestTimestampIso,
      generatedAt,
      quotaNote:
        configuredQuotaBytes !== null
          ? quotaSource === 'env'
            ? 'Manually Configured Store Quota (SUPABASE_STORAGE_QUOTA_BYTES env limit) — separate from your Supabase organization plan capacity.'
            : 'Manually Configured Store Quota (Store Settings) — this is NOT your original Supabase plan capacity.'
          : 'No manually configured store quota is set. Actual used storage sums live objects across both buckets without double-counting.',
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
