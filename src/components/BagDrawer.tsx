import { ArrowRight, Trash2, X } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { formatInr } from '../lib/format';
import { BackpackBagIcon } from './Header';

export function BagDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { cart, products, settings, updateCartQuantity, removeFromCart } = useStore();

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const enriched = useMemo(
    () =>
      cart.map((item) => {
        const product = products.find((p) => p.id === item.productId) || null;
        const variant = product?.variants?.find((v) => v.size === item.size);
        const stock = product ? (variant ? variant.stock : product.stockQuantity) : 0;
        const unitPrice = product?.priceInr || 0;
        return {
          ...item,
          product,
          stock,
          unitPrice,
          lineTotal: unitPrice * item.quantity,
        };
      }),
    [cart, products]
  );

  const subtotal = enriched.reduce((sum, i) => sum + i.lineTotal, 0);
  const qualifiesFree =
    (settings.freeShippingAboveInr || 0) > 0 && subtotal >= (settings.freeShippingAboveInr || 0);
  const shippingFee = enriched.length > 0 && !qualifiesFree ? settings.shippingFeeInr || 0 : 0;
  const total = subtotal + shippingFee;
  const hasUnavailable = enriched.some(
    (i) => !i.product || !i.product.isPublished || i.stock < i.quantity
  );

  if (!open) return null;

  return (
    <div
      className="ff-drawer-backdrop fixed inset-0 z-[150] flex justify-end bg-black/70 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ff-drawer-panel flex h-full w-full max-w-[430px] flex-col border-l border-[rgba(216,195,154,0.28)] bg-[#0b0b0d] text-[#f3ede2] shadow-[0_0_80px_rgba(0,0,0,0.8)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[rgba(243,237,226,0.12)] px-6 py-5">
          <div className="flex items-center gap-2.5">
            <span className="text-[#d8c39a]">
              <BackpackBagIcon size={19} />
            </span>
            <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">
              Your Bag
            </h2>
            <span className="border border-[rgba(216,195,154,0.3)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#d8c39a] tabular-nums">
              {cart.reduce((s, i) => s + i.quantity, 0)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.2)] bg-transparent text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {enriched.length === 0 ? (
            <div className="ff-empty-in flex h-full flex-col items-center justify-center text-center">
              <span className="text-[#d8c39a]/80">
                <BackpackBagIcon size={32} />
              </span>
              <p className="mt-4 font-display text-[22px] text-[#f3ede2]">Your bag is empty</p>
              <p className="mt-1.5 max-w-[260px] text-[13px] text-[#a69e90]">
                Explore published FORM &amp; FIT pieces and add your preferred sizes.
              </p>
              <Link
                to="/collections"
                onClick={onClose}
                className="btn-champagne mt-6 inline-flex h-10 items-center gap-2 px-6 text-[11px] font-semibold uppercase tracking-[0.12em]"
              >
                <span>Shop Collections</span>
                <ArrowRight size={13} />
              </Link>
            </div>
          ) : (
            <ul className="m-0 list-none space-y-4 p-0">
              {enriched.map((item) => (
                <li
                  key={item.id}
                  className="ff-panel-in flex gap-3.5 border-b border-[rgba(243,237,226,0.08)] pb-4 last:border-b-0"
                >
                  <Link
                    to={item.product ? `/products/${item.product.slug}` : '/collections'}
                    onClick={onClose}
                    className="h-24 w-20 shrink-0 overflow-hidden bg-[#151519]"
                  >
                    {item.product?.primaryImageUrl ? (
                      <img
                        src={item.product.primaryImageUrl}
                        alt={item.product.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] text-[#7f786b]">
                        N/A
                      </div>
                    )}
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to={item.product ? `/products/${item.product.slug}` : '/collections'}
                          onClick={onClose}
                          className="block truncate font-display text-[18px] text-[#f3ede2] hover:text-[#d8c39a]"
                        >
                          {item.product?.name || 'Unavailable Product'}
                        </Link>
                        <p className="m-0 mt-0.5 text-[11.5px] text-[#a69e90]">
                          Size {item.size}
                          {item.color ? ` · ${item.color}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        aria-label="Remove item"
                        className="cursor-pointer border-0 bg-transparent p-1 text-[#7f786b] hover:text-rose-300"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    {(!item.product || item.stock < item.quantity) && (
                      <p className="m-0 mt-1 text-[11px] text-amber-200">
                        {!item.product
                          ? 'No longer available.'
                          : `Only ${item.stock} left in stock.`}
                      </p>
                    )}

                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex h-8 items-center border border-[rgba(243,237,226,0.18)]">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                          className="h-full w-7 cursor-pointer border-0 bg-transparent text-[#f3ede2]"
                          aria-label="Decrease quantity"
                        >
                          −
                        </button>
                        <span className="min-w-[24px] text-center text-[11.5px] font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={item.stock > 0 && item.quantity >= item.stock}
                          onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                          className="h-full w-7 cursor-pointer border-0 bg-transparent text-[#f3ede2] disabled:opacity-30"
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>
                      <span className="text-[13.5px] font-semibold text-[#f3ede2] tabular-nums">
                        {formatInr(item.lineTotal)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer */}
        {enriched.length > 0 && (
          <div className="border-t border-[rgba(243,237,226,0.12)] bg-[#0f0f11] px-6 py-5">
            <dl className="m-0 space-y-2 text-[12.5px] tabular-nums">
              <div className="flex justify-between">
                <dt className="text-[#a69e90]">Subtotal</dt>
                <dd className="m-0 text-[#f3ede2]">{formatInr(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#a69e90]">Shipping</dt>
                <dd className="m-0 text-[#f3ede2]">
                  {shippingFee === 0 ? 'Free / Store Confirmed' : formatInr(shippingFee)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[rgba(243,237,226,0.08)] pt-2 text-[15px] font-semibold text-[#f3ede2]">
                <dt>Estimated Total</dt>
                <dd className="m-0">{formatInr(total)}</dd>
              </div>
            </dl>
            <p className="m-0 mt-2 text-[11px] text-[#7f786b]">
              Apply coupon codes during checkout. Totals are re-verified from the live database.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <Link
                to="/cart"
                onClick={onClose}
                className="btn-outline-luxury inline-flex h-11 items-center justify-center text-[11px] font-semibold uppercase tracking-[0.12em]"
              >
                View Bag
              </Link>
              <Link
                to={hasUnavailable ? '/cart' : '/checkout'}
                onClick={onClose}
                className={`btn-champagne inline-flex h-11 items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] ${
                  hasUnavailable ? 'opacity-60' : ''
                }`}
              >
                <span>Checkout</span>
                <ArrowRight size={13} />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
