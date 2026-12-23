import {
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useStore } from '../../context/StoreContext';
import {
  deleteRunwayModelAdmin,
  fetchAllProductsAdmin,
  fetchAllRunwayModelsAdmin,
  saveRunwayModelAdmin,
  uploadPublicImage,
} from '../../lib/firestoreService';
import type {
  ProductRecord,
  RunwayModelItem,
  RunwayModelRecord,
} from '../../types/commerce';

const DEFAULT_QUOTA = 1_073_741_824;

function isSafeImageUrl(url: string): boolean {
  const clean = url.trim();
  if (!clean) return false;
  if (clean.startsWith('/')) return true;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function AdminRunwayPage() {
  const { settings } = useStore();
  const [models, setModels] = useState<RunwayModelRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [number, setNumber] = useState('01');
  const [name, setName] = useState('');
  const [alt, setAlt] = useState('');
  const [modelImageUrl, setModelImageUrl] = useState('');
  const [modelImageStoragePath, setModelImageStoragePath] = useState('');
  const [editorialNote, setEditorialNote] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [isPublished, setIsPublished] = useState(false);
  const [items, setItems] = useState<RunwayModelItem[]>([]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [mList, pList] = await Promise.all([
        fetchAllRunwayModelsAdmin(),
        fetchAllProductsAdmin(),
      ]);
      setModels(mList);
      setProducts(pList.filter((p) => !p.isArchived));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load runway models.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setNumber(String(models.length + 1).padStart(2, '0'));
    setName('');
    setAlt('');
    setModelImageUrl('');
    setModelImageStoragePath('');
    setEditorialNote('');
    setSortOrder(models.length + 1);
    setIsPublished(false);
    setItems([]);
  };

  const startEdit = (m: RunwayModelRecord) => {
    setEditingId(m.id);
    setNumber(m.number || '01');
    setName(m.name || '');
    setAlt(m.alt || '');
    setModelImageUrl(m.modelImageUrl || '');
    setModelImageStoragePath(m.modelImageStoragePath || '');
    setEditorialNote(m.editorialNote || '');
    setSortOrder(m.sortOrder || 0);
    setIsPublished(Boolean(m.isPublished));
    setItems((m.items || []).map((it) => ({ ...it })));
    setError(null);
    setNotice(null);
  };

  const handleModelUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const res = await uploadPublicImage({
        file,
        folder: 'other',
        ownerId: editingId || `runway-${Date.now()}`,
        quotaBytes: settings.storageQuotaBytes || DEFAULT_QUOTA,
        usedBytes: 0,
        visibility: 'published',
      });
      setModelImageUrl(res.url);
      setModelImageStoragePath(res.storagePath);
      setNotice('Runway model image uploaded to storage.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        pinNumber: prev.length + 1,
        productId: '',
        productSlug: '',
        name: '',
        category: 'Menswear',
        image: '',
        description: '',
        isNew: false,
        outOfStock: false,
      },
    ]);
  };

  const linkProduct = (idx: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        if (!prod) return { ...it, productId: '', productSlug: '' };
        const out = prod.stockStatus === 'out_of_stock' || (prod.stockQuantity ?? 0) <= 0;
        return {
          ...it,
          productId: prod.id,
          productSlug: prod.slug,
          name: it.name || prod.name,
          category: it.category || prod.categoryName || 'Menswear',
          image: it.image || prod.primaryImageUrl || '',
          description: it.description || prod.shortDescription || '',
          outOfStock: out,
        };
      })
    );
  };

  const updateItem = (idx: number, patch: Partial<RunwayModelItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const removeItem = (idx: number) => {
    setItems((prev) =>
      prev.filter((_, i) => i !== idx).map((it, i) => ({ ...it, pinNumber: i + 1 }))
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!name.trim()) {
      setError('Please enter a look name.');
      return;
    }
    if (!isSafeImageUrl(modelImageUrl)) {
      setError('Please upload a model image or provide a valid HTTPS image URL.');
      return;
    }

    setSaving(true);
    try {
      await saveRunwayModelAdmin(
        {
          number: number.trim() || '01',
          name: name.trim(),
          alt: alt.trim() || name.trim(),
          modelImageUrl: modelImageUrl.trim(),
          ...(modelImageStoragePath ? { modelImageStoragePath } : {}),
          editorialNote: editorialNote.trim(),
          sortOrder: Number(sortOrder) || 0,
          items: items.map((it, idx) => ({
            ...it,
            pinNumber: idx + 1,
          })),
          isPublished,
          isArchived: false,
        },
        editingId || undefined
      );
      setNotice(editingId ? 'Runway look updated.' : 'Runway look created.');
      await load();
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save runway look.');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (m: RunwayModelRecord) => {
    setError(null);
    setNotice(null);
    try {
      await saveRunwayModelAdmin(
        {
          number: m.number,
          name: m.name,
          alt: m.alt,
          modelImageUrl: m.modelImageUrl,
          modelImageStoragePath: m.modelImageStoragePath,
          editorialNote: m.editorialNote,
          sortOrder: m.sortOrder,
          items: m.items || [],
          isPublished: !m.isPublished,
          isArchived: Boolean(m.isArchived),
        },
        m.id
      );
      setNotice(`"${m.name}" ${!m.isPublished ? 'published to live Runway' : 'moved to Draft'}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update publish state.');
    }
  };

  const handleDelete = async (m: RunwayModelRecord) => {
    setError(null);
    setNotice(null);
    try {
      await deleteRunwayModelAdmin(m.id, m.name);
      setNotice(`Deleted "${m.name}".`);
      if (editingId === m.id) resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete runway look.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-5">
        <div>
          <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.22em] text-[#d8c39a]">
            Runway CMS
          </p>
          <h1 className="mt-1 font-display text-[clamp(1.85rem,3vw,2.6rem)] font-normal text-[#f3ede2]">
            Runway Models &amp; Outfit Links
          </h1>
          <p className="mt-1 text-[13px] text-[#a69e90]">
            Publish custom runway looks and link multiple Shop products. Live stock status syncs
            automatically; when no looks are published here, the storefront shows the default looks.
          </p>
        </div>
        <button
          type="button"
          onClick={resetForm}
          className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-5 text-[11px] font-semibold uppercase tracking-[0.14em]"
        >
          <Plus size={14} /> New Look
        </button>
      </div>

      {error && (
        <div className="border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-[13px] text-emerald-200">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[1.05fr_0.95fr]">
        {/* Editor Form */}
        <form
          onSubmit={handleSave}
          className="space-y-5 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">
              {editingId ? 'Edit Runway Look' : 'Add Runway Look'}
            </h2>
            <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#d4cec3]">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="accent-[#d8c39a]"
              />
              Published Live
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[90px_1fr_90px]">
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Number
              <input
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                maxLength={12}
                placeholder="01"
                className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Look Name *
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                required
                placeholder="Midnight Velvet Evening"
                className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Order
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
          </div>

          <div className="space-y-3 border border-[rgba(243,237,226,0.1)] bg-[#0b0b0d] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] uppercase tracking-[0.14em] text-[#d8c39a]">
                Model Image *
              </span>
              <label className="btn-outline-luxury inline-flex h-9 cursor-pointer items-center gap-2 px-4 text-[10.5px] font-semibold uppercase tracking-[0.12em]">
                {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="sr-only"
                  disabled={uploading}
                  onChange={(e) => handleModelUpload(e.target.files?.[0])}
                />
              </label>
            </div>
            <input
              value={modelImageUrl}
              onChange={(e) => setModelImageUrl(e.target.value)}
              placeholder="https://... (uploaded automatically or paste HTTPS URL)"
              className="h-10 w-full border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-3 text-[12.5px] text-[#f3ede2]"
            />
            {isSafeImageUrl(modelImageUrl) && (
              <img
                src={modelImageUrl}
                alt={alt || name || 'Preview'}
                className="h-44 w-28 border border-[rgba(243,237,226,0.16)] object-cover"
              />
            )}
          </div>

          <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            Image Alt Text
            <input
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
              maxLength={240}
              placeholder="Model wearing tailored dark charcoal shirt and slim trousers"
              className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
            />
          </label>

          <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            Editorial Styling Note
            <textarea
              value={editorialNote}
              onChange={(e) => setEditorialNote(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="Tailored evening silhouette crafted for clean shoulder drape."
              className="mt-1.5 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] p-3 text-[13px] text-[#f3ede2]"
            />
          </label>

          {/* Linked Shop Items */}
          <div className="space-y-3 border-t border-[rgba(243,237,226,0.1)] pt-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
                Linked Shop Items ({items.length})
              </span>
              <button
                type="button"
                onClick={addItem}
                className="btn-outline-luxury inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-[10.5px] uppercase tracking-[0.12em]"
              >
                <Plus size={12} /> Add Piece
              </button>
            </div>

            {items.length === 0 ? (
              <p className="m-0 text-[12px] text-[#7f786b]">
                Add one or more pieces to display in the Look Details panel.
              </p>
            ) : (
              <div className="space-y-3">
                {items.map((item, idx) => (
                  <div
                    key={`item-${idx}`}
                    className="space-y-2.5 border border-[rgba(243,237,226,0.12)] bg-[#0b0b0d] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                        Piece #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent text-[11px] text-rose-300 hover:underline"
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    </div>
                    <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#a69e90]">
                      Link Existing Shop Product
                      <select
                        value={item.productId || ''}
                        onChange={(e) => linkProduct(idx, e.target.value)}
                        className="mt-1 h-9 w-full border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                      >
                        <option value="">— Custom / Unlinked Piece —</option>
                        {products.map((p) => {
                          const oos = p.stockStatus === 'out_of_stock' || (p.stockQuantity ?? 0) <= 0;
                          return (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.isPublished ? 'Published' : 'Draft'}
                              {oos ? ' · Out of Stock' : ` · ${p.stockQuantity} left`})
                            </option>
                          );
                        })}
                      </select>
                    </label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        value={item.name}
                        onChange={(e) => updateItem(idx, { name: e.target.value })}
                        placeholder="Piece name"
                        className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                      />
                      <input
                        value={item.category}
                        onChange={(e) => updateItem(idx, { category: e.target.value })}
                        placeholder="Category (e.g. Shirts)"
                        className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                      />
                    </div>
                    <input
                      value={item.image}
                      onChange={(e) => updateItem(idx, { image: e.target.value })}
                      placeholder="Thumbnail image URL"
                      className="h-9 w-full border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12px] text-[#f3ede2]"
                    />
                    <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-[#d4cec3]">
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(item.isNew)}
                          onChange={(e) => updateItem(idx, { isNew: e.target.checked })}
                          className="accent-[#d8c39a]"
                        />
                        Featured badge
                      </label>
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(item.outOfStock)}
                          onChange={(e) => updateItem(idx, { outOfStock: e.target.checked })}
                          className="accent-rose-400"
                        />
                        Mark Out of Stock
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving || uploading}
            className="btn-champagne inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.16em]"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            <span>{editingId ? 'Save Runway Look' : 'Create Runway Look'}</span>
          </button>
        </form>

        {/* Existing Runway Models List */}
        <div className="space-y-4">
          <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">
            Saved Runway Looks ({models.length})
          </h2>

          {loading ? (
            <div className="flex items-center gap-2 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 text-[13px] text-[#a69e90]">
              <Loader2 size={15} className="animate-spin" /> Loading runway looks...
            </div>
          ) : models.length === 0 ? (
            <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 text-[13px] text-[#a69e90]">
              <Sparkles size={18} className="mb-2 text-[#d8c39a]" />
              No custom Runway looks saved yet. The live storefront continues displaying the
              default curated Runway looks until you publish looks here.
            </div>
          ) : (
            <div className="space-y-3">
              {models.map((m) => (
                <div
                  key={m.id}
                  className="flex items-start gap-4 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-4"
                >
                  <img
                    src={m.modelImageUrl}
                    alt={m.alt || m.name}
                    className="h-28 w-20 shrink-0 border border-[rgba(243,237,226,0.14)] object-cover"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="m-0 font-medium text-[#f3ede2]">
                        {m.number} · {m.name}
                      </p>
                      <span
                        className={`text-[10.5px] font-semibold uppercase tracking-[0.14em] ${
                          m.isPublished ? 'text-emerald-300' : 'text-amber-200'
                        }`}
                      >
                        {m.isPublished ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <p className="m-0 text-[12px] text-[#a69e90]">
                      {(m.items || []).length} linked piece{(m.items || []).length === 1 ? '' : 's'} · Sort {m.sortOrder}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1.5">
                      <button
                        type="button"
                        onClick={() => startEdit(m)}
                        className="btn-outline-luxury h-8 cursor-pointer px-3 text-[10.5px] uppercase tracking-[0.12em]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePublish(m)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 border border-[rgba(243,237,226,0.2)] bg-transparent px-3 text-[10.5px] uppercase tracking-[0.12em] text-[#d4cec3] hover:border-[#d8c39a]"
                      >
                        {m.isPublished ? <EyeOff size={12} /> : <Eye size={12} />}
                        {m.isPublished ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(m)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 border border-rose-500/40 bg-transparent px-3 text-[10.5px] uppercase tracking-[0.12em] text-rose-300 hover:bg-rose-500/10"
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
