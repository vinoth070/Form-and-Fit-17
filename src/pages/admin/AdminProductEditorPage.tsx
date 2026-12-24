import { ArrowLeft, Eye, EyeOff, Lock, Plus, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MediaDropzone } from '../../components/MediaDropzone';
import { useStore } from '../../context/StoreContext';
import {
  fetchAllCategoriesAdmin,
  fetchMediaAssetsAdmin,
  fetchPrivateDraftSignedUrl,
  fetchProductById,
  promoteProductImageVisibility,
  saveProduct,
  SUPABASE_PRIVATE_DRAFT_BUCKET,
  toggleProductPublish,
  uploadPublicImage,
} from '../../lib/firestoreService';
import { slugify } from '../../lib/format';
import type { CategoryRecord, ProductImage, ProductType, ProductVariant } from '../../types/commerce';

const DEFAULT_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const SUPABASE_PRODUCT_PATH_RE = /^products\/[a-zA-Z0-9._-]+$/;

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
    visiblePages: [] as string[],
  });

  const [variants, setVariants] = useState<ProductVariant[]>(
    DEFAULT_SIZES.map((s) => ({ size: s, stock: 0, available: false }))
  );
  const [images, setImages] = useState<ProductImage[]>([]);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [urlInput, setUrlInput] = useState('');
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [uploadLabel, setUploadLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingPublish, setTogglingPublish] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      fetchAllCategoriesAdmin(),
      fetchMediaAssetsAdmin(),
      id ? fetchProductById(id) : Promise.resolve(null),
    ])
      .then(([cats, assets, prod]) => {
        if (!active) return;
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
            isPublished: prod.isPublished === true,
            isFeatured: Boolean(prod.isFeatured),
            isNewArrival: Boolean(prod.isNewArrival),
            isTrending: Boolean(prod.isTrending),
            isArchived: prod.isArchived === true,
            visiblePages: Array.isArray(prod.visiblePages) ? prod.visiblePages : [],
          });
          if (prod.variants && prod.variants.length > 0) setVariants(prod.variants);
          if (prod.images && prod.images.length > 0) {
            setImages(prod.images);
            // Fetch short-lived signed preview URLs for any private draft images
            const privImgs = prod.images.filter(
              (img) => (img.isPrivateDraft || img.bucket === SUPABASE_PRIVATE_DRAFT_BUCKET) && img.storagePath
            );
            if (privImgs.length > 0) {
              Promise.all(
                privImgs.map(async (img) => ({
                  path: img.storagePath,
                  signed: await fetchPrivateDraftSignedUrl(img.storagePath),
                }))
              ).then((results) => {
                if (!active) return;
                const map: Record<string, string> = {};
                for (const r of results) {
                  if (r.signed) map[r.path] = r.signed;
                }
                setPreviewUrls(map);
              });
            }
          } else if (prod.primaryImageUrl) {
            setImages([{ url: prod.primaryImageUrl, storagePath: prod.primaryImageUrl, alt: prod.name, isPrimary: true, sortOrder: 0 }]);
          }
        } else if (cats[0]) {
          setForm((prev) => ({ ...prev, categoryId: cats[0].id }));
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load product editor data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    if (fileList.length === 0) return;
    setError(null);
    setNotice(null);
    let runningUsedBytes = usedBytes;
    let uploadedCount = 0;
    const failures: string[] = [];

    try {
      const targetVisibility: 'draft' | 'published' =
        isEditing && form.isPublished && !form.isArchived ? 'published' : 'draft';
      for (let i = 0; i < fileList.length; i += 1) {
        const file = fileList[i];
        setUploadLabel(`Uploading ${i + 1}/${fileList.length}`);
        setUploadPct(0);
        try {
          const uploaded = await uploadPublicImage({
            file,
            folder: 'products',
            ownerId: id || 'new',
            onProgress: setUploadPct,
            quotaBytes: settings.storageQuotaBytes,
            usedBytes: runningUsedBytes,
            visibility: targetVisibility,
          });
          runningUsedBytes += uploaded.sizeBytes;
          uploadedCount += 1;
          setUsedBytes(runningUsedBytes);
          if (uploaded.isPrivateDraft && uploaded.previewUrl) {
            setPreviewUrls((prev) => ({ ...prev, [uploaded.storagePath]: uploaded.previewUrl! }));
          }
          setImages((prev) => [
            ...prev,
            {
              url: uploaded.isPrivateDraft ? '' : uploaded.url,
              storagePath: uploaded.storagePath,
              bucket: uploaded.bucket,
              isPrivateDraft: uploaded.isPrivateDraft,
              alt: form.name || file.name,
              isPrimary: prev.length === 0,
              sortOrder: prev.length,
              sizeBytes: uploaded.sizeBytes,
              mimeType: uploaded.mimeType,
            },
          ]);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Upload failed.';
          failures.push(`${file.name}: ${msg}`);
        }
      }

      if (uploadedCount > 0) {
        setNotice(
          targetVisibility === 'draft'
            ? `Uploaded ${uploadedCount} private draft image${uploadedCount === 1 ? '' : 's'} (form-fit-private-drafts/products). Save the product to link them. They stay hidden from customers until published.`
            : `Uploaded ${uploadedCount} public image${uploadedCount === 1 ? '' : 's'} to form-fit-media/products. Save the product to link them.`
        );
      }
      if (failures.length > 0) {
        setError(failures.join(' | '));
      }
    } finally {
      setUploadPct(null);
      setUploadLabel(null);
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
    const effectivePublished = isEditing ? form.isPublished : false;
    if (effectivePublished && (Number(form.priceInr) || 0) <= 0) {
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
          primaryImageUrl: (() => {
            const primaryImg = images.find((i) => i.isPrimary) || images[0];
            return primaryImg?.isPrivateDraft ? '' : primaryImg?.url || '';
          })(),
          isPublished: effectivePublished,
          isFeatured: form.isFeatured,
          isNewArrival: form.isNewArrival,
          isTrending: form.isTrending,
          isArchived: form.isArchived,
          visiblePages: form.visiblePages,
        },
        { existingId: id, previousSlug }
      );
      await refreshCatalog();
      setNotice(
        isEditing
          ? 'Product changes saved to database.'
          : 'Product created as Draft. Review details and click Publish when ready.'
      );
      if (!isEditing) navigate(`/admin/products/${savedId}/edit`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async () => {
    if (!id) return;
    const nextPublish = !form.isPublished;
    if (nextPublish && form.isArchived) {
      setError('Unarchive this product before publishing it to the storefront.');
      return;
    }
    if (nextPublish && (Number(form.priceInr) || 0) <= 0) {
      setError('Please enter a valid price in INR and save before publishing.');
      return;
    }
    setError(null);
    setNotice(null);
    setTogglingPublish(true);
    try {
      const cat = categories.find((c) => c.id === form.categoryId);
      let nextImages = images;
      let mediaWarning: string | null = null;
      const hasSupabaseProductImages = images.some(
        (img) => img.storagePath && SUPABASE_PRODUCT_PATH_RE.test(img.storagePath)
      );

      if (hasSupabaseProductImages) {
        const updatedList: ProductImage[] = [];
        const updatedPreviews: Record<string, string> = { ...previewUrls };
        for (const img of images) {
          if (img.storagePath && SUPABASE_PRODUCT_PATH_RE.test(img.storagePath)) {
            try {
              const moved = await promoteProductImageVisibility({
                storagePath: img.storagePath,
                direction: nextPublish ? 'publish' : 'unpublish',
              });
              if (moved.isPrivate && moved.signedUrl) {
                updatedPreviews[moved.storagePath] = moved.signedUrl;
              } else if (!moved.isPrivate) {
                delete updatedPreviews[moved.storagePath];
              }
              updatedList.push({
                ...img,
                bucket: moved.bucket,
                isPrivateDraft: moved.isPrivate,
                url: moved.isPrivate ? '' : moved.publicUrl || img.url,
              });
            } catch (moveErr) {
              updatedList.push(img);
              mediaWarning =
                moveErr instanceof Error
                  ? moveErr.message
                  : 'Unable to move product images between private and public storage.';
            }
          } else {
            updatedList.push(img);
          }
        }
        nextImages = updatedList;
        setImages(updatedList);
        setPreviewUrls(updatedPreviews);
      }

      if (cat && hasSupabaseProductImages) {
        const primary = nextImages.find((i) => i.isPrimary) || nextImages[0];
        await saveProduct(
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
            images: nextImages,
            primaryImageUrl: primary?.isPrivateDraft ? '' : primary?.url || '',
            isPublished: nextPublish,
            isFeatured: form.isFeatured,
            isNewArrival: form.isNewArrival,
            isTrending: form.isTrending,
            isArchived: form.isArchived,
            visiblePages: form.visiblePages,
          },
          { existingId: id, previousSlug }
        );
      } else {
        await toggleProductPublish(
          {
            id,
            slug: form.slug || slugify(form.name),
            name: form.name,
            categoryId: cat?.id || form.categoryId,
            categorySlug: cat?.slug || '',
            categoryName: cat?.name || '',
            productType: form.productType,
            priceInr: Number(form.priceInr) || 0,
            stockQuantity: Number(form.stockQuantity) || 0,
            stockStatus: 'in_stock',
            isPublished: form.isPublished,
            isFeatured: form.isFeatured,
            isNewArrival: form.isNewArrival,
            isTrending: form.isTrending,
            isArchived: form.isArchived,
            createdBy: '',
          },
          nextPublish
        );
      }
      setForm((prev) => ({ ...prev, isPublished: nextPublish }));
      await refreshCatalog();
      if (mediaWarning) {
        setNotice(
          `Product is now ${nextPublish ? 'Published' : 'Draft'} in Firestore. Storage privacy note: ${mediaWarning}`
        );
      } else {
        setNotice(
          nextPublish
            ? 'Product is now Published and its images are live for customers across all devices.'
            : 'Product moved to Draft and hidden from customers. Images moved back to private draft storage.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update publish status.');
    } finally {
      setTogglingPublish(false);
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
        <div className="flex flex-wrap items-center gap-2.5">
          {isEditing && (
            <button
              type="button"
              disabled={togglingPublish}
              onClick={handleTogglePublish}
              className={`inline-flex h-10 cursor-pointer items-center gap-1.5 border px-4 text-[11px] font-semibold uppercase tracking-[0.12em] disabled:opacity-50 ${
                form.isPublished && !form.isArchived
                  ? 'border-amber-400/50 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20'
                  : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
              }`}
            >
              {form.isPublished && !form.isArchived ? <EyeOff size={13} /> : <Eye size={13} />}
              <span>
                {togglingPublish
                  ? 'Updating...'
                  : form.isPublished && !form.isArchived
                  ? 'Unpublish to Draft'
                  : 'Publish Product'}
              </span>
            </button>
          )}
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

        {/* Media Upload & Private/Public Image Delivery */}
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 font-display text-[22px] font-normal text-[#f3ede2]">
              Product Images ({isEditing && form.isPublished && !form.isArchived ? 'Public Storefront' : 'Private Draft'})
            </h2>
            <span className="inline-flex items-center gap-1.5 border border-[rgba(216,195,154,0.28)] px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-[#d8c39a]">
              <Lock size={11} />
              <span>
                {isEditing && form.isPublished && !form.isArchived
                  ? 'Bucket: form-fit-media (public)'
                  : 'Bucket: form-fit-private-drafts (admin-only)'}
              </span>
            </span>
          </div>
          <div className="mt-4 space-y-3">
            <MediaDropzone
              multiple
              allowReorder
              disabled={uploadPct !== null}
              label="Drag & drop product images here, or browse"
              hint={`Target: ${
                isEditing && form.isPublished && !form.isArchived
                  ? 'form-fit-media/products (public)'
                  : 'form-fit-private-drafts/products (private draft)'
              } · JPEG, PNG, WEBP, AVIF · Max 10 MB each`}
              onUploadFile={async (file, onProgress) => {
                setError(null);
                const targetVisibility: 'draft' | 'published' =
                  isEditing && form.isPublished && !form.isArchived ? 'published' : 'draft';
                const uploaded = await uploadPublicImage({
                  file,
                  folder: 'products',
                  ownerId: id || 'new',
                  onProgress: (pct) => {
                    setUploadPct(pct);
                    onProgress(pct);
                  },
                  quotaBytes: settings.storageQuotaBytes,
                  usedBytes,
                  visibility: targetVisibility,
                });
                setUsedBytes((prev) => prev + uploaded.sizeBytes);
                if (uploaded.isPrivateDraft && uploaded.previewUrl) {
                  setPreviewUrls((prev) => ({ ...prev, [uploaded.storagePath]: uploaded.previewUrl! }));
                }
                setImages((prev) => [
                  ...prev,
                  {
                    url: uploaded.isPrivateDraft ? '' : uploaded.url,
                    storagePath: uploaded.storagePath,
                    bucket: uploaded.bucket,
                    isPrivateDraft: uploaded.isPrivateDraft,
                    alt: form.name || file.name,
                    isPrimary: prev.length === 0,
                    sortOrder: prev.length,
                    sizeBytes: uploaded.sizeBytes,
                    mimeType: uploaded.mimeType,
                  },
                ]);
                setUploadPct(null);
              }}
              onBatchComplete={(ok, fail) => {
                if (ok > 0) {
                  const targetVisibility = isEditing && form.isPublished && !form.isArchived ? 'published' : 'draft';
                  setNotice(
                    targetVisibility === 'draft'
                      ? `Uploaded ${ok} private draft image${ok === 1 ? '' : 's'} (form-fit-private-drafts/products). Save the product to link them.`
                      : `Uploaded ${ok} public image${ok === 1 ? '' : 's'} to form-fit-media/products. Save the product to link them.`
                  );
                }
                if (fail > 0) {
                  setError(`${fail} image${fail === 1 ? '' : 's'} failed to upload. Use Retry above.`);
                }
              }}
            />
            <div className="flex flex-wrap gap-2">
              <input
                placeholder="Or paste verified public https:// image URL"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                className="h-10 flex-1 min-w-[240px] border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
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
            {images.map((img, i) => {
              const isPrivate = Boolean(
                img.isPrivateDraft || img.bucket === SUPABASE_PRIVATE_DRAFT_BUCKET
              );
              const displaySrc = isPrivate ? previewUrls[img.storagePath] || '' : img.url;
              return (
                <div key={(img.storagePath || img.url) + i} className={`border p-2 ${img.isPrimary ? 'border-[#d8c39a]' : 'border-[rgba(243,237,226,0.14)]'}`}>
                  {displaySrc ? (
                    <img src={displaySrc} alt={img.alt} referrerPolicy="no-referrer" className="aspect-[4/5] w-full object-cover" />
                  ) : (
                    <div className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-1.5 bg-[#16161b] px-2 text-center text-[10px] text-[#a69e90]">
                      <Lock size={16} className="text-[#d8c39a]" />
                      <span>Private draft preview unavailable</span>
                    </div>
                  )}
                  <p className={`m-0 mt-1.5 text-[9.5px] uppercase tracking-[0.1em] ${isPrivate ? 'text-amber-300' : 'text-emerald-300'}`}>
                    {isPrivate ? 'Private Draft' : 'Public'}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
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
              );
            })}
          </div>
        </div>

        {/* Visibility Flags */}
        <div className="space-y-4 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 text-[13px] text-[#f3ede2]">
          {!isEditing && (
            <p className="m-0 border border-amber-400/35 bg-amber-400/10 px-3.5 py-2 text-[12px] text-amber-200">
              New products always start as <strong>Draft</strong> (hidden from customers). Save first, verify pricing &amp; images, then click <strong>Publish Product</strong>.
            </p>
          )}
          <div className="flex flex-wrap gap-6">
            {[
              { key: 'isPublished', label: 'Published (visible to all visitors)', disabled: !isEditing || form.isArchived },
              { key: 'isFeatured', label: 'Featured', disabled: false },
              { key: 'isNewArrival', label: 'New Arrival', disabled: false },
              { key: 'isTrending', label: 'Trending', disabled: false },
              { key: 'isArchived', label: 'Archived (hidden from storefront)', disabled: false },
            ].map(({ key, label, disabled }) => (
              <label key={key} className={`inline-flex items-center gap-2 ${disabled ? 'cursor-not-allowed opacity-55' : 'cursor-pointer'}`}>
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={Boolean(form[key as keyof typeof form])}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForm((prev) => ({
                      ...prev,
                      [key]: checked,
                      ...(key === 'isArchived' && checked ? { isPublished: false } : {}),
                    }));
                  }}
                  className="h-4 w-4 accent-[#d8c39a]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="border-t border-[rgba(243,237,226,0.1)] pt-4">
            <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              Page Placement Assignments (optional)
            </p>
            <p className="m-0 mt-1 text-[12px] text-[#a69e90]">
              Leave unchecked to display everywhere. Select specific sections to restrict where this
              product appears.
            </p>
            <div className="mt-3 flex flex-wrap gap-5">
              {[
                { key: 'shop', label: 'Shop / All Products' },
                { key: 'collections', label: 'Collections' },
                { key: 'new_arrivals', label: 'New Arrivals' },
                { key: 'accessories', label: 'Accessories' },
                { key: 'featured', label: 'Featured' },
              ].map(({ key, label }) => {
                const checked = form.visiblePages.includes(key);
                return (
                  <label key={key} className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-[#d4cec3]">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const on = e.target.checked;
                        setForm((prev) => ({
                          ...prev,
                          visiblePages: on
                            ? Array.from(new Set([...prev.visiblePages, key]))
                            : prev.visiblePages.filter((p) => p !== key),
                        }));
                      }}
                      className="h-4 w-4 accent-[#d8c39a]"
                    />
                    <span>{label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {error && <p role="alert" className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">{error}</p>}
        {notice && <p role="status" className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-[13px] text-emerald-200">{notice}</p>}

        <button
          type="submit"
          disabled={saving}
          className="btn-champagne inline-flex h-12 cursor-pointer items-center px-8 text-[12px] font-semibold uppercase tracking-[0.14em] disabled:opacity-50"
        >
          {saving ? 'Saving Product...' : isEditing ? 'Save Changes' : 'Create Draft Product'}
        </button>
      </form>
    </div>
  );
}
