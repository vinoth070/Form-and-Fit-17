import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import { safeTimestampMs } from '../lib/format';

type SortMode = 'newest' | 'price_asc' | 'price_desc';

export function CollectionsPage() {
  const { categorySlug } = useParams<{ categorySlug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { categories, products, catalogLoading, catalogError, refreshCatalog } = useStore();

  const [rawSearch, setRawSearch] = useState(searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(rawSearch);
  const [sortBy, setSortBy] = useState<SortMode>('newest');
  const [sizeFilter, setSizeFilter] = useState<string>('ALL');
  const [colorFilter, setColorFilter] = useState<string>('ALL');
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [specialFilter, setSpecialFilter] = useState<'all' | 'new' | 'trending' | 'featured'>(
    (searchParams.get('filter') as 'new' | 'trending' | 'featured') || 'all'
  );
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(rawSearch.trim().toLowerCase()), 220);
    return () => clearTimeout(t);
  }, [rawSearch]);

  useEffect(() => {
    const f = searchParams.get('filter');
    if (f === 'new' || f === 'trending' || f === 'featured') setSpecialFilter(f);
    else setSpecialFilter('all');
  }, [searchParams]);

  const activeCategory = useMemo(
    () => categories.find((c) => c.slug === categorySlug) || null,
    [categories, categorySlug]
  );

  const availableSizes = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => (p.variants || []).forEach((v) => v.size && set.add(v.size)));
    return Array.from(set).sort();
  }, [products]);

  const availableColors = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.color) set.add(p.color);
      (p.colors || []).forEach((c) => c && set.add(c));
    });
    return Array.from(set).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    let list = [...products];
    // Respect per-product visiblePages when explicitly assigned; empty/undefined stays visible everywhere.
    list = list.filter((p) => {
      const vp = p.visiblePages;
      if (!Array.isArray(vp) || vp.length === 0) return true;
      if (specialFilter === 'new') return vp.includes('new_arrivals') || vp.includes('shop');
      if (specialFilter === 'featured') return vp.includes('featured') || vp.includes('shop');
      if (categorySlug) return vp.includes('collections') || vp.includes('shop') || (categorySlug.includes('accessor') && vp.includes('accessories'));
      return vp.includes('shop') || vp.includes('collections') || vp.includes('new_arrivals') || vp.includes('accessories') || vp.includes('featured');
    });
    if (categorySlug) {
      list = list.filter((p) => p.categorySlug === categorySlug);
    }
    if (specialFilter === 'new') list = list.filter((p) => p.isNewArrival);
    if (specialFilter === 'trending') list = list.filter((p) => p.isTrending);
    if (specialFilter === 'featured') list = list.filter((p) => p.isFeatured);
    if (inStockOnly) list = list.filter((p) => p.stockStatus !== 'out_of_stock');
    if (sizeFilter !== 'ALL') {
      list = list.filter((p) =>
        (p.variants || []).some((v) => v.size === sizeFilter && v.available && v.stock > 0)
      );
    }
    if (colorFilter !== 'ALL') {
      list = list.filter(
        (p) =>
          p.color?.toLowerCase() === colorFilter.toLowerCase() ||
          (p.colors || []).some((c) => c.toLowerCase() === colorFilter.toLowerCase())
      );
    }
    if (debouncedSearch) {
      list = list.filter((p) => {
        const hay = [
          p.name,
          p.sku,
          p.categoryName,
          p.color,
          p.fabric,
          ...(p.styleTags || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(debouncedSearch);
      });
    }

    if (sortBy === 'price_asc') list.sort((a, b) => a.priceInr - b.priceInr);
    else if (sortBy === 'price_desc') list.sort((a, b) => b.priceInr - a.priceInr);
    else list.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));

    return list;
  }, [products, categorySlug, specialFilter, inStockOnly, sizeFilter, colorFilter, debouncedSearch, sortBy]);

  const clearAll = () => {
    setRawSearch('');
    setDebouncedSearch('');
    setSizeFilter('ALL');
    setColorFilter('ALL');
    setInStockOnly(false);
    setSpecialFilter('all');
    setSearchParams({});
    if (categorySlug) navigate('/collections');
  };

  useEffect(() => {
    document.title = activeCategory
      ? `${activeCategory.name} — FORM & FIT`
      : 'Shop Collections — FORM & FIT';
  }, [activeCategory]);

  return (
    <div className="min-h-[75vh] bg-[#080809] px-6 py-12 sm:px-10 lg:px-14">
      <div className="mx-auto max-w-[1380px]">
        {/* Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="text-[11px] uppercase tracking-[0.16em] text-[#a69e90]">
          <Link to="/" className="hover:text-[#d8c39a]">
            Home
          </Link>
          <span className="mx-2 text-[#5c564c]">/</span>
          <Link to="/collections" className={!categorySlug ? 'text-[#d8c39a]' : 'hover:text-[#d8c39a]'}>
            Collections
          </Link>
          {activeCategory && (
            <>
              <span className="mx-2 text-[#5c564c]">/</span>
              <span className="text-[#d8c39a]">{activeCategory.name}</span>
            </>
          )}
        </nav>

        {/* Heading */}
        <div className="mt-6 flex flex-col justify-between gap-6 border-b border-[rgba(243,237,226,0.12)] pb-8 md:flex-row md:items-end">
          <div>
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              FORM &amp; FIT Storefront
            </p>
            <h1 className="mt-2 font-display text-[clamp(2.4rem,4.5vw,3.6rem)] font-normal leading-[1.04] text-[#f3ede2]">
              {activeCategory
                ? activeCategory.name
                : specialFilter === 'new'
                ? 'New Arrivals'
                : specialFilter === 'trending'
                ? 'Trending Now'
                : specialFilter === 'featured'
                ? 'Featured Collection'
                : 'All Products'}
            </h1>
            {activeCategory?.description && (
              <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-[#a69e90]">
                {activeCategory.description}
              </p>
            )}
          </div>
          <p className="m-0 text-[12px] uppercase tracking-[0.16em] text-[#a69e90] tabular-nums">
            {filteredProducts.length} {filteredProducts.length === 1 ? 'Product' : 'Products'}
          </p>
        </div>

        {/* Category Tabs */}
        <div className="mt-6 flex flex-wrap gap-2">
          <Link
            to="/collections"
            className={`inline-flex min-h-[40px] items-center border px-4 text-[11px] font-medium uppercase tracking-[0.12em] transition-colors ${
              !categorySlug && specialFilter === 'all'
                ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
                : 'border-[rgba(243,237,226,0.18)] bg-[#0f0f11] text-[#d4cec3] hover:border-[#d8c39a] hover:text-[#d8c39a]'
            }`}
          >
            All Products
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/collections/${cat.slug}`}
              className={`inline-flex min-h-[40px] items-center border px-4 text-[11px] font-medium uppercase tracking-[0.12em] transition-colors ${
                categorySlug === cat.slug
                  ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
                  : 'border-[rgba(243,237,226,0.18)] bg-[#0f0f11] text-[#d4cec3] hover:border-[#d8c39a] hover:text-[#d8c39a]'
              }`}
            >
              {cat.name}
            </Link>
          ))}
        </div>

        {/* Search, Sort & Filters Bar */}
        <div className="mt-6 flex flex-col gap-3 border-b border-[rgba(243,237,226,0.1)] pb-6 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7f786b]" />
            <input
              type="search"
              value={rawSearch}
              onChange={(e) => setRawSearch(e.target.value)}
              placeholder="Search name, SKU, fabric, colour..."
              className="h-11 w-full border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] pl-10 pr-4 text-[13px] text-[#f3ede2] placeholder-[#7f786b] outline-none focus:border-[#d8c39a]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              className="inline-flex h-11 cursor-pointer items-center gap-2 border border-[rgba(243,237,226,0.2)] bg-[#0f0f11] px-4 text-[11px] font-medium uppercase tracking-[0.12em] text-[#f3ede2] hover:border-[#d8c39a]"
            >
              <SlidersHorizontal size={14} />
              <span>Filters</span>
            </button>
            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="h-11 border border-[rgba(243,237,226,0.2)] bg-[#0f0f11] px-4 text-[12px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
            >
              <option value="newest">Sort: Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
            {(debouncedSearch || sizeFilter !== 'ALL' || colorFilter !== 'ALL' || inStockOnly || specialFilter !== 'all') && (
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex h-11 cursor-pointer items-center gap-1.5 border border-[rgba(216,195,154,0.3)] px-3.5 text-[11px] uppercase tracking-[0.12em] text-[#d8c39a] hover:bg-[rgba(216,195,154,0.08)]"
              >
                <X size={13} />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* Expanded Filter Controls */}
        {filtersOpen && (
          <div className="mt-4 grid grid-cols-1 gap-4 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5 sm:grid-cols-4">
            <div>
              <label className="block text-[10px] font-medium uppercase tracking-[0.16em] text-[#d8c39a]">
                Highlight
              </label>
              <select
                value={specialFilter}
                onChange={(e) => setSpecialFilter(e.target.value as typeof specialFilter)}
                className="mt-2 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#151518] px-3 text-[12px] text-[#f3ede2]"
              >
                <option value="all">All</option>
                <option value="new">New Arrivals</option>
                <option value="trending">Trending</option>
                <option value="featured">Featured</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-medium uppercase tracking-[0.16em] text-[#d8c39a]">
                Size
              </label>
              <select
                value={sizeFilter}
                onChange={(e) => setSizeFilter(e.target.value)}
                className="mt-2 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#151518] px-3 text-[12px] text-[#f3ede2]"
              >
                <option value="ALL">All Sizes</option>
                {availableSizes.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-medium uppercase tracking-[0.16em] text-[#d8c39a]">
                Colour
              </label>
              <select
                value={colorFilter}
                onChange={(e) => setColorFilter(e.target.value)}
                className="mt-2 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#151518] px-3 text-[12px] text-[#f3ede2]"
              >
                <option value="ALL">All Colours</option>
                {availableColors.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <label className="flex cursor-pointer items-end gap-2.5 pb-2 text-[13px] text-[#f3ede2]">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="h-4 w-4 accent-[#d8c39a]"
              />
              <span>In stock only</span>
            </label>
          </div>
        )}

        {/* Results */}
        {catalogError && (
          <div className="mt-10 border border-rose-500/40 bg-rose-500/10 p-6 text-center">
            <p className="m-0 text-[14px] text-rose-200">{catalogError}</p>
            <button
              type="button"
              onClick={refreshCatalog}
              className="btn-outline-luxury mt-4 inline-flex h-10 cursor-pointer items-center px-5 text-[11px] uppercase tracking-[0.12em]"
            >
              Retry
            </button>
          </div>
        )}

        {catalogLoading ? (
          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="animate-pulse border border-[rgba(243,237,226,0.08)] bg-[#0f0f11]">
                <div className="aspect-[4/5] w-full bg-[#16161a]" />
                <div className="space-y-2 p-4">
                  <div className="h-3 w-1/3 bg-[#1c1c21]" />
                  <div className="h-5 w-4/5 bg-[#1c1c21]" />
                  <div className="h-4 w-1/4 bg-[#1c1c21]" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="mt-12 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] px-6 py-16 text-center">
            <h2 className="font-display text-[28px] font-normal text-[#f3ede2]">
              No Published Products Found
            </h2>
            <p className="mx-auto mt-3 max-w-md text-[14px] leading-relaxed text-[#a69e90]">
              {products.length === 0
                ? 'Our online catalogue is currently being curated. Store admins can import the 18 original lookbook items as drafts inside the Admin Dashboard, confirm prices and stock, and publish them here.'
                : 'No items match your active search or filters. Clear filters to explore all available products.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {products.length > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="btn-champagne inline-flex h-11 cursor-pointer items-center px-6 text-[11px] font-semibold uppercase tracking-[0.14em]"
                >
                  Clear All Filters
                </button>
              )}
              <Link
                to="/#collections"
                className="btn-outline-luxury inline-flex h-11 items-center px-6 text-[11px] font-medium uppercase tracking-[0.14em]"
              >
                View Store Lookbook
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
