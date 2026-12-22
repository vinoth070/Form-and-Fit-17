import { Download, HardDrive, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { FIREBASE_STORAGE_BUCKET } from '../../lib/firebase';
import {
  deleteMediaAssetSafely,
  fetchAllProductsAdmin,
  fetchMediaAssetsAdmin,
} from '../../lib/firestoreService';
import { downloadCsv, formatBytes, formatDateTime, safeTimestampMs } from '../../lib/format';
import type { MediaAssetRecord, ProductRecord } from '../../types/commerce';

export function AdminStoragePage() {
  const { settings } = useStore();
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'product' | 'qr' | 'category' | 'banner' | 'unused'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'largest'>('newest');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [a, p] = await Promise.all([fetchMediaAssetsAdmin(), fetchAllProductsAdmin()]);
      setAssets(a);
      setProducts(p);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const linkedUrls = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const p of products) {
      const urls = new Set<string>();
      if (p.primaryImageUrl) urls.add(p.primaryImageUrl);
      for (const img of p.images || []) {
        if (img.url) urls.add(img.url);
      }
      urls.forEach((u) => {
        if (!map.has(u)) map.set(u, []);
        map.get(u)!.push(p.name);
      });
    }
    if (settings.qrImageUrl) {
      if (!map.has(settings.qrImageUrl)) map.set(settings.qrImageUrl, []);
      map.get(settings.qrImageUrl)!.push('Store Payment QR');
    }
    return map;
  }, [products, settings.qrImageUrl]);

  const stats = useMemo(() => {
    const usedBytes = assets.reduce((s, a) => s + (a.fileSizeBytes || 0), 0);
    const productBytes = assets.filter((a) => a.ownerType === 'product').reduce((s, a) => s + (a.fileSizeBytes || 0), 0);
    const bannerQrBytes = assets.filter((a) => a.ownerType === 'qr' || a.ownerType === 'banner').reduce((s, a) => s + (a.fileSizeBytes || 0), 0);
    const otherBytes = Math.max(0, usedBytes - productBytes - bannerQrBytes);
    const unusedCount = assets.filter((a) => !linkedUrls.has(a.publicUrl)).length;
    const latestMs = assets.reduce((m, a) => Math.max(m, safeTimestampMs(a.createdAt)), 0);
    const largest = [...assets].sort((a, b) => (b.fileSizeBytes || 0) - (a.fileSizeBytes || 0))[0];
    return { usedBytes, productBytes, bannerQrBytes, otherBytes, unusedCount, latestMs, largest };
  }, [assets, linkedUrls]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return assets
      .filter((a) => {
        if (typeFilter === 'unused') {
          if (linkedUrls.has(a.publicUrl)) return false;
        } else if (typeFilter !== 'all' && a.ownerType !== typeFilter) {
          return false;
        }
        if (!term) return true;
        return `${a.fileName} ${a.ownerType} ${a.uploadedBy}`.toLowerCase().includes(term);
      })
      .sort((a, b) =>
        sortBy === 'largest'
          ? (b.fileSizeBytes || 0) - (a.fileSizeBytes || 0)
          : safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt)
      );
  }, [assets, q, typeFilter, sortBy, linkedUrls]);

  const handleDelete = async (asset: MediaAssetRecord) => {
    setError(null);
    setNotice(null);
    try {
      await deleteMediaAssetSafely(asset);
      setPendingDeleteId(null);
      setNotice(`Deleted "${asset.fileName}" from storage and updated usage stats.`);
      await load();
    } catch (err) {
      setPendingDeleteId(null);
      setError(err instanceof Error ? err.message : 'Storage deletion failed. Please retry.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-5">
        <div>
          <p className="m-0 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">
            <HardDrive size={14} />
            <span>Real Media Usage</span>
          </p>
          <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">
            Media Library &amp; Storage
          </h1>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              'storage-inventory.csv',
              ['FileName', 'Type', 'OwnerType', 'SizeBytes', 'PublicURL', 'UploadedBy', 'LinkedTo'],
              assets.map((a) => [
                a.fileName,
                a.mimeType,
                a.ownerType,
                a.fileSizeBytes,
                a.publicUrl,
                a.uploadedBy,
                (linkedUrls.get(a.publicUrl) || []).join('; '),
              ])
            )
          }
          className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] uppercase tracking-[0.12em]"
        >
          <Download size={13} />
          <span>Export Inventory CSV</span>
        </button>
      </div>

      {/* Honest Provider-Accurate Storage Summary (NO fabricated 5 GB display) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-[rgba(216,195,154,0.3)] bg-[#0f0f11] p-5 sm:col-span-2">
          <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#d8c39a]">
            Actual Uploaded Media · {FIREBASE_STORAGE_BUCKET || 'Firebase Storage'}
          </p>
          <p className="m-0 mt-2 font-display text-[34px] text-[#f3ede2] tabular-nums">
            {formatBytes(stats.usedBytes)}
          </p>
          <p className="m-0 mt-1 text-[12px] text-[#a69e90]">
            {assets.length} registered uploaded file(s) · Unused: {stats.unusedCount}
          </p>
          <p className="m-0 mt-2 text-[11.5px] text-[#7f786b]">
            Provider total quota: unavailable via client SDK (check your Firebase/Supabase billing console for plan limits). No fabricated quota is displayed.
          </p>
        </div>
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">
          <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#a69e90]">Breakdown</p>
          <dl className="m-0 mt-3 space-y-1.5 text-[12.5px] tabular-nums">
            <div className="flex justify-between"><dt className="text-[#a69e90]">Product Images</dt><dd className="m-0 text-[#f3ede2]">{formatBytes(stats.productBytes)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#a69e90]">Banners / QR</dt><dd className="m-0 text-[#f3ede2]">{formatBytes(stats.bannerQrBytes)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#a69e90]">Other</dt><dd className="m-0 text-[#f3ede2]">{formatBytes(stats.otherBytes)}</dd></div>
          </dl>
        </div>
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">
          <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#a69e90]">Upload Insights</p>
          <p className="m-0 mt-3 text-[12px] text-[#c7c0b3]">
            Largest file: {stats.largest ? `${formatBytes(stats.largest.fileSizeBytes)}` : '—'}
          </p>
          <p className="m-0 mt-1 text-[12px] text-[#a69e90]">
            Last upload: {stats.latestMs ? formatDateTime(new Date(stats.latestMs)) : 'No uploads yet'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7f786b]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search filename or uploader..."
            className="h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] pl-9 pr-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
          className="h-10 border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] px-3 text-[12px] text-[#f3ede2]"
        >
          <option value="all">All Media</option>
          <option value="product">Products</option>
          <option value="qr">UPI QR</option>
          <option value="banner">Banners</option>
          <option value="category">Categories</option>
          <option value="unused">Unused Only ({stats.unusedCount})</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'newest' | 'largest')}
          className="h-10 border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] px-3 text-[12px] text-[#f3ede2]"
        >
          <option value="newest">Newest First</option>
          <option value="largest">Largest First</option>
        </select>
      </div>

      {error && <p className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-200">{error}</p>}
      {notice && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">{notice}</p>}

      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Loading storage registry...</p>
      ) : filtered.length === 0 ? (
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-10 text-center text-[14px] text-[#a69e90]">
          No uploaded media files match this filter. Original 18 lookbook photos are bundled statically until imported and replaced.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
          <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
            <thead className="bg-[#141418] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              <tr>
                <th className="px-4 py-3">File</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3">Linked To</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Uploaded</th>
                <th className="px-4 py-3 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(243,237,226,0.08)]">
              {filtered.map((a) => {
                const refs = linkedUrls.get(a.publicUrl) || [];
                return (
                  <tr key={a.id} className="bg-[#0f0f11]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <img src={a.publicUrl} alt="" className="h-10 w-10 bg-[#1a1a1f] object-cover" referrerPolicy="no-referrer" />
                        <a href={a.publicUrl} target="_blank" rel="noopener noreferrer" className="text-[#f3ede2] hover:text-[#d8c39a]">
                          {a.fileName}
                        </a>
                      </div>
                    </td>
                    <td className="px-4 py-3 uppercase text-[11px] text-[#a69e90]">{a.ownerType}</td>
                    <td className="px-4 py-3 text-[12px]">
                      {refs.length > 0 ? (
                        <span className="text-emerald-300">{refs.join(', ')}</span>
                      ) : (
                        <span className="text-amber-200">Unused</span>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#c7c0b3]">{formatBytes(a.fileSizeBytes)}</td>
                    <td className="px-4 py-3 text-[#a69e90]">{formatDateTime(a.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      {pendingDeleteId === a.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(a)}
                            className="cursor-pointer border border-rose-400 bg-rose-500/20 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-rose-200 hover:bg-rose-500/30"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent px-2 py-1 text-[10px] uppercase tracking-[0.08em] text-[#a69e90] hover:text-[#f3ede2]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(a.id)}
                          className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent p-1.5 text-[#a69e90] hover:border-rose-400 hover:text-rose-300"
                          title="Delete"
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
    </div>
  );
}
