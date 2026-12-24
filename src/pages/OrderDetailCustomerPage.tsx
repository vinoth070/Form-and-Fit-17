import { ArrowLeft, Check, ShoppingBag, Star, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { WhatsAppGlyph } from '../components/Header';
import { useStore } from '../context/StoreContext';
import {
  fetchOrderByPublicNumber,
  subscribeOrderDoc,
  subscribeOrderTimeline,
} from '../lib/firestoreService';
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppLink,
  formatDateTime,
  formatInr,
  ORDER_STATUS_LABEL,
  orderStatusColor,
  PAYMENT_STATUS_LABEL,
  paymentStatusColor,
  safeTimestampMs,
} from '../lib/format';
import type { OrderRecord, OrderStatus, OrderTimelineEvent } from '../types/commerce';

const PROGRESS_STAGES: Array<{ key: string; label: string }> = [
  { key: 'placed', label: 'Placed' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'shipped', label: 'Shipped / Out for Delivery' },
  { key: 'delivered', label: 'DELIVERED' },
];

function getStageIndex(status: OrderStatus): number {
  if (status === 'placed') return 0;
  if (status === 'accepted') return 1;
  if (status === 'preparing') return 2;
  if (status === 'shipped' || status === 'out_for_delivery') return 3;
  if (status === 'delivered') return 4;
  return -1;
}

