import {
  AlertTriangle,
  Download,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MediaDropzone } from '../../components/MediaDropzone';
import { useStore } from '../../context/StoreContext';
import {
  deleteMediaAssetSafely,
  deleteStorageObjectByPath,
  fetchAllAnnouncementsAdmin,
  fetchAllCategoriesAdmin,
  fetchAllCustomRunwaysAdmin,
  fetchAllHomepageDraftsAdmin,
  fetchAllProductsAdmin,
  fetchAllRunwayModelsAdmin,
  fetchMediaAssetsAdmin,
  fetchPrivateDraftSignedUrl,
  fetchPublishedHomepageSections,
  fetchSupabaseStorageUsage,
  migrateDraftOnlyProductImageToPrivateAdmin,
  SUPABASE_MEDIA_BUCKET,
  SUPABASE_PRIVATE_DRAFT_BUCKET,
  uploadPublicImage,
  type SupabaseStorageUsageResponse,
} from '../../lib/firestoreService';
import { downloadCsv, formatBytes, formatDateTime, safeTimestampMs } from '../../lib/format';
import {
  getStorageWarningLevel,
  MAX_APP_STORAGE_BYTES,
  MAX_APP_STORAGE_LABEL,
} from '../../lib/storageLimits';
import type {
  AnnouncementRecord,
  CategoryRecord,
  CustomRunwayConfig,
  HomepageDraftRecord,
  HomepagePublishedRecord,
  HomepageSectionContent,
  MediaAssetRecord,
  ProductRecord,
  RunwayModelRecord,
  StorageFolder,
} from '../../types/commerce';

const STORAGE_FOLDERS: Array<{ key: StorageFolder; label: string; ownerType: MediaAssetRecord['ownerType'] }> = [
  { key: 'products', label: 'Products', ownerType: 'product' },
  { key: 'payment-qr', label: 'Payment QR', ownerType: 'qr' },
  { key: 'banners', label: 'Banners', ownerType: 'banner' },
  { key: 'categories', label: 'Categories', ownerType: 'category' },
  { key: 'other', label: 'Other', ownerType: 'other' },
  { key: 'trash', label: 'Trash (Quarantine)', ownerType: 'other' },
];

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const MAX_FILE_BYTES = 10 * 1024 * 1024;

