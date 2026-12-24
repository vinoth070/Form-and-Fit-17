import { Check, ChevronLeft, ChevronRight, Copy, Heart, Ruler, Share2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FreeAlterationBanner } from '../components/FreeAlterationBanner';
import { BackpackBagIcon, WhatsAppGlyph } from '../components/Header';
import { ProductCard } from '../components/ProductCard';
import { ProductReviewsSection } from '../components/ProductReviewsSection';
import { useStore } from '../context/StoreContext';
import { fetchProductBySlug } from '../lib/firestoreService';
import { flyImageToTarget } from '../lib/flyToTarget';
import { buildWhatsAppLink, formatInr } from '../lib/format';
import { ALTERATION_OPTIONS, type ProductRecord } from '../types/commerce';
import type { SizeGuideTab } from '../components/SizeFitGuideModal';

function updateMetaTag(selector: string, attr: string, content: string) {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    if (selector.includes('property=')) {
      const prop = selector.match(/property="([^"]+)"/)?.[1];
      if (prop) el.setAttribute('property', prop);
    } else if (selector.includes('name=')) {
      const name = selector.match(/name="([^"]+)"/)?.[1];
      if (name) el.setAttribute('name', name);
    }
    document.head.appendChild(el);
  }
  el.setAttribute(attr, content);
}

