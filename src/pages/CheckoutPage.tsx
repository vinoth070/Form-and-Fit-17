import { CheckCircle2, LocateFixed, MessageCircle, QrCode, ShieldAlert, Tag } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { createOrderTransactional, fetchAddresses, validateCouponForSubtotal } from '../lib/firestoreService';
import {
  formatInr,
  generateId,
  isValidEmail,
  isValidIndianPhone,
  isValidIndianPin,
} from '../lib/format';
import { AuthPanel } from '../components/AuthPanel';
import type { CustomerAddress, PaymentMethod } from '../types/commerce';

export function CheckoutPage() {
  const navigate = useNavigate();
  const { user, profile, cart, products, settings, clearLocalCart } = useStore();
  const idempotencyKeyRef = useRef<string>(generateId('idem'));

  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi_qr');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountInr: number; message: string } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    addressLine1: '',
    addressLine2: '',
    landmark: '',
    city: '',
    district: '',
    state: 'Tamil Nadu',
    postalCode: '',
    deliveryInstructions: '',
    customerNote: '',
    alterationNote: '',
  });

  useEffect(() => {
    document.title = 'Checkout — FORM & FIT';
  }, []);

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      fullName: prev.fullName || profile?.fullName || user.displayName || '',
      email: prev.email || profile?.email || user.email || '',
      phone: prev.phone || profile?.phone || '',
    }));
    fetchAddresses(user.uid)
      .then((list) => {
        setSavedAddresses(list);
        const def = list.find((a) => a.isDefault) || list[0];
        if (def) {
          setSelectedAddressId(def.id);
          setForm((prev) => ({
            ...prev,
            fullName: def.recipientName,
            phone: def.phone,
            addressLine1: def.addressLine1,
            addressLine2: def.addressLine2 || '',
            landmark: def.landmark || '',
            city: def.city,
            district: def.district,
            state: def.state,
            postalCode: def.postalCode,
            deliveryInstructions: def.deliveryInstructions || '',
          }));
        }
      })
      .catch(() => {});
  }, [user, profile]);

  const selectSaved = (addr: CustomerAddress) => {
    setSelectedAddressId(addr.id);
    setForm((prev) => ({
      ...prev,
      fullName: addr.recipientName,
      phone: addr.phone,
      addressLine1: addr.addressLine1,
      addressLine2: addr.addressLine2 || '',
      landmark: addr.landmark || '',
      city: addr.city,
      district: addr.district,
      state: addr.state,
      postalCode: addr.postalCode,
      deliveryInstructions: addr.deliveryInstructions || '',
    }));
  };

  const enriched = useMemo(
    () =>
      cart.map((item) => {
        const product = products.find((p) => p.id === item.productId) || null;
        return {
          ...item,
          product,
          unitPrice: product?.priceInr || 0,
          lineTotal: (product?.priceInr || 0) * item.quantity,
        };
      }),
    [cart, products]
  );

  const subtotal = enriched.reduce((sum, i) => sum + i.lineTotal, 0);
  const discount = appliedCoupon ? Math.min(subtotal, appliedCoupon.discountInr) : 0;
  const qualifiesFree =
    (settings.freeShippingAboveInr || 0) > 0 && subtotal >= (settings.freeShippingAboveInr || 0);
  const shippingFee = enriched.length > 0 && !qualifiesFree ? settings.shippingFeeInr || 0 : 0;
  const total = Math.max(0, subtotal + shippingFee - discount);

  const handleApplyCoupon = async () => {
    setCouponError(null);
    setCheckingCoupon(true);
    try {
      const res = await validateCouponForSubtotal(couponInput, subtotal);
      if (res.valid && res.coupon) {
        setAppliedCoupon({ code: res.coupon.code, discountInr: res.discountInr, message: res.message });
      } else {
        setAppliedCoupon(null);
        setCouponError(res.message);
      }
    } finally {
      setCheckingCoupon(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-[75vh] bg-[#080809] px-6 py-14 sm:px-10">
        <div className="mx-auto max-w-lg">
          <p className="m-0 text-center text-[11px] uppercase tracking-[0.22em] text-[#d8c39a]">
            Secure Checkout
          </p>
          <h1 className="mt-2 text-center font-display text-[36px] font-normal text-[#f3ede2]">
            Sign In to Continue
          </h1>
          <p className="mt-2 text-center text-[13.5px] text-[#a69e90]">
            Your bag items will automatically sync to your FORM &amp; FIT account for order tracking.
          </p>
          <div className="mt-8">
            <AuthPanel />
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center bg-[#080809] px-6 py-20 text-center">
        <h1 className="font-display text-[34px] font-normal text-[#f3ede2]">Your bag is empty</h1>
        <Link
          to="/collections"
          className="btn-champagne mt-6 inline-flex h-11 items-center px-7 text-[12px] font-semibold uppercase tracking-[0.12em]"
        >
          Explore Products
        </Link>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (form.fullName.trim().length < 2) return setError('Please enter the recipient full name.');
    if (!isValidEmail(form.email)) return setError('Please enter a valid email address.');
    if (!isValidIndianPhone(form.phone)) return setError('Please enter a valid 10-digit Indian mobile number.');
    if (form.addressLine1.trim().length < 3) return setError('Please enter Address Line 1.');
    if (form.city.trim().length < 2) return setError('Please enter your city or town.');
    if (form.district.trim().length < 2) return setError('Please enter your district.');
    if (form.state.trim().length < 2) return setError('Please enter your state.');
    if (!isValidIndianPin(form.postalCode)) return setError('Please enter a valid 6-digit Indian PIN code.');

    setSubmitting(true);
    try {
      const order = await createOrderTransactional({
        idempotencyKey: idempotencyKeyRef.current,
        cartItems: cart,
        customerName: form.fullName,
        customerEmail: form.email,
        customerPhone: form.phone,
        shippingAddress: {
          recipientName: form.fullName.trim(),
          phone: form.phone.trim(),
          addressLine1: form.addressLine1.trim(),
          addressLine2: form.addressLine2.trim(),
          landmark: form.landmark.trim(),
          city: form.city.trim(),
          district: form.district.trim(),
          state: form.state.trim(),
          postalCode: form.postalCode.trim(),
          deliveryInstructions: form.deliveryInstructions.trim(),
        },
        paymentMethod,
        customerNote: form.customerNote,
        alterationNote: form.alterationNote,
        couponCode: appliedCoupon?.code,
        preserveCart: paymentMethod === 'whatsapp',
      });
      if (paymentMethod !== 'whatsapp') {
        clearLocalCart();
      }
      navigate(`/order-confirmation/${order.publicOrderNumber}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order could not be placed. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'mt-1.5 h-11 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3.5 text-[13.5px] text-[#f3ede2] placeholder-[#7f786b] outline-none focus:border-[#d8c39a]';

  return (
    <div className="min-h-[75vh] bg-[#080809] px-6 py-12 sm:px-10 lg:px-14">
      <div className="mx-auto max-w-[1220px]">
        <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
          Online Order Checkout
        </p>
        <h1 className="mt-2 font-display text-[clamp(2.2rem,4vw,3.4rem)] font-normal text-[#f3ede2]">
          Delivery &amp; Payment
        </h1>

        <div className="mt-5 flex items-start gap-3 border border-[rgba(216,195,154,0.35)] bg-[#0f0f11] px-4 py-3 text-[13px] text-[#d4cec3]">
          <ShieldAlert size={17} className="mt-0.5 shrink-0 text-[#d8c39a]" />
          <p className="m-0">
            <strong className="text-[#f3ede2]">Cash on Delivery is unavailable.</strong> All orders
            require online/manual UPI payment or WhatsApp confirmation. Payment is verified
            manually by our store team before dispatch.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_380px]">
          <div className="space-y-8">
            {/* Saved Addresses */}
            {savedAddresses.length > 0 && (
              <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">
                <h2 className="m-0 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
                  Saved Addresses
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {savedAddresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => selectSaved(addr)}
                      className={`cursor-pointer border p-3.5 text-left text-[12.5px] transition-colors ${
                        selectedAddressId === addr.id
                          ? 'border-[#d8c39a] bg-[rgba(216,195,154,0.08)]'
                          : 'border-[rgba(243,237,226,0.14)] bg-[#141418] hover:border-[#d8c39a]'
                      }`}
                    >
                      <p className="m-0 font-semibold text-[#f3ede2]">{addr.recipientName}</p>
                      <p className="m-0 mt-1 text-[#a69e90]">
                        {addr.addressLine1}, {addr.city} — {addr.postalCode}
                      </p>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSelectedAddressId('new')}
                    className={`cursor-pointer border p-3.5 text-left text-[12.5px] ${
                      selectedAddressId === 'new'
                        ? 'border-[#d8c39a] bg-[rgba(216,195,154,0.08)] text-[#d8c39a]'
                        : 'border-[rgba(243,237,226,0.14)] bg-[#141418] text-[#a69e90]'
                    }`}
                  >
                    + Use a different address
                  </button>
                </div>
              </div>
            )}

            {/* Address Form */}
            <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">
                  Delivery Details
                </h2>
                <button
                  type="button"
                  disabled={locating}
                  onClick={() => {
                    if (!navigator.geolocation) {
                      setLocationNotice('Location access is not supported on this browser — please enter your address manually.');
                      return;
                    }
                    setLocating(true);
                    setLocationNotice(null);
                    navigator.geolocation.getCurrentPosition(
                      (pos) => {
                        const coords = `GPS: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
                        setForm((prev) => ({
                          ...prev,
                          deliveryInstructions: prev.deliveryInstructions
                            ? prev.deliveryInstructions.includes('GPS:')
                              ? prev.deliveryInstructions.replace(/GPS:\s*-?\d+\.\d+,\s*-?\d+\.\d+/, coords)
                              : `${prev.deliveryInstructions} (${coords})`
                            : coords,
                        }));
                        setLocationNotice('Location reference added to delivery instructions. Please confirm your street address and PIN below.');
                        setLocating(false);
                      },
                      () => {
                        setLocationNotice('Location permission declined — no problem, enter your address manually below.');
                        setLocating(false);
                      },
                      { enableHighAccuracy: false, timeout: 8000 }
                    );
                  }}
                  className="btn-outline-luxury inline-flex h-9 cursor-pointer items-center gap-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] disabled:opacity-50"
                >
                  <LocateFixed size={13} />
                  <span>{locating ? 'Locating...' : 'Use current location (optional)'}</span>
                </button>
              </div>
              {locationNotice && (
                <p className="m-0 mt-2.5 text-[12px] text-[#d8c39a]">{locationNotice}</p>
              )}
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Full Name *</label>
                  <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Email *</label>
                  <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Mobile Number (India) *</label>
                  <input required type="tel" placeholder="10-digit number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">PIN Code *</label>
                  <input required maxLength={6} placeholder="641604" value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value.replace(/\D/g, '') })} className={inputCls} />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Address Line 1 *</label>
                  <input required value={form.addressLine1} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Address Line 2 (Optional)</label>
                  <input value={form.addressLine2} onChange={(e) => setForm({ ...form, addressLine2: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Landmark (Optional)</label>
                  <input value={form.landmark} onChange={(e) => setForm({ ...form, landmark: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">City / Town *</label>
                  <input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">District *</label>
                  <input required value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">State *</label>
                  <input required value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Delivery Instructions (Optional)</label>
                  <input value={form.deliveryInstructions} onChange={(e) => setForm({ ...form, deliveryInstructions: e.target.value })} className={inputCls} />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Order Note (Optional)</label>
                  <textarea
                    rows={2}
                    value={form.customerNote}
                    onChange={(e) => setForm({ ...form, customerNote: e.target.value })}
                    className="mt-1.5 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] p-3 text-[13.5px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
                  />
                </div>
                <div className="sm:col-span-2 space-y-2 border-t border-[rgba(243,237,226,0.08)] pt-4">
                  <p className="m-0 border-l-2 border-[#d8c39a] bg-[#141418] px-3.5 py-2.5 text-[12px] leading-relaxed text-[#d4cec3]">
                    Enjoy complimentary alterations on purchases made at Form &amp; Fit. We also
                    offer alteration services for garments purchased elsewhere.
                  </p>
                  <label className="block pt-1 text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
                    Alteration Requests (Optional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={600}
                    placeholder="e.g., Hip fitting, pant alteration, length adjustment, sleeve taper..."
                    value={form.alterationNote}
                    onChange={(e) => setForm({ ...form, alterationNote: e.target.value })}
                    className="mt-1 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] p-3 text-[13.5px] text-[#f3ede2] placeholder-[#7f786b] outline-none focus:border-[#d8c39a]"
                  />
                </div>
              </div>
            </div>

            {/* Payment Option Selection */}
            <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
              <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">
                Choose Payment Method
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('upi_qr')}
                  className={`flex cursor-pointer flex-col items-start border p-4 text-left transition-colors ${
                    paymentMethod === 'upi_qr'
                      ? 'border-[#d8c39a] bg-[rgba(216,195,154,0.08)]'
                      : 'border-[rgba(243,237,226,0.16)] bg-[#141418] hover:border-[#d8c39a]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <QrCode size={18} className="text-[#d8c39a]" />
                    {paymentMethod === 'upi_qr' && <CheckCircle2 size={16} className="text-[#d8c39a]" />}
                  </div>
                  <p className="m-0 mt-3 text-[14px] font-semibold text-[#f3ede2]">Pay via Store UPI QR</p>
                  <p className="m-0 mt-1 text-[12px] leading-relaxed text-[#a69e90]">
                    Scan the official store QR or open your UPI app, then submit your UTR reference for manual verification.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('whatsapp')}
                  className={`flex cursor-pointer flex-col items-start border p-4 text-left transition-colors ${
                    paymentMethod === 'whatsapp'
                      ? 'border-[#d8c39a] bg-[rgba(216,195,154,0.08)]'
                      : 'border-[rgba(243,237,226,0.16)] bg-[#141418] hover:border-[#d8c39a]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <MessageCircle size={18} className="text-[#25D366]" />
                    {paymentMethod === 'whatsapp' && <CheckCircle2 size={16} className="text-[#d8c39a]" />}
                  </div>
                  <p className="m-0 mt-3 text-[14px] font-semibold text-[#f3ede2]">Confirm on WhatsApp</p>
                  <p className="m-0 mt-1 text-[12px] leading-relaxed text-[#a69e90]">
                    Creates your order reference and opens WhatsApp with a prefilled summary to confirm UPI payment directly with our team.
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Summary Sidebar */}
          <aside className="h-fit border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-6">
            <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">Order Summary</h2>
            <ul className="mt-4 space-y-3 border-b border-[rgba(243,237,226,0.1)] pb-4">
              {enriched.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 text-[13px]">
                  <div>
                    <p className="m-0 font-medium text-[#f3ede2]">{item.product?.name || 'Product'}</p>
                    <p className="m-0 text-[11.5px] text-[#a69e90]">
                      Size {item.size} × {item.quantity}
                    </p>
                  </div>
                  <span className="shrink-0 text-[#f3ede2] tabular-nums">{formatInr(item.lineTotal)}</span>
                </li>
              ))}
            </ul>
            {/* Coupon Code */}
            <div className="mt-4 border-b border-[rgba(243,237,226,0.1)] pb-4">
              <label className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                <Tag size={12} />
                <span>Coupon Code</span>
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter code"
                  className="h-9 flex-1 border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[12.5px] uppercase text-[#f3ede2] outline-none focus:border-[#d8c39a]"
                />
                <button
                  type="button"
                  disabled={checkingCoupon || !couponInput.trim()}
                  onClick={handleApplyCoupon}
                  className="btn-outline-luxury h-9 cursor-pointer px-3.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] disabled:opacity-40"
                >
                  {checkingCoupon ? '...' : 'Apply'}
                </button>
              </div>
              {appliedCoupon && (
                <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-emerald-300">
                  <span>{appliedCoupon.message}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponInput('');
                    }}
                    className="cursor-pointer border-0 bg-transparent p-0 text-[11px] text-[#a69e90] underline"
                  >
                    Remove
                  </button>
                </div>
              )}
              {couponError && <p className="m-0 mt-2 text-[11.5px] text-rose-300">{couponError}</p>}
            </div>

            <dl className="mt-4 space-y-2 border-b border-[rgba(243,237,226,0.1)] pb-4 text-[13px] tabular-nums">
              <div className="flex justify-between">
                <dt className="text-[#a69e90]">Subtotal</dt>
                <dd className="m-0 text-[#f3ede2]">{formatInr(subtotal)}</dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-300">
                  <dt>Discount ({appliedCoupon?.code})</dt>
                  <dd className="m-0">− {formatInr(discount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-[#a69e90]">Shipping</dt>
                <dd className="m-0 text-[#f3ede2]">{shippingFee === 0 ? 'Free / Store Confirmed' : formatInr(shippingFee)}</dd>
              </div>
            </dl>
            <div className="mt-4 flex justify-between text-[18px] font-semibold text-[#f3ede2] tabular-nums">
              <span>Total</span>
              <span>{formatInr(total)}</span>
            </div>

            {error && (
              <p role="alert" className="mt-4 border border-rose-500/45 bg-rose-500/12 px-3.5 py-2.5 text-[12.5px] text-rose-200">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-champagne mt-5 inline-flex h-12 w-full cursor-pointer items-center justify-center text-[12px] font-semibold uppercase tracking-[0.14em] disabled:opacity-50"
            >
              {submitting ? 'Creating Order...' : 'Place Order & Proceed to Payment'}
            </button>
          </aside>
        </form>
      </div>
    </div>
  );
}
