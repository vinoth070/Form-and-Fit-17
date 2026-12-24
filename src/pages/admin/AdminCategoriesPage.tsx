import { Plus, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MediaDropzone } from '../../components/MediaDropzone';
import { useStore } from '../../context/StoreContext';
import {
  deleteCategory,
  fetchAllCategoriesAdmin,
  fetchMediaAssetsAdmin,
  saveCategory,
  uploadPublicImage,
} from '../../lib/firestoreService';
import { slugify } from '../../lib/format';
import type { CategoryRecord } from '../../types/commerce';

export function AdminCategoriesPage() {
  const { canManageCatalogue, refreshCatalog, settings } = useStore();
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    description: '',
    imageUrl: '',
    sortOrder: '0',
    isActive: true,
  });
  const [uploadingPct, setUploadingPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const load = async () => {
    try {
      setCategories(await fetchAllCategoriesAdmin());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load categories.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const uploadCategoryImageFile = async (file: File, onProgress?: (pct: number) => void) => {
    setError(null);
    setNotice(null);
    setUploadingPct(0);
    try {
      const assets = await fetchMediaAssetsAdmin();
      const usedBytes = assets.reduce((s, a) => s + (a.fileSizeBytes || 0), 0);
      const uploaded = await uploadPublicImage({
        file,
        folder: 'categories',
        ownerId: form.slug || form.name || editingId || 'category',
        onProgress: (pct) => {
          setUploadingPct(pct);
          onProgress?.(pct);
        },
        quotaBytes: settings.storageQuotaBytes,
        usedBytes,
      });
      setForm((prev) => ({ ...prev, imageUrl: uploaded.url }));
      setNotice('Category image uploaded to form-fit-media/categories. Click Add/Update to save.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Category image upload failed.';
      setError(msg);
      throw new Error(msg);
    } finally {
      setUploadingPct(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await saveCategory(
        {
          name: form.name,
          slug: form.slug || slugify(form.name),
          description: form.description,
          imageUrl: form.imageUrl.trim(),
          sortOrder: Number(form.sortOrder) || 0,
          isActive: form.isActive,
        },
        editingId || undefined
      );
      setEditingId(null);
      setForm({ name: '', slug: '', description: '', imageUrl: '', sortOrder: '0', isActive: true });
      setNotice('Category saved.');
      await Promise.all([load(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const inputCls =
    'mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]';

  return (
    <div className="space-y-6">
      <div className="border-b border-[rgba(243,237,226,0.12)] pb-5">
        <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">Navigation &amp; Taxonomy</p>
        <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Categories</h1>
      </div>

      {canManageCatalogue && (
        <form onSubmit={handleSave} className="grid grid-cols-1 gap-4 border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-6 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value, slug: editingId ? form.slug : slugify(e.target.value) })}
              className={inputCls}
            />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Slug *</label>
            <input required value={form.slug} onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })} className={inputCls} />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Sort Order</label>
            <input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} className={inputCls} />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Description</label>
            <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
          </div>
          <div className="sm:col-span-2 space-y-2.5">
            <MediaDropzone
              compact
              disabled={uploadingPct !== null}
              label="Drag & drop category image, or browse"
              hint="Target: form-fit-media/categories · Max 10 MB"
              confirmLabel="Confirm & Upload"
              onUploadFile={(file, onProgress) => uploadCategoryImageFile(file, onProgress)}
            />
            <div className="flex flex-wrap items-center gap-3">
              <input
                placeholder="Or paste public https:// category image URL"
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                className="h-10 flex-1 min-w-[220px] border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
              />
              {form.imageUrl && (
                <img src={form.imageUrl} alt="" referrerPolicy="no-referrer" className="h-10 w-10 border border-[rgba(216,195,154,0.3)] object-cover" />
              )}
            </div>
          </div>
          <div className="flex items-end gap-4 pb-1">
            <label className="inline-flex items-center gap-2 text-[13px] text-[#f3ede2]">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="accent-[#d8c39a]" />
              <span>Active</span>
            </label>
            <button type="submit" className="btn-champagne inline-flex h-10 cursor-pointer items-center gap-1.5 px-5 text-[11px] font-semibold uppercase tracking-[0.12em]">
              <Plus size={13} />
              <span>{editingId ? 'Update' : 'Add'}</span>
            </button>
          </div>
        </form>
      )}

      {error && <p className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-200">{error}</p>}
      {notice && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">{notice}</p>}

      <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
        <table className="w-full min-w-[600px] border-collapse text-left text-[13px]">
          <thead className="bg-[#141418] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgba(243,237,226,0.08)]">
            {categories.map((c) => (
              <tr key={c.id} className="bg-[#0f0f11]">
                <td className="px-4 py-3 tabular-nums text-[#a69e90]">{c.sortOrder}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    {c.imageUrl && (
                      <img src={c.imageUrl} alt="" referrerPolicy="no-referrer" className="h-8 w-8 shrink-0 bg-[#1a1a1f] object-cover" />
                    )}
                    <span className="font-medium text-[#f3ede2]">{c.name}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-[#a69e90]">{c.slug}</td>
                <td className="px-4 py-3 text-[11px] uppercase">{c.isActive ? 'Visible' : 'Hidden'}</td>
                <td className="px-4 py-3 text-right">
                  {canManageCatalogue && (
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(c.id);
                          setForm({
                            name: c.name,
                            slug: c.slug,
                            description: c.description || '',
                            imageUrl: c.imageUrl || '',
                            sortOrder: String(c.sortOrder),
                            isActive: c.isActive,
                          });
                        }}
                        className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent px-3 py-1 text-[11px] text-[#d8c39a]"
                      >
                        Edit
                      </button>
                      {pendingDeleteId === c.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              setError(null);
                              try {
                                await deleteCategory(c.id, c.name);
                                setPendingDeleteId(null);
                                await Promise.all([load(), refreshCatalog()]);
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Unable to delete category.');
                              }
                            }}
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
                          onClick={() => setPendingDeleteId(c.id)}
                          className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent p-1.5 text-[#a69e90] hover:text-rose-300"
                          title="Delete"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