interface DisplayMediaRow {
  key: string;
  assetId: string | null;
  bucket: string;
  isPrivate: boolean;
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

interface MediaReferenceEntry {
  label: string;
  kind: 'draft_product' | 'published_product' | 'public_other' | 'draft_cms';
}

function ownerTypeToFolder(ownerType: MediaAssetRecord['ownerType'], storagePath: string): StorageFolder {
  const first = storagePath.split('/')[0];
  if (first === 'products' || first === 'payment-qr' || first === 'banners' || first === 'categories' || first === 'other' || first === 'trash') {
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

function collectHomepageContentMedia(content: HomepageSectionContent | undefined): string[] {
  if (!content) return [];
  const refs: string[] = [];
  if (content.mediaUrl) refs.push(content.mediaUrl);
  if (content.mediaStoragePath) refs.push(content.mediaStoragePath);
  if (content.videoUrl) refs.push(content.videoUrl);
  for (const item of content.items || []) {
    if (item.imageUrl) refs.push(item.imageUrl);
    if (item.imageStoragePath) refs.push(item.imageStoragePath);
  }
  return refs;
}

export function AdminStoragePage() {
  const { settings } = useStore();
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [runwayModels, setRunwayModels] = useState<RunwayModelRecord[]>([]);
  const [customRunways, setCustomRunways] = useState<CustomRunwayConfig[]>([]);
  const [homepageDrafts, setHomepageDrafts] = useState<HomepageDraftRecord[]>([]);
  const [homepagePublished, setHomepagePublished] = useState<HomepagePublishedRecord[]>([]);
  const [liveUsage, setLiveUsage] = useState<SupabaseStorageUsageResponse | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');
  const [bucketFilter, setBucketFilter] = useState<'all' | 'public' | 'private'>('all');
  const [folderFilter, setFolderFilter] = useState<'all' | StorageFolder | 'unused'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif'>('all');
  const [dateFilter, setDateFilter] = useState<'all' | '24h' | '7d' | '30d'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'largest' | 'smallest'>('newest');
  const [uploadFolder, setUploadFolder] = useState<StorageFolder>('products');
  const [uploadVisibility, setUploadVisibility] = useState<'draft' | 'published'>('draft');
  const [uploadingPct, setUploadingPct] = useState<number | null>(null);
  const [lastFailedFile, setLastFailedFile] = useState<File | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [migratingKey, setMigratingKey] = useState<string | null>(null);
  const [migratingAll, setMigratingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDeleteKey, setPendingDeleteKey] = useState<string | null>(null);
  const [previewRow, setPreviewRow] = useState<DisplayMediaRow | null>(null);
  const [previewSignedUrl, setPreviewSignedUrl] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);

  const load = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setUsageError(null);
    try {
      const [a, p, c, anns, rm, cr, hpDrafts, hpPub, usageRes] = await Promise.all([
        fetchMediaAssetsAdmin(),
        fetchAllProductsAdmin(),
        fetchAllCategoriesAdmin(),
        fetchAllAnnouncementsAdmin(),
        fetchAllRunwayModelsAdmin().catch(() => [] as RunwayModelRecord[]),
        fetchAllCustomRunwaysAdmin().catch(() => [] as CustomRunwayConfig[]),
        fetchAllHomepageDraftsAdmin().catch(() => [] as HomepageDraftRecord[]),
        fetchPublishedHomepageSections().catch(() => [] as HomepagePublishedRecord[]),
        fetchSupabaseStorageUsage().catch((err: unknown) => {
          setUsageError(err instanceof Error ? err.message : 'Live Supabase usage unavailable.');
          return null;
        }),
      ]);
      setAssets(a);
      setProducts(p);
      setCategories(c);
      setAnnouncements(anns);
      setRunwayModels(rm);
      setCustomRunways(cr);
      setHomepageDrafts(hpDrafts);
      setHomepagePublished(hpPub);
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

  const effectiveUploadVisibility: 'draft' | 'published' =
    uploadFolder === 'payment-qr' ? 'published' : uploadVisibility;

  const linkedRefs = useMemo(() => {
    const map = new Map<string, MediaReferenceEntry[]>();
    const addRef = (key: string, entry: MediaReferenceEntry) => {
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(entry);
    };

    for (const p of products) {
      const seen = new Set<string>();
      if (p.primaryImageUrl) seen.add(p.primaryImageUrl);
      for (const img of p.images || []) {
        if (img.url) seen.add(img.url);
        if (img.storagePath) seen.add(img.storagePath);
      }
      const entry: MediaReferenceEntry = {
        label: p.isPublished ? `Product: ${p.name}` : `Draft Product: ${p.name}`,
        kind: p.isPublished ? 'published_product' : 'draft_product',
      };
      seen.forEach((u) => addRef(u, entry));
    }

    for (const c of categories) {
      if (c.imageUrl) addRef(c.imageUrl, { label: `Category: ${c.name}`, kind: 'public_other' });
    }
    for (const ann of announcements) {
      if (ann.imageUrl) addRef(ann.imageUrl, { label: `Banner: ${ann.title}`, kind: 'public_other' });
    }
    if (settings.qrImageUrl) addRef(settings.qrImageUrl, { label: 'Store Payment QR', kind: 'public_other' });
    if (settings.qrStoragePath) addRef(settings.qrStoragePath, { label: 'Store Payment QR', kind: 'public_other' });

    for (const rm of runwayModels) {
      const kind: MediaReferenceEntry['kind'] = rm.isPublished && !rm.isArchived ? 'public_other' : 'draft_cms';
      const label = rm.isPublished && !rm.isArchived ? `Runway Look ${rm.number}` : `Draft Runway Look ${rm.number}`;
      const seen = new Set<string>();
      if (rm.modelImageUrl) seen.add(rm.modelImageUrl);
      if (rm.modelImageStoragePath) seen.add(rm.modelImageStoragePath);
      for (const item of rm.items || []) {
        if (item.image) seen.add(item.image);
        if (item.imageStoragePath) seen.add(item.imageStoragePath);
      }
      seen.forEach((u) => addRef(u, { label, kind }));
    }

    for (const sec of homepagePublished) {
      const seen = new Set(collectHomepageContentMedia(sec.content));
      seen.forEach((u) => addRef(u, { label: `Homepage (Live): ${sec.label}`, kind: 'public_other' }));
    }

    for (const sec of homepageDrafts) {
      const seen = new Set(collectHomepageContentMedia(sec.draft));
      seen.forEach((u) => addRef(u, { label: `Homepage (Draft): ${sec.label}`, kind: 'draft_cms' }));
    }

    for (const cr of customRunways) {
      const kind: MediaReferenceEntry['kind'] = cr.status === 'published' ? 'public_other' : 'draft_cms';
      const label = `Custom Runway: ${cr.name}`;
      const seen = new Set<string>();
      for (const m of cr.models || []) {
        if (m.modelImageUrl) seen.add(m.modelImageUrl);
        if (m.modelImageStoragePath) seen.add(m.modelImageStoragePath);
        for (const p of m.pins || []) {
          if (p.image) seen.add(p.image);
          if (p.imageStoragePath) seen.add(p.imageStoragePath);
        }
      }
      seen.forEach((u) => addRef(u, { label, kind }));
    }

    return map;
  }, [products, categories, announcements, runwayModels, customRunways, homepageDrafts, homepagePublished, settings.qrImageUrl, settings.qrStoragePath]);

  const getRowRefEntries = useCallback(
    (row: Pick<DisplayMediaRow, 'publicUrl' | 'storagePath'>): MediaReferenceEntry[] => {
      const seen = new Set<string>();
      const out: MediaReferenceEntry[] = [];
      const pushList = (entries: MediaReferenceEntry[] | undefined) => {
        if (!entries) return;
        for (const e of entries) {
          const sig = `${e.kind}::${e.label}`;
          if (!seen.has(sig)) {
            seen.add(sig);
            out.push(e);
          }
        }
      };
      pushList(linkedRefs.get(row.publicUrl));
      pushList(linkedRefs.get(row.storagePath));
      if (row.storagePath) {
        linkedRefs.forEach((entries, key) => {
          if (key.includes(row.storagePath)) pushList(entries);
        });
      }
      return out;
    },
    [linkedRefs]
  );

  const getRowRefs = useCallback(
    (row: Pick<DisplayMediaRow, 'publicUrl' | 'storagePath'>): string[] =>
      getRowRefEntries(row).map((e) => e.label),
    [getRowRefEntries]
  );

  // Merge live Supabase objects from BOTH public and private draft buckets (deduplicated by bucket::path).
  const rows = useMemo<DisplayMediaRow[]>(() => {
    const registryByKey = new Map<string, MediaAssetRecord>();
    const registryByPath = new Map<string, MediaAssetRecord>();
    for (const a of assets) {
      registryByKey.set(`${a.bucket || SUPABASE_MEDIA_BUCKET}::${a.storagePath}`, a);
      if (!registryByPath.has(a.storagePath)) registryByPath.set(a.storagePath, a);
    }

    if (liveUsage) {
      const seenKeys = new Set<string>();
      const merged: DisplayMediaRow[] = [];

      const pushObj = (
        obj: SupabaseStorageUsageResponse['objects'][number],
        fallbackBucket: string,
        fallbackPrivate: boolean
      ) => {
        const bucket = obj.bucket || fallbackBucket;
        const rowKey = `${bucket}::${obj.path}`;
        if (seenKeys.has(rowKey)) return;
        seenKeys.add(rowKey);
        const reg = registryByKey.get(rowKey) || registryByPath.get(obj.path);
        const isPrivate = obj.isPrivate ?? fallbackPrivate;
        merged.push({
          key: rowKey,
          assetId: reg?.id || null,
          bucket,
          isPrivate,
          storagePath: obj.path,
          publicUrl: obj.publicUrl || (!isPrivate ? reg?.publicUrl || '' : ''),
          folder: obj.folder,
          ownerType: reg?.ownerType || folderToOwnerType(obj.folder),
          fileName: obj.name,
          fileSizeBytes: obj.sizeBytes,
          mimeType: obj.mimeType,
          isImage: obj.isImage,
          uploadedBy: reg?.uploadedBy || 'Supabase Storage',
          timestamp: reg?.createdAt || obj.updatedAt,
          source: 'supabase_live',
        });
      };

      for (const obj of liveUsage.objects || []) {
        pushObj(obj, liveUsage.bucket || SUPABASE_MEDIA_BUCKET, liveUsage.bucketPublic === false);
      }
      for (const obj of liveUsage.privateDraftObjects || []) {
        pushObj(obj, liveUsage.privateDraftBucket || SUPABASE_PRIVATE_DRAFT_BUCKET, true);
      }
      return merged;
    }

    const seenKeys = new Set<string>();
    const out: DisplayMediaRow[] = [];
    for (const a of assets) {
      const bucket = a.bucket || SUPABASE_MEDIA_BUCKET;
      const rowKey = `${bucket}::${a.storagePath}`;
      if (seenKeys.has(rowKey)) continue;
      seenKeys.add(rowKey);
      const isPrivate = bucket === SUPABASE_PRIVATE_DRAFT_BUCKET;
      const folder = ownerTypeToFolder(a.ownerType, a.storagePath);
      const isImage =
        (a.mimeType || '').toLowerCase().startsWith('image/') ||
        /\.(jpe?g|png|webp|avif|gif|svg)$/i.test(a.fileName || '');
      out.push({
        key: rowKey,
        assetId: a.id,
        bucket,
        isPrivate,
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
      });
    }
    return out;
  }, [assets, liveUsage]);

  const draftProducts = useMemo(
    () => products.filter((p) => !p.isPublished),
    [products]
  );

  // Public objects referenced EXCLUSIVELY by unpublished Draft products.
  const draftOnlyPublicRows = useMemo(() => {
    return rows.filter((r) => {
      if (r.isPrivate || r.bucket === SUPABASE_PRIVATE_DRAFT_BUCKET) return false;
      if (r.folder === 'payment-qr') return false;
      const entries = getRowRefEntries(r);
      if (entries.length === 0) return false;
      const hasDraftProduct = entries.some((e) => e.kind === 'draft_product');
      const hasAnyPublicRef = entries.some(
        (e) => e.kind === 'published_product' || e.kind === 'public_other'
      );
      return hasDraftProduct && !hasAnyPublicRef;
    });
  }, [rows, getRowRefEntries]);

  const stats = useMemo(() => {
    const publicUsedBytes = liveUsage
      ? liveUsage.usedBytes
      : rows.filter((r) => !r.isPrivate).reduce((s, r) => s + (r.fileSizeBytes || 0), 0);
    const publicFileCount = liveUsage
      ? liveUsage.fileCount
      : rows.filter((r) => !r.isPrivate).length;
    const publicImageCount = liveUsage
      ? liveUsage.imageCount
      : rows.filter((r) => !r.isPrivate && r.isImage).length;

    const privateUsedBytes = liveUsage
      ? (liveUsage.privateDraftUsedBytes ?? 0)
      : rows.filter((r) => r.isPrivate).reduce((s, r) => s + (r.fileSizeBytes || 0), 0);
    const privateFileCount = liveUsage
      ? (liveUsage.privateDraftFileCount ?? 0)
      : rows.filter((r) => r.isPrivate).length;
    const privateImageCount = liveUsage
      ? (liveUsage.privateDraftImageCount ?? 0)
      : rows.filter((r) => r.isPrivate && r.isImage).length;

    const combinedUsedBytes = liveUsage
      ? (liveUsage.combinedUsedBytes ?? publicUsedBytes + privateUsedBytes)
      : publicUsedBytes + privateUsedBytes;
    const combinedFileCount = liveUsage
      ? (liveUsage.combinedFileCount ?? publicFileCount + privateFileCount)
      : rows.length;
    const combinedImageCount = liveUsage
      ? (liveUsage.combinedImageCount ?? publicImageCount + privateImageCount)
      : rows.filter((r) => r.isImage).length;

    const folderBreakdown: Record<
      StorageFolder,
      {
        count: number;
        imageCount: number;
        bytes: number;
        privateCount: number;
        privateBytes: number;
        lastUpdated: string | null;
      }
    > = {
      products: { count: 0, imageCount: 0, bytes: 0, privateCount: 0, privateBytes: 0, lastUpdated: null },
      'payment-qr': { count: 0, imageCount: 0, bytes: 0, privateCount: 0, privateBytes: 0, lastUpdated: null },
      banners: { count: 0, imageCount: 0, bytes: 0, privateCount: 0, privateBytes: 0, lastUpdated: null },
      categories: { count: 0, imageCount: 0, bytes: 0, privateCount: 0, privateBytes: 0, lastUpdated: null },
      other: { count: 0, imageCount: 0, bytes: 0, privateCount: 0, privateBytes: 0, lastUpdated: null },
      trash: { count: 0, imageCount: 0, bytes: 0, privateCount: 0, privateBytes: 0, lastUpdated: null },
    };

    if (liveUsage) {
      for (const f of STORAGE_FOLDERS) {
        const pub = liveUsage.byFolder[f.key];
        const priv = liveUsage.privateDraftByFolder?.[f.key];
        const pubMs = safeTimestampMs(pub?.lastUpdated);
        const privMs = safeTimestampMs(priv?.lastUpdated);
        const latestMs = Math.max(pubMs, privMs);
        folderBreakdown[f.key] = {
          count: (pub?.count || 0) + (priv?.count || 0),
          imageCount: (pub?.imageCount || 0) + (priv?.imageCount || 0),
          bytes: (pub?.bytes || 0) + (priv?.bytes || 0),
          privateCount: priv?.count || 0,
          privateBytes: priv?.bytes || 0,
          lastUpdated: latestMs > 0 ? new Date(latestMs).toISOString() : null,
        };
      }
    } else {
      for (const r of rows) {
        const slot = folderBreakdown[r.folder];
        slot.count += 1;
        if (r.isImage) slot.imageCount += 1;
        slot.bytes += r.fileSizeBytes || 0;
        if (r.isPrivate) {
          slot.privateCount += 1;
          slot.privateBytes += r.fileSizeBytes || 0;
        }
        const tsMs = safeTimestampMs(r.timestamp);
        const curMs = safeTimestampMs(slot.lastUpdated);
        if (tsMs > curMs) {
          slot.lastUpdated = new Date(tsMs).toISOString();
        }
      }
    }

    // Actual Supabase organization plan quota (NEVER fall back to manually configured Store Settings quota).
    const providerQuotaAvailable = Boolean(
      liveUsage?.providerQuotaAvailable &&
        liveUsage.providerQuotaBytes &&
        liveUsage.providerQuotaBytes > 0
    );
    const providerQuotaBytes = providerQuotaAvailable
      ? (liveUsage?.providerQuotaBytes ?? null)
      : null;
    const providerRemainingBytes =
      providerQuotaBytes !== null ? Math.max(0, providerQuotaBytes - combinedUsedBytes) : null;
    const providerIsOverQuota =
      providerQuotaBytes !== null && combinedUsedBytes > providerQuotaBytes;
    const providerUsagePercent =
      providerQuotaBytes !== null && providerQuotaBytes > 0
        ? Number(((combinedUsedBytes / providerQuotaBytes) * 100).toFixed(2))
        : null;

    // Manually configured Store Settings / env safety quota (strictly NOT Supabase billing capacity).
    const manualQuotaBytes =
      liveUsage?.configuredQuotaBytes ??
      (settings.storageQuotaBytes > 0 ? settings.storageQuotaBytes : null);
    const manualRemainingBytes =
      manualQuotaBytes !== null ? Math.max(0, manualQuotaBytes - combinedUsedBytes) : null;
    const manualIsOverQuota =
      manualQuotaBytes !== null && combinedUsedBytes > manualQuotaBytes;
    const manualUsagePercent =
      manualQuotaBytes !== null && manualQuotaBytes > 0
        ? Number(((combinedUsedBytes / manualQuotaBytes) * 100).toFixed(2))
        : null;

    // Hard 700 MiB Application Safety Cap (always enforced server-side across both buckets).
    const appCapBytes = liveUsage?.maxAppStorageBytes ?? MAX_APP_STORAGE_BYTES;
    const appCapRemainingBytes = Math.max(0, appCapBytes - combinedUsedBytes);
    const appCapUsagePercent = Number(((combinedUsedBytes / appCapBytes) * 100).toFixed(2));
    const appCapWarning = getStorageWarningLevel(appCapUsagePercent);

    // Strictest applicable limit for upload enforcement (700 MiB app cap, provider plan, or manual quota).
    let effectiveLimitBytes: number = appCapBytes;
    let effectiveLimitSource: 'app_cap' | 'supabase_plan' | 'manual_quota' = 'app_cap';
    if (providerQuotaBytes !== null && providerQuotaBytes < effectiveLimitBytes) {
      effectiveLimitBytes = providerQuotaBytes;
      effectiveLimitSource = 'supabase_plan';
    }
    if (manualQuotaBytes !== null && manualQuotaBytes < effectiveLimitBytes) {
      effectiveLimitBytes = manualQuotaBytes;
      effectiveLimitSource = 'manual_quota';
    }

    const effectiveRemainingBytes = Math.max(0, effectiveLimitBytes - combinedUsedBytes);
    const unusedCount = rows.filter((r) => r.folder !== 'trash' && getRowRefEntries(r).length === 0).length;
    const isFull = combinedUsedBytes >= effectiveLimitBytes;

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
      publicUsedBytes,
      publicFileCount,
      publicImageCount,
      privateUsedBytes,
      privateFileCount,
      privateImageCount,
      combinedUsedBytes,
      combinedFileCount,
      combinedImageCount,
      folderBreakdown,
      providerQuotaAvailable,
      providerQuotaBytes,
      providerRemainingBytes,
      providerIsOverQuota,
      providerUsagePercent,
      manualQuotaBytes,
      manualRemainingBytes,
      manualIsOverQuota,
      manualUsagePercent,
      appCapBytes,
      appCapRemainingBytes,
      appCapUsagePercent,
      appCapWarning,
      effectiveLimitBytes,
      effectiveLimitSource,
      effectiveRemainingBytes,
      unusedCount,
      isFull,
      lastUpdatedIso,
    };
  }, [liveUsage, rows, settings.storageQuotaBytes, getRowRefEntries]);

  const recentUploads = useMemo(
    () => [...rows].sort((a, b) => safeTimestampMs(b.timestamp) - safeTimestampMs(a.timestamp)).slice(0, 5),
    [rows]
  );

  const largestFiles = useMemo(
    () => [...rows].sort((a, b) => (b.fileSizeBytes || 0) - (a.fileSizeBytes || 0)).slice(0, 5),
    [rows]
  );

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const nowMs = Date.now();
    const dateCutoff =
      dateFilter === '24h'
        ? nowMs - 24 * 60 * 60 * 1000
        : dateFilter === '7d'
        ? nowMs - 7 * 24 * 60 * 60 * 1000
        : dateFilter === '30d'
        ? nowMs - 30 * 24 * 60 * 60 * 1000
        : 0;
    return rows
      .filter((r) => {
        if (bucketFilter === 'public' && r.isPrivate) return false;
        if (bucketFilter === 'private' && !r.isPrivate) return false;
        if (folderFilter === 'unused') {
          if (r.folder === 'trash' || getRowRefEntries(r).length > 0) return false;
        } else if (folderFilter !== 'all' && r.folder !== folderFilter) {
          return false;
        }
        if (typeFilter !== 'all' && r.mimeType.toLowerCase() !== typeFilter) return false;
        if (dateCutoff > 0 && safeTimestampMs(r.timestamp) < dateCutoff) return false;
        if (!term) return true;
        return `${r.fileName} ${r.bucket} ${r.folder} ${r.mimeType} ${r.storagePath} ${r.uploadedBy}`
          .toLowerCase()
          .includes(term);
      })
      .sort((a, b) => {
        if (sortBy === 'largest') return (b.fileSizeBytes || 0) - (a.fileSizeBytes || 0);
        if (sortBy === 'smallest') return (a.fileSizeBytes || 0) - (b.fileSizeBytes || 0);
        return safeTimestampMs(b.timestamp) - safeTimestampMs(a.timestamp);
      });
  }, [rows, q, bucketFilter, folderFilter, typeFilter, dateFilter, sortBy, getRowRefEntries]);

