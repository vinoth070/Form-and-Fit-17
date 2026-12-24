import { Heart, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { formatInr } from '../lib/format';
import type { ProductRecord } from '../types/commerce';

export function ProductCard({ product }: { product: ProductRecord }) {
  const { isInWishlist, toggleWishlist, ratingByProduct } = useStore();
  const saved = isInWishlist(product.id);
  const rating = ratingByProduct[product.id];
  const imageUrl = product.primaryImageUrl || product.images?.[0]?.url || '';
  const hasDiscount =
    product.compareAtPriceInr && product.compareAtPriceInr > product.priceInr;

  return (
    <article className="group flex flex-col border border-[rgba(243,237,226,0.1)] bg-[#0f0f11] transition-colors hover:border-[rgba(216,195,154,0.45)]">
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#151518]">
        <Link to={`/products/${product.slug}`} className="block h-full w-full">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={product.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[11px] uppercase tracking-[0.18em] text-[#7f786b]">
              No Image
            </div>
          )}
        </Link>

        {/* Minimal Status Markers */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {product.stockStatus === 'out_of_stock' && (
            <span className="border border-rose-500/45 bg-black/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-rose-300">
              Sold Out
            </span>
          )}
          {product.stockStatus === 'low_stock' && (
            <span className="border border-amber-400/45 bg-black/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-200">
              Low Stock
            </span>
          )}
          {product.isNewArrival && product.stockStatus !== 'out_of_stock' && (
            <span className="border border-[rgba(216,195,154,0.45)] bg-black/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
              New
            </span>
          )}
          {product.isTrending && !product.isNewArrival && product.stockStatus !== 'out_of_stock' && (
            <span className="border border-[rgba(243,237,226,0.28)] bg-black/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#f3ede2]">
              Trending
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            toggleWishlist(product).catch(() => {});
          }}
          aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className={`absolute right-3 top-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition-colors ${
            saved
              ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
              : 'border-[rgba(243,237,226,0.28)] bg-black/70 text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]'
          }`}
        >
          <Heart size={15} strokeWidth={1.7} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <Link to={`/products/${product.slug}`} className="no-underline">
          <p className="m-0 text-[10px] font-medium uppercase tracking-[0.18em] text-[#d8c39a]">
            {product.categoryName}
          </p>
          <h3 className="mt-1.5 m-0 font-display text-[21px] font-normal leading-snug text-[#f3ede2] transition-colors group-hover:text-[#d8c39a]">
            {product.name}
          </h3>
        </Link>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 tabular-nums">
          <div className="flex items-baseline gap-2">
            <span className="text-[15px] font-semibold text-[#f3ede2]">
              {product.priceInr > 0 ? formatInr(product.priceInr) : 'Price on enquiry'}
            </span>
            {hasDiscount && product.compareAtPriceInr && (
              <span className="text-[12px] text-[#7f786b] line-through">
                {formatInr(product.compareAtPriceInr)}
              </span>
            )}
          </div>

          {rating && rating.count > 0 ? (
            <Link
              to={`/products/${product.slug}#write-review`}
              aria-label={`Rated ${rating.average.toFixed(1)} out of 5 based on ${rating.count} reviews`}
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#d8c39a] no-underline hover:underline"
            >
              <Star size={12} fill="currentColor" aria-hidden="true" />
              <span>{rating.average.toFixed(1)}</span>
              <span className="text-[#8f8779]">({rating.count})</span>
            </Link>
          ) : (
            <Link
              to={`/products/${product.slug}#write-review`}
              className="text-[10.5px] uppercase tracking-[0.08em] text-[#8f8779] no-underline hover:text-[#d8c39a]"
            >
              Write Review
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
