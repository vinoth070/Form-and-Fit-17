import { AlertTriangle, Download, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { FIREBASE_STORAGE_BUCKET } from '../../lib/firebase';
import { deleteMediaAssetSafely, fetchMediaAssetsAdmin } from '../../lib/firestoreService';
import { downloadCsv, formatBytes, formatDateTime } from '../../lib/format';
import type { MediaAssetRecord } from '../../types/commerce';

export function AdminStoragePage() {
  const { settings } = useStore();
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setAssets(await fetchMediaAssetsAdmin());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const usedBytes = assets.reduce((s, a) => s + (a.fileSizeBytes || 0), 0);
  const quotaBytes = settings.storageQuotaBytes || 5 * 1024 * 1024 * 1024;
  const pct = Math.min(100, (usedBytes / quotaBytes) * 100);

  const handleDelete = async (asset: MediaAssetRecord) => {
    setError(null);
    setNotice(null);
    try {
      await deleteMediaAssetSafely(asset);
      setPendingDeleteId(null);
      setNotice(`Deleted "${asset.fileName}" and updated storage usage.`);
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
          <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">Media Monitoring</p>
          <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Storage &amp; Assets</h1>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              'storage-inventory.csv',
              ['FileName', 'Type', 'OwnerType', 'SizeBytes', 'PublicURL', 'UploadedBy'],
              assets.map((a) => [a.fileName, a.mimeType, a.ownerType, a.fileSizeBytes, a.publicUrl, a.uploadedBy])
            )
          }
          className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] uppercase tracking-[0.12em]"
        >
          <Download size={13} />
          <span>Export Inventory CSV</span>
        </button>
      </div>

      <div className="border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="m-0 text-[11px] uppercase tracking-[0.16em] text-[#d8c39a]">
              Firebase Storage · Bucket: {FIREBASE_STORAGE_BUCKET || 'configured'}
            </p>
            <p className="m-0 mt-1 text-[22px] font-semibold text-[#f3ede2] tabular-nums">
              {formatBytes(usedBytes)} / {formatBytes(quotaBytes)} ({pct.toFixed(1)}%)
            </p>
          </div>
          <p className="m-0 text-[12px] text-[#a69e90]">{assets.length} registered uploaded file(s)</p>
        </div>
        <div className="mt-4 h-2.5 w-full bg-[#1a1a20]">
          <div
            className={`h-full ${pct >= 90 ? 'bg-rose-400' : pct >= 80 ? 'bg-amber-400' : 'bg-[#d8c39a]'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        {pct >= 80 && (
          <p className="m-0 mt-3 flex items-center gap-2 text-[12.5px] text-amber-200">
            <AlertTriangle size={14} />
            {pct >= 100 ? 'Storage quota reached — new uploads are blocked.' : 'Storage usage is above 80%. Clean up unused assets safely.'}
          </p>
        )}
      </div>

      {error && <p className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-200">{error}</p>}
      {notice && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">{notice}</p>}

      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Loading storage registry...</p>
      ) : assets.length === 0 ? (
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-10 text-center text-[14px] text-[#a69e90]">
          No uploaded media files registered yet. Original 18 lookbook photos are served directly from the static app bundle.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
          <table className="w-full min-w-[700px] border-collapse text-left text-[13px]">
            <thead className="bg-[#141418] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              <tr>
                <th className="px-4 py-3">File</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Uploaded</th>
                <th className="px-4 py-3 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(243,237,226,0.08)]">
              {assets.map((a) => (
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
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
