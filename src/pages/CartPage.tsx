import { ArrowRight, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FreeAlterationBanner } from '../components/FreeAlterationBanner';
import { BackpackBagIcon } from '../components/Header';
import { useStore } from '../context/StoreContext';
import { formatInr } from '../lib/format';
import { ALTERATION_OPTIONS } from '../types/commerce';

export function CartPage() {
  const { cart, products, settings, updateCartQuantity, updateCartAlteration, removeFromCart } = useStore();
  const [editingAltId, setEditingAltId] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Shopping Bag — FORM & FIT';
  }, []);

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
    (i) => !i.product || !i.product.isPublished || i.product.isArchived || i.stock < i.quantity
  );

  return (
    <div className="min-h-[75vh] bg-[#080809] px-6 py-12 sm:px-10 lg:px-14">
      <div className="mx-auto max-w-[1200px]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              Bag Review
            </p>
            <h1 className="mt-2 font-display text-[clamp(2.2rem,4vw,3.4rem)] font-normal text-[#f3ede2]">
              Your Bag
            </h1>
          </div>
          {enriched.length > 0 && (
            <Link
              to="/collections"
              className="btn-outline-luxury inline-flex h-10 items-center px-5 text-[11px] font-medium uppercase tracking-[0.12em]"
            >
              Continue Shopping
            </Link>
          )}
        </div>

        {enriched.length === 0 ? (
          <div className="mt-10 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] px-6 py-16 text-center">
            <span className="inline-flex text-[#d8c39a]">
              <BackpackBagIcon size={30} />
            </span>
            <h2 className="mt-4 font-display text-[26px] font-normal text-[#f3ede2]">
              Your bag is empty
            </h2>
            <p className="mt-2 text-[14px] text-[#a69e90]">
              Explore published FORM &amp; FIT pieces to add them to your bag.
            </p>
            <Link
              to="/collections"
              className="btn-champagne mt-6 inline-flex h-11 items-center gap-2 px-7 text-[12px] font-semibold uppercase tracking-[0.12em]"
            >
              <span>Shop Collections</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        ) : (
          <div className="mt-8 space-y-6">
            <FreeAlterationBanner compact />
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_360px]">
              <div className="space-y-4">
              {enriched.map((item) => (
                <div
                  key={item.id}
                  className="flex gap-4 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-4 sm:gap-6 sm:p-5"
                >
                  <Link
                    to={item.product ? `/products/${item.product.slug}` : '/collections'}
                    className="h-28 w-22 shrink-0 overflow-hidden bg-[#16161a]"
                  >
                    {item.product?.primaryImageUrl ? (
                      <img
                        src={item.product.primaryImageUrl}
                        alt={item.product.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] text-[#7f786b]">N/A</div>
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <Link
                          to={item.product ? `/products/${item.product.slug}` : '/collections'}
                          className="font-display text-[21px] text-[#f3ede2] hover:text-[#d8c39a]"
                        >
                          {item.product?.name || 'Unavailable Product'}
                        </Link>
                        <p className="m-0 mt-1 text-[12px] text-[#a69e90]">
                          Size: <span className="text-[#f3ede2]">{item.size}</span>
                          {item.color ? ` · Colour: ${item.color}` : ''}
                        </p>
                        {!item.product && (
                          <p className="m-0 mt-1 text-[12px] text-rose-300">
                            No longer published. Please remove this item.
                          </p>
                        )}
                        {item.product && item.stock < item.quantity && (
                          <p className="m-0 mt-1 text-[12px] text-amber-200">
                            Only {item.stock} available in stock.
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        aria-label="Remove item"
                        className="cursor-pointer border-0 bg-transparent p-1 text-[#a69e90] hover:text-rose-300"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex h-9 items-center border border-[rgba(243,237,226,0.18)]">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                          className="h-full w-8 cursor-pointer border-0 bg-transparent text-[#f3ede2]"
                        >
                          −
                        </button>
                        <span className="min-w-[28px] text-center text-[12px] font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                          disabled={item.stock > 0 && item.quantity >= item.stock}
                          className="h-full w-8 cursor-pointer border-0 bg-transparent text-[#f3ede2] disabled:opacity-35"
                        >
                          +
                        </button>
                      </div>
                      <p className="m-0 text-[15px] font-semibold text-[#f3ede2] tabular-nums">
                        {formatInr(item.lineTotal)}
                      </p>
                    </div>

                    {/* Per-item Alteration Summary & Quick Edit */}
                    <div className="border-t border-[rgba(243,237,226,0.08)] pt-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                        <span className="text-[#a69e90]">
                          {(item.alterationTypes && item.alterationTypes.length > 0) || item.alterationNote ? (
                            <>
                              <strong className="text-[#d8c39a]">Alteration:</strong>{' '}
                              {[...(item.alterationTypes || []), item.alterationNote || '']
                                .filter(Boolean)
                                .join(' · ')}
                            </>
                          ) : (
                            'No alteration requested (free available on eligible items)'
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingAltId((cur) => (cur === item.id ? null : item.id))}
                          className="cursor-pointer border-0 bg-transparent p-0 text-[11px] uppercase tracking-[0.1em] text-[#d8c39a] hover:underline"
                        >
                          {editingAltId === item.id ? 'Done' : 'Edit Alteration'}
                        </button>
                      </div>
                      {editingAltId === item.id && (
                        <div className="mt-2.5 space-y-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            {ALTERATION_OPTIONS.map((opt) => {
                              const current = item.alterationTypes || [];
                              const active = current.includes(opt);
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => {
                                    const next = active
                                      ? current.filter((x) => x !== opt)
                                      : [...current, opt];
                                    updateCartAlteration(item.id, next, item.alterationNote || '').catch(() => {});
                                  }}
                                  className={`cursor-pointer border px-2.5 py-1 text-[11px] ${
                                    active
                                      ? 'border-[#d8c39a] bg-[#d8c39a]/20 text-[#d8c39a]'
                                      : 'border-[rgba(243,237,226,0.18)] bg-[#141418] text-[#c7c0b3]'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          <input
                            maxLength={400}
                            defaultValue={item.alterationNote || ''}
                            placeholder="Optional alteration note..."
                            onBlur={(e) => {
                              updateCartAlteration(
                                item.id,
                                item.alterationTypes || [],
                                e.target.value.trim().slice(0, 400)
                              ).catch(() => {});
                            }}
                            className="h-9 w-full border border-[rgba(243,237,226,0.18)] bg-[#141418] px-3 text-[12px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <aside className="h-fit border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-6">
              <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">
                Order Summary
              </h2>
              <dl className="mt-5 space-y-3 border-b border-[rgba(243,237,226,0.1)] pb-5 text-[13.5px] tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-[#a69e90]">Subtotal</dt>
                  <dd className="m-0 text-[#f3ede2]">{formatInr(subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#a69e90]">Shipping</dt>
                  <dd className="m-0 text-[#f3ede2]">
                    {shippingFee === 0 ? 'Free / Confirmed at Store' : formatInr(shippingFee)}
                  </dd>
                </div>
              </dl>
              <div className="mt-4 flex justify-between text-[17px] font-semibold text-[#f3ede2] tabular-nums">
                <span>Estimated Total</span>
                <span>{formatInr(total)}</span>
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-[#a69e90]">
                Final prices and stock are verified against the live database at checkout. Cash on
                Delivery is not available — online/manual UPI payment only.
              </p>

              {hasUnavailable && (
                <p className="mt-3 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">
                  Please adjust or remove unavailable items before checking out.
                </p>
              )}

              <Link
                to={hasUnavailable ? '#' : '/checkout'}
                onClick={(e) => {
                  if (hasUnavailable) e.preventDefault();
                }}
                className={`btn-champagne mt-5 inline-flex h-12 w-full items-center justify-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] ${
                  hasUnavailable ? 'pointer-events-none opacity-45' : ''
                }`}
              >
                <span>Proceed to Checkout</span>
                <ArrowRight size={14} />
              </Link>
            </aside>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
