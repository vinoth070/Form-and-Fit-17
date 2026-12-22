import { ArrowLeft, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { WhatsAppGlyph } from '../components/Header';
import { useStore } from '../context/StoreContext';
import { fetchOrderByPublicNumber, fetchOrderTimeline } from '../lib/firestoreService';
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
import type { OrderRecord, OrderTimelineEvent } from '../types/commerce';

export function OrderDetailCustomerPage() {
  const { publicOrderNumber } = useParams<{ publicOrderNumber: string }>();
  const { user, settings, isAnyStaff } = useStore();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [timeline, setTimeline] = useState<OrderTimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || !publicOrderNumber) {
      setLoading(false);
      return;
    }
    fetchOrderByPublicNumber(publicOrderNumber, user.uid, isAnyStaff)
      .then(async (ord) => {
        setOrder(ord);
        if (ord) {
          const evs = await fetchOrderTimeline(ord.id, isAnyStaff);
          evs.sort((a, b) => safeTimestampMs(a.createdAt) - safeTimestampMs(b.createdAt));
          setTimeline(evs);
        }
      })
      .finally(() => setLoading(false));
  }, [publicOrderNumber, user, isAnyStaff]);

  if (loading) {
    return <div className="flex min-h-[65vh] items-center justify-center bg-[#080809] text-[#a69e90]">Loading order...</div>;
  }

  if (!order) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center bg-[#080809] px-6 text-center">
        <h1 className="font-display text-[32px] font-normal text-[#f3ede2]">Order Not Found</h1>
        <p className="mt-2 text-[14px] text-[#a69e90]">Sign in with the account that placed this order.</p>
        <Link to="/account/orders" className="btn-champagne mt-5 inline-flex h-10 items-center px-6 text-[11px] font-semibold uppercase tracking-[0.12em]">
          Back to My Orders
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-[75vh] bg-[#080809] px-6 py-12 sm:px-10 lg:px-14">
      <div className="mx-auto max-w-[1000px]">
        <Link to="/account/orders" className="inline-flex items-center gap-2 text-[12px] uppercase tracking-[0.14em] text-[#d8c39a] hover:underline">
          <ArrowLeft size={14} />
          <span>My Orders</span>
        </Link>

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
                <li key={idx} className="flex justify-between gap-2 text-[13px]">
                  <span className="text-[#f3ede2]">
                    {item.name} ({item.size}) × {item.quantity}
                  </span>
                  <span className="tabular-nums text-[#f3ede2]">{formatInr(item.lineTotalInr)}</span>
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
