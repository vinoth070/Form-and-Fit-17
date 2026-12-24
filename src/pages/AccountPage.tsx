import { LogOut, MapPin, Package, Shield, Star, Trash2, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AddressFormFields } from '../components/AddressFormFields';
import { AuthPanel } from '../components/AuthPanel';
import { useStore } from '../context/StoreContext';
import {
  fetchAddresses,
  fetchCustomerOrders,
  removeAddress,
  saveAddress,
  updateCustomerProfile,
} from '../lib/firestoreService';
import {
  formatDateTime,
  formatInr,
  isValidIndianPhone,
  isValidIndianPin,
  ORDER_STATUS_LABEL,
  orderStatusColor,
  PAYMENT_STATUS_LABEL,
  paymentStatusColor,
  safeTimestampMs,
} from '../lib/format';
import type { CustomerAddress, OrderRecord } from '../types/commerce';

export function AccountPage() {
  const { user, profile, authReady, isAnyStaff, staffRole, logout, sendVerification, setProfileLocal } = useStore();
  const location = useLocation();
  const activeTab = location.pathname.includes('/orders')
    ? 'orders'
    : location.pathname.includes('/addresses')
    ? 'addresses'
    : 'profile';

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [showAddrForm, setShowAddrForm] = useState(false);
  const [editingAddrId, setEditingAddrId] = useState<string | null>(null);
  const [addrForm, setAddrForm] = useState({
    recipientName: '',
    phone: '',
    addressLine1: '',
    addressLine2: '',
    landmark: '',
    city: '',
    district: '',
    state: 'Tamil Nadu',
    postalCode: '',
    deliveryInstructions: '',
    isDefault: false,
  });
  const [addrErr, setAddrErr] = useState<string | null>(null);
  const [savingAddr, setSavingAddr] = useState(false);

  useEffect(() => {
    document.title = 'My Account — FORM & FIT';
  }, []);

  useEffect(() => {
    if (!user) return;
    setFullName(profile?.fullName || user.displayName || '');
    setPhone(profile?.phone || '');
    setLoadingOrders(true);
    fetchCustomerOrders(user.uid)
      .then((list) => list.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt)))
      .then(setOrders)
      .catch(() => {})
      .finally(() => setLoadingOrders(false));
    fetchAddresses(user.uid).then(setAddresses).catch(() => {});
  }, [user, profile]);

  if (!authReady) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center bg-[#080809] text-[#a69e90]">
        Loading account...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[75vh] bg-[#080809] px-6 py-14">
        <div className="mx-auto max-w-md">
          <AuthPanel />
        </div>
      </div>
    );
  }

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    const trimmedName = fullName.trim().slice(0, 120);
    const trimmedPhone = phone.trim().slice(0, 24);
    await updateCustomerProfile(user.uid, { fullName: trimmedName, phone: trimmedPhone });
    setProfileLocal({ fullName: trimmedName, phone: trimmedPhone });
    setProfileMsg('Profile saved.');
  };

  const resetAddrForm = () => {
    setEditingAddrId(null);
    setShowAddrForm(false);
    setAddrErr(null);
    setAddrForm({
      recipientName: '',
      phone: '',
      addressLine1: '',
      addressLine2: '',
      landmark: '',
      city: '',
      district: '',
      state: 'Tamil Nadu',
      postalCode: '',
      deliveryInstructions: '',
      isDefault: false,
    });
  };

  const startEditAddress = (a: CustomerAddress) => {
    setEditingAddrId(a.id);
    setAddrErr(null);
    setAddrForm({
      recipientName: a.recipientName,
      phone: a.phone,
      addressLine1: a.addressLine1,
      addressLine2: a.addressLine2 || '',
      landmark: a.landmark || '',
      city: a.city,
      district: a.district,
      state: a.state || 'Tamil Nadu',
      postalCode: a.postalCode,
      deliveryInstructions: a.deliveryInstructions || '',
      isDefault: Boolean(a.isDefault),
    });
    setShowAddrForm(true);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrErr(null);
    if (!isValidIndianPhone(addrForm.phone)) return setAddrErr('Enter a valid 10-digit Indian mobile number.');
    if (!isValidIndianPin(addrForm.postalCode)) return setAddrErr('Enter a valid 6-digit Indian PIN code.');
    setSavingAddr(true);
    try {
      await saveAddress(user.uid, addrForm, editingAddrId || undefined);
      const updated = await fetchAddresses(user.uid);
      setAddresses(updated);
      resetAddrForm();
    } catch (err) {
      setAddrErr(err instanceof Error ? err.message : 'Unable to save address.');
    } finally {
      setSavingAddr(false);
    }
  };

  const handleSetDefaultAddress = async (addr: CustomerAddress) => {
    await saveAddress(
      user.uid,
      {
        recipientName: addr.recipientName,
        phone: addr.phone,
        addressLine1: addr.addressLine1,
        addressLine2: addr.addressLine2 || '',
        landmark: addr.landmark || '',
        city: addr.city,
        district: addr.district,
        state: addr.state,
        postalCode: addr.postalCode,
        deliveryInstructions: addr.deliveryInstructions || '',
        isDefault: true,
      },
      addr.id
    );
    const updated = await fetchAddresses(user.uid);
    setAddresses(updated);
  };

  const inputCls =
    'mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]';

  return (
    <div className="min-h-[75vh] bg-[#080809] px-6 py-12 sm:px-10 lg:px-14">
      <div className="mx-auto max-w-[1160px]">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-6">
          <div>
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
              Customer Account
            </p>
            <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3.2rem)] font-normal text-[#f3ede2]">
              {profile?.fullName || user.displayName || user.email}
            </h1>
            <p className="m-0 mt-1 text-[13px] text-[#a69e90]">{user.email}</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/collections"
              className="btn-outline-luxury inline-flex h-10 items-center gap-2 px-4 text-[11px] font-medium uppercase tracking-[0.12em]"
            >
              <span>Shop Collections</span>
            </Link>
            {isAnyStaff && (
              <Link
                to="/admin"
                className="btn-champagne inline-flex h-10 items-center gap-2 px-5 text-[11px] font-semibold uppercase tracking-[0.12em]"
              >
                <Shield size={14} />
                <span>Admin ({staffRole})</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => logout()}
              className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] font-medium uppercase tracking-[0.12em]"
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {!user.emailVerified && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-[12.5px] text-amber-200">
            <span>Please verify your email address for full account security.</span>
            <button
              type="button"
              onClick={() => sendVerification().then(() => setProfileMsg('Verification email sent.'))}
              className="cursor-pointer border border-amber-400/50 bg-transparent px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-amber-200"
            >
              Resend Verification
            </button>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-2 border-b border-[rgba(243,237,226,0.1)] pb-4">
          <Link
            to="/account"
            className={`inline-flex h-10 items-center gap-2 border px-4 text-[11px] font-medium uppercase tracking-[0.12em] ${
              activeTab === 'profile' ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]' : 'border-[rgba(243,237,226,0.18)] text-[#d4cec3]'
            }`}
          >
            <User size={14} />
            <span>Profile</span>
          </Link>
          <Link
            to="/account/orders"
            className={`inline-flex h-10 items-center gap-2 border px-4 text-[11px] font-medium uppercase tracking-[0.12em] ${
              activeTab === 'orders' ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]' : 'border-[rgba(243,237,226,0.18)] text-[#d4cec3]'
            }`}
          >
            <Package size={14} />
            <span>My Orders ({orders.length})</span>
          </Link>
          <Link
            to="/account/addresses"
            className={`inline-flex h-10 items-center gap-2 border px-4 text-[11px] font-medium uppercase tracking-[0.12em] ${
              activeTab === 'addresses' ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]' : 'border-[rgba(243,237,226,0.18)] text-[#d4cec3]'
            }`}
          >
            <MapPin size={14} />
            <span>Addresses ({addresses.length})</span>
          </Link>
        </div>

        {/* Profile Tab */}
        {activeTab === 'profile' && (
          <form onSubmit={saveProfile} className="mt-8 max-w-lg border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 space-y-4">
            <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">Account Details</h2>
            <div>
              <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Full Name</label>
              <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Email</label>
              <input disabled value={user.email || ''} className={`${inputCls} opacity-60`} />
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Mobile Number</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit Indian mobile" className={inputCls} />
            </div>
            {profileMsg && <p className="m-0 text-[12.5px] text-emerald-300">{profileMsg}</p>}
            <button type="submit" className="btn-champagne inline-flex h-11 cursor-pointer items-center px-6 text-[11px] font-semibold uppercase tracking-[0.12em]">
              Save Profile
            </button>
          </form>
        )}

        {/* Orders Tab */}
        {activeTab === 'orders' && (
          <div className="mt-8 space-y-4">
            {loadingOrders ? (
              <p className="text-[14px] text-[#a69e90]">Loading your orders...</p>
            ) : orders.length === 0 ? (
              <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-12 text-center">
                <p className="text-[15px] text-[#a69e90]">You have not placed any orders yet.</p>
                <Link to="/collections" className="btn-champagne mt-4 inline-flex h-10 items-center px-6 text-[11px] font-semibold uppercase tracking-[0.12em]">
                  Start Shopping
                </Link>
              </div>
            ) : (
              orders.map((ord) => (
                <div key={ord.id} className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[rgba(243,237,226,0.08)] pb-4">
                    <div>
                      <p className="m-0 text-[11px] uppercase tracking-[0.16em] text-[#d8c39a]">
                        {ord.publicOrderNumber}
                      </p>
                      <p className="m-0 mt-1 text-[12.5px] text-[#a69e90]">
                        {formatDateTime(ord.createdAt)} · {ord.items.length} item(s)
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className={`border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ${paymentStatusColor(ord.paymentStatus)}`}>
                        {PAYMENT_STATUS_LABEL[ord.paymentStatus]}
                      </span>
                      <span className={`border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ${orderStatusColor(ord.orderStatus)}`}>
                        {ORDER_STATUS_LABEL[ord.orderStatus]}
                      </span>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="text-[13.5px]">
                      <p className="m-0 font-semibold text-[#f3ede2] tabular-nums">{formatInr(ord.totalInr)}</p>
                      <p className="m-0 mt-0.5 text-[12px] text-[#a69e90]">
                        {ord.estimatedDeliveryText
                          ? `Estimated delivery: ${ord.estimatedDeliveryText}`
                          : 'Delivery estimate will be updated by the store.'}
                      </p>
                    </div>
                    <div className="flex gap-2.5">
                      {ord.paymentStatus !== 'verified' && (
                        <Link
                          to={`/order-confirmation/${ord.publicOrderNumber}`}
                          className="btn-champagne inline-flex h-9 items-center px-4 text-[11px] font-semibold uppercase tracking-[0.1em]"
                        >
                          Pay / Submit UTR
                        </Link>
                      )}
                      <Link
                        to={`/account/orders/${ord.publicOrderNumber}`}
                        className="btn-outline-luxury inline-flex h-9 items-center px-4 text-[11px] font-medium uppercase tracking-[0.1em]"
                      >
                        View Timeline
                      </Link>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Addresses Tab */}
        {activeTab === 'addresses' && (
          <div className="mt-8 space-y-6">
            <button
              type="button"
              onClick={() => {
                if (showAddrForm) resetAddrForm();
                else setShowAddrForm(true);
              }}
              className="btn-champagne inline-flex h-10 cursor-pointer items-center px-5 text-[11px] font-semibold uppercase tracking-[0.12em]"
            >
              {showAddrForm ? 'Cancel' : '+ Add New Address'}
            </button>

            {showAddrForm && (
              <form
                onSubmit={handleSaveAddress}
                className="space-y-5 border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-6"
              >
                <h2 className="m-0 font-display text-[22px] font-normal text-[#f3ede2]">
                  {editingAddrId ? 'Edit Address' : 'New Delivery Address'}
                </h2>
                <AddressFormFields
                  idPrefix="account"
                  value={{
                    recipientName: addrForm.recipientName,
                    phone: addrForm.phone,
                    addressLine1: addrForm.addressLine1,
                    addressLine2: addrForm.addressLine2,
                    landmark: addrForm.landmark,
                    city: addrForm.city,
                    district: addrForm.district,
                    state: addrForm.state,
                    postalCode: addrForm.postalCode,
                    deliveryInstructions: addrForm.deliveryInstructions,
                  }}
                  onChange={(next) => setAddrForm((prev) => ({ ...prev, ...next }))}
                />
                <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[#f3ede2]">
                  <input
                    type="checkbox"
                    checked={addrForm.isDefault}
                    onChange={(e) => setAddrForm((prev) => ({ ...prev, isDefault: e.target.checked }))}
                    className="accent-[#d8c39a]"
                  />
                  Set as default delivery address
                </label>
                {addrErr && <p className="m-0 text-[12.5px] text-rose-300">{addrErr}</p>}
                <div>
                  <button
                    type="submit"
                    disabled={savingAddr}
                    className="btn-champagne inline-flex h-10 cursor-pointer items-center px-6 text-[11px] font-semibold uppercase tracking-[0.12em] disabled:opacity-50"
                  >
                    {savingAddr ? 'Saving...' : editingAddrId ? 'Update Address' : 'Save Address'}
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {addresses.map((a) => (
                <div
                  key={a.id}
                  className={`border bg-[#0f0f11] p-5 ${
                    a.isDefault ? 'border-[#d8c39a]/55' : 'border-[rgba(243,237,226,0.12)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="m-0 font-semibold text-[#f3ede2]">{a.recipientName}</p>
                      {a.isDefault && (
                        <span className="border border-[#d8c39a]/45 bg-[#d8c39a]/12 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#d8c39a]">
                          Default
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await removeAddress(user.uid, a.id);
                        setAddresses((prev) => prev.filter((x) => x.id !== a.id));
                      }}
                      className="cursor-pointer border-0 bg-transparent p-1 text-[#a69e90] hover:text-rose-300"
                      aria-label="Delete address"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <p className="m-0 mt-1 text-[13px] text-[#a69e90]">
                    {a.addressLine1}{a.addressLine2 ? `, ${a.addressLine2}` : ''}
                    {a.landmark ? ` (Near ${a.landmark})` : ''}
                    <br />
                    {a.city}, {a.district}, {a.state} — {a.postalCode}
                    <br />
                    Phone: {a.phone}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[rgba(243,237,226,0.08)] pt-3">
                    <button
                      type="button"
                      onClick={() => startEditAddress(a)}
                      className="cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent px-3 py-1 text-[10.5px] uppercase tracking-[0.1em] text-[#f3ede2] hover:border-[#d8c39a]"
                    >
                      Edit
                    </button>
                    {!a.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleSetDefaultAddress(a)}
                        className="inline-flex cursor-pointer items-center gap-1 border border-[rgba(216,195,154,0.35)] bg-transparent px-3 py-1 text-[10.5px] uppercase tracking-[0.1em] text-[#d8c39a]"
                      >
                        <Star size={11} /> Set Default
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
