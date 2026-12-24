import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  MessageSquare,
  Printer,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { WhatsAppGlyph } from '../../components/Header';
import { useStore } from '../../context/StoreContext';
import {
  fetchAllOrdersAdmin,
  fetchAllPaymentSubmissionsAdmin,
  reviewPaymentSubmission,
  subscribeAllOrdersAdmin,
  subscribeOrderTimeline,
  updateOrderAdmin,
} from '../../lib/firestoreService';
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppLink,
  downloadCsv,
  exportOrdersPdfReport,
  formatDateTime,
  formatInr,
  ORDER_STATUS_LABEL,
  orderStatusColor,
  PAYMENT_STATUS_LABEL,
  paymentStatusColor,
  safeTimestampMs,
} from '../../lib/format';
import type {
  OrderRecord,
  OrderStatus,
  OrderTimelineEvent,
  PaymentStatus,
  PaymentSubmissionRecord,
} from '../../types/commerce';

const FILTER_OPTIONS: Array<{ k: string; label: string }> = [
  { k: 'all', label: 'All' },
  { k: 'placed', label: 'Placed' },
  { k: 'accepted', label: 'Accepted' },
  { k: 'preparing', label: 'Preparing' },
  { k: 'shipped', label: 'Shipped' },
  { k: 'out_for_delivery', label: 'Out for Delivery' },
  { k: 'delivered', label: 'Delivered' },
  { k: 'cancelled', label: 'Cancelled' },
  { k: 'pending_review', label: 'Pending Review' },
  { k: 'verified', label: 'Verified Paid' },
  { k: 'rejected', label: 'Rejected' },
];

