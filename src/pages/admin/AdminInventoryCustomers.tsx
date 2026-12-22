import { PackageCheck, Search, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import {
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  fetchCustomersAdmin,
  updateProductStockAdmin,
} from '../../lib/firestoreService';
import { formatDateTime, formatInr } from '../../lib/format';
import type { OrderRecord, ProductRecord, UserProfile } from '../../types/commerce';

export function AdminInventoryPage() {
  const { canManageCatalogue, refreshCatalog } = useStore();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'low' | 'out'>('all');
  const [q, setQ] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setProducts(await fetchAllProductsAdmin());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return products.filter((p) => {
      if (filter === 'low' && p.stockStatus !== 'low_stock') return false;
      if (filter === 'out' && p.stockStatus !== 'out_of_stock') return false;
      if (!term) return true;
      return `${p.name} ${p.sku || ''} ${p.categoryName}`.toLowerCase().includes(term);
    });
  }, [products, filter, q]);

  const adjustVariant = async (p: ProductRecord, size: string, nextStock: number) => {
    if (!canManageCatalogue) return;
    setSavingId(p.id);
    setNotice(null);
    const val = Math.max(0, Math.floor(nextStock));
    const variants = (p.variants || []).map((v) =>
      v.size === size ? { ...v, stock: val, available: val > 0 } : v
    );
    const totalStock = variants.length > 0 ? variants.reduce((s, v) => s + v.stock, 0) : val;
    await updateProductStockAdmin({ product: p, variants, totalStock });
    setNotice(`Updated "${p.name}" stock to ${totalStock}.`);
    await Promise.all([load(), refreshCatalog()]);
    setSavingId(null);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[rgba(243,237,226,0.12)] pb-5">
        <p className="m-0 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">
          <PackageCheck size={14} />
          <span>Stock Control</span>
        </p>
        <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Inventory</h1>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7f786b]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search product or SKU..."
            className="h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] pl-9 pr-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
          />
        </div>
        {(['all', 'low', 'out'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`h-10 cursor-pointer border px-4 text-[11px] uppercase tracking-[0.12em] ${
              filter === f ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]' : 'border-[rgba(243,237,226,0.18)] text-[#d4cec3]'
            }`}
          >
            {f === 'all' ? 'All Stock' : f === 'low' ? 'Low Stock' : 'Out of Stock'}
          </button>
        ))}
      </div>

      {notice && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">{notice}</p>}

      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Loading inventory...</p>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => (
            <div key={p.id} className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img src={p.primaryImageUrl || ''} alt="" className="h-12 w-10 bg-[#1a1a1f] object-cover" referrerPolicy="no-referrer" />
                  <div>
                    <p className="m-0 font-medium text-[#f3ede2]">{p.name}</p>
                    <p className="m-0 text-[11.5px] text-[#7f786b]">
                      {p.categoryName} {p.sku ? `· ${p.sku}` : ''} · Total: {p.stockQuantity}
                    </p>
                  </div>
                </div>
                <span className={`border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${
                  p.stockStatus === 'out_of_stock'
                    ? 'border-rose-500/40 text-rose-300'
                    : p.stockStatus === 'low_stock'
                    ? 'border-amber-400/40 text-amber-200'
                    : 'border-emerald-500/40 text-emerald-300'
                }`}>
                  {p.stockStatus.replace('_', ' ')}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-3">
                {(p.variants || []).length > 0 ? (
                  (p.variants || []).map((v) => (
                    <div key={v.size} className="flex items-center gap-2 border border-[rgba(243,237,226,0.12)] bg-[#141418] px-3 py-1.5 text-[12px]">
                      <span className="font-semibold text-[#d8c39a]">{v.size}</span>
                      <input
                        type="number"
                        min={0}
                        defaultValue={v.stock}
                        disabled={!canManageCatalogue || savingId === p.id}
                        onBlur={(e) => {
                          const next = Number(e.target.value);
                          if (next !== v.stock) adjustVariant(p, v.size, next);
                        }}
                        className="h-7 w-16 border border-[rgba(243,237,226,0.2)] bg-[#0c0c0f] px-2 text-center text-[#f3ede2] tabular-nums"
                      />
                    </div>
                  ))
                ) : (
                  <div className="flex items-center gap-2 border border-[rgba(243,237,226,0.12)] bg-[#141418] px-3 py-1.5 text-[12px]">
                    <span className="text-[#a69e90]">Units</span>
                    <input
                      type="number"
                      min={0}
                      defaultValue={p.stockQuantity}
                      disabled={!canManageCatalogue || savingId === p.id}
                      onBlur={(e) => {
                        const next = Number(e.target.value);
                        if (next !== p.stockQuantity) adjustVariant(p, 'Standard', next);
                      }}
                      className="h-7 w-20 border border-[rgba(243,237,226,0.2)] bg-[#0c0c0f] px-2 text-center text-[#f3ede2] tabular-nums"
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminCustomersPage() {
  const { isAdminOrOwner } = useStore();
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!isAdminOrOwner) {
      setLoading(false);
      return;
    }
    Promise.all([fetchCustomersAdmin(), fetchAllOrdersAdmin()])
      .then(([c, o]) => {
        setCustomers(c);
        setOrders(o);
      })
      .finally(() => setLoading(false));
  }, [isAdminOrOwner]);

  if (!isAdminOrOwner) {
    return <p className="text-[14px] text-rose-200">Admin or Owner role required to view customer directory.</p>;
  }

  const term = q.trim().toLowerCase();
  const filtered = customers.filter(
    (c) => !term || `${c.fullName} ${c.email} ${c.phone || ''}`.toLowerCase().includes(term)
  );

  return (
    <div className="space-y-6">
      <div className="border-b border-[rgba(243,237,226,0.12)] pb-5">
        <p className="m-0 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">
          <Users size={14} />
          <span>Accounts &amp; History</span>
        </p>
        <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Customers</h1>
      </div>

      <div className="relative max-w-md">
        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7f786b]" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, email, phone..."
          className="h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] pl-9 pr-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
        />
      </div>

      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Loading customers...</p>
      ) : filtered.length === 0 ? (
        <p className="text-[14px] text-[#a69e90]">No registered customers found.</p>
      ) : (
        <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
          <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
            <thead className="bg-[#141418] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Orders</th>
                <th className="px-4 py-3">Verified Spend</th>
                <th className="px-4 py-3">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(243,237,226,0.08)]">
              {filtered.map((c) => {
                const cOrders = orders.filter((o) => o.customerId === c.uid);
                const spend = cOrders
                  .filter((o) => o.paymentStatus === 'verified')
                  .reduce((s, o) => s + (o.totalInr || 0), 0);
                return (
                  <tr key={c.uid} className="bg-[#0f0f11]">
                    <td className="px-4 py-3 font-medium text-[#f3ede2]">{c.fullName}</td>
                    <td className="px-4 py-3 text-[#c7c0b3]">{c.email}</td>
                    <td className="px-4 py-3 tabular-nums text-[#f3ede2]">{cOrders.length}</td>
                    <td className="px-4 py-3 tabular-nums text-[#d8c39a]">{formatInr(spend)}</td>
                    <td className="px-4 py-3 text-[#a69e90]">{formatDateTime(c.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
