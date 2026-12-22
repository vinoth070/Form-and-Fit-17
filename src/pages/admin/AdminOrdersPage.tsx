import { Download, Printer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { WhatsAppGlyph } from '../../components/Header';
import { useStore } from '../../context/StoreContext';
import { fetchAllOrdersAdmin, updateOrderAdmin } from '../../lib/firestoreService';
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppLink,
  downloadCsv,
  formatDateTime,
  formatInr,
  ORDER_STATUS_LABEL,
  orderStatusColor,
  PAYMENT_STATUS_LABEL,
  paymentStatusColor,
  safeTimestampMs,
} from '../../lib/format';
import type { OrderRecord, OrderStatus, PaymentStatus } from '../../types/commerce';

export function AdminOrdersPage() {
  const { canManageOrders } = useStore();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<OrderRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [editState, setEditState] = useState({
    orderStatus: 'placed' as OrderStatus,
    paymentStatus: 'not_started' as PaymentStatus,
    estimatedDeliveryText: '',
    trackingCarrier: '',
    trackingNumber: '',
    adminNote: '',
    customerMessage: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const list = await fetchAllOrdersAdmin();
      list.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
      setOrders(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canManageOrders) load();
    else setLoading(false);
  }, [canManageOrders]);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return orders;
    return orders.filter(
      (o) => o.orderStatus === statusFilter || o.paymentStatus === statusFilter
    );
  }, [orders, statusFilter]);

  const openOrder = (ord: OrderRecord) => {
    setSelected(ord);
    setNotice(null);
    setEditState({
      orderStatus: ord.orderStatus,
      paymentStatus: ord.paymentStatus,
      estimatedDeliveryText: ord.estimatedDeliveryText || '',
      trackingCarrier: ord.trackingCarrier || '',
      trackingNumber: ord.trackingNumber || '',
      adminNote: ord.adminNote || '',
      customerMessage: '',
    });
  };

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    setNotice(null);
    try {
      await updateOrderAdmin({ order: selected, ...editState });
      setNotice('Order updated and customer timeline recorded.');
      await load();
      setSelected((prev) => (prev ? { ...prev, ...editState } : null));
    } finally {
      setSaving(false);
    }
  };

  if (!canManageOrders) {
    return <p className="text-[14px] text-rose-200">Your role does not include order management permissions.</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-5">
        <div>
          <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">Fulfilment</p>
          <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Orders Management</h1>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              `orders-${new Date().toISOString().slice(0, 10)}.csv`,
              ['OrderNumber', 'Customer', 'Phone', 'TotalINR', 'PaymentStatus', 'OrderStatus', 'EstimatedDelivery', 'UTR'],
              orders.map((o) => [
                o.publicOrderNumber,
                o.customerName,
                o.customerPhone,
                o.totalInr,
                o.paymentStatus,
                o.orderStatus,
                o.estimatedDeliveryText || '',
                o.latestUtr || '',
              ])
            )
          }
          className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] uppercase tracking-[0.12em]"
        >
          <Download size={13} />
          <span>Export Orders CSV</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { k: 'all', label: 'All' },
          { k: 'reference_submitted', label: 'UTR Submitted' },
          { k: 'verified', label: 'Verified Paid' },
          { k: 'rejected', label: 'Rejected' },
          { k: 'preparing', label: 'Preparing' },
          { k: 'shipped', label: 'Shipped' },
          { k: 'delivered', label: 'Delivered' },
          { k: 'cancelled', label: 'Cancelled' },
        ].map((f) => (
          <button
            key={f.k}
            type="button"
            onClick={() => setStatusFilter(f.k)}
            className={`h-9 cursor-pointer border px-3 text-[10.5px] uppercase tracking-[0.12em] ${
              statusFilter === f.k ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]' : 'border-[rgba(243,237,226,0.18)] text-[#d4cec3]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Loading orders...</p>
      ) : filtered.length === 0 ? (
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-10 text-center text-[14px] text-[#a69e90]">
          No orders match this filter.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
          <table className="w-full min-w-[820px] border-collapse text-left text-[13px]">
            <thead className="bg-[#141418] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Order Status</th>
                <th className="px-4 py-3">Delivery Est.</th>
                <th className="px-4 py-3 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(243,237,226,0.08)]">
              {filtered.map((o) => (
                <tr key={o.id} className="bg-[#0f0f11] hover:bg-[#141418]">
                  <td className="px-4 py-3">
                    <p className="m-0 font-semibold text-[#f3ede2]">{o.publicOrderNumber}</p>
                    <p className="m-0 text-[11px] text-[#7f786b]">{formatDateTime(o.createdAt)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="m-0 text-[#f3ede2]">{o.customerName}</p>
                    <p className="m-0 text-[11px] text-[#a69e90]">{o.customerPhone}</p>
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-nums text-[#f3ede2]">{formatInr(o.totalInr)}</td>
                  <td className="px-4 py-3">
                    <span className={`border px-2 py-0.5 text-[10px] uppercase ${paymentStatusColor(o.paymentStatus)}`}>
                      {PAYMENT_STATUS_LABEL[o.paymentStatus]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`border px-2 py-0.5 text-[10px] uppercase ${orderStatusColor(o.orderStatus)}`}>
                      {ORDER_STATUS_LABEL[o.orderStatus]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[12px] text-[#a69e90]">{o.estimatedDeliveryText || 'Not set'}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openOrder(o)}
                      className="cursor-pointer border border-[rgba(216,195,154,0.4)] bg-transparent px-3 py-1.5 text-[11px] uppercase tracking-[0.1em] text-[#d8c39a]"
                    >
                      Open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Order Detail Panel */}
      {selected && (
        <div className="border border-[rgba(216,195,154,0.36)] bg-[#0f0f11] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(243,237,226,0.12)] pb-4">
            <div>
              <h2 className="m-0 font-display text-[28px] font-normal text-[#f3ede2]">
                {selected.publicOrderNumber}
              </h2>
              <p className="m-0 text-[12.5px] text-[#a69e90]">
                {selected.customerName} · {selected.customerPhone} · {selected.customerEmail}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={buildWhatsAppLink(selected.customerPhone, buildOrderWhatsAppMessage(selected))}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-whatsapp inline-flex h-9 items-center gap-1.5 px-3 text-[11px] font-semibold"
              >
                <WhatsAppGlyph size={13} />
                <span>Message Customer</span>
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-outline-luxury inline-flex h-9 cursor-pointer items-center gap-1.5 px-3 text-[11px]"
              >
                <Printer size={13} />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="btn-outline-luxury h-9 cursor-pointer px-3 text-[11px]"
              >
                Close
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-3 text-[13px]">
              <p className="m-0 text-[11px] uppercase tracking-[0.16em] text-[#d8c39a]">Shipping Address</p>
              <p className="m-0 text-[#c7c0b3]">
                {selected.shippingAddress.recipientName} — {selected.shippingAddress.addressLine1}
                {selected.shippingAddress.addressLine2 ? `, ${selected.shippingAddress.addressLine2}` : ''}
                , {selected.shippingAddress.city}, {selected.shippingAddress.district}, {selected.shippingAddress.state} – {selected.shippingAddress.postalCode}
              </p>
              <p className="m-0 pt-2 text-[11px] uppercase tracking-[0.16em] text-[#d8c39a]">Items</p>
              <ul className="m-0 list-none space-y-1.5 p-0">
                {selected.items.map((i, idx) => (
                  <li key={idx} className="flex justify-between border-b border-[rgba(243,237,226,0.08)] pb-1">
                    <span>{i.name} ({i.size}) × {i.quantity}</span>
                    <span className="tabular-nums">{formatInr(i.lineTotalInr)}</span>
                  </li>
                ))}
              </ul>
              <p className="m-0 text-[15px] font-semibold text-[#f3ede2]">Total: {formatInr(selected.totalInr)}</p>
              {selected.latestUtr && (
                <p className="m-0 text-[12.5px] text-amber-200">Latest Submitted UTR: {selected.latestUtr}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">Order Status</label>
                <select
                  value={editState.orderStatus}
                  onChange={(e) => setEditState({ ...editState, orderStatus: e.target.value as OrderStatus })}
                  className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                >
                  {Object.entries(ORDER_STATUS_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">Payment Status</label>
                <select
                  value={editState.paymentStatus}
                  onChange={(e) => setEditState({ ...editState, paymentStatus: e.target.value as PaymentStatus })}
                  className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                >
                  {Object.entries(PAYMENT_STATUS_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">Estimated Delivery Date / Text</label>
                <input
                  placeholder="e.g. 26 Dec – 28 Dec 2026"
                  value={editState.estimatedDeliveryText}
                  onChange={(e) => setEditState({ ...editState, estimatedDeliveryText: e.target.value })}
                  className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                />
              </div>
              <div>
                <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">Courier / Carrier</label>
                <input
                  value={editState.trackingCarrier}
                  onChange={(e) => setEditState({ ...editState, trackingCarrier: e.target.value })}
                  className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                />
              </div>
              <div>
                <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">Tracking Number</label>
                <input
                  value={editState.trackingNumber}
                  onChange={(e) => setEditState({ ...editState, trackingNumber: e.target.value })}
                  className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">Customer-Visible Update Message</label>
                <input
                  placeholder="Shown in customer My Orders timeline"
                  value={editState.customerMessage}
                  onChange={(e) => setEditState({ ...editState, customerMessage: e.target.value })}
                  className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                />
              </div>
              {notice && <p className="m-0 text-[12.5px] text-emerald-300 sm:col-span-2">{notice}</p>}
              <div className="sm:col-span-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="btn-champagne inline-flex h-11 cursor-pointer items-center px-6 text-[11px] font-semibold uppercase tracking-[0.12em]"
                >
                  {saving ? 'Updating...' : 'Save Order Update'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
