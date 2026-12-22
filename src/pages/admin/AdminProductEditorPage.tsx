import { ArrowLeft, Plus, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import {
  fetchAllCategoriesAdmin,
  fetchMediaAssetsAdmin,
  fetchProductById,
  saveProduct,
  uploadPublicImage,
} from '../../lib/firestoreService';
import { slugify } from '../../lib/format';
import type { CategoryRecord, ProductImage, ProductType, ProductVariant } from '../../types/commerce';

const DEFAULT_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];

export function AdminProductEditorPage() {
  const { id } = useParams<{ id?: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { settings, refreshCatalog } = useStore();

  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [previousSlug, setPreviousSlug] = useState<string>('');
  const [usedBytes, setUsedBytes] = useState(0);

  const [form, setForm] = useState({
    name: '',
    slug: '',
    shortDescription: '',
    fullDescription: '',
    categoryId: '',
    productType: 'shirt' as ProductType,
    fabric: '',
    fit: '',
    color: '',
    colorsText: '',
    tagsText: '',
    careInstructions: '',
    priceInr: '',
    compareAtPriceInr: '',
    sku: '',
    stockQuantity: '0',
    isPublished: false,
    isFeatured: false,
    isNewArrival: false,
    isTrending: false,
    isArchived: false,
  });

  const [variants, setVariants] = useState<ProductVariant[]>(
    DEFAULT_SIZES.map((s) => ({ size: s, stock: 0, available: false }))
  );
  const [images, setImages] = useState<ProductImage[]>([]);
  const [urlInput, setUrlInput] = useState('');
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchAllCategoriesAdmin(), fetchMediaAssetsAdmin(), id ? fetchProductById(id) : Promise.resolve(null)])
      .then(([cats, assets, prod]) => {
        setCategories(cats);
        setUsedBytes(assets.reduce((s, a) => s + (a.fileSizeBytes || 0), 0));
        if (prod) {
          setPreviousSlug(prod.slug);
          setForm({
            name: prod.name,
            slug: prod.slug,
            shortDescription: prod.shortDescription || '',
            fullDescription: prod.fullDescription || '',
            categoryId: prod.categoryId,
            productType: prod.productType,
            fabric: prod.fabric || '',
            fit: prod.fit || '',
            color: prod.color || '',
            colorsText: (prod.colors || []).join(', '),
            tagsText: (prod.styleTags || []).join(', '),
            careInstructions: prod.careInstructions || '',
            priceInr: String(prod.priceInr || ''),
            compareAtPriceInr: prod.compareAtPriceInr ? String(prod.compareAtPriceInr) : '',
            sku: prod.sku || '',
            stockQuantity: String(prod.stockQuantity || 0),
            isPublished: prod.isPublished,
            isFeatured: prod.isFeatured,
            isNewArrival: prod.isNewArrival,
            isTrending: prod.isTrending,
            isArchived: prod.isArchived,
          });
          if (prod.variants && prod.variants.length > 0) setVariants(prod.variants);
          if (prod.images && prod.images.length > 0) setImages(prod.images);
          else if (prod.primaryImageUrl) {
            setImages([{ url: prod.primaryImageUrl, storagePath: prod.primaryImageUrl, alt: prod.name, isPrimary: true, sortOrder: 0 }]);
          }
        } else if (cats[0]) {
          setForm((prev) => ({ ...prev, categoryId: cats[0].id }));
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadPct(0);
    try {
      const uploaded = await uploadPublicImage({
        file,
        folder: 'product-media',
        ownerId: id || 'new',
        onProgress: setUploadPct,
        quotaBytes: settings.storageQuotaBytes,
        usedBytes,
      });
      setUsedBytes((b) => b + uploaded.sizeBytes);
      setImages((prev) => [
        ...prev,
        {
          url: uploaded.url,
          storagePath: uploaded.storagePath,
          alt: form.name || file.name,
          isPrimary: prev.length === 0,
          sortOrder: prev.length,
          sizeBytes: uploaded.sizeBytes,
          mimeType: uploaded.mimeType,
        },
      ]);
      setNotice('Image uploaded and verified in public storage.');
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (Tip: if Firebase Storage is not enabled on your plan yet, you can paste a verified public HTTPS image URL below.)`
          : 'Upload failed.'
      );
    } finally {
      setUploadPct(null);
      e.target.value = '';
    }
  };

  const handleAddImageUrl = () => {
    const clean = urlInput.trim();
    if (!clean) return;
    if (!clean.startsWith('https://') && !clean.startsWith('/assets/')) {
      setError('Image URL must start with https:// or /assets/ for public visibility.');
      return;
    }
    setImages((prev) => [
      ...prev,
      { url: clean, storagePath: clean, alt: form.name || 'Product image', isPrimary: prev.length === 0, sortOrder: prev.length },
    ]);
    setUrlInput('');
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const cat = categories.find((c) => c.id === form.categoryId);
    if (!cat) return setError('Please select a category (create one first if needed).');
    if (form.isPublished && (Number(form.priceInr) || 0) <= 0) {
      return setError('Please enter a valid price in INR before publishing this product.');
    }
    setSaving(true);
    try {
      const savedId = await saveProduct(
        {
          name: form.name,
          slug: form.slug || slugify(form.name),
          shortDescription: form.shortDescription,
          fullDescription: form.fullDescription,
          categoryId: cat.id,
          categorySlug: cat.slug,
          categoryName: cat.name,
          productType: form.productType,
          styleTags: form.tagsText.split(',').map((t) => t.trim()).filter(Boolean),
          fabric: form.fabric,
          fit: form.fit,
          color: form.color,
          colors: form.colorsText.split(',').map((c) => c.trim()).filter(Boolean),
          careInstructions: form.careInstructions,
          priceInr: Number(form.priceInr) || 0,
          compareAtPriceInr: form.compareAtPriceInr ? Number(form.compareAtPriceInr) : null,
          sku: form.sku,
          variants,
          stockQuantity: Number(form.stockQuantity) || 0,
          images,
          primaryImageUrl: images.find((i) => i.isPrimary)?.url || images[0]?.url || '',
          isPublished: form.isPublished,
          isFeatured: form.isFeatured,
          isNewArrival: form.isNewArrival,
          isTrending: form.isTrending,
          isArchived: form.isArchived,
        },
        { existingId: id, previousSlug }
      );
      await refreshCatalog();
      setNotice('Product saved to database.');
      if (!isEditing) navigate(`/admin/products/${savedId}/edit`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-[14px] text-[#a69e90]">Loading editor...</p>;

  const inputCls =
    'mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-5">
        <div>
          <Link to="/admin/products" className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#d8c39a] hover:underline">
            <ArrowLeft size={13} />
            <span>Back to Products</span>
          </Link>
          <h1 className="mt-2 font-display text-[32px] font-normal text-[#f3ede2]">
            {isEditing ? 'Edit Product' : 'New Product'}
          </h1>
        </div>
        {isEditing && form.slug && (
          <Link
            to={`/products/${form.slug}`}
            target="_blank"
            className="btn-outline-luxury inline-flex h-10 items-center px-4 text-[11px] uppercase tracking-[0.12em]"
          >
            Preview Link
          </Link>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-8">
        <div className="grid grid-cols-1 gap-6 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 md:grid-cols-2">
          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Product Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  name: e.target.value,
                  slug: isEditing ? prev.slug : slugify(e.target.value),
                }))
              }
              className={inputCls}
            />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">URL Slug *</label>
            <input
              required
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })}
              className={inputCls}
            />
            <p className="m-0 mt-1 text-[11px] text-[#7f786b]">/products/{form.slug || 'product-slug'}</p>
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Category *</label>
            <select
              required
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              className={inputCls}
            >
              <option value="">Select category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Product Type</label>
            <select
              value={form.productType}
              onChange={(e) => setForm({ ...form, productType: e.target.value as ProductType })}
              className={inputCls}
            >
              {['shirt', 'trouser', 'jeans', 'combo', 'ethnic', 'accessory', 'footwear', 'outerwear'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Price (INR) *</label>
            <input
              required
              type="number"
              min={0}
              value={form.priceInr}
              onChange={(e) => setForm({ ...form, priceInr: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Compare-at Price (Optional)</label>
            <input
              type="number"
              min={0}
              value={form.compareAtPriceInr}
              onChange={(e) => setForm({ ...form, compareAtPriceInr: e.target.value })}
              className={inputCls}
            />
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">SKU (Optional)</label>
            <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Fabric</label>
            <input value={form.fabric} onChange={(e) => setForm({ ...form, fabric: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Fit</label>
            <input value={form.fit} onChange={(e) => setForm({ ...form, fit: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Primary Colour</label>
            <input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className={inputCls} />
          </div>

          <div className="md:col-span-2">
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Short Description</label>
            <input value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} className={inputCls} />
          </div>
          <div className="md:col-span-2">
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Full Description</label>
            <textarea rows={3} value={form.fullDescription} onChange={(e) => setForm({ ...form, fullDescription: e.target.value })} className="mt-1.5 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] p-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]" />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Style Tags (comma separated)</label>
            <input value={form.tagsText} onChange={(e) => setForm({ ...form, tagsText: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Care Instructions</label>
            <input value={form.careInstructions} onChange={(e) => setForm({ ...form, careInstructions: e.target.value })} className={inputCls} />
          </div>
        </div>

        {/* Size Variants */}
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
          <div className="flex items-center justify-between">
            <h2 className="m-0 font-display text-[22px] font-normal text-[#f3ede2]">Sizes &amp; Stock</h2>
            <button
              type="button"
              onClick={() => setVariants((prev) => [...prev, { size: '', stock: 0, available: true }])}
              className="btn-outline-luxury inline-flex h-8 cursor-pointer items-center gap-1 px-3 text-[10.5px] uppercase tracking-[0.12em]"
            >
              <Plus size={12} />
              <span>Add Size</span>
            </button>
          </div>
          <div className="mt-4 space-y-2.5">
            {variants.map((v, i) => (
              <div key={i} className="flex flex-wrap items-center gap-3">
                <input
                  placeholder="Size (M, 32)"
                  value={v.size}
                  onChange={(e) => setVariants((prev) => prev.map((x, idx) => (idx === i ? { ...x, size: e.target.value } : x)))}
                  className="h-9 w-28 border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Stock"
                  value={v.stock}
                  onChange={(e) => {
                    const n = Math.max(0, Number(e.target.value) || 0);
                    setVariants((prev) => prev.map((x, idx) => (idx === i ? { ...x, stock: n, available: n > 0 } : x)));
                  }}
                  className="h-9 w-24 border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                />
                <label className="inline-flex items-center gap-2 text-[12px] text-[#c7c0b3]">
                  <input
                    type="checkbox"
                    checked={v.available}
                    onChange={(e) => setVariants((prev) => prev.map((x, idx) => (idx === i ? { ...x, available: e.target.checked } : x)))}
                    className="accent-[#d8c39a]"
                  />
                  <span>Available</span>
                </label>
                <button
                  type="button"
                  onClick={() => setVariants((prev) => prev.filter((_, idx) => idx !== i))}
                  className="cursor-pointer border-0 bg-transparent p-1 text-[#7f786b] hover:text-rose-300"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Media Upload & Public Image URLs */}
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
          <h2 className="m-0 font-display text-[22px] font-normal text-[#f3ede2]">Product Images (Public Delivery)</h2>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] uppercase tracking-[0.12em]">
              <Upload size={14} />
              <span>{uploadPct !== null ? `Uploading ${uploadPct}%` : 'Upload Image File'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileUpload} className="sr-only" />
            </label>
            <div className="flex flex-1 min-w-[260px] gap-2">
              <input
                placeholder="Or paste verified public https:// image URL"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                className="h-10 flex-1 border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
              />
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="btn-outline-luxury h-10 cursor-pointer px-4 text-[11px] uppercase tracking-[0.12em]"
              >
                Add URL
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-5">
            {images.map((img, i) => (
              <div key={img.url + i} className={`border p-2 ${img.isPrimary ? 'border-[#d8c39a]' : 'border-[rgba(243,237,226,0.14)]'}`}>
                <img src={img.url} alt={img.alt} referrerPolicy="no-referrer" className="aspect-[4/5] w-full object-cover" />
                <div className="mt-2 flex items-center justify-between gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.map((x, idx) => ({ ...x, isPrimary: idx === i })))}
                    className={`cursor-pointer border-0 bg-transparent p-0 uppercase ${img.isPrimary ? 'text-[#d8c39a]' : 'text-[#a69e90]'}`}
                  >
                    {img.isPrimary ? 'Primary' : 'Set Primary'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                    className="cursor-pointer border-0 bg-transparent p-0 text-rose-300"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Visibility Flags */}
        <div className="flex flex-wrap gap-6 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 text-[13px] text-[#f3ede2]">
          {[
            { key: 'isPublished', label: 'Published (visible to all visitors)' },
            { key: 'isFeatured', label: 'Featured' },
            { key: 'isNewArrival', label: 'New Arrival' },
            { key: 'isTrending', label: 'Trending' },
            { key: 'isArchived', label: 'Archived' },
          ].map(({ key, label }) => (
            <label key={key} className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(form[key as keyof typeof form])}
                onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                className="h-4 w-4 accent-[#d8c39a]"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        {error && <p role="alert" className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">{error}</p>}
        {notice && <p role="status" className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-[13px] text-emerald-200">{notice}</p>}

        <button
          type="submit"
          disabled={saving}
          className="btn-champagne inline-flex h-12 cursor-pointer items-center px-8 text-[12px] font-semibold uppercase tracking-[0.14em] disabled:opacity-50"
        >
          {saving ? 'Saving Product...' : isEditing ? 'Save Changes' : 'Create Product'}
        </button>
      </form>
    </div>
  );
}
