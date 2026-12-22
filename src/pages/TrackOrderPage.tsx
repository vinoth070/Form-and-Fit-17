import { Search } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthPanel } from '../components/AuthPanel';
import { useStore } from '../context/StoreContext';

export function TrackOrderPage() {
  const { user } = useStore();
  const navigate = useNavigate();
  const [orderNum, setOrderNum] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = orderNum.trim().toUpperCase();
    if (clean) navigate(`/account/orders/${clean}`);
  };

  return (
    <div className="min-h-[75vh] bg-[#080809] px-6 py-14 sm:px-10">
      <div className="mx-auto max-w-lg">
        <p className="m-0 text-center text-[11px] uppercase tracking-[0.22em] text-[#d8c39a]">
          Order Tracking
        </p>
        <h1 className="mt-2 text-center font-display text-[36px] font-normal text-[#f3ede2]">
          Track Your Order
        </h1>
        <p className="mt-2 text-center text-[13.5px] text-[#a69e90]">
          For customer privacy, order tracking requires signing in with the account used to place the order.
        </p>

        {!user ? (
          <div className="mt-8">
            <AuthPanel />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-8 border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-6">
            <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Order Number (e.g. FF-ABCD-1234)
            </label>
            <div className="mt-2 flex gap-2">
              <input
                required
                value={orderNum}
                onChange={(e) => setOrderNum(e.target.value)}
                placeholder="FF-XXXX-XXXX"
                className="h-11 flex-1 border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3.5 text-[14px] uppercase text-[#f3ede2] outline-none focus:border-[#d8c39a]"
              />
              <button
                type="submit"
                className="btn-champagne inline-flex h-11 cursor-pointer items-center gap-2 px-5 text-[11px] font-semibold uppercase tracking-[0.12em]"
              >
                <Search size={14} />
                <span>Track</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
