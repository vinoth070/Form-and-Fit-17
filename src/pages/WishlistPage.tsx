import { Heart, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';

export function WishlistPage() {
  const { wishlist, products, toggleWishlist } = useStore();

  useEffect(() => {
    document.title = 'Wishlist — FORM & FIT';
  }, []);

  return (
    <div className="min-h-[75vh] bg-[#080809] px-6 py-12 sm:px-10 lg:px-14">
      <div className="mx-auto max-w-[1380px]">
        <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
          Saved Pieces
        </p>
        <h1 className="mt-2 font-display text-[clamp(2.2rem,4vw,3.4rem)] font-normal text-[#f3ede2]">
          Your Wishlist
        </h1>

        {wishlist.length === 0 ? (
          <div className="mt-10 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] px-6 py-16 text-center">
            <Heart size={28} strokeWidth={1.5} className="mx-auto text-[#d8c39a]" />
            <h2 className="mt-4 font-display text-[26px] font-normal text-[#f3ede2]">No saved items yet</h2>
            <p className="mt-2 text-[14px] text-[#a69e90]">
              Tap the heart icon on any product to save it for later.
            </p>
            <Link
              to="/collections"
              className="btn-champagne mt-6 inline-flex h-11 items-center px-7 text-[12px] font-semibold uppercase tracking-[0.12em]"
            >
              Browse Collections
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {wishlist.map((w) => {
              const product = products.find((p) => p.id === w.productId);
              if (!product) {
                return (
                  <div
                    key={w.productId}
                    className="flex flex-col justify-between border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5"
                  >
                    <div>
                      <p className="m-0 text-[10px] uppercase tracking-[0.16em] text-amber-200">Unavailable</p>
                      <p className="mt-2 text-[14px] text-[#a69e90]">
                        This product is currently unpublished or archived.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        toggleWishlist({ id: w.productId, slug: w.slug } as never).catch(() => {})
                      }
                      className="mt-4 inline-flex h-9 cursor-pointer items-center justify-center gap-2 border border-[rgba(243,237,226,0.2)] bg-transparent text-[11px] uppercase tracking-[0.12em] text-[#f3ede2] hover:border-rose-400 hover:text-rose-300"
                    >
                      <Trash2 size={13} />
                      <span>Remove</span>
                    </button>
                  </div>
                );
              }
              return <ProductCard key={product.id} product={product} />;
            })}
          </div>
        )}
      </div>
    </div>
  );
}