export function AdminOrdersPage() {
  const { canManageOrders } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [submissions, setSubmissions] = useState<PaymentSubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || 'all');
  const [selected, setSelected] = useState<OrderRecord | null>(null);
  const [timeline, setTimeline] = useState<OrderTimelineEvent[]>([]);
  const [saving, setSaving] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editState, setEditState] = useState({
    orderStatus: 'placed' as OrderStatus,
    paymentStatus: 'not_started' as PaymentStatus,
    estimatedDeliveryText: '',
    trackingCarrier: '',
    trackingNumber: '',
    adminNote: '',
    customerMessage: '',
  });

  const refreshSubmissions = useCallback(async () => {
    try {
      const subs = await fetchAllPaymentSubmissionsAdmin();
      subs.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
      setSubmissions(subs);
    } catch {
      // Non-fatal background refresh
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, subs] = await Promise.all([
        fetchAllOrdersAdmin(),
        fetchAllPaymentSubmissionsAdmin(),
      ]);
      list.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
      subs.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
      setOrders(list);
      setSubmissions(subs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const paramStatus = searchParams.get('status');
    setStatusFilter(paramStatus || 'all');
  }, [searchParams]);

  // Real-time orders subscription for live admin console updates
  useEffect(() => {
    if (!canManageOrders) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void refreshSubmissions();
    const unsub = subscribeAllOrdersAdmin(
      (list) => {
        list.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
        setOrders(list);
        setSelected((prev) => (prev ? list.find((o) => o.id === prev.id) || prev : null));
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Unable to stream live orders.');
        void load();
      }
    );
    return () => unsub();
  }, [canManageOrders, load, refreshSubmissions]);

  // Subscribe to selected order timeline while the detail drawer/modal is open
  useEffect(() => {
    if (!selected) {
      setTimeline([]);
      return;
    }
    const unsub = subscribeOrderTimeline(selected.id, true, (evs) => {
      evs.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
      setTimeline(evs);
    });
    return () => unsub();
  }, [selected?.id]);

  // Modal accessibility: Escape closes modal + body scroll lock
  useEffect(() => {
    if (!selected) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selected]);

  const countsByFilter = useMemo(() => {
    const map: Record<string, number> = { all: orders.length };
    for (const o of orders) {
      map[o.orderStatus] = (map[o.orderStatus] || 0) + 1;
      map[o.paymentStatus] = (map[o.paymentStatus] || 0) + 1;
    }
    return map;
  }, [orders]);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return orders;
    return orders.filter(
      (o) => o.orderStatus === statusFilter || o.paymentStatus === statusFilter
    );
  }, [orders, statusFilter]);

  const selectedSubmission = useMemo(() => {
    if (!selected) return null;
    return submissions.find((s) => s.orderId === selected.id) || null;
  }, [selected, submissions]);

  const openOrder = (ord: OrderRecord) => {
    setSelected(ord);
    setNotice(null);
    setError(null);
    setReviewNote('');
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
    const savedOrderNum = selected.publicOrderNumber;
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      await updateOrderAdmin({ order: selected, ...editState });
      await refreshSubmissions();
      setNotice(`Order ${savedOrderNum} updated and customer timeline recorded.`);
      setSelected(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update order.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPaymentReview = async (decision: 'verified' | 'rejected') => {
    if (!selected) return;
    if (decision === 'rejected' && !reviewNote.trim()) {
      setError('Please enter a review reason before rejecting a payment.');
      return;
    }
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      if (selectedSubmission) {
        await reviewPaymentSubmission({
          submission: selectedSubmission,
          order: selected,
          decision,
          note: reviewNote.trim(),
        });
      } else {
        await updateOrderAdmin({
          order: selected,
          paymentStatus: decision,
          customerMessage:
            decision === 'verified'
              ? `Payment verified by store team.${reviewNote.trim() ? ` Note: ${reviewNote.trim()}` : ''}`
              : `Payment verification rejected. Reason: ${reviewNote.trim()}`,
        });
      }
      setNotice(
        decision === 'verified'
          ? `Payment manually verified for ${selected.publicOrderNumber}.`
          : `Payment rejected for ${selected.publicOrderNumber}.`
      );
      setEditState((prev) => ({ ...prev, paymentStatus: decision }));
      setSelected((prev) => (prev ? { ...prev, paymentStatus: decision } : null));
      setReviewNote('');
      await refreshSubmissions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to review payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = (subset: OrderRecord[], label: string) => {
    if (subset.length === 0) {
      setError('There are no orders to export for this selection.');
      return;
    }
    const ok = exportOrdersPdfReport(subset, label);
    if (!ok) {
      setError('Unable to open print preview for PDF export in this browser context.');
    }
  };

  if (!canManageOrders) {
    return (
      <p className="text-[14px] text-rose-200">
        Your role does not include order management permissions.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-5">
        <div>
          <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">Fulfilment</p>
          <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">
            Orders Management
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/support"
            className="btn-outline-luxury inline-flex h-10 items-center gap-2 px-4 text-[11px] uppercase tracking-[0.12em]"
          >
            <MessageSquare size={13} />
            <span>Support Inbox</span>
          </Link>
          <button
            type="button"
            onClick={() =>
              handleExportPdf(
                filtered,
                statusFilter === 'all'
                  ? 'All Orders Report'
                  : `Filtered Orders (${statusFilter.replace(/_/g, ' ')})`
              )
            }
            className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] uppercase tracking-[0.12em]"
          >
            <FileText size={13} />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `orders-${new Date().toISOString().slice(0, 10)}.csv`,
                [
                  'OrderNumber',
                  'Customer',
                  'Phone',
                  'TotalINR',
                  'PaymentStatus',
                  'OrderStatus',
                  'EstimatedDelivery',
                  'UTR',
                ],
                filtered.map((o) => [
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
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Compact Status Filter Bar */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter orders by status">
        {FILTER_OPTIONS.map((f) => {
          const count = countsByFilter[f.k] || 0;
          const active = statusFilter === f.k;
          return (
            <button
              key={f.k}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setStatusFilter(f.k);
                if (f.k === 'all') setSearchParams({});
                else setSearchParams({ status: f.k });
              }}
              className={`h-9 cursor-pointer border px-3 text-[10.5px] uppercase tracking-[0.12em] transition-colors ${
                active
                  ? 'border-[#d8c39a] bg-[#d8c39a] font-semibold text-[#0b0b0c]'
                  : 'border-[rgba(243,237,226,0.18)] bg-[#0f0f11] text-[#d4cec3] hover:border-[#d8c39a]/60'
              }`}
            >
              {f.label} <span className="opacity-75">({count})</span>
            </button>
          );
        })}
      </div>

      {notice && !selected && (
        <p
          role="status"
          className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-[13px] text-emerald-200"
        >
          {notice}
        </p>
      )}
      {error && !selected && (
        <p
          role="alert"
          className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200"
        >
          {error}
        </p>
      )}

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
              {filtered.map((o) => {
                const isSelected = selected?.id === o.id;
                return (
                  <tr
                    key={o.id}
                    className={`transition-colors ${
                      isSelected ? 'bg-[#1a1814]' : 'bg-[#0f0f11] hover:bg-[#141418]'
                    }`}
                  >
                    <td className="px-4 py-3">
                      <p className="m-0 font-semibold text-[#f3ede2]">{o.publicOrderNumber}</p>
                      <p className="m-0 text-[11px] text-[#7f786b]">{formatDateTime(o.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="m-0 text-[#f3ede2]">{o.customerName}</p>
                      <p className="m-0 text-[11px] text-[#a69e90]">{o.customerPhone}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums text-[#f3ede2]">
                      {formatInr(o.totalInr)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`border px-2 py-0.5 text-[10px] uppercase ${paymentStatusColor(
                          o.paymentStatus
                        )}`}
                      >
                        {PAYMENT_STATUS_LABEL[o.paymentStatus]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`border px-2 py-0.5 text-[10px] uppercase ${orderStatusColor(
                          o.orderStatus
                        )}`}
                      >
                        {ORDER_STATUS_LABEL[o.orderStatus]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#a69e90]">
                      {o.estimatedDeliveryText || 'Not set'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openOrder(o)}
                        className="cursor-pointer border border-[rgba(216,195,154,0.45)] bg-transparent px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-[#d8c39a] transition-colors hover:bg-[#d8c39a] hover:text-[#0b0b0c]"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Order Detail Modal / Drawer (always opens immediately inside the viewport) */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-3 sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-detail-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <div className="my-auto w-full max-w-[1040px] max-h-[92vh] overflow-y-auto border border-[rgba(216,195,154,0.42)] bg-[#0f0f11] p-5 sm:p-7 space-y-5 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(243,237,226,0.12)] pb-4">
              <div>
                <h2
                  id="order-detail-modal-title"
                  className="m-0 font-display text-[28px] font-normal text-[#f3ede2]"
                >
                  {selected.publicOrderNumber}
                </h2>
                <p className="m-0 text-[12.5px] text-[#a69e90]">
                  {selected.customerName} · {selected.customerPhone} · {selected.customerEmail}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={buildWhatsAppLink(
                    selected.customerPhone,
                    buildOrderWhatsAppMessage(selected)
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-whatsapp inline-flex h-9 items-center gap-1.5 px-3 text-[11px] font-semibold"
                >
                  <WhatsAppGlyph size={13} />
                  <span>Message Customer</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleExportPdf([selected], `Order ${selected.publicOrderNumber}`)}
                  className="btn-outline-luxury inline-flex h-9 cursor-pointer items-center gap-1.5 px-3 text-[11px]"
                >
                  <Printer size={13} />
                  <span>PDF / Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Close order details"
                  className="btn-outline-luxury inline-flex h-9 cursor-pointer items-center gap-1 px-3 text-[11px]"
                >
                  <X size={14} />
                  <span>Close</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-3 text-[13px]">
                <p className="m-0 text-[11px] uppercase tracking-[0.16em] text-[#d8c39a]">
                  Shipping Address
                </p>
                <p className="m-0 text-[#c7c0b3]">
                  {selected.shippingAddress.recipientName} (
                  {selected.shippingAddress.phone || selected.customerPhone}) —{' '}
                  {selected.shippingAddress.addressLine1}
                  {selected.shippingAddress.addressLine2
                    ? `, ${selected.shippingAddress.addressLine2}`
                    : ''}
                  , {selected.shippingAddress.city}, {selected.shippingAddress.district},{' '}
                  {selected.shippingAddress.state} – {selected.shippingAddress.postalCode}
                </p>
                {selected.shippingAddress.deliveryInstructions && (
                  <p className="m-0 text-[12px] text-[#a69e90]">
                    <strong className="text-[#d4cec3]">Delivery Instructions:</strong>{' '}
                    {selected.shippingAddress.deliveryInstructions}
                  </p>
                )}
                {selected.customerNote && (
                  <p className="m-0 text-[12px] text-[#d4cec3]">
                    <strong className="text-[#d8c39a]">Customer Note:</strong>{' '}
                    {selected.customerNote}
                  </p>
                )}
                {selected.alterationNote && (
                  <p className="m-0 border-l-2 border-[#d8c39a] bg-[#141418] px-3 py-2 text-[12.5px] text-[#f3ede2]">
                    <strong className="text-[#d8c39a]">Alteration Request:</strong>{' '}
                    {selected.alterationNote}
                  </p>
                )}
                <p className="m-0 pt-2 text-[11px] uppercase tracking-[0.16em] text-[#d8c39a]">
                  Items &amp; Pricing
                </p>
                <ul className="m-0 list-none space-y-1.5 p-0">
                  {selected.items.map((i, idx) => (
                    <li
                      key={idx}
                      className="flex justify-between gap-3 border-b border-[rgba(243,237,226,0.08)] pb-1.5"
                    >
                      <div>
                        <span>
                          {i.name} ({i.size}) × {i.quantity}{' '}
                          <span className="text-[11.5px] text-[#a69e90]">
                            @ {formatInr(i.unitPriceInr)}
                          </span>
                        </span>
                        {((i.alterationTypes && i.alterationTypes.length > 0) ||
                          i.alterationNote) && (
                          <p className="m-0 mt-0.5 text-[11.5px] text-[#d8c39a]">
                            Alteration:{' '}
                            {[...(i.alterationTypes || []), i.alterationNote || '']
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 tabular-nums">{formatInr(i.lineTotalInr)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="m-0 space-y-1 border-b border-[rgba(243,237,226,0.1)] pb-2 text-[12.5px] tabular-nums">
                  <div className="flex justify-between">
                    <dt className="text-[#a69e90]">Subtotal</dt>
                    <dd className="m-0 text-[#f3ede2]">{formatInr(selected.subtotalInr)}</dd>
                  </div>
                  {(selected.discountInr || 0) > 0 && (
                    <div className="flex justify-between text-emerald-300">
                      <dt>Discount{selected.couponCode ? ` (${selected.couponCode})` : ''}</dt>
                      <dd className="m-0">− {formatInr(selected.discountInr || 0)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt className="text-[#a69e90]">Shipping</dt>
                    <dd className="m-0 text-[#f3ede2]">{formatInr(selected.shippingFeeInr || 0)}</dd>
                  </div>
                </dl>
                <p className="m-0 text-[15px] font-semibold text-[#f3ede2] tabular-nums">
                  Total: {formatInr(selected.totalInr)}
                </p>

                <div className="space-y-2 border border-[rgba(216,195,154,0.22)] bg-[#141418] p-3.5">
                  <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                    Payment &amp; UTR Details
                  </p>
                  <p className="m-0 text-[12.5px] text-[#c7c0b3]">
                    Method:{' '}
                    <span className="uppercase text-[#f3ede2]">
                      {selected.paymentMethod.replace('_', ' ')}
                    </span>{' '}
                    · Status:{' '}
                    <span className="text-[#f3ede2]">
                      {PAYMENT_STATUS_LABEL[selected.paymentStatus]}
                    </span>
                  </p>
                  {selected.latestUtr || selectedSubmission ? (
                    <>
                      <p className="m-0 text-[13px] font-semibold text-amber-200">
                        UTR: {selectedSubmission?.utrReference || selected.latestUtr}
                      </p>
                      {selectedSubmission && (
                        <p className="m-0 text-[12px] text-[#a69e90] tabular-nums">
                          Expected: {formatInr(selectedSubmission.expectedAmountInr)} · Submitted:{' '}
                          {formatInr(selectedSubmission.submittedAmountInr)}
                          {selectedSubmission.payerName
                            ? ` · Payer: ${selectedSubmission.payerName}`
                            : ''}
                        </p>
                      )}
                      {(selectedSubmission?.isDuplicateUtr ||
                        selectedSubmission?.amountMismatch) && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {selectedSubmission.isDuplicateUtr && (
                            <span className="inline-flex items-center gap-1 border border-rose-500/50 bg-rose-500/12 px-2 py-0.5 text-[11px] text-rose-200">
                              <AlertTriangle size={12} /> Duplicate UTR
                            </span>
                          )}
                          {selectedSubmission.amountMismatch && (
                            <span className="inline-flex items-center gap-1 border border-amber-400/50 bg-amber-400/12 px-2 py-0.5 text-[11px] text-amber-200">
                              <AlertTriangle size={12} /> Amount Mismatch
                            </span>
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="m-0 text-[12px] text-[#7f786b]">No UTR reference submitted yet.</p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-2">
                    <input
                      placeholder="Verification note / rejection reason"
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      className="h-9 min-w-[180px] flex-1 border border-[rgba(243,237,226,0.2)] bg-[#0f0f11] px-2.5 text-[12px] text-[#f3ede2]"
                    />
                    <button
                      type="button"
                      disabled={saving || selected.paymentStatus === 'verified'}
                      onClick={() => handleQuickPaymentReview('verified')}
                      className="inline-flex h-9 cursor-pointer items-center gap-1 border border-emerald-500/50 bg-emerald-500/15 px-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-emerald-200 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <CheckCircle2 size={13} />
                      <span>
                        {selected.paymentStatus === 'verified' ? 'Verified' : 'Verify Paid'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleQuickPaymentReview('rejected')}
                      className="inline-flex h-9 cursor-pointer items-center gap-1 border border-rose-500/50 bg-rose-500/15 px-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-rose-200 disabled:opacity-50"
                    >
                      <XCircle size={13} />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">
                      Order Status
                    </label>
                    <select
                      value={editState.orderStatus}
                      onChange={(e) =>
                        setEditState({ ...editState, orderStatus: e.target.value as OrderStatus })
                      }
                      className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                    >
                      {Object.entries(ORDER_STATUS_LABEL).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">
                      Payment Status
                    </label>
                    <select
                      value={editState.paymentStatus}
                      onChange={(e) =>
                        setEditState({
                          ...editState,
                          paymentStatus: e.target.value as PaymentStatus,
                        })
                      }
                      className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                    >
                      {Object.entries(PAYMENT_STATUS_LABEL).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">
                      Estimated Delivery Date / Text
                    </label>
                    <input
                      placeholder="e.g. 26 Dec – 28 Dec 2026"
                      value={editState.estimatedDeliveryText}
                      onChange={(e) =>
                        setEditState({ ...editState, estimatedDeliveryText: e.target.value })
                      }
                      className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">
                      Courier / Carrier
                    </label>
                    <input
                      value={editState.trackingCarrier}
                      onChange={(e) =>
                        setEditState({ ...editState, trackingCarrier: e.target.value })
                      }
                      className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">
                      Tracking Number
                    </label>
                    <input
                      value={editState.trackingNumber}
                      onChange={(e) =>
                        setEditState({ ...editState, trackingNumber: e.target.value })
                      }
                      className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">
                      Customer-Visible Update Message
                    </label>
                    <input
                      placeholder="Shown in customer My Orders timeline"
                      value={editState.customerMessage}
                      onChange={(e) =>
                        setEditState({ ...editState, customerMessage: e.target.value })
                      }
                      className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                    />
                  </div>
                  {error && (
                    <p className="m-0 text-[12.5px] text-rose-300 sm:col-span-2">{error}</p>
                  )}
                  {notice && (
                    <p className="m-0 text-[12.5px] text-emerald-300 sm:col-span-2">{notice}</p>
                  )}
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

                {/* Live Order Timeline History */}
                <div className="border border-[rgba(243,237,226,0.1)] bg-[#141418] p-4">
                  <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                    Order History Timeline ({timeline.length})
                  </p>
                  {timeline.length === 0 ? (
                    <p className="m-0 mt-2 text-[12px] text-[#7f786b]">
                      No timeline events recorded yet.
                    </p>
                  ) : (
                    <ul className="m-0 mt-2.5 max-h-48 list-none space-y-2 overflow-y-auto p-0 pr-1">
                      {timeline.map((ev) => (
                        <li
                          key={ev.id}
                          className="border-l-2 border-[#d8c39a]/40 pl-3 text-[12px]"
                        >
                          <p className="m-0 text-[#f3ede2]">{ev.message}</p>
                          <p className="m-0 mt-0.5 text-[10.5px] text-[#7f786b]">
                            {formatDateTime(ev.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
