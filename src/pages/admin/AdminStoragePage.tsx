import { AlertTriangle, Download, ExternalLink, FolderOpen, HardDrive, RefreshCw, Search, ShieldAlert, Trash2, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import {
  deleteMediaAssetSafely,
  deleteStorageObjectByPath,
  fetchAllAnnouncementsAdmin,
  fetchAllCategoriesAdmin,
  fetchAllProductsAdmin,
  fetchMediaAssetsAdmin,
  fetchSupabaseStorageUsage,
  SUPABASE_MEDIA_BUCKET,
  uploadPublicImage,
  type SupabaseStorageUsageResponse,
} from '../../lib/firestoreService';
import { downloadCsv, formatBytes, formatDateTime, safeTimestampMs } from '../../lib/format';
import type {
  AnnouncementRecord,
  CategoryRecord,
  MediaAssetRecord,
  ProductRecord,
  StorageFolder,
} from '../../types/commerce';

const STORAGE_FOLDERS: Array<{ key: StorageFolder; label: string; ownerType: MediaAssetRecord['ownerType'] }> = [
  { key: 'products', label: 'Products', ownerType: 'product' },
  { key: 'payment-qr', label: 'Payment QR', ownerType: 'qr' },
  { key: 'banners', label: 'Banners', ownerType: 'banner' },
  { key: 'categories', label: 'Categories', ownerType: 'category' },
  { key: 'other', label: 'Other', ownerType: 'other' },
];

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const MAX_FILE_BYTES = 10 * 1024 * 1024;

interface DisplayMediaRow {
  key: string;
  assetId: string | null;
  bucket: string;
  storagePath: string;
  publicUrl: string;
  folder: StorageFolder;
  ownerType: MediaAssetRecord['ownerType'];
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  isImage: boolean;
  uploadedBy: string;
  timestamp: unknown;
  source: 'supabase_live' | 'registry';
}

function ownerTypeToFolder(ownerType: MediaAssetRecord['ownerType'], storagePath: string): StorageFolder {
  const first = storagePath.split('/')[0];
  if (first === 'products' || first === 'payment-qr' || first === 'banners' || first === 'categories' || first === 'other') {
    return first;
  }
  switch (ownerType) {
    case 'product':
      return 'products';
    case 'qr':
      return 'payment-qr';
    case 'banner':
      return 'banners';
    case 'category':
      return 'categories';
    default:
      return 'other';
  }
}

function folderToOwnerType(folder: StorageFolder): MediaAssetRecord['ownerType'] {
  const found = STORAGE_FOLDERS.find((f) => f.key === folder);
  return found ? found.ownerType : 'other';
}

function formatMbAndGb(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const mb = safe / (1024 * 1024);
  const gb = safe / (1024 * 1024 * 1024);
  return `${mb.toFixed(mb >= 10 ? 1 : 2)} MB · ${gb.toFixed(gb >= 1 ? 2 : 3)} GB`;
}

export function AdminStoragePage() {
  const { settings } = useStore();
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [liveUsage, setLiveUsage] = useState<SupabaseStorageUsageResponse | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');
  const [folderFilter, setFolderFilter] = useState<'all' | StorageFolder | 'unused'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'largest' | 'smallest'>('newest');
  const [uploadFolder, setUploadFolder] = useState<StorageFolder>('products');
  const [uploadingPct, setUploadingPct] = useState<number | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDeleteKey, setPendingDeleteKey] = useState<string | null>(null);
  const [previewRow, setPreviewRow] = useState<DisplayMediaRow | null>(null);

  const load = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setUsageError(null);
    try {
      const [a, p, c, anns, usageRes] = await Promise.all([
        fetchMediaAssetsAdmin(),
        fetchAllProductsAdmin(),
        fetchAllCategoriesAdmin(),
        fetchAllAnnouncementsAdmin(),
        fetchSupabaseStorageUsage().catch((err: unknown) => {
          setUsageError(err instanceof Error ? err.message : 'Live Supabase usage unavailable.');
          return null;
        }),
      ]);
      setAssets(a);
      setProducts(p);
      setCategories(c);
      setAnnouncements(anns);
      setLiveUsage(usageRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load media library.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const linkedUrls = useMemo(() => {
    const map = new Map<string, string[]>();
    const addRef = (key: string, label: string) => {
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(label);
    };

    for (const p of products) {
      const seen = new Set<string>();
      if (p.primaryImageUrl) seen.add(p.primaryImageUrl);
      for (const img of p.images || []) {
        if (img.url) seen.add(img.url);
        if (img.storagePath) seen.add(img.storagePath);
      }
      seen.forEach((u) => addRef(u, `Product: ${p.name}`));
    }
    for (const c of categories) {
      if (c.imageUrl) addRef(c.imageUrl, `Category: ${c.name}`);
    }
    for (const ann of announcements) {
      if (ann.imageUrl) addRef(ann.imageUrl, `Banner: ${ann.title}`);
    }
    if (settings.qrImageUrl) addRef(settings.qrImageUrl, 'Store Payment QR');
    if (settings.qrStoragePath) addRef(settings.qrStoragePath, 'Store Payment QR');
    return map;
  }, [products, categories, announcements, settings.qrImageUrl, settings.qrStoragePath]);

  const getRowRefs = useCallback(
    (row: Pick<DisplayMediaRow, 'publicUrl' | 'storagePath'>): string[] => {
      const results = new Set<string>();
      for (const label of linkedUrls.get(row.publicUrl) || []) results.add(label);
      for (const label of linkedUrls.get(row.storagePath) || []) results.add(label);
      if (row.storagePath) {
        linkedUrls.forEach((labels, key) => {
          if (key.includes(row.storagePath)) {
            labels.forEach((label) => results.add(label));
          }
        });
      }
      return Array.from(results);
    },
    [linkedUrls]
  );

  // Merge live Supabase objects (source of truth) with Firestore mediaAssets metadata.
  const rows = useMemo<DisplayMediaRow[]>(() => {
    const registryByPath = new Map<string, MediaAssetRecord>();
    for (const a of assets) {
      registryByPath.set(a.storagePath, a);
    }

    if (liveUsage) {
      const merged: DisplayMediaRow[] = liveUsage.objects.map((obj) => {
        const reg = registryByPath.get(obj.path);
        return {
          key: obj.path,
          assetId: reg?.id || null,
          bucket: liveUsage.bucket,
          storagePath: obj.path,
          publicUrl: obj.publicUrl || reg?.publicUrl || '',
          folder: obj.folder,
          ownerType: reg?.ownerType || folderToOwnerType(obj.folder),
          fileName: obj.name,
          fileSizeBytes: obj.sizeBytes,
          mimeType: obj.mimeType,
          isImage: obj.isImage,
          uploadedBy: reg?.uploadedBy || 'Supabase Storage',
          timestamp: reg?.createdAt || obj.updatedAt,
          source: 'supabase_live',
        };
      });
      return merged;
    }

    return assets.map((a) => {
      const folder = ownerTypeToFolder(a.ownerType, a.storagePath);
      const isImage =
        (a.mimeType || '').toLowerCase().startsWith('image/') ||
        /\.(jpe?g|png|webp|avif|gif|svg)$/i.test(a.fileName || '');
      return {
        key: a.id,
        assetId: a.id,
        bucket: a.bucket,
        storagePath: a.storagePath,
        publicUrl: a.publicUrl,
        folder,
        ownerType: a.ownerType,
        fileName: a.fileName,
        fileSizeBytes: a.fileSizeBytes || 0,
        mimeType: a.mimeType || 'application/octet-stream',
        isImage,
        uploadedBy: a.uploadedBy || 'Admin',
        timestamp: a.createdAt,
        source: 'registry',
      };
    });
  }, [assets, liveUsage]);

  const stats = useMemo(() => {
    const usedBytes = liveUsage
      ? liveUsage.usedBytes
      : rows.reduce((s, r) => s + (r.fileSizeBytes || 0), 0);
    const fileCount = liveUsage ? liveUsage.fileCount : rows.length;
    const imageCount = liveUsage
      ? liveUsage.imageCount
      : rows.filter((r) => r.isImage).length;

    const folderBreakdown: Record<
      StorageFolder,
      { count: number; imageCount: number; bytes: number; lastUpdated: string | null }
    > = {
      products: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
      'payment-qr': { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
      banners: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
      categories: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
      other: { count: 0, imageCount: 0, bytes: 0, lastUpdated: null },
    };

    if (liveUsage) {
      for (const f of STORAGE_FOLDERS) {
        const src = liveUsage.byFolder[f.key];
        folderBreakdown[f.key] = {
          count: src?.count || 0,
          imageCount: src?.imageCount || 0,
          bytes: src?.bytes || 0,
          lastUpdated: src?.lastUpdated || null,
        };
      }
    } else {
      for (const r of rows) {
        folderBreakdown[r.folder].count += 1;
        if (r.isImage) folderBreakdown[r.folder].imageCount += 1;
        folderBreakdown[r.folder].bytes += r.fileSizeBytes || 0;
        const tsMs = safeTimestampMs(r.timestamp);
        const curMs = safeTimestampMs(folderBreakdown[r.folder].lastUpdated);
        if (tsMs > curMs) {
          folderBreakdown[r.folder].lastUpdated = new Date(tsMs).toISOString();
        }
      }
    }

    const totalCapacityBytes =
      liveUsage?.configuredQuotaBytes ??
      (settings.storageQuotaBytes > 0 ? settings.storageQuotaBytes : null);
    const remainingBytes =
      totalCapacityBytes !== null ? Math.max(0, totalCapacityBytes - usedBytes) : null;
    const isOverQuota = totalCapacityBytes !== null && usedBytes > totalCapacityBytes;
    const usagePercent =
      totalCapacityBytes !== null && totalCapacityBytes > 0
        ? Number(((usedBytes / totalCapacityBytes) * 100).toFixed(2))
        : null;
    const unusedCount = rows.filter((r) => getRowRefs(r).length === 0).length;
    const isFull = totalCapacityBytes !== null && usedBytes >= totalCapacityBytes;

    let lastUpdatedIso: string | null = liveUsage?.lastUpdated || liveUsage?.generatedAt || null;
    if (!lastUpdatedIso && rows.length > 0) {
      let maxMs = 0;
      for (const r of rows) {
        const ms = safeTimestampMs(r.timestamp);
        if (ms > maxMs) maxMs = ms;
      }
      if (maxMs > 0) lastUpdatedIso = new Date(maxMs).toISOString();
    }

    return {
      usedBytes,
      fileCount,
      imageCount,
      folderBreakdown,
      totalCapacityBytes,
      remainingBytes,
      usagePercent,
      unusedCount,
      isFull,
      isOverQuota,
      lastUpdatedIso,
    };
  }, [liveUsage, rows, settings.storageQuotaBytes, getRowRefs]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (folderFilter === 'unused') {
          if (getRowRefs(r).length > 0) return false;
        } else if (folderFilter !== 'all' && r.folder !== folderFilter) {
          return false;
        }
        if (!term) return true;
        return `${r.fileName} ${r.folder} ${r.mimeType} ${r.storagePath} ${r.uploadedBy}`
          .toLowerCase()
          .includes(term);
      })
      .sort((a, b) => {
        if (sortBy === 'largest') return (b.fileSizeBytes || 0) - (a.fileSizeBytes || 0);
        if (sortBy === 'smallest') return (a.fileSizeBytes || 0) - (b.fileSizeBytes || 0);
        return safeTimestampMs(b.timestamp) - safeTimestampMs(a.timestamp);
      });
  }, [rows, q, folderFilter, sortBy, getRowRefs]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError('Unsupported file type. Only JPEG, PNG, WEBP, and AVIF images are allowed.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(`File "${file.name}" is ${formatBytes(file.size)}, which exceeds the 10 MB individual file limit.`);
      e.target.value = '';
      return;
    }
    if (stats.totalCapacityBytes !== null && stats.usedBytes + file.size > stats.totalCapacityBytes) {
      setError(
        `Upload blocked: "${file.name}" would exceed your configured storage capacity (${formatBytes(stats.totalCapacityBytes)}). Delete unused files or increase your capacity limit.`
      );
      e.target.value = '';
      return;
    }

    setUploadingPct(0);
    try {
      const uploaded = await uploadPublicImage({
        file,
        folder: uploadFolder,
        ownerId: uploadFolder,
        onProgress: setUploadingPct,
        quotaBytes: stats.totalCapacityBytes || 0,
        usedBytes: stats.usedBytes,
      });
      setNotice(`Uploaded "${file.name}" to ${SUPABASE_MEDIA_BUCKET}/${uploaded.storagePath}. Refreshing live storage stats...`);
      // Refresh strictly from real storage data (never fake local math).
      await load(true);
      setNotice(`Uploaded "${file.name}" to ${SUPABASE_MEDIA_BUCKET}/${uploaded.storagePath}. Storage usage refreshed.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingPct(null);
      e.target.value = '';
    }
  };

  const handleDelete = async (row: DisplayMediaRow) => {
    setError(null);
    setNotice(null);
    setDeletingKey(row.key);
    try {
      const assetPayload: MediaAssetRecord = {
        id: row.assetId || '',
        bucket: row.bucket,
        storagePath: row.storagePath,
        publicUrl: row.publicUrl,
        ownerType: row.ownerType,
        fileName: row.fileName,
        fileSizeBytes: row.fileSizeBytes,
        mimeType: row.mimeType,
        uploadedBy: row.uploadedBy,
      };
      if (row.assetId) {
        await deleteMediaAssetSafely(assetPayload);
      } else {
        // Object exists in live Supabase bucket without a Firestore registry entry:
        // delete securely via the shared deleteStorageObjectByPath helper (checks JSON + deleted: true).
        await deleteStorageObjectByPath(row.storagePath, row.publicUrl, row.bucket);
      }
      setPendingDeleteKey(null);
      setNotice(`Deleted "${row.fileName}" from ${SUPABASE_MEDIA_BUCKET}. Refreshing live storage stats...`);
      // Refresh strictly from real storage data (never fake local math).
      await load(true);
      setNotice(`Deleted "${row.fileName}" from ${SUPABASE_MEDIA_BUCKET}. Storage usage refreshed.`);
    } catch (err) {
      setPendingDeleteKey(null);
      setError(err instanceof Error ? err.message : 'Storage deletion failed. Please retry.');
    } finally {
      setDeletingKey(null);
    }
  };

  const progressBarColor =
    stats.usagePercent === null
      ? 'bg-[#d8c39a]'
      : stats.usagePercent >= 100
      ? 'bg-rose-500'
      : stats.usagePercent >= 90
      ? 'bg-rose-400'
      : stats.usagePercent >= 80
      ? 'bg-amber-400'
      : 'bg-[#d8c39a]';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-5">
        <div>
          <p className="m-0 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">
            <HardDrive size={14} />
            <span>Supabase Bucket · {SUPABASE_MEDIA_BUCKET}</span>
          </p>
          <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">
            Media Library &amp; Storage
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => load(true)}
            className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-1.5 px-3 text-[11px] uppercase tracking-[0.12em] disabled:opacity-50"
            aria-label="Refresh storage usage"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh Storage'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'storage-inventory.csv',
                ['FileName', 'Bucket', 'Folder', 'Path', 'MimeType', 'SizeBytes', 'PublicURL', 'UploadedBy', 'LinkedTo'],
                rows.map((r) => [
                  r.fileName,
                  r.bucket,
                  r.folder,
                  r.storagePath,
                  r.mimeType,
                  r.fileSizeBytes,
                  r.publicUrl,
                  r.uploadedBy,
                  getRowRefs(r).join('; '),
                ])
              )
            }
            className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] uppercase tracking-[0.12em]"
          >
            <Download size={13} />
            <span>Export Inventory CSV</span>
          </button>
        </div>
      </div>

      {/* Capacity Threshold Warnings */}
      {stats.usagePercent !== null && stats.usagePercent >= 100 && (
        <div role="alert" className="flex items-start gap-2.5 border border-rose-500/50 bg-rose-500/12 px-4 py-3 text-[13px] text-rose-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span><strong>Storage capacity is full (100%).</strong> New uploads are blocked until unused files are deleted or your configured capacity is increased.</span>
        </div>
      )}
      {stats.usagePercent !== null && stats.usagePercent >= 90 && stats.usagePercent < 100 && (
        <div role="alert" className="flex items-start gap-2.5 border border-rose-400/45 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span><strong>Critical storage warning ({stats.usagePercent.toFixed(1)}% used).</strong> Only {formatBytes(stats.remainingBytes || 0)} remaining.</span>
        </div>
      )}
      {stats.usagePercent !== null && stats.usagePercent >= 80 && stats.usagePercent < 90 && (
        <div role="alert" className="flex items-start gap-2.5 border border-amber-400/45 bg-amber-400/10 px-4 py-3 text-[13px] text-amber-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span><strong>Storage warning ({stats.usagePercent.toFixed(1)}% used).</strong> Consider deleting unused files to free capacity.</span>
        </div>
      )}

      {/* Preview Backend Notice */}
      {usageError && (
        <div role="status" className="flex items-start gap-2.5 border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-[12.5px] text-amber-200">
          <ShieldAlert size={16} className="mt-0.5 shrink-0" />
          <div>
            <strong>Preview Backend Unavailable:</strong> {usageError}{' '}
            <span className="text-amber-100/80">
              No fake storage numbers are shown — deploy to Vercel with server env vars for live Supabase Storage usage, uploads, and deletion.
            </span>
          </div>
        </div>
      )}

      {/* Primary Storage Box Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-[rgba(216,195,154,0.3)] bg-[#0f0f11] p-5 sm:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#d8c39a]">
              {liveUsage ? 'Live Supabase Storage Box' : 'Tracked Media Registry'} · {SUPABASE_MEDIA_BUCKET}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`border px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] ${
                  liveUsage?.bucketPublic === false
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : liveUsage?.bucketPublic === true
                    ? 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                    : 'border-[rgba(243,237,226,0.16)] text-[#a69e90]'
                }`}
              >
                {liveUsage?.bucketPublic === false
                  ? 'Bucket: Private'
                  : liveUsage?.bucketPublic === true
                  ? 'Bucket: Public'
                  : 'Visibility: Unknown'}
              </span>
              <span className="border border-[rgba(243,237,226,0.16)] px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] text-[#c7c0b3]">
                Max file: 10 MB
              </span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="m-0 text-[10px] uppercase tracking-[0.12em] text-[#7f786b]">
                Configured Quota
              </p>
              <p className="m-0 mt-1 text-[17px] font-semibold text-[#f3ede2] tabular-nums">
                {stats.totalCapacityBytes !== null ? formatBytes(stats.totalCapacityBytes) : 'Not set'}
              </p>
              <p className="m-0 mt-0.5 text-[10px] text-[#7f786b] tabular-nums">
                {stats.totalCapacityBytes !== null ? (
                  formatMbAndGb(stats.totalCapacityBytes)
                ) : (
                  <Link to="/admin/settings" className="text-[#d8c39a] hover:underline">
                    Set in Settings
                  </Link>
                )}
              </p>
            </div>
            <div>
              <p className="m-0 text-[10px] uppercase tracking-[0.12em] text-[#7f786b]">Actual Used</p>
              <p className="m-0 mt-1 text-[17px] font-semibold text-[#f3ede2] tabular-nums">
                {formatBytes(stats.usedBytes)}
              </p>
              <p className="m-0 mt-0.5 text-[10px] text-[#7f786b] tabular-nums">
                {formatMbAndGb(stats.usedBytes)}
              </p>
            </div>
            <div>
              <p className="m-0 text-[10px] uppercase tracking-[0.12em] text-[#7f786b]">Remaining</p>
              <p className={`m-0 mt-1 text-[17px] font-semibold tabular-nums ${stats.isOverQuota ? 'text-rose-300' : 'text-[#f3ede2]'}`}>
                {stats.isOverQuota
                  ? 'Over Quota'
                  : stats.remainingBytes !== null
                  ? formatBytes(stats.remainingBytes)
                  : 'Unavailable'}
              </p>
              {stats.remainingBytes !== null && !stats.isOverQuota && (
                <p className="m-0 mt-0.5 text-[10px] text-[#7f786b] tabular-nums">
                  {formatMbAndGb(stats.remainingBytes)}
                </p>
              )}
            </div>
            <div>
              <p className="m-0 text-[10px] uppercase tracking-[0.12em] text-[#7f786b]">Usage %</p>
              <p className="m-0 mt-1 text-[17px] font-semibold text-[#d8c39a] tabular-nums">
                {stats.usagePercent !== null ? `${stats.usagePercent.toFixed(1)}%` : '—'}
              </p>
              <p className="m-0 mt-0.5 text-[10px] text-[#7f786b]">
                {liveUsage?.quotaSource === 'env'
                  ? 'Source: Env var'
                  : liveUsage?.quotaSource === 'settings'
                  ? 'Source: Settings'
                  : 'Not Supabase billing'}
              </p>
            </div>
          </div>

          {/* Visual Storage Progress Bar */}
          <div className="mt-4">
            <div className="h-2 w-full overflow-hidden bg-[#1a1a1f]" role="progressbar" aria-valuenow={stats.usagePercent ?? 0} aria-valuemin={0} aria-valuemax={100}>
              <div
                className={`h-full transition-all duration-300 ${progressBarColor}`}
                style={{
                  width: stats.usagePercent !== null ? `${Math.min(100, Math.max(0, stats.usagePercent))}%` : '0%',
                }}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7f786b]">
              <span>
                {liveUsage
                  ? liveUsage.quotaNote
                  : 'Live Supabase usage requires Vercel /api/storage/usage route and server env vars. No quota is assumed.'}
              </span>
              <span className="shrink-0 text-[#a69e90]">
                Last updated: {stats.lastUpdatedIso ? formatDateTime(stats.lastUpdatedIso) : '—'}
              </span>
            </div>
            {liveUsage?.bucketPublic === true && (
              <p className="m-0 mt-1.5 text-[11px] text-amber-200/85">
                Note: Bucket &ldquo;{SUPABASE_MEDIA_BUCKET}&rdquo; is public so published storefront images load fast. Objects linked only to Draft products may still be reachable by direct URL until migrated to a private bucket (see SQL migration 005).
              </p>
            )}
          </div>
        </div>

        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">
          <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#a69e90]">File &amp; Image Counts</p>
          <p className="m-0 mt-2 font-display text-[32px] leading-none text-[#f3ede2] tabular-nums">
            {stats.fileCount}
          </p>
          <p className="m-0 mt-1 text-[12px] text-[#a69e90]">Total uploaded files</p>
          <dl className="m-0 mt-3 space-y-1 border-t border-[rgba(243,237,226,0.08)] pt-2.5 text-[12px] tabular-nums">
            <div className="flex justify-between">
              <dt className="text-[#a69e90]">Total Images</dt>
              <dd className="m-0 text-[#f3ede2]">{stats.imageCount}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#a69e90]">Unused Files</dt>
              <dd className="m-0 text-amber-200">{stats.unusedCount}</dd>
            </div>
            {liveUsage?.privateDraftBucketAvailable && (
              <div className="flex justify-between">
                <dt className="text-[#a69e90]">Private Drafts</dt>
                <dd className="m-0 text-[#d8c39a]">
                  {liveUsage.privateDraftFileCount ?? 0} · {formatBytes(liveUsage.privateDraftUsedBytes ?? 0)}
                </dd>
              </div>
            )}
          </dl>
        </div>

        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">
          <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#a69e90]">Upload Image</p>
          <p className="m-0 mt-1.5 text-[11.5px] text-[#7f786b]">
            JPEG, PNG, WEBP, AVIF · Max 10 MB/file.
          </p>
          <div className="mt-3 flex flex-col gap-2">
            <select
              value={uploadFolder}
              onChange={(e) => setUploadFolder(e.target.value as StorageFolder)}
              className="h-9 border border-[rgba(243,237,226,0.18)] bg-[#141418] px-2.5 text-[12px] text-[#f3ede2]"
              aria-label="Target storage folder"
            >
              {STORAGE_FOLDERS.map((folder) => (
                <option key={folder.key} value={folder.key}>
                  {folder.label} ({folder.key}/)
                </option>
              ))}
            </select>
            <label
              className={`btn-champagne inline-flex h-9 items-center justify-center gap-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.1em] ${
                uploadingPct !== null || stats.isFull ? 'pointer-events-none opacity-55' : 'cursor-pointer'
              }`}
            >
              <Upload size={13} />
              <span>
                {stats.isFull
                  ? 'Storage Full'
                  : uploadingPct !== null
                  ? `Uploading ${uploadingPct}%...`
                  : 'Upload Image'}
              </span>
              <input
                type="file"
                disabled={uploadingPct !== null || stats.isFull}
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={handleUpload}
                className="sr-only"
              />
            </label>
            {uploadingPct !== null && (
              <div className="h-1.5 w-full overflow-hidden bg-[#1a1a1f]">
                <div className="h-full bg-[#d8c39a] transition-all" style={{ width: `${uploadingPct}%` }} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Separate Folder-Wise Storage Usage */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {STORAGE_FOLDERS.map((f) => {
          const info = stats.folderBreakdown[f.key];
          const active = folderFilter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFolderFilter(active ? 'all' : f.key)}
              className={`cursor-pointer border p-4 text-left transition-colors ${
                active
                  ? 'border-[#d8c39a] bg-[rgba(216,195,154,0.08)]'
                  : 'border-[rgba(243,237,226,0.12)] bg-[#0f0f11] hover:border-[rgba(216,195,154,0.4)]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                <FolderOpen size={13} />
                <span>{f.label}</span>
              </div>
              <p className="m-0 mt-2 text-[19px] font-semibold text-[#f3ede2] tabular-nums">
                {formatBytes(info.bytes)}
              </p>
              <p className="m-0 mt-0.5 text-[11.5px] text-[#a69e90] tabular-nums">
                {info.count} file{info.count === 1 ? '' : 's'}
                {info.imageCount !== info.count ? ` · ${info.imageCount} img` : ''}
              </p>
              <p className="m-0 mt-1 text-[10px] text-[#7f786b]">
                {info.lastUpdated ? `Updated ${formatDateTime(info.lastUpdated)}` : 'No files yet'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7f786b]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search filename, type, path, or uploader..."
            className="h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] pl-9 pr-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
          />
        </div>
        <select
          value={folderFilter}
          onChange={(e) => setFolderFilter(e.target.value as typeof folderFilter)}
          className="h-10 border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] px-3 text-[12px] text-[#f3ede2]"
        >
          <option value="all">All Folders</option>
          {STORAGE_FOLDERS.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label} ({stats.folderBreakdown[f.key].count})
            </option>
          ))}
          <option value="unused">Unused Only ({stats.unusedCount})</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'newest' | 'largest' | 'smallest')}
          className="h-10 border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] px-3 text-[12px] text-[#f3ede2]"
        >
          <option value="newest">Newest First</option>
          <option value="largest">Largest First</option>
          <option value="smallest">Smallest First</option>
        </select>
      </div>

      {liveUsage?.truncated && (
        <p role="alert" className="m-0 border border-amber-400/45 bg-amber-400/10 px-4 py-2.5 text-[12.5px] text-amber-200">
          Warning: One or more folders exceeded the listing limit (10,000 files). Displayed totals may be incomplete until archived files are cleaned up.
        </p>
      )}
      {liveUsage?.folderErrors && liveUsage.folderErrors.length > 0 && (
        <p className="m-0 border border-amber-400/40 bg-amber-400/10 px-4 py-2.5 text-[12.5px] text-amber-200">
          Could not list folder(s): {liveUsage.folderErrors.join(', ')}. Verify they exist in bucket "{SUPABASE_MEDIA_BUCKET}".
        </p>
      )}
      {error && <p className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-200">{error}</p>}
      {notice && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">{notice}</p>}

      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Loading live storage data...</p>
      ) : filtered.length === 0 ? (
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-10 text-center text-[14px] text-[#a69e90]">
          No files found in this folder/filter. Original lookbook photos remain bundled statically until replaced.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
          <table className="w-full min-w-[840px] border-collapse text-left text-[13px]">
            <thead className="bg-[#141418] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              <tr>
                <th className="px-4 py-3">File</th>
                <th className="px-4 py-3">Folder</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Linked To</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(243,237,226,0.08)]">
              {filtered.map((r) => {
                const refs = getRowRefs(r);
                const isDeleting = deletingKey === r.key;
                return (
                  <tr key={r.key} className="bg-[#0f0f11]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {r.publicUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewRow(r)}
                            className="shrink-0 cursor-pointer border-0 bg-transparent p-0"
                            title="Preview image"
                          >
                            <img src={r.publicUrl} alt="" className="h-10 w-10 bg-[#1a1a1f] object-cover ring-1 ring-transparent hover:ring-[#d8c39a]" referrerPolicy="no-referrer" />
                          </button>
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#1a1a1f] text-[10px] text-[#7f786b]">FILE</div>
                        )}
                        <div className="min-w-0">
                          {r.publicUrl ? (
                            <button
                              type="button"
                              onClick={() => setPreviewRow(r)}
                              className="block cursor-pointer truncate border-0 bg-transparent p-0 text-left text-[#f3ede2] hover:text-[#d8c39a]"
                            >
                              {r.fileName}
                            </button>
                          ) : (
                            <span className="block truncate text-[#f3ede2]">{r.fileName}</span>
                          )}
                          <span className="block truncate text-[11px] text-[#7f786b]">{r.storagePath}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 uppercase text-[11px] text-[#a69e90]">{r.folder}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#c7c0b3]">{r.mimeType}</td>
                    <td className="px-4 py-3 text-[12px]">
                      {refs.length > 0 ? (
                        <span className="text-emerald-300">{refs.join(', ')}</span>
                      ) : (
                        <span className="text-amber-200">Unused</span>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#c7c0b3]">{formatBytes(r.fileSizeBytes)}</td>
                    <td className="px-4 py-3 text-[#a69e90]">{formatDateTime(r.timestamp)}</td>
                    <td className="px-4 py-3 text-right">
                      {pendingDeleteKey === r.key ? (
                        <div className="inline-flex flex-col items-end gap-1">
                          {refs.length > 0 && (
                            <span className="max-w-[200px] text-right text-[10px] text-amber-200">
                              In use by: {refs.join(', ')}
                            </span>
                          )}
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isDeleting || refs.length > 0}
                              onClick={() => handleDelete(r)}
                              className="cursor-pointer border border-rose-400 bg-rose-500/20 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-rose-200 hover:bg-rose-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                              title={refs.length > 0 ? 'Unlink before deleting' : 'Confirm delete'}
                            >
                              {isDeleting ? 'Deleting...' : refs.length > 0 ? 'In Use' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setPendingDeleteKey(null)}
                              className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent px-2 py-1 text-[10px] uppercase tracking-[0.08em] text-[#a69e90] hover:text-[#f3ede2]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteKey(r.key)}
                          className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent p-1.5 text-[#a69e90] hover:border-rose-400 hover:text-rose-300"
                          title={refs.length > 0 ? 'Referenced — unlink before deleting' : 'Delete'}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Image Preview Modal */}
      {previewRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewRow.fileName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewRow(null)}
        >
          <div
            className="w-full max-w-2xl border border-[rgba(216,195,154,0.35)] bg-[#0f0f11] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-3">
              <div className="min-w-0">
                <p className="m-0 truncate text-[14px] font-medium text-[#f3ede2]">{previewRow.fileName}</p>
                <p className="m-0 mt-0.5 truncate text-[11px] text-[#a69e90]">
                  {previewRow.storagePath} · {formatBytes(previewRow.fileSizeBytes)} · {previewRow.mimeType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRow(null)}
                className="cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent p-1.5 text-[#a69e90] hover:text-[#f3ede2]"
                aria-label="Close preview"
              >
                <X size={15} />
              </button>
            </div>
            <div className="mt-4 flex max-h-[65vh] items-center justify-center bg-[#080809] p-2">
              {previewRow.publicUrl ? (
                <img
                  src={previewRow.publicUrl}
                  alt={previewRow.fileName}
                  referrerPolicy="no-referrer"
                  className="max-h-[60vh] w-auto max-w-full object-contain"
                />
              ) : (
                <p className="text-[13px] text-[#a69e90]">Preview URL unavailable.</p>
              )}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12px]">
              <span className="text-[#a69e90]">
                {getRowRefs(previewRow).length > 0
                  ? `Linked to: ${getRowRefs(previewRow).join(', ')}`
                  : 'Status: Unused'}
              </span>
              {previewRow.publicUrl && (
                <a
                  href={previewRow.publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#d8c39a] hover:underline"
                >
                  <ExternalLink size={13} />
                  <span>Open Original</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
