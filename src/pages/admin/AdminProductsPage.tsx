import { Download, Edit3, Eye, EyeOff, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import {
  deleteProductDoc,
  fetchAllProductsAdmin,
  toggleProductPublish,
} from '../../lib/firestoreService';
import { downloadCsv, formatInr } from '../../lib/format';
import type { ProductRecord } from '../../types/commerce';

export function AdminProductsPage() {
  const { isAdminOrOwner, canManageCatalogue, refreshCatalog } = useStore();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setProducts(await fetchAllProductsAdmin());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch products.');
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
      if (statusFilter === 'published' && !(p.isPublished && !p.isArchived)) return false;
      if (statusFilter === 'draft' && !(!p.isPublished && !p.isArchived)) return false;
      if (statusFilter === 'archived' && !p.isArchived) return false;
      if (!term) return true;
      return `${p.name} ${p.sku || ''} ${p.categoryName} ${p.slug}`.toLowerCase().includes(term);
    });
  }, [products, q, statusFilter]);

  const handleToggle = async (p: ProductRecord) => {
    if (p.isArchived && !p.isPublished) {
      setError(`Unarchive "${p.name}" from Edit before publishing.`);
      return;
    }
    if (!p.isPublished && p.priceInr <= 0) {
      setError(`Set a valid INR price for "${p.name}" before publishing.`);
      return;
    }
    setError(null);
    try {
      await toggleProductPublish(p, !p.isPublished);
      await Promise.all([load(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update publish status.');
    }
  };

  const handleDelete = async (p: ProductRecord) => {
    setError(null);
    try {
      await deleteProductDoc(p);
      setPendingDeleteId(null);
      await Promise.all([load(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete product.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-5">
        <div>
          <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">Catalogue CMS</p>
          <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Products</h1>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'products.csv',
                ['Name', 'Slug', 'Category', 'PriceINR', 'Stock', 'Published', 'SKU'],
                products.map((p) => [p.name, p.slug, p.categoryName, p.priceInr, p.stockQuantity, p.isPublished, p.sku])
              )
            }
            className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] uppercase tracking-[0.12em]"
          >
            <Download size={13} />
            <span>CSV</span>
          </button>
          {canManageCatalogue && (
            <Link to="/admin/products/new" className="btn-champagne inline-flex h-10 items-center gap-2 px-5 text-[11px] font-semibold uppercase tracking-[0.12em]">
              <Plus size={14} />
              <span>Add Product</span>
            </Link>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7f786b]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, SKU, category..."
            className="h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] pl-9 pr-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
          />
        </div>
        {(['all', 'published', 'draft', 'archived'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`h-10 cursor-pointer border px-4 text-[11px] uppercase tracking-[0.12em] ${
              statusFilter === s ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]' : 'border-[rgba(243,237,226,0.18)] text-[#d4cec3]'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {error && <p className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-200">{error}</p>}

      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Loading products...</p>
      ) : filtered.length === 0 ? (
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-10 text-center text-[14px] text-[#a69e90]">
          No products found. Add a product or import the 18 draft looks from Overview.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
          <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
            <thead className="bg-[#141418] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(243,237,226,0.08)]">
              {filtered.map((p) => (
                <tr key={p.id} className="bg-[#0f0f11] hover:bg-[#141418]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={p.primaryImageUrl || p.images?.[0]?.url || ''}
                        alt=""
                        className="h-12 w-10 shrink-0 bg-[#1a1a1f] object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <div>
                        <p className="m-0 font-medium text-[#f3ede2]">{p.name}</p>
                        <p className="m-0 text-[11px] text-[#7f786b]">/products/{p.slug}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[#c7c0b3]">{p.categoryName}</td>
                  <td className="px-4 py-3 tabular-nums text-[#f3ede2]">
                    {p.priceInr > 0 ? formatInr(p.priceInr) : <span className="text-amber-300">Unpriced</span>}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-[#c7c0b3]">{p.stockQuantity}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${
                        p.isArchived
                          ? 'border-[rgba(243,237,226,0.22)] bg-[#1c1c21] text-[#a69e90]'
                          : p.isPublished
                          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                          : 'border-amber-400/40 bg-amber-400/12 text-amber-200'
                      }`}
                    >
                      {p.isArchived ? 'Archived' : p.isPublished ? 'Published' : 'Draft'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        to={`/admin/products/${p.id}/edit`}
                        className="inline-flex h-8 w-8 items-center justify-center border border-[rgba(243,237,226,0.18)] text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]"
                        title="Edit"
                      >
                        <Edit3 size={13} />
                      </Link>
                      {canManageCatalogue && (
                        <button
                          type="button"
                          disabled={p.isArchived && !p.isPublished}
                          onClick={() => handleToggle(p)}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#f3ede2] hover:border-[#d8c39a] disabled:cursor-not-allowed disabled:opacity-40"
                          title={
                            p.isArchived && !p.isPublished
                              ? 'Unarchive in Edit before publishing'
                              : p.isPublished
                              ? 'Unpublish to Draft'
                              : 'Publish'
                          }
                        >
                          {p.isPublished && !p.isArchived ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                      )}
                      {isAdminOrOwner && (
                        pendingDeleteId === p.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(p)}
                              className="cursor-pointer border border-rose-400 bg-rose-500/20 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-rose-200 hover:bg-rose-500/30"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent px-2 py-1 text-[10px] uppercase tracking-[0.08em] text-[#a69e90] hover:text-[#f3ede2]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(p.id)}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#a69e90] hover:border-rose-400 hover:text-rose-300"
                            title="Delete"
                          >
                            <Trash2 size={13} />
                          </button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
