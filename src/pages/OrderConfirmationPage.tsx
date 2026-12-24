import { CheckCircle2, Clock, Copy, ExternalLink, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { WhatsAppGlyph } from '../components/Header';
import { useStore } from '../context/StoreContext';
import { clearRemoteUserCart, fetchOrderByPublicNumber, submitPaymentReference } from '../lib/firestoreService';
import {
  buildOrderWhatsAppMessage,
  buildUpiIntentUri,
  buildWhatsAppLink,
  formatInr,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  paymentStatusColor,
} from '../lib/format';
import type { OrderRecord } from '../types/commerce';

export function OrderConfirmationPage() {
  const { publicOrderNumber } = useParams<{ publicOrderNumber: string }>();
  const { user, authReady, settings, isAnyStaff, clearLocalCart, refreshSettings } = useStore();

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [utr, setUtr] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [payerName, setPayerName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [qrLoadFailed, setQrLoadFailed] = useState(false);

  useEffect(() => {
    document.title = `Order ${publicOrderNumber || ''} — FORM & FIT`;
  }, [publicOrderNumber]);

  useEffect(() => {
    refreshSettings().catch(() => {});
  }, [refreshSettings]);

  useEffect(() => {
    setQrLoadFailed(false);
  }, [settings.qrImageUrl]);

  useEffect(() => {
    if (!authReady) return;
    if (!publicOrderNumber || !user) {
      setOrder(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetchOrderByPublicNumber(publicOrderNumber, user.uid, isAnyStaff)
      .then((res) => {
        if (!active) return;
        setOrder(res);
        if (res) setPaidAmount(String(res.totalInr));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [publicOrderNumber, user, authReady, isAnyStaff]);

  if (!authReady || loading) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center bg-[#080809] text-[#a69e90]">
        Loading order details...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center bg-[#080809] px-6 text-center">
        <h1 className="font-display text-[32px] font-normal text-[#f3ede2]">Order Not Found</h1>
        <p className="mt-2 max-w-md text-[14px] text-[#a69e90]">
          Sign in with the account that placed this order to view payment instructions and status.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/account/orders" className="btn-champagne inline-flex h-11 items-center px-6 text-[12px] font-semibold uppercase tracking-[0.12em]">
            View My Orders
          </Link>
          <Link to="/collections" className="btn-outline-luxury inline-flex h-11 items-center px-6 text-[12px] font-semibold uppercase tracking-[0.12em]">
            Shop Collections
          </Link>
        </div>
      </div>
    );
  }

  const handleUtrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!utr.trim()) {
      setMessage({ type: 'err', text: 'Please enter your UTR / UPI transaction reference number.' });
      return;
    }
    setSubmitting(true);
    try {
      const sub = await submitPaymentReference({
        order,
        utrReference: utr,
        submittedAmountInr: Number(paidAmount),
        payerName,
      });
      setOrder({ ...order, paymentStatus: 'pending_review', latestUtr: sub.utrReference });
      setMessage({
        type: 'ok',
        text: 'Payment reference saved with status "Pending Review". Our store team will manually verify the credit before marking this order as paid.',
      });
      setUtr('');
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Unable to submit reference.' });
    } finally {
      setSubmitting(false);
    }
  };

  const hasUpiSetup = Boolean(settings.upiId || settings.qrImageUrl);
  const upiLink =
    settings.upiId && order.totalInr > 0
      ? buildUpiIntentUri({
          upiId: settings.upiId,
          payeeName: settings.payeeName || 'FORM & FIT',
          amount: order.totalInr,
          orderNumber: order.publicOrderNumber,
        })
      : '';

  return (
    <div className="min-h-[75vh] bg-[#080809] px-6 py-12 sm:px-10 lg:px-14">
      <div className="mx-auto max-w-[980px]">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-6">
          <div>
            <p className="m-0 inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.2em] text-[#d8c39a]">
              <Clock size={14} />
              <span>Order Reference</span>
            </p>
            <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3rem)] font-normal text-[#f3ede2]">
              {order.publicOrderNumber}
            </h1>
            <p className="mt-1 text-[13px] text-[#a69e90]">
              Order Status: <span className="text-[#f3ede2]">{ORDER_STATUS_LABEL[order.orderStatus]}</span>
            </p>
          </div>
          <span className={`border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] ${paymentStatusColor(order.paymentStatus)}`}>
            {PAYMENT_STATUS_LABEL[order.paymentStatus]}
          </span>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          {/* Payment Instructions & UTR Submission */}
          <div className="space-y-6">
            <div className="border border-[rgba(216,195,154,0.3)] bg-[#0f0f11] p-6">
              <h2 className="m-0 font-display text-[26px] font-normal text-[#f3ede2]">
                {order.paymentMethod === 'whatsapp'
                  ? 'Continue on WhatsApp'
                  : 'Complete Manual UPI Payment'}
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed text-[#a69e90]">
                Amount Payable:{' '}
                <strong className="text-[18px] text-[#d8c39a] tabular-nums">{formatInr(order.totalInr)}</strong>
              </p>

              {/* WhatsApp Route */}
              <a
                href={buildWhatsAppLink(settings.whatsappNumber, buildOrderWhatsAppMessage(order))}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (order.paymentMethod === 'whatsapp' && user) {
                    clearRemoteUserCart(user.uid)
                      .then(() => clearLocalCart())
                      .catch(() => {});
                  }
                }}
                className="btn-whatsapp mt-4 inline-flex h-12 w-full items-center justify-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em]"
              >
                <WhatsAppGlyph size={16} />
                <span>Continue on WhatsApp with Order Summary</span>
                <ExternalLink size={14} />
              </a>
              {order.paymentMethod === 'whatsapp' && (
                <p className="m-0 mt-2 text-[11.5px] text-[#a69e90]">
                  Your bag stays intact until you tap Continue on WhatsApp above.
                </p>
              )}

              {/* UPI QR Block */}
              {hasUpiSetup ? (
                <div className="mt-6 border-t border-[rgba(243,237,226,0.1)] pt-5">
                  {settings.qrImageUrl && !qrLoadFailed && (
                    <div className="mx-auto max-w-[240px] border border-[rgba(216,195,154,0.35)] bg-white p-3">
                      <img
                        src={settings.qrImageUrl}
                        alt="Official FORM & FIT UPI Payment QR Code"
                        referrerPolicy="no-referrer"
                        onError={() => setQrLoadFailed(true)}
                        className="h-auto w-full object-contain"
                      />
                    </div>
                  )}
                  {settings.qrImageUrl && qrLoadFailed && (
                    <div className="border border-amber-400/35 bg-amber-400/10 p-3.5 text-[12px] text-amber-200">
                      The payment QR image could not be loaded right now. Please pay using the UPI ID below or contact us on WhatsApp.
                    </div>
                  )}
                  {settings.upiId && (
                    <div className="mt-4 flex items-center justify-between gap-2 border border-[rgba(243,237,226,0.16)] bg-[#141418] px-3.5 py-2.5 text-[13px]">
                      <div>
                        <p className="m-0 text-[10px] uppercase tracking-[0.14em] text-[#a69e90]">UPI ID</p>
                        <p className="m-0 font-semibold text-[#f3ede2]">{settings.upiId}</p>
                        {settings.payeeName && (
                          <p className="m-0 text-[11px] text-[#a69e90]">Payee: {settings.payeeName}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(settings.upiId || '').catch(() => {});
                          setCopiedUpi(true);
                          setTimeout(() => setCopiedUpi(false), 1800);
                        }}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 border border-[rgba(216,195,154,0.35)] bg-transparent px-3 text-[11px] text-[#d8c39a]"
                      >
                        {copiedUpi ? <CheckCircle2 size={13} /> : <Copy size={13} />}
                        <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  )}
                  {upiLink && (
                    <a
                      href={upiLink}
                      className="btn-outline-luxury mt-3 inline-flex h-11 w-full items-center justify-center text-[11px] font-semibold uppercase tracking-[0.12em]"
                    >
                      Open UPI App ({formatInr(order.totalInr)})
                    </a>
                  )}
                  {settings.upiInstructions && (
                    <p className="mt-3 text-[12px] leading-relaxed text-[#a69e90]">{settings.upiInstructions}</p>
                  )}
                </div>
              ) : (
                <div className="mt-5 border border-amber-400/35 bg-amber-400/10 p-3.5 text-[12.5px] text-amber-200">
                  Official UPI QR details have not been added yet. Please use the WhatsApp button above to receive payment instructions directly from FORM &amp; FIT.
                </div>
              )}
            </div>

            {/* UTR Reference Submission Form */}
            {order.paymentStatus !== 'verified' && (
              <form onSubmit={handleUtrSubmit} className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
                <h3 className="m-0 font-display text-[22px] font-normal text-[#f3ede2]">
                  Submit Payment Reference (UTR)
                </h3>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#a69e90]">
                  Entering a UTR notifies our team to check the credit in our bank app. It does not automatically confirm payment.
                </p>

                {order.paymentStatus === 'pending_review' && (
                  <p
                    role="status"
                    className="mt-3 border border-amber-400/40 bg-amber-400/10 px-3.5 py-2.5 text-[12.5px] text-amber-200"
                  >
                    Reference{order.latestUtr ? ` "${order.latestUtr}"` : ''} is already pending manual review. Only submit again if you need to correct a mistyped UTR.
                  </p>
                )}

                <div className="mt-4 space-y-4">
                  <div>
                    <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">UTR / UPI Transaction Reference *</label>
                    <input
                      required
                      minLength={6}
                      placeholder="e.g. 412345678901"
                      value={utr}
                      onChange={(e) => setUtr(e.target.value)}
                      className="mt-1.5 h-11 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3.5 text-[13.5px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Amount Paid (INR) *</label>
                      <input
                        required
                        type="number"
                        min={1}
                        step="0.01"
                        value={paidAmount}
                        onChange={(e) => setPaidAmount(e.target.value)}
                        className="mt-1.5 h-11 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3.5 text-[13.5px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Payer Name (Optional)</label>
                      <input
                        value={payerName}
                        onChange={(e) => setPayerName(e.target.value)}
                        className="mt-1.5 h-11 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3.5 text-[13.5px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
                      />
                    </div>
                  </div>

                  {message && (
                    <p
                      role="status"
                      className={`border px-3.5 py-2.5 text-[12.5px] ${
                        message.type === 'ok'
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                          : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                      }`}
                    >
                      {message.text}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-champagne inline-flex h-11 w-full cursor-pointer items-center justify-center text-[12px] font-semibold uppercase tracking-[0.12em] disabled:opacity-50"
                  >
                    {submitting ? 'Submitting Reference...' : 'Submit Reference for Verification'}
                  </button>
                </div>
              </form>
            )}

            {order.paymentStatus === 'verified' && (
              <div className="flex items-start gap-3 border border-emerald-500/40 bg-emerald-500/10 p-5 text-[13.5px] text-emerald-200">
                <ShieldCheck size={20} className="mt-0.5 shrink-0" />
                <div>
                  <p className="m-0 font-semibold">Payment Verified by FORM &amp; FIT</p>
                  <p className="m-0 mt-1 text-[12.5px]">
                    {order.estimatedDeliveryText
                      ? `Estimated delivery: ${order.estimatedDeliveryText}`
                      : 'Delivery estimate will be updated by the store team shortly.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Order Snapshot Sidebar */}
          <aside className="h-fit border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
            <h2 className="m-0 font-display text-[22px] font-normal text-[#f3ede2]">Order Summary</h2>
            <ul className="mt-4 space-y-3 border-b border-[rgba(243,237,226,0.1)] pb-4">
              {order.items.map((item, idx) => (
                <li key={idx} className="flex justify-between gap-3 text-[13px]">
                  <div>
                    <p className="m-0 text-[#f3ede2]">{item.name}</p>
                    <p className="m-0 text-[11.5px] text-[#a69e90]">
                      Size {item.size} × {item.quantity}
                    </p>
                  </div>
                  <span className="text-[#f3ede2] tabular-nums">{formatInr(item.lineTotalInr)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 border-b border-[rgba(243,237,226,0.1)] pb-4 text-[13px] tabular-nums">
              <div className="flex justify-between">
                <dt className="text-[#a69e90]">Subtotal</dt>
                <dd className="m-0 text-[#f3ede2]">{formatInr(order.subtotalInr)}</dd>
              </div>
              {order.discountInr > 0 && (
                <div className="flex justify-between">
                  <dt className="text-[#a69e90]">Discount{order.couponCode ? ` (${order.couponCode})` : ''}</dt>
                  <dd className="m-0 text-emerald-300">−{formatInr(order.discountInr)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-[#a69e90]">Shipping</dt>
                <dd className="m-0 text-[#f3ede2]">{order.shippingFeeInr === 0 ? 'Free' : formatInr(order.shippingFeeInr)}</dd>
              </div>
              <div className="flex justify-between pt-2 text-[16px] font-semibold text-[#f3ede2]">
                <dt>Total</dt>
                <dd className="m-0">{formatInr(order.totalInr)}</dd>
              </div>
            </dl>
            <div className="mt-4 text-[12.5px] leading-relaxed text-[#a69e90]">
              <p className="m-0 text-[10px] uppercase tracking-[0.16em] text-[#d8c39a]">Shipping To</p>
              <p className="m-0 mt-1 text-[#f3ede2]">{order.shippingAddress.recipientName}</p>
              <p className="m-0">{order.shippingAddress.addressLine1}</p>
              {order.shippingAddress.addressLine2 && <p className="m-0">{order.shippingAddress.addressLine2}</p>}
              <p className="m-0">
                {order.shippingAddress.city}, {order.shippingAddress.district}, {order.shippingAddress.state} — {order.shippingAddress.postalCode}
              </p>
              <p className="m-0">Phone: {order.customerPhone}</p>
            </div>
            <Link
              to={`/account/orders/${order.publicOrderNumber}`}
              className="btn-outline-luxury mt-6 inline-flex h-10 w-full items-center justify-center text-[11px] font-medium uppercase tracking-[0.12em]"
            >
              Track Order Status
            </Link>
          </aside>
        </div>
      </div>
    </div>
  );
}