  const runUploadFile = async (file: File) => {
    setError(null);
    setNotice(null);
    setLastFailedFile(null);

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError('Unsupported file type. Only JPEG, PNG, WEBP, and AVIF images are allowed.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(`File "${file.name}" is ${formatBytes(file.size)}, which exceeds the 10 MB individual file limit.`);
      return;
    }
    if (stats.combinedUsedBytes + file.size > stats.effectiveLimitBytes) {
      const avail = formatBytes(stats.effectiveRemainingBytes);
      const limitLabel =
        stats.effectiveLimitSource === 'supabase_plan'
          ? `your actual Supabase ${liveUsage?.providerPlan || ''} plan storage limit`.replace(/\s+/g, ' ')
          : stats.effectiveLimitSource === 'manual_quota'
          ? 'your manually configured store quota'
          : `the ${MAX_APP_STORAGE_LABEL} application storage cap`;
      setError(
        `Upload blocked: "${file.name}" (${formatBytes(file.size)}) exceeds ${limitLabel} (${avail} remaining of ${formatBytes(stats.effectiveLimitBytes)}). Move unused files to trash or delete them permanently to free space.`
      );
      return;
    }

    const ctrl = new AbortController();
    uploadAbortRef.current = ctrl;
    setUploadingPct(0);
    try {
      const uploaded = await uploadPublicImage({
        file,
        folder: uploadFolder === 'trash' ? 'other' : uploadFolder,
        ownerId: uploadFolder === 'trash' ? 'other' : uploadFolder,
        visibility: effectiveUploadVisibility,
        onProgress: setUploadingPct,
        quotaBytes: stats.effectiveLimitBytes,
        usedBytes: stats.combinedUsedBytes,
        signal: ctrl.signal,
      });
      setNotice(`Uploaded "${file.name}" to ${uploaded.bucket}/${uploaded.storagePath}. Refreshing live storage stats...`);
      await load(true);
      setNotice(`Uploaded "${file.name}" to ${uploaded.bucket}/${uploaded.storagePath}. Live storage usage refreshed.`);
    } catch (err) {
      const aborted = ctrl.signal.aborted;
      setLastFailedFile(aborted ? null : file);
      setError(aborted ? 'Upload cancelled.' : err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      uploadAbortRef.current = null;
      setUploadingPct(null);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await runUploadFile(file);
  };

  const openPreviewModal = async (row: DisplayMediaRow) => {
    setPreviewRow(row);
    setPreviewSignedUrl(row.publicUrl || '');
    if (row.isPrivate && !row.publicUrl && row.storagePath) {
      setPreviewLoading(true);
      try {
        const signed = await fetchPrivateDraftSignedUrl(row.storagePath, row.bucket);
        setPreviewSignedUrl(signed || '');
      } finally {
        setPreviewLoading(false);
      }
    }
  };

  const handleDelete = async (row: DisplayMediaRow, mode: 'trash' | 'restore' | 'permanent' = 'permanent') => {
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
      if (mode === 'permanent' && row.assetId) {
        await deleteMediaAssetSafely(assetPayload);
      } else {
        await deleteStorageObjectByPath(row.storagePath, row.publicUrl, row.bucket, mode);
      }
      setPendingDeleteKey(null);
      const verb = mode === 'trash' ? 'Moved to trash:' : mode === 'restore' ? 'Restored:' : 'Deleted permanently:';
      setNotice(`${verb} "${row.fileName}". Refreshing live storage stats...`);
      await load(true);
      setNotice(`${verb} "${row.fileName}". Live storage usage refreshed.`);
    } catch (err) {
      setPendingDeleteKey(null);
      setError(err instanceof Error ? err.message : 'Storage operation failed. Please retry.');
    } finally {
      setDeletingKey(null);
    }
  };

  const handleMigrateSingleDraft = async (row: DisplayMediaRow) => {
    setError(null);
    setNotice(null);
    setMigratingKey(row.key);
    try {
      const res = await migrateDraftOnlyProductImageToPrivateAdmin({
        storagePath: row.storagePath,
        draftProducts,
      });
      await load(true);
      setNotice(
        `Moved "${row.fileName}" to ${res.bucket}/${res.storagePath} (${res.updatedProducts} draft product record(s) updated).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not move "${row.fileName}" to private drafts.`);
    } finally {
      setMigratingKey(null);
    }
  };

  const handleMigrateAllDraftOnly = async () => {
    if (draftOnlyPublicRows.length === 0) return;
    setError(null);
    setNotice(null);
    setMigratingAll(true);
    let moved = 0;
    let failed = 0;
    const errors: string[] = [];
    try {
      for (const row of draftOnlyPublicRows) {
        try {
          await migrateDraftOnlyProductImageToPrivateAdmin({
            storagePath: row.storagePath,
            draftProducts,
          });
          moved += 1;
        } catch (err) {
          failed += 1;
          errors.push(`${row.fileName}: ${err instanceof Error ? err.message : 'failed'}`);
        }
      }
      await load(true);
      if (failed === 0) {
        setNotice(`Moved ${moved} draft-only image(s) to ${SUPABASE_PRIVATE_DRAFT_BUCKET}. Live storage usage refreshed.`);
      } else {
        setError(`Moved ${moved} image(s), ${failed} failed: ${errors.join(' | ')}`);
      }
    } finally {
      setMigratingAll(false);
    }
  };

  const primaryUsagePercent = stats.appCapUsagePercent;
  const progressBarColor =
    primaryUsagePercent >= 100
      ? 'bg-rose-500'
      : primaryUsagePercent >= 90
      ? 'bg-rose-400'
      : primaryUsagePercent >= 80
      ? 'bg-amber-400'
      : 'bg-[#d8c39a]';

  const canMigrateToPrivate = liveUsage?.privateDraftBucketAvailable === true;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-5">
        <div>
          <p className="m-0 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">
            <HardDrive size={14} />
            <span>Supabase Buckets · {SUPABASE_MEDIA_BUCKET} &amp; {SUPABASE_PRIVATE_DRAFT_BUCKET}</span>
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
                ['FileName', 'Bucket', 'Visibility', 'Folder', 'Path', 'MimeType', 'SizeBytes', 'UploadedBy', 'LinkedTo'],
                rows.map((r) => [
                  r.fileName,
                  r.bucket,
                  r.isPrivate ? 'private' : 'public',
                  r.folder,
                  r.storagePath,
                  r.mimeType,
                  r.fileSizeBytes,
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

      {/* Application Safety Cap Threshold Warnings (700 MiB) */}
      {stats.appCapWarning === 'full' && (
        <div role="alert" className="flex items-start gap-2.5 border border-rose-500/50 bg-rose-500/12 px-4 py-3 text-[13px] text-rose-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>
            <strong>Application storage cap reached (100% of {MAX_APP_STORAGE_LABEL}).</strong> New uploads are blocked until unused files are deleted permanently to free space.
          </span>
        </div>
      )}
      {stats.appCapWarning === 'critical' && (
        <div role="alert" className="flex items-start gap-2.5 border border-rose-400/45 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>
            <strong>Critical storage warning ({stats.appCapUsagePercent.toFixed(1)}% of {MAX_APP_STORAGE_LABEL} cap).</strong> Only {formatBytes(stats.appCapRemainingBytes)} remaining before uploads are blocked.
          </span>
        </div>
      )}
      {stats.appCapWarning === 'warn' && (
        <div role="alert" className="flex items-start gap-2.5 border border-amber-400/45 bg-amber-400/10 px-4 py-3 text-[13px] text-amber-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>
            <strong>Storage warning ({stats.appCapUsagePercent.toFixed(1)}% of {MAX_APP_STORAGE_LABEL} cap).</strong> Consider moving unused images to trash and deleting them permanently.
          </span>
        </div>
      )}
      {/* Separate warning if actual Supabase plan quota is reached */}
      {stats.providerUsagePercent !== null && stats.providerUsagePercent >= 90 && (
        <div role="alert" className="flex items-start gap-2.5 border border-rose-500/50 bg-rose-500/12 px-4 py-3 text-[13px] text-rose-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>
            <strong>Actual Supabase plan limit alert ({stats.providerUsagePercent.toFixed(1)}%).</strong> {formatBytes(stats.providerRemainingBytes || 0)} remaining on your {liveUsage?.providerPlan || ''} plan.
          </span>
        </div>
      )}

      {/* Live Storage API Diagnostic Notice (connectivity vs env vs auth — separate from provider quota) */}
      {usageError && (() => {
        const lower = usageError.toLowerCase();
        const isPreviewHost =
          lower.includes('returned html instead of json') ||
          lower.includes('is not available in this preview host') ||
          lower.includes('http 404');
        const isMissingServerEnv =
          lower.includes('invalid or missing') ||
          lower.includes('config_missing') ||
          lower.includes('configuration is missing');
        const isAuthError =
          lower.includes('http 401') ||
          lower.includes('http 403') ||
          lower.includes('authentication required') ||
          lower.includes('revocation') ||
          lower.includes('admin role') ||
          lower.includes('insufficient-permission');

        const title = isPreviewHost
          ? 'Live Storage API Not Running on This Host:'
          : isMissingServerEnv
          ? 'Server Storage Configuration Missing:'
          : isAuthError
          ? 'Storage API Authorization Issue:'
          : 'Live Storage API Error:';

        const detail = isPreviewHost
          ? 'This Vite preview host does not run Vercel serverless functions (/api/storage/*). Actual Supabase bucket usage is measured on Vercel using SUPABASE_URL and SUPABASE_SECRET_KEY. SUPABASE_MANAGEMENT_ACCESS_TOKEN is optional and is NOT why this message appeared.'
          : isMissingServerEnv
          ? 'Verify server-only SUPABASE_URL, SUPABASE_SECRET_KEY, and Firebase Admin variables in Vercel. SUPABASE_MANAGEMENT_ACCESS_TOKEN is optional and only used for organization billing-plan lookup.'
          : isAuthError
          ? 'Confirm you are signed in with a verified owner/admin account and that the server service account has roles/firebaseauth.viewer if token revocation checks are enabled.'
          : 'Unable to reach Supabase Storage through /api/storage/usage right now. Showing Firestore media registry fallback until connectivity is restored.';

        return (
          <div role="status" className="flex items-start gap-2.5 border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-[12.5px] text-amber-200">
            <ShieldAlert size={16} className="mt-0.5 shrink-0" />
            <div className="space-y-1">
              <p className="m-0">
                <strong>{title}</strong> {usageError}
              </p>
              <p className="m-0 text-amber-100/80">{detail}</p>
            </div>
          </div>
        );
      })()}

      {/* Separate 6-Point Storage Diagnostics */}
      {(() => {
        const lowerErr = (usageError || '').toLowerCase();
        const isPreviewHost =
          lowerErr.includes('returned html instead of json') ||
          lowerErr.includes('is not available in this preview host') ||
          lowerErr.includes('http 404');
        const apiStatus = liveUsage
          ? { label: 'Connected', cls: 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10' }
          : isPreviewHost
          ? { label: 'Preview Host (No /api)', cls: 'text-amber-200 border-amber-400/35 bg-amber-400/10' }
          : usageError
          ? { label: 'Unavailable', cls: 'text-rose-200 border-rose-500/35 bg-rose-500/10' }
          : { label: 'Checking...', cls: 'text-[#c7c0b3] border-[rgba(243,237,226,0.18)] bg-[#141418]' };
        const bucketStatus = liveUsage
          ? {
              label: liveUsage.privateDraftBucketAvailable ? 'Both Reachable' : 'Public Only',
              cls: liveUsage.privateDraftBucketAvailable
                ? 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10'
                : 'text-amber-200 border-amber-400/35 bg-amber-400/10',
            }
          : { label: 'Unverified', cls: 'text-[#a69e90] border-[rgba(243,237,226,0.14)] bg-[#141418]' };
        const actualUsageLabel = liveUsage
          ? `${formatBytes(stats.combinedUsedBytes)} (Live)`
          : `${formatBytes(stats.combinedUsedBytes)} (Fallback)`;
        const quotaStatus = stats.providerQuotaAvailable
          ? {
              label: `${liveUsage?.providerPlan || 'Active'} Plan`,
              cls: 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10',
            }
          : {
              label: 'Provider quota unavailable',
              cls: 'text-amber-200 border-amber-400/35 bg-amber-400/10',
            };
        const reservationStatus =
          stats.appCapWarning === 'full'
            ? { label: 'Blocked (Cap Full)', cls: 'text-rose-200 border-rose-500/35 bg-rose-500/10' }
            : { label: 'Atomic Tx Enforced', cls: 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10' };

        const items = [
          { title: 'Storage API Connectivity', value: apiStatus.label, cls: apiStatus.cls },
          { title: 'Supabase Bucket Connectivity', value: bucketStatus.label, cls: bucketStatus.cls },
          {
            title: 'Actual Object Usage',
            value: actualUsageLabel,
            cls: liveUsage
              ? 'text-[#f3ede2] border-[rgba(216,195,154,0.3)] bg-[#141418]'
              : 'text-amber-200 border-amber-400/35 bg-amber-400/10',
          },
          {
            title: 'Application Safety Cap',
            value: `${MAX_APP_STORAGE_LABEL} (${stats.appCapUsagePercent.toFixed(1)}%)`,
            cls: 'text-[#d8c39a] border-[rgba(216,195,154,0.3)] bg-[#141418]',
          },
          { title: 'Provider Quota Availability', value: quotaStatus.label, cls: quotaStatus.cls },
          { title: 'Upload Reservation Status', value: reservationStatus.label, cls: reservationStatus.cls },
        ];

        return (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6" aria-label="Storage diagnostics">
            {items.map((item) => (
              <div key={item.title} className={`border px-3 py-2.5 ${item.cls}`}>
                <p className="m-0 text-[9.5px] font-medium uppercase tracking-[0.1em] opacity-80">
                  {item.title}
                </p>
                <p className="m-0 mt-1 text-[11.5px] font-semibold leading-snug">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        );
      })()}

      {/* Primary Storage Box Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="border border-[rgba(216,195,154,0.3)] bg-[#0f0f11] p-5 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#d8c39a]">
              {liveUsage ? 'Live Supabase Storage Box (Combined)' : 'Tracked Media Registry (Fallback)'}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="border border-[rgba(243,237,226,0.16)] px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] text-[#c7c0b3]">
                Max file: 10 MB
              </span>
              <span
                className={`border px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] ${
                  stats.providerQuotaAvailable
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                }`}
              >
                {stats.providerQuotaAvailable
                  ? `Supabase Plan: ${liveUsage?.providerPlan || 'Active'}${liveUsage?.providerQuotaIsIncludedLimit ? ' (Included)' : ''}`
                  : 'Provider quota unavailable'}
              </span>
            </div>
          </div>

          {/* Primary Metrics — Hard 700 MiB Application Cap vs Actual Supabase Plan Limit */}
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="m-0 text-[10px] uppercase tracking-[0.12em] text-[#7f786b]">
                Maximum Application Storage
              </p>
              <p className="m-0 mt-1 text-[17px] font-semibold text-[#f3ede2] tabular-nums">
                {MAX_APP_STORAGE_LABEL}
              </p>
              <p className="m-0 mt-0.5 text-[10px] text-[#7f786b]">
                Enforced safety cap (both buckets)
              </p>
            </div>
            <div>
              <p className="m-0 text-[10px] uppercase tracking-[0.12em] text-[#7f786b]">
                Actual Used (Both Buckets)
              </p>
              <p className="m-0 mt-1 text-[17px] font-semibold text-[#f3ede2] tabular-nums">
                {formatBytes(stats.combinedUsedBytes)}
              </p>
              <p className="m-0 mt-0.5 text-[10px] text-[#7f786b] tabular-nums">
                {formatMbAndGb(stats.combinedUsedBytes)}
              </p>
            </div>
            <div>
              <p className="m-0 text-[10px] uppercase tracking-[0.12em] text-[#7f786b]">
                Remaining (vs {MAX_APP_STORAGE_LABEL})
              </p>
              <p className={`m-0 mt-1 text-[17px] font-semibold tabular-nums ${stats.appCapRemainingBytes <= 0 ? 'text-rose-300' : 'text-[#f3ede2]'}`}>
                {formatBytes(stats.appCapRemainingBytes)}
              </p>
              <p className="m-0 mt-0.5 text-[10px] text-[#7f786b] tabular-nums">
                {formatMbAndGb(stats.appCapRemainingBytes)}
              </p>
            </div>
            <div>
              <p className="m-0 text-[10px] uppercase tracking-[0.12em] text-[#7f786b]">
                Usage % ({MAX_APP_STORAGE_LABEL})
              </p>
              <p className="m-0 mt-1 text-[17px] font-semibold text-[#d8c39a] tabular-nums">
                {stats.appCapUsagePercent.toFixed(1)}%
              </p>
              <p className="m-0 mt-0.5 text-[10px] text-[#7f786b] tabular-nums">
                {stats.combinedFileCount} file{stats.combinedFileCount === 1 ? '' : 's'} · {stats.unusedCount} unused
              </p>
            </div>
          </div>

          {/* Visual Progress Bar — strictly tracks 700 MiB Application Safety Cap */}
          <div className="mt-4">
            <div
              className="h-2 w-full overflow-hidden bg-[#1a1a1f]"
              role="progressbar"
              aria-valuenow={primaryUsagePercent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`h-full transition-all duration-300 ${progressBarColor}`}
                style={{
                  width: `${Math.min(100, Math.max(0, primaryUsagePercent))}%`,
                }}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7f786b]">
              <span>
                Provider Quota:{' '}
                <strong className={stats.providerQuotaBytes !== null ? 'text-emerald-300' : 'text-amber-200'}>
                  {stats.providerQuotaBytes !== null
                    ? `${formatBytes(stats.providerQuotaBytes)} (${liveUsage?.providerPlan || 'Active'})`
                    : 'Provider quota unavailable'}
                </strong>
              </span>
              <span className="shrink-0 text-[#a69e90]">
                Last updated: {stats.lastUpdatedIso ? formatDateTime(stats.lastUpdatedIso) : '—'}
              </span>
            </div>
          </div>

          {/* Separate Manually Configured Store Quota (explicitly NOT Supabase plan capacity) */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-[rgba(243,237,226,0.1)] bg-[#141418] px-4 py-3">
            <div className="min-w-0">
              <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#c7c0b3]">
                Manually Configured Store Quota{' '}
                <span className="font-normal text-[#7f786b]">
                  ({liveUsage?.quotaSource === 'env' ? 'Env var' : stats.manualQuotaBytes !== null ? 'Store Settings' : 'Not set'})
                </span>
              </p>
              <p className="m-0 mt-0.5 text-[11px] text-[#7f786b]">
                This is a manually configured safety cap, NOT your actual Supabase organization plan capacity.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[12px] tabular-nums">
              <div className="text-right">
                <p className="m-0 text-[10px] uppercase tracking-[0.1em] text-[#7f786b]">Manual Limit</p>
                <p className="m-0 font-semibold text-[#f3ede2]">
                  {stats.manualQuotaBytes !== null ? (
                    formatBytes(stats.manualQuotaBytes)
                  ) : (
                    <Link to="/admin/settings" className="text-[#d8c39a] hover:underline">
                      Not set
                    </Link>
                  )}
                </p>
              </div>
              {stats.manualQuotaBytes !== null && (
                <>
                  <div className="text-right">
                    <p className="m-0 text-[10px] uppercase tracking-[0.1em] text-[#7f786b]">Remaining vs Manual</p>
                    <p className={`m-0 font-semibold ${stats.manualIsOverQuota ? 'text-rose-300' : 'text-[#c7c0b3]'}`}>
                      {stats.manualIsOverQuota ? 'Exceeded' : formatBytes(stats.manualRemainingBytes ?? 0)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="m-0 text-[10px] uppercase tracking-[0.1em] text-[#7f786b]">% of Manual</p>
                    <p className="m-0 font-semibold text-[#c7c0b3]">
                      {stats.manualUsagePercent !== null ? `${stats.manualUsagePercent.toFixed(1)}%` : '—'}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Separate Bucket Breakdown */}
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[rgba(243,237,226,0.08)] pt-4 sm:grid-cols-2">
            <div className="border border-[rgba(243,237,226,0.1)] bg-[#141418] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#f3ede2]">
                  {SUPABASE_MEDIA_BUCKET}
                </p>
                <span className="border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-[9.5px] uppercase tracking-[0.1em] text-amber-200">
                  {liveUsage?.bucketPublic === false ? 'Private' : 'Public'}
                </span>
              </div>
              <p className="m-0 mt-1.5 text-[18px] font-semibold text-[#f3ede2] tabular-nums">
                {formatBytes(stats.publicUsedBytes)}
              </p>
              <p className="m-0 mt-0.5 text-[11px] text-[#a69e90] tabular-nums">
                {stats.publicFileCount} file{stats.publicFileCount === 1 ? '' : 's'} · {stats.publicImageCount} image{stats.publicImageCount === 1 ? '' : 's'} · Published media &amp; Payment QR
              </p>
            </div>

            <div className="border border-[rgba(243,237,226,0.1)] bg-[#141418] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="m-0 inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                  <Lock size={12} />
                  <span>{SUPABASE_PRIVATE_DRAFT_BUCKET}</span>
                </p>
                <span
                  className={`border px-2 py-0.5 text-[9.5px] uppercase tracking-[0.1em] ${
                    liveUsage?.privateDraftBucketAvailable === false
                      ? 'border-rose-400/45 bg-rose-500/10 text-rose-200'
                      : liveUsage?.privateDraftBucketIsPrivate === false
                      ? 'border-rose-400/45 bg-rose-500/10 text-rose-200'
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  }`}
                >
                  {liveUsage?.privateDraftBucketAvailable === false
                    ? 'Missing'
                    : liveUsage?.privateDraftBucketIsPrivate === false
                    ? 'Misconfigured: Public'
                    : 'Private'}
                </span>
              </div>
              <p className="m-0 mt-1.5 text-[18px] font-semibold text-[#f3ede2] tabular-nums">
                {formatBytes(stats.privateUsedBytes)}
              </p>
              <p className="m-0 mt-0.5 text-[11px] text-[#a69e90] tabular-nums">
                {liveUsage?.privateDraftBucketAvailable === false
                  ? 'Run SQL migration 005 to create private draft bucket'
                  : `${stats.privateFileCount} file${stats.privateFileCount === 1 ? '' : 's'} · ${stats.privateImageCount} image${stats.privateImageCount === 1 ? '' : 's'} · Admin-only signed previews`}
              </p>
            </div>
          </div>
        </div>

        {/* Upload Image Card */}
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">
          <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#a69e90]">Upload Image</p>
          <p className="m-0 mt-1.5 text-[11.5px] text-[#7f786b]">
            JPEG, PNG, WEBP, AVIF · Max 10 MB/file.
          </p>
          {stats.providerRemainingBytes !== null ? (
            <p className="m-0 mt-1 text-[11px] text-[#d8c39a] tabular-nums">
              Actual remaining: {formatBytes(stats.providerRemainingBytes)} ({formatMbAndGb(stats.providerRemainingBytes)})
            </p>
          ) : (
            <p className="m-0 mt-1 text-[11px] text-[#a69e90] tabular-nums">
              Provider quota unavailable · App cap left: {formatBytes(stats.appCapRemainingBytes)}
              {stats.manualRemainingBytes !== null
                ? ` · Manual quota left: ${formatBytes(stats.manualRemainingBytes)}`
                : ''}
            </p>
          )}
          <div className="mt-3 flex flex-col gap-2.5">
            <div>
              <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-[#7f786b]">Folder</label>
              <select
                value={uploadFolder}
                onChange={(e) => setUploadFolder(e.target.value as StorageFolder)}
                className="h-9 w-full border border-[rgba(243,237,226,0.18)] bg-[#141418] px-2.5 text-[12px] text-[#f3ede2]"
                aria-label="Target storage folder"
              >
                {STORAGE_FOLDERS.filter((folder) => folder.key !== 'trash').map((folder) => (
                  <option key={folder.key} value={folder.key}>
                    {folder.label} ({folder.key}/)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-[#7f786b]">Visibility</label>
              <select
                value={effectiveUploadVisibility}
                disabled={uploadFolder === 'payment-qr'}
                onChange={(e) => setUploadVisibility(e.target.value as 'draft' | 'published')}
                className="h-9 w-full border border-[rgba(243,237,226,0.18)] bg-[#141418] px-2.5 text-[12px] text-[#f3ede2] disabled:opacity-60"
                aria-label="Target visibility bucket"
              >
                <option value="draft">Draft (Private bucket)</option>
                <option value="published">Published (Public bucket)</option>
              </select>
              {uploadFolder === 'payment-qr' && (
                <p className="m-0 mt-1 text-[10px] text-[#7f786b]">
                  Payment QR stays in {SUPABASE_MEDIA_BUCKET}/payment-qr.
                </p>
              )}
            </div>
            <MediaDropzone
              compact
              disabled={uploadingPct !== null || stats.isFull}
              label={stats.isFull ? 'Storage Full' : 'Drag & drop image or browse'}
              hint={`Target: ${effectiveUploadVisibility === 'draft' ? SUPABASE_PRIVATE_DRAFT_BUCKET : SUPABASE_MEDIA_BUCKET} · Max 10 MB`}
              confirmLabel="Confirm & Upload"
              onUploadFile={async (file, onProgress) => {
                setError(null);
                setNotice(null);
                if (file.size > MAX_FILE_BYTES) {
                  const msg = `File "${file.name}" is ${formatBytes(file.size)}, which exceeds the 10 MB individual file limit.`;
                  setError(msg);
                  throw new Error(msg);
                }
                if (stats.combinedUsedBytes + file.size > stats.effectiveLimitBytes) {
                  const avail = formatBytes(stats.effectiveRemainingBytes);
                  const limitLabel =
                    stats.effectiveLimitSource === 'supabase_plan'
                      ? `your actual Supabase ${liveUsage?.providerPlan || ''} plan storage limit`.replace(/\s+/g, ' ')
                      : stats.effectiveLimitSource === 'manual_quota'
                      ? 'your manually configured store quota'
                      : `the ${MAX_APP_STORAGE_LABEL} application storage cap`;
                  const msg = `Upload blocked: "${file.name}" (${formatBytes(file.size)}) exceeds ${limitLabel} (${avail} remaining of ${formatBytes(stats.effectiveLimitBytes)}).`;
                  setError(msg);
                  throw new Error(msg);
                }
                const ctrl = new AbortController();
                uploadAbortRef.current = ctrl;
                setUploadingPct(0);
                try {
                  const uploaded = await uploadPublicImage({
                    file,
                    folder: uploadFolder === 'trash' ? 'other' : uploadFolder,
                    ownerId: uploadFolder === 'trash' ? 'other' : uploadFolder,
                    visibility: effectiveUploadVisibility,
                    onProgress: (pct) => {
                      setUploadingPct(pct);
                      onProgress(pct);
                    },
                    quotaBytes: stats.effectiveLimitBytes,
                    usedBytes: stats.combinedUsedBytes,
                    signal: ctrl.signal,
                  });
                  setNotice(`Uploaded "${file.name}" to ${uploaded.bucket}/${uploaded.storagePath}. Refreshing live storage stats...`);
                  await load(true);
                  setNotice(`Uploaded "${file.name}" to ${uploaded.bucket}/${uploaded.storagePath}. Live storage usage refreshed.`);
                } catch (err) {
                  const aborted = ctrl.signal.aborted;
                  const msg = aborted ? 'Upload cancelled.' : err instanceof Error ? err.message : 'Upload failed.';
                  setLastFailedFile(aborted ? null : file);
                  setError(msg);
                  throw new Error(msg);
                } finally {
                  uploadAbortRef.current = null;
                  setUploadingPct(null);
                }
              }}
            />
            {uploadingPct !== null && (
              <div className="space-y-1.5">
                <div className="h-1.5 w-full overflow-hidden bg-[#1a1a1f]">
                  <div className="h-full bg-[#d8c39a] transition-all" style={{ width: `${uploadingPct}%` }} />
                </div>
                <button
                  type="button"
                  onClick={() => uploadAbortRef.current?.abort()}
                  className="w-full cursor-pointer border border-rose-500/40 bg-transparent py-1 text-[10px] uppercase tracking-[0.12em] text-rose-200 hover:bg-rose-500/10"
                >
                  Cancel Upload
                </button>
              </div>
            )}
            {lastFailedFile && uploadingPct === null && (
              <button
                type="button"
                onClick={() => runUploadFile(lastFailedFile)}
                className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 border border-amber-400/50 bg-amber-400/10 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-amber-200"
              >
                <RotateCcw size={12} /> Retry &ldquo;{lastFailedFile.name.slice(0, 18)}&rdquo;
              </button>
            )}
          </div>
          <dl className="m-0 mt-4 space-y-1 border-t border-[rgba(243,237,226,0.08)] pt-3 text-[11.5px] tabular-nums">
            <div className="flex justify-between">
              <dt className="text-[#a69e90]">Combined Files</dt>
              <dd className="m-0 text-[#f3ede2]">{stats.combinedFileCount}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#a69e90]">Total Images</dt>
              <dd className="m-0 text-[#f3ede2]">{stats.combinedImageCount}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#a69e90]">Unused Files</dt>
              <dd className="m-0 text-amber-200">{stats.unusedCount}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Draft Media Privacy Audit */}
      {!loading && draftOnlyPublicRows.length === 0 ? (
        <div className="flex items-start gap-2.5 border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-[12.5px] text-emerald-200">
          <ShieldCheck size={16} className="mt-0.5 shrink-0" />
          <span>
            <strong>Draft Media Privacy Verified:</strong> No draft-only product images were detected inside the public bucket &ldquo;{SUPABASE_MEDIA_BUCKET}&rdquo;. Published storefront images and Payment QR remain unaffected.
          </span>
        </div>
      ) : !loading ? (
        <div className="border border-amber-400/45 bg-amber-400/10 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert size={18} className="mt-0.5 shrink-0 text-amber-200" />
              <div>
                <p className="m-0 text-[13px] font-semibold text-amber-100">
                  {draftOnlyPublicRows.length} Draft-Only Product Image{draftOnlyPublicRows.length === 1 ? '' : 's'} Found in Public Bucket
                </p>
                <p className="m-0 mt-0.5 text-[12px] text-amber-100/80">
                  These files are linked only to unpublished Draft products and may still be reachable via direct public URL. Move them to &ldquo;{SUPABASE_PRIVATE_DRAFT_BUCKET}&rdquo; safely (each file is copied and verified before updating draft product references and removing the public copy).
                </p>
                {!canMigrateToPrivate && (
                  <p className="m-0 mt-1 text-[11.5px] text-rose-200">
                    Private bucket &ldquo;{SUPABASE_PRIVATE_DRAFT_BUCKET}&rdquo; is not currently reachable via live API — verify SQL migration 005 and Vercel env vars before migrating.
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!canMigrateToPrivate || migratingAll || migratingKey !== null}
              onClick={handleMigrateAllDraftOnly}
              className="btn-outline-luxury inline-flex h-9 cursor-pointer items-center gap-1.5 border-amber-300/60 px-3 text-[11px] uppercase tracking-[0.1em] text-amber-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Lock size={12} />
              <span>{migratingAll ? 'Moving...' : `Move All (${draftOnlyPublicRows.length}) to Private`}</span>
            </button>
          </div>
          <div className="mt-3 divide-y divide-amber-300/20 border border-amber-300/20 bg-[#0f0f11]/80">
            {draftOnlyPublicRows.map((row) => (
              <div key={row.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[12px]">
                <div className="min-w-0">
                  <p className="m-0 truncate text-[#f3ede2]">{row.fileName}</p>
                  <p className="m-0 truncate text-[10.5px] text-[#a69e90]">
                    {row.storagePath} · {formatBytes(row.fileSizeBytes)} · {getRowRefs(row).join(', ')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canMigrateToPrivate || migratingAll || migratingKey === row.key}
                  onClick={() => handleMigrateSingleDraft(row)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 border border-amber-300/50 bg-transparent px-2.5 text-[10.5px] uppercase tracking-[0.08em] text-amber-200 hover:bg-amber-400/15 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Lock size={11} />
                  <span>{migratingKey === row.key ? 'Moving...' : 'Move to Private Drafts'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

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
                {info.privateCount > 0 ? ` · ${info.privateCount} priv` : ''}
              </p>
              <p className="m-0 mt-1 text-[10px] text-[#7f786b]">
                {info.lastUpdated ? `Updated ${formatDateTime(info.lastUpdated)}` : 'No files yet'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Quick Panels: Recent Uploads & Largest Files */}
      {rows.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-4">
            <h2 className="m-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              Recent Uploads
            </h2>
            <ul className="m-0 mt-2.5 list-none divide-y divide-[rgba(243,237,226,0.06)] p-0 text-[12px]">
              {recentUploads.map((r) => (
                <li key={`recent-${r.key}`} className="flex items-center justify-between gap-3 py-1.5">
                  <button
                    type="button"
                    onClick={() => openPreviewModal(r)}
                    className="min-w-0 truncate cursor-pointer border-0 bg-transparent p-0 text-left text-[#f3ede2] hover:text-[#d8c39a]"
                  >
                    {r.fileName}
                  </button>
                  <span className="shrink-0 text-[11px] text-[#a69e90] tabular-nums">
                    {formatBytes(r.fileSizeBytes)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-4">
            <h2 className="m-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              Largest Files
            </h2>
            <ul className="m-0 mt-2.5 list-none divide-y divide-[rgba(243,237,226,0.06)] p-0 text-[12px]">
              {largestFiles.map((r) => (
                <li key={`largest-${r.key}`} className="flex items-center justify-between gap-3 py-1.5">
                  <button
                    type="button"
                    onClick={() => openPreviewModal(r)}
                    className="min-w-0 truncate cursor-pointer border-0 bg-transparent p-0 text-left text-[#f3ede2] hover:text-[#d8c39a]"
                  >
                    {r.fileName}
                  </button>
                  <span className="shrink-0 text-[11px] font-semibold text-[#d8c39a] tabular-nums">
                    {formatBytes(r.fileSizeBytes)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7f786b]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search filename, bucket, type, path, or uploader..."
            className="h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] pl-9 pr-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
          />
        </div>
        <select
          value={bucketFilter}
          onChange={(e) => setBucketFilter(e.target.value as typeof bucketFilter)}
          className="h-10 border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] px-3 text-[12px] text-[#f3ede2]"
          aria-label="Filter by bucket"
        >
          <option value="all">All Buckets ({stats.combinedFileCount})</option>
          <option value="public">Public · {SUPABASE_MEDIA_BUCKET} ({stats.publicFileCount})</option>
          <option value="private">Private Drafts · {SUPABASE_PRIVATE_DRAFT_BUCKET} ({stats.privateFileCount})</option>
        </select>
        <select
          value={folderFilter}
          onChange={(e) => setFolderFilter(e.target.value as typeof folderFilter)}
          className="h-10 border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] px-3 text-[12px] text-[#f3ede2]"
          aria-label="Filter by folder"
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
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
          className="h-10 border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] px-3 text-[12px] text-[#f3ede2]"
          aria-label="Filter by file type"
        >
          <option value="all">All Types</option>
          <option value="image/jpeg">JPEG</option>
          <option value="image/png">PNG</option>
          <option value="image/webp">WEBP</option>
          <option value="image/avif">AVIF</option>
        </select>
        <select
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
          className="h-10 border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] px-3 text-[12px] text-[#f3ede2]"
          aria-label="Filter by upload date"
        >
          <option value="all">Any Time</option>
          <option value="24h">Last 24 Hours</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'newest' | 'largest' | 'smallest')}
          className="h-10 border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] px-3 text-[12px] text-[#f3ede2]"
          aria-label="Sort files"
        >
          <option value="newest">Newest First</option>
          <option value="largest">Largest First</option>
          <option value="smallest">Smallest First</option>
        </select>
      </div>

      {(liveUsage?.truncated || liveUsage?.privateDraftTruncated) && (
        <p role="alert" className="m-0 border border-amber-400/45 bg-amber-400/10 px-4 py-2.5 text-[12.5px] text-amber-200">
          Warning: One or more folders exceeded the listing limit (10,000 files). Displayed totals may be incomplete until archived files are cleaned up.
        </p>
      )}
      {liveUsage?.folderErrors && liveUsage.folderErrors.length > 0 && (
        <p className="m-0 border border-amber-400/40 bg-amber-400/10 px-4 py-2.5 text-[12.5px] text-amber-200">
          Could not list public folder(s): {liveUsage.folderErrors.join(', ')}. Verify they exist in bucket &ldquo;{SUPABASE_MEDIA_BUCKET}&rdquo;.
        </p>
      )}
      {liveUsage?.privateDraftFolderErrors && liveUsage.privateDraftFolderErrors.length > 0 && (
        <p className="m-0 border border-amber-400/40 bg-amber-400/10 px-4 py-2.5 text-[12.5px] text-amber-200">
          Could not list private draft folder(s): {liveUsage.privateDraftFolderErrors.join(', ')}.
        </p>
      )}
      {error && <p className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-200">{error}</p>}
      {notice && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">{notice}</p>}

      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Loading live storage data...</p>
      ) : filtered.length === 0 ? (
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-10 text-center text-[14px] text-[#a69e90]">
          No files found in this bucket/folder filter. Original lookbook photos remain bundled statically until replaced.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
          <table className="w-full min-w-[900px] border-collapse text-left text-[13px]">
            <thead className="bg-[#141418] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              <tr>
                <th className="px-4 py-3">File</th>
                <th className="px-4 py-3">Bucket</th>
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
                            onClick={() => openPreviewModal(r)}
                            className="shrink-0 cursor-pointer border-0 bg-transparent p-0"
                            title="Preview image"
                          >
                            <img
                              src={r.publicUrl}
                              alt=""
                              className="h-10 w-10 bg-[#1a1a1f] object-cover ring-1 ring-transparent hover:ring-[#d8c39a]"
                              referrerPolicy="no-referrer"
                            />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openPreviewModal(r)}
                            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border-0 bg-[#1a1a1f] text-[10px] text-[#d8c39a] hover:ring-1 hover:ring-[#d8c39a]"
                            title={r.isPrivate ? 'Load signed preview' : 'Preview'}
                          >
                            {r.isPrivate ? <Lock size={13} /> : 'FILE'}
                          </button>
                        )}
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => openPreviewModal(r)}
                            className="block cursor-pointer truncate border-0 bg-transparent p-0 text-left text-[#f3ede2] hover:text-[#d8c39a]"
                          >
                            {r.fileName}
                          </button>
                          <span className="block truncate text-[11px] text-[#7f786b]">{r.storagePath}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[11px]">
                      {r.isPrivate ? (
                        <span className="inline-flex items-center gap-1 border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.08em] text-emerald-300">
                          <Lock size={10} />
                          <span>Private</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center border border-[rgba(243,237,226,0.16)] px-2 py-0.5 text-[10px] uppercase tracking-[0.08em] text-[#c7c0b3]">
                          Public
                        </span>
                      )}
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
                          <div className="inline-flex flex-wrap items-center justify-end gap-1">
                            {r.folder === 'trash' ? (
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => handleDelete(r, 'restore')}
                                className="inline-flex cursor-pointer items-center gap-1 border border-emerald-400/60 bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-200 disabled:opacity-40"
                              >
                                <RotateCcw size={10} /> Restore
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isDeleting || refs.length > 0}
                                onClick={() => handleDelete(r, 'trash')}
                                className="cursor-pointer border border-amber-400/60 bg-amber-500/15 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-200 disabled:cursor-not-allowed disabled:opacity-40"
                                title={refs.length > 0 ? 'Unlink before moving to trash' : 'Move to trash quarantine'}
                              >
                                {isDeleting ? '...' : 'Trash'}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isDeleting || refs.length > 0}
                              onClick={() => handleDelete(r, 'permanent')}
                              className="cursor-pointer border border-rose-400 bg-rose-500/20 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-rose-200 hover:bg-rose-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                              title={refs.length > 0 ? 'Unlink before deleting' : 'Delete permanently'}
                            >
                              {isDeleting ? 'Deleting...' : refs.length > 0 ? 'In Use' : 'Delete'}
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
                        <div className="inline-flex items-center gap-1">
                          {r.folder === 'trash' && (
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDelete(r, 'restore')}
                              className="cursor-pointer border border-emerald-500/40 bg-transparent p-1.5 text-emerald-300 hover:bg-emerald-500/15"
                              title="Restore from trash"
                            >
                              <RotateCcw size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPendingDeleteKey(r.key)}
                            className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent p-1.5 text-[#a69e90] hover:border-rose-400 hover:text-rose-300"
                            title={refs.length > 0 ? 'Referenced — unlink before deleting' : 'Trash / Delete'}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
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
                <p className="m-0 flex items-center gap-2 truncate text-[14px] font-medium text-[#f3ede2]">
                  {previewRow.isPrivate && <Lock size={13} className="shrink-0 text-emerald-300" />}
                  <span className="truncate">{previewRow.fileName}</span>
                </p>
                <p className="m-0 mt-0.5 truncate text-[11px] text-[#a69e90]">
                  {previewRow.bucket}/{previewRow.storagePath} · {formatBytes(previewRow.fileSizeBytes)} · {previewRow.mimeType}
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
              {previewLoading ? (
                <p className="text-[13px] text-[#d8c39a]">Generating signed preview...</p>
              ) : previewSignedUrl ? (
                <img
                  src={previewSignedUrl}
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
              {previewSignedUrl && (
                <a
                  href={previewSignedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#d8c39a] hover:underline"
                >
                  <ExternalLink size={13} />
                  <span>{previewRow.isPrivate ? 'Open Signed Preview (1h)' : 'Open Original'}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