export function OrderDetailCustomerPage() {
  const { publicOrderNumber } = useParams<{ publicOrderNumber: string }>();
  const { user, authReady, settings, isAnyStaff } = useStore();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [timeline, setTimeline] = useState<OrderTimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [liveWarning, setLiveWarning] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    if (!user || !publicOrderNumber) {
      setOrder(null);
      setTimeline([]);
      setLoading(false);
      return;
    }
    let active = true;
    let unsubOrder: (() => void) | null = null;
    let unsubTimeline: (() => void) | null = null;
    setLoading(true);
    setLiveWarning(false);

    fetchOrderByPublicNumber(publicOrderNumber, user.uid, isAnyStaff)
      .then((ord) => {
        if (!active) return;
        setOrder(ord);
        if (ord) {
          unsubOrder = subscribeOrderDoc(
            ord.id,
            (nextOrd) => {
              if (!active) return;
              if (nextOrd) {
                setOrder(nextOrd);
                setLiveWarning(false);
              }
            },
            () => {
              if (active) setLiveWarning(true);
            }
          );
          unsubTimeline = subscribeOrderTimeline(
            ord.id,
            isAnyStaff,
            (evs) => {
              if (!active) return;
              evs.sort((a, b) => safeTimestampMs(a.createdAt) - safeTimestampMs(b.createdAt));
              setTimeline(evs);
            },
            () => {
              if (active) setLiveWarning(true);
            }
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      unsubOrder?.();
      unsubTimeline?.();
    };
  }, [publicOrderNumber, user, authReady, isAnyStaff]);

  if (!authReady || loading) {
    return <div className="flex min-h-[65vh] items-center justify-center bg-[#080809] text-[#a69e90]">Loading order...</div>;
  }

  if (!order) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center bg-[#080809] px-6 text-center">
        <h1 className="font-display text-[32px] font-normal text-[#f3ede2]">Order Not Found</h1>
        <p className="mt-2 text-[14px] text-[#a69e90]">Sign in with the account that placed this order.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Link to="/account/orders" className="btn-champagne inline-flex h-10 items-center px-6 text-[11px] font-semibold uppercase tracking-[0.12em]">
            Back to My Orders
          </Link>
          <Link to="/collections" className="btn-outline-luxury inline-flex h-10 items-center px-6 text-[11px] font-semibold uppercase tracking-[0.12em]">
            Shop Collections
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[75vh] bg-[#080809] px-6 py-12 sm:px-10 lg:px-14">
      <div className="mx-auto max-w-[1000px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/account/orders" className="inline-flex items-center gap-2 text-[12px] uppercase tracking-[0.14em] text-[#d8c39a] hover:underline">
            <ArrowLeft size={14} />
            <span>My Orders</span>
          </Link>
          <Link to="/collections" className="inline-flex items-center gap-1.5 text-[11.5px] uppercase tracking-[0.14em] text-[#c7c0b3] hover:text-[#d8c39a]">
            <ShoppingBag size={13} />
            <span>Continue Shopping</span>
          </Link>
        </div>

        {liveWarning && (
          <p role="status" className="mt-4 border border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-[12px] text-amber-200">
            Showing the last synced order state. Live updates will resume automatically when your connection stabilizes.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-6">
          <div>
            <h1 className="m-0 font-display text-[34px] font-normal text-[#f3ede2]">{order.publicOrderNumber}</h1>
            <p className="m-0 mt-1 text-[13px] text-[#a69e90]">Placed {formatDateTime(order.createdAt)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className={`border px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] ${paymentStatusColor(order.paymentStatus)}`}>
              {PAYMENT_STATUS_LABEL[order.paymentStatus]}
            </span>
            <span className={`border px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] ${orderStatusColor(order.orderStatus)}`}>
              {ORDER_STATUS_LABEL[order.orderStatus]}
            </span>
          </div>
        </div>

        {/* 4+1 Stage Progress Tracker */}
        {order.orderStatus !== 'cancelled' && (
          <div className="mt-6 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] px-5 py-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              {PROGRESS_STAGES.map((stage, idx) => {
                const activeIdx = getStageIndex(order.orderStatus);
                const done = activeIdx >= idx;
                const current = activeIdx === idx;
                return (
                  <div key={stage.key} className="relative flex flex-1 items-center gap-3 sm:flex-col sm:text-center">
                    <div
                      className={`z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold transition-colors ${
                        done
                          ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
                          : 'border-[rgba(243,237,226,0.24)] bg-[#141418] text-[#7f786b]'
                      } ${current ? 'ring-2 ring-[#d8c39a]/35 ring-offset-2 ring-offset-[#0f0f11]' : ''}`}
                    >
                      {done ? <Check size={14} strokeWidth={2.5} /> : idx + 1}
                    </div>
                    <span
                      className={`text-[11px] uppercase tracking-[0.12em] ${
                        done ? 'font-semibold text-[#f3ede2]' : 'text-[#7f786b]'
                      }`}
                    >
                      {stage.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-5">
          <div className="flex items-start gap-3">
            <Truck size={18} className="mt-0.5 text-[#d8c39a]" />
            <div>
              <p className="m-0 text-[13.5px] font-semibold text-[#f3ede2]">
                {order.estimatedDeliveryText
                  ? `Estimated delivery: ${order.estimatedDeliveryText}`
                  : 'Delivery estimate will be updated by the store.'}
              </p>
              {order.trackingNumber && (
                <p className="m-0 mt-1 text-[12px] text-[#a69e90]">
                  Tracking: {order.trackingCarrier ? `${order.trackingCarrier} — ` : ''}{order.trackingNumber}
                </p>
              )}
              {order.alterationNote && (
                <p className="m-0 mt-1.5 border-l-2 border-[#d8c39a] pl-2.5 text-[12px] text-[#d4cec3]">
                  <strong className="text-[#d8c39a]">Alteration Request:</strong> {order.alterationNote}
                </p>
              )}
              {order.rejectionReason && order.paymentStatus === 'rejected' && (
                <p className="m-0 mt-1 text-[12px] text-rose-300">
                  Payment Rejection Reason: {order.rejectionReason}
                </p>
              )}
            </div>
          </div>
          <a
            href={buildWhatsAppLink(settings.whatsappNumber, buildOrderWhatsAppMessage(order))}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-whatsapp inline-flex h-10 items-center gap-2 px-4 text-[11px] font-semibold uppercase tracking-[0.1em]"
          >
            <WhatsAppGlyph size={14} />
            <span>Help on WhatsApp</span>
          </a>
        </div>

        {order.orderStatus === 'delivered' && order.items.some((it) => Boolean(it.slug)) && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border border-emerald-500/35 bg-emerald-500/10 p-5">
            <div className="flex items-start gap-3">
              <Star size={18} className="mt-0.5 shrink-0 text-[#d8c39a]" fill="currentColor" />
              <div>
                <p className="m-0 text-[13.5px] font-semibold text-[#f3ede2]">
                  Your order has been delivered
                </p>
                <p className="m-0 mt-0.5 text-[12.5px] text-[#c7c0b3]">
                  Share a rating and quick review for the items you received.
                </p>
              </div>
            </div>
            <Link
              to={`/products/${order.items.find((it) => Boolean(it.slug))!.slug}#write-review`}
              className="btn-champagne inline-flex h-10 items-center gap-2 px-5 text-[11px] font-semibold uppercase tracking-[0.12em]"
            >
              <Star size={13} />
              <span>Write a Review</span>
            </Link>
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_340px]">
          <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
            <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">Order Timeline</h2>
            {timeline.length === 0 ? (
              <p className="mt-4 text-[13px] text-[#a69e90]">No status updates recorded yet.</p>
            ) : (
              <ol className="mt-5 space-y-5 border-l border-[rgba(216,195,154,0.3)] pl-5">
                {timeline.map((ev) => (
                  <li key={ev.id} className="relative">
                    <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#d8c39a]" />
                    <p className="m-0 text-[13px] font-semibold text-[#f3ede2]">{ev.message}</p>
                    <p className="m-0 mt-1 text-[11.5px] text-[#a69e90]">{formatDateTime(ev.createdAt)}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <aside className="h-fit border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
            <h2 className="m-0 font-display text-[22px] font-normal text-[#f3ede2]">Items</h2>
            <ul className="mt-4 space-y-3 border-b border-[rgba(243,237,226,0.1)] pb-4">
              {order.items.map((item, idx) => (
                <li key={idx} className="space-y-1 text-[13px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#f3ede2]">
                      {item.name} ({item.size}) × {item.quantity}
                    </span>
                    <span className="tabular-nums text-[#f3ede2]">{formatInr(item.lineTotalInr)}</span>
                  </div>
                  {order.orderStatus === 'delivered' && item.slug && (
                    <Link
                      to={`/products/${item.slug}#write-review`}
                      className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.1em] text-[#d8c39a] hover:underline"
                    >
                      <Star size={11} />
                      <span>Write a Review →</span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-between text-[16px] font-semibold text-[#f3ede2] tabular-nums">
              <span>Total</span>
              <span>{formatInr(order.totalInr)}</span>
            </div>
            {order.paymentStatus !== 'verified' && (
              <Link
                to={`/order-confirmation/${order.publicOrderNumber}`}
                className="btn-champagne mt-5 inline-flex h-10 w-full items-center justify-center text-[11px] font-semibold uppercase tracking-[0.12em]"
              >
                Payment &amp; UTR Details
              </Link>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
