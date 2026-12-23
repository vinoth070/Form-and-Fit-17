import { Megaphone, Plus, Tag, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import {
  deleteAnnouncementAdmin,
  deleteCouponAdmin,
  fetchAllAnnouncementsAdmin,
  fetchAllCouponsAdmin,
  fetchMediaAssetsAdmin,
  saveAnnouncementAdmin,
  saveCouponAdmin,
  uploadPublicImage,
} from '../../lib/firestoreService';
import { formatInr } from '../../lib/format';
import type { AnnouncementRecord, CouponRecord } from '../../types/commerce';

export function AdminCouponsPage() {
  const { isAdminOrOwner } = useStore();
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({
    code: '',
    description: '',
    discountType: 'percentage' as 'percentage' | 'fixed',
    discountValue: '10',
    minOrderInr: '0',
    maxDiscountInr: '',
    usageLimit: '',
    expiresAt: '',
    isActive: true,
  });

  const load = async () => {
    setLoading(true);
    try {
      setCoupons(await fetchAllCouponsAdmin());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdminOrOwner) load();
    else setLoading(false);
  }, [isAdminOrOwner]);

  if (!isAdminOrOwner) {
    return <p className="text-[14px] text-rose-200">Admin or Owner role required to manage coupons.</p>;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const saved = await saveCouponAdmin({
        code: form.code,
        description: form.description,
        discountType: form.discountType,
        discountValue: Number(form.discountValue),
        minOrderInr: Number(form.minOrderInr) || 0,
        maxDiscountInr: form.maxDiscountInr ? Number(form.maxDiscountInr) : null,
        usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
        isActive: form.isActive,
      });
      setForm({ code: '', description: '', discountType: 'percentage', discountValue: '10', minOrderInr: '0', maxDiscountInr: '', usageLimit: '', expiresAt: '', isActive: true });
      setNotice(`Saved coupon "${saved}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save coupon.');
    }
  };

  const inputCls =
    'mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]';

  return (
    <div className="space-y-6">
      <div className="border-b border-[rgba(243,237,226,0.12)] pb-5">
        <p className="m-0 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">
          <Tag size={14} />
          <span>Promotions</span>
        </p>
        <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Coupons &amp; Discounts</h1>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-4 border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-6 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Coupon Code *</label>
          <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="FESTIVE10" className={inputCls} />
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Type</label>
          <select value={form.discountType} onChange={(e) => setForm({ ...form, discountType: e.target.value as 'percentage' | 'fixed' })} className={inputCls}>
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed Amount (INR)</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Value *</label>
          <input required type="number" min={1} value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Min Order (INR)</label>
          <input type="number" min={0} value={form.minOrderInr} onChange={(e) => setForm({ ...form, minOrderInr: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Max Discount Cap</label>
          <input type="number" min={0} value={form.maxDiscountInr} onChange={(e) => setForm({ ...form, maxDiscountInr: e.target.value })} placeholder="Optional" className={inputCls} />
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Usage Limit</label>
          <input type="number" min={1} value={form.usageLimit} onChange={(e) => setForm({ ...form, usageLimit: e.target.value })} placeholder="Unlimited" className={inputCls} />
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Expiry Date</label>
          <input type="date" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} className={inputCls} />
        </div>
        <div className="flex items-end gap-3 pb-0.5">
          <label className="inline-flex items-center gap-2 text-[13px] text-[#f3ede2]">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="accent-[#d8c39a]" />
            <span>Active</span>
          </label>
          <button type="submit" className="btn-champagne inline-flex h-10 cursor-pointer items-center gap-1.5 px-5 text-[11px] font-semibold uppercase tracking-[0.12em]">
            <Plus size={13} />
            <span>Save</span>
          </button>
        </div>
      </form>

      {error && <p className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-200">{error}</p>}
      {notice && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">{notice}</p>}

      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Loading coupons...</p>
      ) : coupons.length === 0 ? (
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-10 text-center text-[14px] text-[#a69e90]">
          No coupons created yet.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
          <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
            <thead className="bg-[#141418] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Discount</th>
                <th className="px-4 py-3">Min Order</th>
                <th className="px-4 py-3">Expiry</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(243,237,226,0.08)]">
              {coupons.map((c) => (
                <tr key={c.id} className="bg-[#0f0f11]">
                  <td className="px-4 py-3 font-mono font-semibold text-[#f3ede2]">{c.code}</td>
                  <td className="px-4 py-3 text-[#d8c39a]">
                    {c.discountType === 'percentage' ? `${c.discountValue}%` : formatInr(c.discountValue)}
                    {c.maxDiscountInr ? ` (max ${formatInr(c.maxDiscountInr)})` : ''}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-[#c7c0b3]">{formatInr(c.minOrderInr)}</td>
                  <td className="px-4 py-3 text-[#a69e90]">{c.expiresAt ? new Date(c.expiresAt).toLocaleDateString('en-IN') : 'No expiry'}</td>
                  <td className="px-4 py-3 text-[11px] uppercase">{c.isActive ? 'Active' : 'Disabled'}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await saveCouponAdmin({ ...c, isActive: !c.isActive }, c.usedCount);
                          await load();
                        }}
                        className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent px-3 py-1 text-[11px] text-[#d8c39a]"
                      >
                        {c.isActive ? 'Disable' : 'Enable'}
                      </button>
                      {pendingDelete === c.id ? (
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteCouponAdmin(c.code);
                              setPendingDelete(null);
                              await load();
                            }}
                            className="cursor-pointer border border-rose-400 bg-rose-500/20 px-2 py-1 text-[10px] font-semibold uppercase text-rose-200"
                          >
                            Confirm
                          </button>
                          <button type="button" onClick={() => setPendingDelete(null)} className="cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent px-2 py-1 text-[10px] uppercase text-[#a69e90]">
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setPendingDelete(c.id)} className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent p-1.5 text-[#a69e90] hover:text-rose-300">
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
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

export function AdminAnnouncementsPage() {
  const { canManageCatalogue, settings } = useStore();
  const [items, setItems] = useState<AnnouncementRecord[]>([]);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    imageUrl: '',
    linkUrl: '',
    location: 'top_banner' as 'top_banner' | 'storefront',
    priority: '1',
    startDate: '',
    endDate: '',
    isActive: true,
  });
  const [uploadingPct, setUploadingPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    try {
      setItems(await fetchAllAnnouncementsAdmin());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load announcements.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (!canManageCatalogue) {
    return <p className="text-[14px] text-rose-200">Catalogue or Admin permission required to manage announcements.</p>;
  }

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);
    setUploadingPct(0);
    try {
      const assets = await fetchMediaAssetsAdmin();
      const usedBytes = assets.reduce((s, a) => s + (a.fileSizeBytes || 0), 0);
      const uploaded = await uploadPublicImage({
        file,
        folder: 'banners',
        ownerId: form.title || 'banner',
        onProgress: setUploadingPct,
        quotaBytes: settings.storageQuotaBytes,
        usedBytes,
      });
      setForm((prev) => ({ ...prev, imageUrl: uploaded.url }));
      setNotice('Banner image uploaded to form-fit-media/banners. Click Publish to save.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Banner image upload failed.');
    } finally {
      setUploadingPct(null);
      e.target.value = '';
    }
  };

  const inputCls =
    'mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]';

  return (
    <div className="space-y-6">
      <div className="border-b border-[rgba(243,237,226,0.12)] pb-5">
        <p className="m-0 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">
          <Megaphone size={14} />
          <span>CMS Banners</span>
        </p>
        <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Announcements</h1>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          setNotice(null);
          try {
            await saveAnnouncementAdmin({
              title: form.title,
              description: form.description,
              imageUrl: form.imageUrl.trim(),
              linkUrl: form.linkUrl,
              location: form.location,
              priority: Number(form.priority) || 1,
              startDate: form.startDate ? new Date(form.startDate).toISOString() : null,
              endDate: form.endDate ? new Date(form.endDate).toISOString() : null,
              isActive: form.isActive,
            });
            setForm({ title: '', description: '', imageUrl: '', linkUrl: '', location: 'top_banner', priority: '1', startDate: '', endDate: '', isActive: true });
            setNotice('Announcement saved.');
            await load();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to save announcement.');
          }
        }}
        className="grid grid-cols-1 gap-4 border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-6 sm:grid-cols-2 lg:grid-cols-3"
      >
        <div>
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Title *</label>
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Location</label>
          <select value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value as 'top_banner' | 'storefront' })} className={inputCls}>
            <option value="top_banner">Top Announcement Bar</option>
            <option value="storefront">Storefront Notice</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Priority (higher = first)</label>
          <input type="number" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className={inputCls} />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Description / Banner Text *</label>
          <input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
        </div>
        <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-3">
          <label className={`btn-outline-luxury inline-flex h-10 items-center gap-2 px-4 text-[11px] uppercase tracking-[0.12em] ${uploadingPct !== null ? 'pointer-events-none opacity-55' : 'cursor-pointer'}`}>
            <Upload size={14} />
            <span>{uploadingPct !== null ? `Uploading ${uploadingPct}%` : 'Upload Banner Image'}</span>
            <input type="file" disabled={uploadingPct !== null} accept="image/jpeg,image/png,image/webp,image/avif" onChange={handleBannerUpload} className="sr-only" />
          </label>
          <input
            placeholder="Or paste public https:// banner image URL (optional)"
            value={form.imageUrl}
            onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
            className="h-10 flex-1 min-w-[220px] border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
          />
          {form.imageUrl && (
            <img src={form.imageUrl} alt="" referrerPolicy="no-referrer" className="h-10 w-16 border border-[rgba(216,195,154,0.3)] object-cover" />
          )}
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Start Date</label>
          <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">End Date (auto-expires)</label>
          <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className={inputCls} />
        </div>
        <div className="flex items-end gap-3 pb-0.5">
          <label className="inline-flex items-center gap-2 text-[13px] text-[#f3ede2]">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="accent-[#d8c39a]" />
            <span>Published</span>
          </label>
          <button type="submit" className="btn-champagne inline-flex h-10 cursor-pointer items-center gap-1.5 px-5 text-[11px] font-semibold uppercase tracking-[0.12em]">
            <Plus size={13} />
            <span>Publish</span>
          </button>
        </div>
      </form>

      {error && <p className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-200">{error}</p>}
      {notice && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">{notice}</p>}

      <div className="space-y-3">
        {items.length === 0 ? (
          <p className="text-[14px] text-[#a69e90]">No announcements published yet.</p>
        ) : (
          items.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-4 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-4">
              <div className="flex items-center gap-3">
                {a.imageUrl && (
                  <img src={a.imageUrl} alt="" referrerPolicy="no-referrer" className="h-12 w-20 shrink-0 bg-[#1a1a1f] object-cover" />
                )}
                <div>
                  <p className="m-0 font-semibold text-[#f3ede2]">{a.title}</p>
                  <p className="m-0 mt-1 text-[13px] text-[#c7c0b3]">{a.description}</p>
                  <p className="m-0 mt-1 text-[11px] text-[#7f786b]">
                    {a.location} · Priority {a.priority} · {a.isActive ? 'Active' : 'Paused'}
                    {a.endDate ? ` · Ends ${new Date(a.endDate).toLocaleDateString('en-IN')}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await saveAnnouncementAdmin({ ...a, isActive: !a.isActive }, a.id);
                    await load();
                  }}
                  className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent px-3 py-1.5 text-[11px] text-[#d8c39a]"
                >
                  {a.isActive ? 'Pause' : 'Activate'}
                </button>
                {pendingDelete === a.id ? (
                  <div className="inline-flex gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAnnouncementAdmin(a.id, a.title);
                        setPendingDelete(null);
                        await load();
                      }}
                      className="cursor-pointer border border-rose-400 bg-rose-500/20 px-2 py-1 text-[10px] font-semibold uppercase text-rose-200"
                    >
                      Confirm
                    </button>
                    <button type="button" onClick={() => setPendingDelete(null)} className="cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent px-2 py-1 text-[10px] uppercase text-[#a69e90]">
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setPendingDelete(a.id)} className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent p-1.5 text-[#a69e90] hover:text-rose-300">
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
