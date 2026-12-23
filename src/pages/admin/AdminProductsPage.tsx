import { Download, Edit3, Eye, EyeOff, Lock, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import {
  deleteProductDoc,
  fetchAllProductsAdmin,
  fetchPrivateDraftSignedUrl,
  identifyDemoProducts,
  moveProductsToDraftBatch,
  promoteProductImageVisibility,
  saveProduct,
  SUPABASE_PRIVATE_DRAFT_BUCKET,
  toggleProductPublish,
} from '../../lib/firestoreService';
import { downloadCsv, formatInr } from '../../lib/format';
import type { ProductImage, ProductRecord } from '../../types/commerce';

const SUPABASE_PRODUCT_PATH_RE = /^products\/[a-zA-Z0-9._-]+$/;

export function AdminProductsPage() {
  const { isAdminOrOwner, canManageCatalogue, refreshCatalog } = useStore();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [privateThumbs, setPrivateThumbs] = useState<Record<string, string>>({});

  // Demo review & safe Draft migration panel
  const [showDemoPanel, setShowDemoPanel] = useState(false);
  const [selectedDemoIds, setSelectedDemoIds] = useState<Record<string, boolean>>({});
  const [movingDemo, setMovingDemo] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const list = await fetchAllProductsAdmin();
      setProducts(list);
      // Pre-load signed thumbnails for private draft primary images
      const privateEntries = list
        .map((p) => {
          const primary = p.images?.find((i) => i.isPrimary) || p.images?.[0];
          const isPrivate = Boolean(
            primary?.isPrivateDraft || primary?.bucket === SUPABASE_PRIVATE_DRAFT_BUCKET
          );
          return isPrivate && primary?.storagePath ? { id: p.id, path: primary.storagePath } : null;
        })
        .filter((x): x is { id: string; path: string } => Boolean(x));

      if (privateEntries.length > 0) {
        const nextThumbs: Record<string, string> = {};
        await Promise.all(
          privateEntries.slice(0, 40).map(async (entry) => {
            const signed = await fetchPrivateDraftSignedUrl(entry.path);
            if (signed) nextThumbs[entry.id] = signed;
          })
        );
        setPrivateThumbs(nextThumbs);
      } else {
        setPrivateThumbs({});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch products.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const demoMatches = useMemo(() => identifyDemoProducts(products), [products]);
  const publishedDemoMatches = useMemo(
    () => demoMatches.filter((m) => m.product.isPublished === true),
    [demoMatches]
  );

  useEffect(() => {
    const defaults: Record<string, boolean> = {};
    for (const m of publishedDemoMatches) {
      defaults[m.product.id] = true;
    }
    setSelectedDemoIds(defaults);
  }, [publishedDemoMatches]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter === 'published' && !(p.isPublished && !p.isArchived)) return false;
      if (statusFilter === 'draft' && !(!p.isPublished && !p.isArchived)) return false;
      if (statusFilter === 'archived' && !p.isArchived) return false;
      if (!term) return true;
      return `${p.name} ${p.sku || ''} ${p.categoryName} ${p.slug}`.toLowerCase().includes(term);
    });
  }, [products, q, statusFilter]);

  const handleToggle = async (p: ProductRecord) => {
    const nextPublish = !p.isPublished;
    if (p.isArchived && nextPublish) {
      setError(`Unarchive "${p.name}" from Edit before publishing.`);
      return;
    }
    if (nextPublish && p.priceInr <= 0) {
      setError(`Set a valid INR price for "${p.name}" before publishing.`);
      return;
    }
    setError(null);
    setNotice(null);
    try {
      let updatedImages: ProductImage[] | null = null;
      let mediaWarning: string | null = null;
      const imgs = p.images || [];
      const hasSupabaseProductImages = imgs.some(
        (img) => img.storagePath && SUPABASE_PRODUCT_PATH_RE.test(img.storagePath)
      );

      if (hasSupabaseProductImages) {
        const nextImgs: ProductImage[] = [];
        for (const img of imgs) {
          if (img.storagePath && SUPABASE_PRODUCT_PATH_RE.test(img.storagePath)) {
            try {
              const moved = await promoteProductImageVisibility({
                storagePath: img.storagePath,
                direction: nextPublish ? 'publish' : 'unpublish',
              });
              nextImgs.push({
                ...img,
                bucket: moved.bucket,
                isPrivateDraft: moved.isPrivate,
                url: moved.isPrivate ? '' : moved.publicUrl || img.url,
              });
            } catch (moveErr) {
              nextImgs.push(img);
              mediaWarning =
                moveErr instanceof Error
                  ? moveErr.message
                  : 'Product visibility changed, but image bucket transfer needs manual setup.';
            }
          } else {
            nextImgs.push(img);
          }
        }
        updatedImages = nextImgs;
      }

      if (updatedImages) {
        const primary = updatedImages.find((i) => i.isPrimary) || updatedImages[0];
        await saveProduct(
          {
            ...p,
            images: updatedImages,
            primaryImageUrl: primary?.isPrivateDraft ? '' : primary?.url || p.primaryImageUrl || '',
            isPublished: nextPublish,
            isSeedDraft: nextPublish ? false : Boolean(p.isSeedDraft),
          },
          { existingId: p.id, previousSlug: p.slug }
        );
      } else {
        await toggleProductPublish(p, nextPublish);
      }

      if (mediaWarning) {
        setNotice(
          `"${p.name}" is now ${nextPublish ? 'Published' : 'Draft'} in Firestore. Image note: ${mediaWarning}`
        );
      } else {
        setNotice(
          `"${p.name}" moved to ${nextPublish ? 'Published (visible to customers)' : 'Draft (hidden from customers)'}.`
        );
      }
      await Promise.all([load(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update publish status.');
    }
  };

  const handleMoveSelectedDemoToDraft = async () => {
    const targets = publishedDemoMatches
      .map((m) => m.product)
      .filter((p) => selectedDemoIds[p.id]);
    if (targets.length === 0) return;
    setError(null);
    setNotice(null);
    setMovingDemo(true);
    try {
      const movedCount = await moveProductsToDraftBatch(targets);
      setNotice(
        `Safely moved ${movedCount} demo product${movedCount === 1 ? '' : 's'} to Draft. No images or records were deleted.`
      );
      setShowDemoPanel(false);
      await Promise.all([load(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to move demo products to Draft.');
    } finally {
      setMovingDemo(false);
    }
  };

  const handleDelete = async (p: ProductRecord) => {
    setError(null);
    try {
      await deleteProductDoc(p);
      setPendingDeleteId(null);
      await Promise.all([load(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete product.');
    }
  };

  const selectedDemoCount = publishedDemoMatches.filter((m) => selectedDemoIds[m.product.id]).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-5">
        <div>
          <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">Catalogue CMS</p>
          <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Products</h1>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {isAdminOrOwner && demoMatches.length > 0 && (
            <button
              type="button"
              onClick={() => setShowDemoPanel((prev) => !prev)}
              className="inline-flex h-10 cursor-pointer items-center gap-2 border border-amber-400/45 bg-amber-400/10 px-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-200 hover:bg-amber-400/20"
            >
              <ShieldAlert size={13} />
              <span>
                Demo Audit ({publishedDemoMatches.length} Live / {demoMatches.length} Total)
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'products.csv',
                ['Name', 'Slug', 'Category', 'PriceINR', 'Stock', 'Published', 'SKU'],
                products.map((p) => [p.name, p.slug, p.categoryName, p.priceInr, p.stockQuantity, p.isPublished, p.sku])
              )
            }
            className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] uppercase tracking-[0.12em]"
          >
            <Download size={13} />
            <span>CSV</span>
          </button>
          {canManageCatalogue && (
            <Link to="/admin/products/new" className="btn-champagne inline-flex h-10 items-center gap-2 px-5 text-[11px] font-semibold uppercase tracking-[0.12em]">
              <Plus size={14} />
              <span>Add Product</span>
            </Link>
          )}
        </div>
      </div>

      {/* Safe Non-Destructive Demo Product Review Panel */}
      {isAdminOrOwner && showDemoPanel && (
        <div className="space-y-4 border border-amber-400/40 bg-[#12110d] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="m-0 font-display text-[22px] font-normal text-[#f3ede2]">
                Review Demo &amp; Seed Products
              </h2>
              <p className="m-0 mt-1 max-w-2xl text-[12.5px] leading-relaxed text-[#c7c0b3]">
                This tool only sets <code className="text-[#d8c39a]">isPublished: false</code> (Draft). It never deletes product records or images. Uncheck any item you intentionally want to keep live.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDemoPanel(false)}
              className="cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent px-3 py-1.5 text-[11px] uppercase tracking-[0.1em] text-[#a69e90] hover:text-[#f3ede2]"
            >
              Close
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-[rgba(243,237,226,0.08)] border border-[rgba(243,237,226,0.12)] bg-[#0f0f11]">
            {demoMatches.map(({ product: mp, reasons }) => {
              const isLive = mp.isPublished === true;
              return (
                <label
                  key={mp.id}
                  className={`flex items-start gap-3 px-4 py-3 text-[12.5px] ${isLive ? 'cursor-pointer hover:bg-[#141418]' : 'opacity-65'}`}
                >
                  <input
                    type="checkbox"
                    disabled={!isLive}
                    checked={isLive ? Boolean(selectedDemoIds[mp.id]) : false}
                    onChange={(e) =>
                      setSelectedDemoIds((prev) => ({ ...prev, [mp.id]: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 accent-[#d8c39a]"
                  />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[#f3ede2]">{mp.name}</span>
                      <span className="text-[11px] text-[#7f786b]">({mp.sku || mp.id})</span>
                      <span
                        className={`border px-1.5 py-0.5 text-[10px] uppercase tracking-[0.08em] ${
                          isLive
                            ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                            : 'border-amber-400/40 bg-amber-400/12 text-amber-200'
                        }`}
                      >
                        {isLive ? 'Currently Live' : 'Already Draft'}
                      </span>
                    </div>
                    <p className="m-0 mt-0.5 text-[11px] text-[#a69e90]">{reasons.join(' · ')}</p>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-[12px] text-[#a69e90]">
              {publishedDemoMatches.length === 0
                ? 'All detected demo/seed products are already in Draft.'
                : `${selectedDemoCount} of ${publishedDemoMatches.length} currently published demo product(s) selected to move to Draft.`}
            </p>
            {publishedDemoMatches.length > 0 && (
              <button
                type="button"
                disabled={movingDemo || selectedDemoCount === 0}
                onClick={handleMoveSelectedDemoToDraft}
                className="btn-champagne inline-flex h-10 cursor-pointer items-center px-5 text-[11px] font-semibold uppercase tracking-[0.12em] disabled:opacity-45"
              >
                {movingDemo ? 'Moving to Draft...' : `Move Selected to Draft (${selectedDemoCount})`}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7f786b]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, SKU, category..."
            className="h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] pl-9 pr-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
          />
        </div>
        {(['all', 'published', 'draft', 'archived'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`h-10 cursor-pointer border px-4 text-[11px] uppercase tracking-[0.12em] ${
              statusFilter === s ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]' : 'border-[rgba(243,237,226,0.18)] text-[#d4cec3]'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {error && <p className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-200">{error}</p>}
      {notice && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">{notice}</p>}

      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Loading products...</p>
      ) : filtered.length === 0 ? (
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-10 text-center text-[14px] text-[#a69e90]">
          No products found. Add a product or import the 18 draft looks from Overview.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
          <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
            <thead className="bg-[#141418] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(243,237,226,0.08)]">
              {filtered.map((p) => {
                const primaryImg = p.images?.find((i) => i.isPrimary) || p.images?.[0];
                const isPrivateImg = Boolean(
                  primaryImg?.isPrivateDraft || primaryImg?.bucket === SUPABASE_PRIVATE_DRAFT_BUCKET
                );
                const thumbSrc = isPrivateImg
                  ? privateThumbs[p.id] || ''
                  : p.primaryImageUrl || primaryImg?.url || '';

                return (
                  <tr key={p.id} className="bg-[#0f0f11] hover:bg-[#141418]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt=""
                            className="h-12 w-10 shrink-0 bg-[#1a1a1f] object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div
                            className="flex h-12 w-10 shrink-0 items-center justify-center border border-[rgba(243,237,226,0.14)] bg-[#1a1a1f] text-[#d8c39a]"
                            title={isPrivateImg ? 'Private draft image' : 'No image'}
                          >
                            <Lock size={13} />
                          </div>
                        )}
                        <div>
                          <p className="m-0 font-medium text-[#f3ede2]">{p.name}</p>
                          <p className="m-0 text-[11px] text-[#7f786b]">/products/{p.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#c7c0b3]">{p.categoryName}</td>
                    <td className="px-4 py-3 tabular-nums text-[#f3ede2]">
                      {p.priceInr > 0 ? formatInr(p.priceInr) : <span className="text-amber-300">Unpriced</span>}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#c7c0b3]">{p.stockQuantity}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${
                          p.isArchived
                            ? 'border-[rgba(243,237,226,0.22)] bg-[#1c1c21] text-[#a69e90]'
                            : p.isPublished
                            ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                            : 'border-amber-400/40 bg-amber-400/12 text-amber-200'
                        }`}
                      >
                        {p.isArchived ? 'Archived' : p.isPublished ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/admin/products/${p.id}/edit`}
                          className="inline-flex h-8 w-8 items-center justify-center border border-[rgba(243,237,226,0.18)] text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]"
                          title="Edit"
                        >
                          <Edit3 size={13} />
                        </Link>
                        {canManageCatalogue && (
                          <button
                            type="button"
                            disabled={p.isArchived && !p.isPublished}
                            onClick={() => handleToggle(p)}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#f3ede2] hover:border-[#d8c39a] disabled:cursor-not-allowed disabled:opacity-40"
                            title={
                              p.isArchived && !p.isPublished
                                ? 'Unarchive in Edit before publishing'
                                : p.isPublished
                                ? 'Unpublish to Draft'
                                : 'Publish'
                            }
                          >
                            {p.isPublished && !p.isArchived ? <EyeOff size={13} /> : <Eye size={13} />}
                          </button>
                        )}
                        {isAdminOrOwner && (
                          pendingDeleteId === p.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDelete(p)}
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
                              onClick={() => setPendingDeleteId(p.id)}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#a69e90] hover:border-rose-400 hover:text-rose-300"
                              title="Delete"
                            >
                              <Trash2 size={13} />
                            </button>
                          )
                        )}
                      </div>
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