export function ProductDetailPage({
  onOpenSizeGuide,
}: {
  onOpenSizeGuide: (tab?: SizeGuideTab) => void;
}) {
  const { productSlug } = useParams<{ productSlug: string }>();
  const navigate = useNavigate();
  const { products, settings, isInWishlist, toggleWishlist, addToCart, canManageCatalogue } =
    useStore();

  const [product, setProduct] = useState<ProductRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [slideDir, setSlideDir] = useState<'next' | 'prev'>('next');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [alterationOpen, setAlterationOpen] = useState(false);
  const [alterationTypes, setAlterationTypes] = useState<string[]>([]);
  const [alterationNote, setAlterationNote] = useState('');
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const mainImageRef = useRef<HTMLImageElement | null>(null);
  const dragStartXRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!productSlug) return;
      setLoading(true);
      setSelectedImageIdx(0);
      setQuantity(1);
      setAlterationOpen(false);
      setAlterationTypes([]);
      setAlterationNote('');
      setFeedback(null);
      const res = await fetchProductBySlug(productSlug, canManageCatalogue);
      if (!active) return;
      if (res.redirectedToSlug) {
        navigate(`/products/${res.redirectedToSlug}`, { replace: true });
        return;
      }
      setProduct(res.product);
      if (res.product) {
        const firstAvailable = (res.product.variants || []).find((v) => v.available && v.stock > 0);
        setSelectedSize(firstAvailable?.size || res.product.variants?.[0]?.size || 'Standard');
        setSelectedColor(res.product.color || res.product.colors?.[0] || '');
      }
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [productSlug, canManageCatalogue, navigate]);

  // Dynamic Open Graph & Canonical metadata for share previews
  useEffect(() => {
    if (!product) return;
    const canonicalUrl = `${window.location.origin}/products/${product.slug}`;
    const imgUrl = product.primaryImageUrl || product.images?.[0]?.url || '';
    document.title = `${product.name} — FORM & FIT`;
    updateMetaTag('meta[name="description"]', 'content', product.shortDescription || product.name);
    updateMetaTag('meta[property="og:title"]', 'content', `${product.name} — FORM & FIT`);
    updateMetaTag('meta[property="og:description"]', 'content', product.shortDescription || `${product.name} at FORM & FIT`);
    if (imgUrl) {
      updateMetaTag('meta[property="og:image"]', 'content', imgUrl.startsWith('http') ? imgUrl : `${window.location.origin}${imgUrl}`);
    }
    updateMetaTag('meta[property="og:url"]', 'content', canonicalUrl);
    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = canonicalUrl;
  }, [product]);

  const images = useMemo(() => {
    if (!product) return [];
    if (product.images && product.images.length > 0) return product.images;
    if (product.primaryImageUrl) {
      return [{ url: product.primaryImageUrl, storagePath: product.primaryImageUrl, alt: product.name, isPrimary: true, sortOrder: 0 }];
    }
    return [];
  }, [product]);

  const goToImage = (nextIdx: number, dir?: 'next' | 'prev') => {
    if (images.length <= 1) return;
    const wrapped = ((nextIdx % images.length) + images.length) % images.length;
    setSlideDir(dir || (nextIdx >= selectedImageIdx ? 'next' : 'prev'));
    setSelectedImageIdx(wrapped);
  };

  const sortedVariants = useMemo(() => {
    const raw = product?.variants || [];
    const inStock = raw.filter((v) => v.available && v.stock > 0);
    const outStock = raw.filter((v) => !v.available || v.stock <= 0);
    return [...inStock, ...outStock];
  }, [product]);

  const activeVariant = useMemo(
    () => (product?.variants || []).find((v) => v.size === selectedSize),
    [product, selectedSize]
  );
  const maxStock = product
    ? activeVariant
      ? activeVariant.stock
      : product.stockQuantity
    : 0;

  const related = useMemo(
    () =>
      product
        ? products
            .filter((p) => p.id !== product.id && p.categoryId === product.categoryId)
            .slice(0, 4)
        : [],
    [product, products]
  );

  const canonicalUrl = product ? `${window.location.origin}/products/${product.slug}` : window.location.href;

  const handleShare = async () => {
    if (!product) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${product.name} — FORM & FIT`,
          text: `${product.name}${product.priceInr > 0 ? ` — ${formatInr(product.priceInr)}` : ''}`,
          url: canonicalUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setFeedback({ type: 'err', text: `Copy this link: ${canonicalUrl}` });
    }
  };

  const handleAdd = async (buyNow = false) => {
    if (!product || adding) return;
    if (product.priceInr <= 0) {
      setFeedback({ type: 'err', text: 'This product price is not confirmed yet. Contact us on WhatsApp.' });
      return;
    }
    if ((product.variants || []).length > 0 && !selectedSize) {
      setFeedback({ type: 'err', text: 'Please select a size first.' });
      return;
    }
    if (maxStock <= 0) {
      setFeedback({ type: 'err', text: 'Selected size is currently out of stock.' });
      return;
    }
    setAdding(true);
    try {
      const alterationPayload =
        alterationTypes.length > 0 || alterationNote.trim()
          ? { types: alterationTypes, note: alterationNote.trim().slice(0, 400) }
          : undefined;
      await addToCart(
        product,
        selectedSize || 'Standard',
        Math.min(quantity, maxStock),
        selectedColor,
        alterationPayload
      );
      if (buyNow) {
        navigate('/checkout');
      } else {
        flyImageToTarget(mainImageRef.current, '[data-bag-target]');
        setFeedback({ type: 'ok', text: `Added ${product.name} (Size ${selectedSize || 'Standard'}) to bag.` });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Unable to update bag right now. Please retry.' });
    } finally {
      setAdding(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] bg-[#080809] px-6 py-16 sm:px-10 lg:px-14">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-10 lg:grid-cols-2">
          <div className="aspect-[4/5] animate-pulse bg-[#141418]" />
          <div className="space-y-4">
            <div className="h-4 w-32 animate-pulse bg-[#1c1c21]" />
            <div className="h-12 w-3/4 animate-pulse bg-[#1c1c21]" />
            <div className="h-8 w-40 animate-pulse bg-[#1c1c21]" />
            <div className="h-24 w-full animate-pulse bg-[#1c1c21]" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center bg-[#080809] px-6 py-20 text-center">
        <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">Product Unavailable</p>
        <h1 className="mt-3 font-display text-[36px] font-normal text-[#f3ede2]">
          This Product Is Not Available
        </h1>
        <p className="mt-3 max-w-md text-[14px] leading-relaxed text-[#a69e90]">
          The product may have been unpublished, archived, or the link may have changed.
        </p>
        <Link
          to="/collections"
          className="btn-champagne mt-7 inline-flex h-11 items-center px-7 text-[12px] font-semibold uppercase tracking-[0.12em]"
        >
          Browse All Products
        </Link>
      </div>
    );
  }

  const saved = isInWishlist(product.id);
  const waMsg = `Hello FORM & FIT, I am enquiring about "${product.name}"${product.sku ? ` (SKU: ${product.sku})` : ''} — ${canonicalUrl}`;

  return (
    <div className="min-h-[75vh] bg-[#080809] px-6 py-10 sm:px-10 lg:px-14">
      <div className="mx-auto max-w-[1280px]">
        <nav aria-label="Breadcrumb" className="text-[11px] uppercase tracking-[0.16em] text-[#a69e90]">
          <Link to="/" className="hover:text-[#d8c39a]">Home</Link>
          <span className="mx-2 text-[#5c564c]">/</span>
          <Link to="/collections" className="hover:text-[#d8c39a]">Collections</Link>
          <span className="mx-2 text-[#5c564c]">/</span>
          <Link to={`/collections/${product.categorySlug}`} className="hover:text-[#d8c39a]">
            {product.categoryName}
          </Link>
          <span className="mx-2 text-[#5c564c]">/</span>
          <span className="text-[#d8c39a]">{product.name}</span>
        </nav>

        {!product.isPublished && (
          <div className="mt-5 border border-amber-400/45 bg-amber-400/10 px-4 py-3 text-[12.5px] text-amber-200">
            Admin Preview — This product is currently a draft and is hidden from public visitors.
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-14">
          {/* Gallery — Horizontal Swipe/Drag, Infinite Loop, 1 Bubble per Image */}
          <div>
            <div
              className="relative aspect-[4/5] w-full select-none overflow-hidden border border-[rgba(243,237,226,0.12)] bg-[#111114] touch-pan-y"
              onPointerDown={(e) => {
                if (images.length <= 1) return;
                dragStartXRef.current = e.clientX;
              }}
              onPointerUp={(e) => {
                if (dragStartXRef.current === null || images.length <= 1) return;
                const deltaX = e.clientX - dragStartXRef.current;
                dragStartXRef.current = null;
                if (deltaX <= -42) goToImage(selectedImageIdx + 1, 'next');
                else if (deltaX >= 42) goToImage(selectedImageIdx - 1, 'prev');
              }}
              onPointerCancel={() => {
                dragStartXRef.current = null;
              }}
            >
              {images[selectedImageIdx] ? (
                <img
                  key={`${selectedImageIdx}-${images[selectedImageIdx].url}`}
                  ref={mainImageRef}
                  src={images[selectedImageIdx].url}
                  alt={images[selectedImageIdx].alt || product.name}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className={`h-full w-full object-cover ${
                    images.length > 1
                      ? slideDir === 'next'
                        ? 'ff-gallery-img-next'
                        : 'ff-gallery-img-prev'
                      : ''
                  }`}
                />
              ) : (
                <div className="flex h-full items-center justify-center text-[12px] uppercase tracking-[0.18em] text-[#7f786b]">
                  No Product Image
                </div>
              )}

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => goToImage(selectedImageIdx - 1, 'prev')}
                    aria-label="Previous product image"
                    className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.3)] bg-black/55 text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => goToImage(selectedImageIdx + 1, 'next')}
                    aria-label="Next product image"
                    className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.3)] bg-black/55 text-[#f3ede2] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
                  >
                    <ChevronRight size={18} />
                  </button>

                  {/* Exactly 1 bubble indicator per image */}
                  <div
                    className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/55 px-3 py-1.5"
                    role="tablist"
                    aria-label="Product image indicators"
                  >
                    {images.map((_, i) => (
                      <button
                        key={`dot-${i}`}
                        type="button"
                        role="tab"
                        aria-selected={selectedImageIdx === i}
                        aria-label={`View image ${i + 1} of ${images.length}`}
                        onClick={() => goToImage(i, i >= selectedImageIdx ? 'next' : 'prev')}
                        className={`h-2.5 w-2.5 cursor-pointer rounded-full border-0 p-0 transition-all ${
                          selectedImageIdx === i
                            ? 'scale-110 bg-[#d8c39a]'
                            : 'bg-[rgba(243,237,226,0.42)] hover:bg-[rgba(243,237,226,0.75)]'
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="mt-3 grid grid-cols-5 gap-2.5">
                {images.map((img, i) => (
                  <button
                    key={img.url + i}
                    type="button"
                    onClick={() => goToImage(i, i >= selectedImageIdx ? 'next' : 'prev')}
                    className={`aspect-[4/5] cursor-pointer overflow-hidden border p-0 ${
                      selectedImageIdx === i
                        ? 'border-[#d8c39a]'
                        : 'border-[rgba(243,237,226,0.12)] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={img.url} alt={img.alt} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info & Purchase Panel */}
          <div className="flex flex-col">
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              {product.categoryName}
              {product.sku ? ` · SKU ${product.sku}` : ''}
            </p>
            <h1 className="mt-2 font-display text-[clamp(2.2rem,4vw,3.2rem)] font-normal leading-[1.06] text-[#f3ede2]">
              {product.name}
            </h1>

            <div className="mt-4 flex flex-wrap items-baseline gap-3 tabular-nums">
              <span className="text-[26px] font-semibold text-[#f3ede2]">
                {product.priceInr > 0 ? formatInr(product.priceInr) : 'Price on enquiry'}
              </span>
              {product.compareAtPriceInr && product.compareAtPriceInr > product.priceInr && (
                <span className="text-[16px] text-[#7f786b] line-through">
                  {formatInr(product.compareAtPriceInr)}
                </span>
              )}
              <span
                className={`border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] ${
                  maxStock <= 0 || product.stockStatus === 'out_of_stock'
                    ? 'border-rose-500/40 bg-rose-500/12 text-rose-300'
                    : maxStock >= 1 && maxStock <= 5
                    ? 'border-amber-400/40 bg-amber-400/12 text-amber-200'
                    : 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                }`}
              >
                {maxStock <= 0 || product.stockStatus === 'out_of_stock'
                  ? 'Out of Stock'
                  : maxStock >= 1 && maxStock <= 5
                  ? `Only ${maxStock} Left`
                  : 'In Stock'}
              </span>
            </div>

            {product.shortDescription && (
              <p className="mt-4 text-[14.5px] leading-relaxed text-[#c7c0b3]">
                {product.shortDescription}
              </p>
            )}

            {/* Sizes */}
            {(product.variants || []).length > 0 && (
              <div className="mt-7 border-t border-[rgba(243,237,226,0.1)] pt-6">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
                    Select Size
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenSizeGuide(
                        product.productType === 'trouser' || product.productType === 'jeans'
                          ? 'bottoms'
                          : product.productType === 'footwear'
                          ? 'footwear'
                          : 'shirts'
                      )
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-[11px] font-medium uppercase tracking-[0.12em] text-[#d8c39a] hover:underline"
                  >
                    <Ruler size={13} />
                    <span>Size Chart</span>
                  </button>
                </div>

                <div key={product.id} className="mt-3 flex flex-wrap gap-2.5">
                  {sortedVariants.map((v) => {
                    const unavailable = !v.available || v.stock <= 0;
                    const active = selectedSize === v.size;
                    return (
                      <button
                        key={v.size}
                        type="button"
                        disabled={unavailable}
                        onClick={() => {
                          setSelectedSize(v.size);
                          setQuantity(1);
                          setFeedback(null);
                        }}
                        className={`ff-size-option min-w-[54px] border px-4 py-2.5 text-[12px] font-semibold uppercase tracking-[0.08em] transition-colors ${
                          unavailable
                            ? 'cursor-not-allowed border-[rgba(243,237,226,0.08)] bg-[#0f0f11] text-[#5c564c] line-through'
                            : active
                            ? 'cursor-pointer border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
                            : 'cursor-pointer border-[rgba(243,237,226,0.22)] bg-[#111114] text-[#f3ede2] hover:border-[#d8c39a]'
                        }`}
                      >
                        {v.size}
                      </button>
                    );
                  })}
                </div>
                {activeVariant && (
                  <p className="m-0 mt-2 text-[12px]">
                    {activeVariant.stock <= 0 || !activeVariant.available ? (
                      <span className="text-rose-300">Out of Stock</span>
                    ) : activeVariant.stock <= 5 ? (
                      <span className="font-medium text-amber-200">
                        Only {activeVariant.stock} Left
                      </span>
                    ) : null}
                  </p>
                )}
              </div>
            )}

            {/* Colours */}
            {(product.colors || []).length > 0 && (
              <div className="mt-5">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
                  Colour
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(product.colors || []).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSelectedColor(c)}
                      className={`cursor-pointer border px-3.5 py-2 text-[12px] transition-colors ${
                        selectedColor === c
                          ? 'border-[#d8c39a] bg-[rgba(216,195,154,0.14)] text-[#f3ede2]'
                          : 'border-[rgba(243,237,226,0.18)] text-[#a69e90] hover:border-[#d8c39a]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Optional Free Alteration Request */}
            <div className="mt-6 border border-[rgba(216,195,154,0.24)] bg-[#0f0f11] p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                    Alteration Instructions (Optional)
                  </p>
                  <p className="m-0 mt-0.5 text-[11.5px] text-[#a69e90]">
                    Free alteration available on eligible items purchased from FORM &amp; FIT.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAlterationOpen((v) => !v)}
                  className="shrink-0 cursor-pointer border border-[rgba(216,195,154,0.35)] bg-transparent px-3 py-1 text-[10.5px] uppercase tracking-[0.1em] text-[#d8c39a]"
                >
                  {alterationOpen ? 'Hide' : 'Add'}
                </button>
              </div>
              {alterationOpen && (
                <div className="mt-3 space-y-3 border-t border-[rgba(243,237,226,0.08)] pt-3">
                  <div className="flex flex-wrap gap-2">
                    {ALTERATION_OPTIONS.map((opt) => {
                      const active = alterationTypes.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setAlterationTypes((prev) =>
                              prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt]
                            )
                          }
                          className={`cursor-pointer border px-3 py-1.5 text-[11.5px] transition-colors ${
                            active
                              ? 'border-[#d8c39a] bg-[#d8c39a]/20 text-[#d8c39a]'
                              : 'border-[rgba(243,237,226,0.18)] bg-[#141418] text-[#c7c0b3] hover:border-[#d8c39a]'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={alterationNote}
                    onChange={(e) => setAlterationNote(e.target.value)}
                    placeholder="Specific measurements or fitting note (e.g. shorten sleeves by 1 inch)..."
                    className="w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] p-2.5 text-[12.5px] text-[#f3ede2] placeholder-[#7f786b] outline-none focus:border-[#d8c39a]"
                  />
                </div>
              )}
            </div>

            {/* Quantity & CTA */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <div className="flex h-12 items-center border border-[rgba(243,237,226,0.22)] bg-[#0f0f11]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="h-full w-10 cursor-pointer border-0 bg-transparent text-[#f3ede2] hover:text-[#d8c39a]"
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span className="min-w-[34px] text-center text-[13px] font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, Math.min(20, maxStock)), q + 1))}
                  className="h-full w-10 cursor-pointer border-0 bg-transparent text-[#f3ede2] hover:text-[#d8c39a]"
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={adding || maxStock <= 0 || product.priceInr <= 0}
                onClick={() => handleAdd(false)}
                className="btn-outline-luxury inline-flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 px-5 text-[12px] font-semibold uppercase tracking-[0.12em] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <BackpackBagIcon size={16} />
                <span>{adding ? 'Adding...' : 'Add to Bag'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!saved) {
                    flyImageToTarget(mainImageRef.current, '[data-wishlist-target]');
                  }
                  toggleWishlist(product).catch(() => {});
                }}
                aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'}
                className={`flex h-12 w-12 cursor-pointer items-center justify-center border transition-colors ${
                  saved
                    ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
                    : 'border-[rgba(243,237,226,0.22)] bg-[#0f0f11] text-[#f3ede2] hover:border-[#d8c39a]'
                }`}
              >
                <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
              </button>
            </div>

            <button
              type="button"
              disabled={adding || maxStock <= 0 || product.priceInr <= 0}
              onClick={() => handleAdd(true)}
              className="btn-champagne mt-3 inline-flex h-12 w-full cursor-pointer items-center justify-center text-[12px] font-semibold uppercase tracking-[0.14em] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {adding ? 'Processing...' : 'Buy Now — Online UPI / WhatsApp'}
            </button>

            {feedback && (
              <p
                role="status"
                className={`mt-3 border px-4 py-2.5 text-[12.5px] ${
                  feedback.type === 'ok'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                }`}
              >
                {feedback.text}
                {feedback.type === 'ok' && (
                  <Link to="/cart" className="ml-2 underline hover:text-[#f3ede2]">
                    View Bag
                  </Link>
                )}
              </p>
            )}

            {/* Share & WhatsApp Enquiry */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 border border-[rgba(243,237,226,0.2)] bg-[#0f0f11] text-[11px] font-medium uppercase tracking-[0.12em] text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]"
              >
                {copied ? <Check size={14} className="text-emerald-300" /> : <Share2 size={14} />}
                <span>{copied ? 'Link Copied' : 'Share Product'}</span>
              </button>
              <a
                href={buildWhatsAppLink(settings.whatsappNumber, waMsg)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-whatsapp inline-flex h-11 items-center justify-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em]"
              >
                <WhatsAppGlyph size={14} />
                <span>Ask on WhatsApp</span>
              </a>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border border-[rgba(243,237,226,0.08)] bg-[#0d0d10] px-3 py-2 text-[11px] text-[#a69e90]">
              <span className="truncate">{canonicalUrl}</span>
              <button
                type="button"
                onClick={handleShare}
                aria-label="Copy canonical product URL"
                className="shrink-0 cursor-pointer border-0 bg-transparent p-1 text-[#d8c39a]"
              >
                <Copy size={13} />
              </button>
            </div>

            {/* Details */}
            <div className="mt-7 space-y-4 border-t border-[rgba(243,237,226,0.12)] pt-6 text-[13.5px] leading-relaxed text-[#c7c0b3]">
              {product.fullDescription && <p className="m-0">{product.fullDescription}</p>}
              <dl className="grid grid-cols-2 gap-4 border-t border-[rgba(243,237,226,0.08)] pt-4 text-[12.5px]">
                {product.fabric && (
                  <div>
                    <dt className="uppercase tracking-[0.14em] text-[#7f786b]">Fabric</dt>
                    <dd className="m-0 mt-1 text-[#f3ede2]">{product.fabric}</dd>
                  </div>
                )}
                {product.fit && (
                  <div>
                    <dt className="uppercase tracking-[0.14em] text-[#7f786b]">Fit</dt>
                    <dd className="m-0 mt-1 text-[#f3ede2]">{product.fit}</dd>
                  </div>
                )}
                {product.color && (
                  <div>
                    <dt className="uppercase tracking-[0.14em] text-[#7f786b]">Colour</dt>
                    <dd className="m-0 mt-1 text-[#f3ede2]">{product.color}</dd>
                  </div>
                )}
                <div>
                  <dt className="uppercase tracking-[0.14em] text-[#7f786b]">Payment</dt>
                  <dd className="m-0 mt-1 text-[#f3ede2]">Online UPI / WhatsApp (No COD)</dd>
                </div>
              </dl>
              {product.careInstructions && (
                <p className="m-0 border-l-2 border-[#d8c39a] bg-[#0f0f11] px-4 py-3 text-[12.5px] text-[#a69e90]">
                  <strong className="text-[#f3ede2]">Care:</strong> {product.careInstructions}
                </p>
              )}
              <FreeAlterationBanner compact />
              {settings.deliveryPolicy && (
                <p className="m-0 text-[12px] text-[#a69e90]">
                  <strong className="text-[#d4cec3]">Delivery:</strong> {settings.deliveryPolicy}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Ratings & Reviews */}
        <ProductReviewsSection product={product} />

        {/* Related Products */}
        {related.length > 0 && (
          <section className="mt-20 border-t border-[rgba(243,237,226,0.12)] pt-14">
            <h2 className="font-display text-[30px] font-normal text-[#f3ede2]">Related Styles</h2>
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
