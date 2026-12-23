import { Database, Download, RefreshCw, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import {
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  fetchAllReviewsAdmin,
  fetchAllSupportTicketsAdmin,
  fetchCustomersAdmin,
  fetchMediaAssetsAdmin,
  seedInitialDraftCatalog,
} from '../../lib/firestoreService';
import { downloadCsv, formatBytes, formatInr, safeTimestampMs } from '../../lib/format';
import type {
  MediaAssetRecord,
  OrderRecord,
  ProductRecord,
  ProductReviewRecord,
  SupportTicketRecord,
  UserProfile,
} from '../../types/commerce';

type RangeKey = 'today' | '7d' | '30d' | '90d' | 'all';

export function AdminOverviewPage() {
  const { settings, isAdminOrOwner, canManageCatalogue, canManageOrders, refreshCatalog } = useStore();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [reviews, setReviews] = useState<ProductReviewRecord[]>([]);
  const [range, setRange] = useState<RangeKey>('30d');
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ords, prods, media, custs, tks, revs] = await Promise.all([
        canManageOrders ? fetchAllOrdersAdmin() : Promise.resolve([]),
        fetchAllProductsAdmin(),
        fetchMediaAssetsAdmin(),
        isAdminOrOwner ? fetchCustomersAdmin() : Promise.resolve([]),
        canManageOrders ? fetchAllSupportTicketsAdmin() : Promise.resolve([]),
        isAdminOrOwner || canManageCatalogue ? fetchAllReviewsAdmin() : Promise.resolve([]),
      ]);
      setOrders(ords);
      setProducts(prods);
      setAssets(media);
      setCustomers(custs);
      setTickets(tks);
      setReviews(revs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, [canManageOrders, canManageCatalogue, isAdminOrOwner]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredOrders = useMemo(() => {
    if (range === 'all') return orders;
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const cutoff =
      range === 'today'
        ? startOfToday.getTime()
        : range === '7d'
        ? now - 7 * 86400000
        : range === '30d'
        ? now - 30 * 86400000
        : now - 90 * 86400000;
    return orders.filter((o) => safeTimestampMs(o.createdAt) >= cutoff);
  }, [orders, range]);

  const metrics = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const ordersToday = orders.filter((o) => safeTimestampMs(o.createdAt) >= startOfToday.getTime()).length;
    const awaitingReview = filteredOrders.filter((o) =>
      ['pending_review', 'reference_submitted', 'under_review', 'not_started', 'instructions_shown'].includes(o.paymentStatus) &&
      o.orderStatus !== 'cancelled'
    ).length;
    const verifiedPaid = filteredOrders.filter((o) => o.paymentStatus === 'verified');
    const verifiedRevenue = verifiedPaid.reduce((s, o) => s + (Number(o.totalInr) || 0), 0);
    const pendingOrderValue = filteredOrders
      .filter((o) => o.paymentStatus !== 'verified' && o.orderStatus !== 'cancelled')
      .reduce((s, o) => s + (Number(o.totalInr) || 0), 0);
    const preparing = filteredOrders.filter((o) => o.orderStatus === 'preparing' || o.orderStatus === 'accepted').length;
    const shipped = filteredOrders.filter((o) => o.orderStatus === 'shipped' || o.orderStatus === 'out_for_delivery').length;
    const delivered = filteredOrders.filter((o) => o.orderStatus === 'delivered').length;
    const cancelled = filteredOrders.filter((o) => o.orderStatus === 'cancelled').length;
    const publishedCount = products.filter((p) => p.isPublished).length;
    const draftCount = products.length - publishedCount;
    const outOfStock = products.filter((p) => p.stockStatus === 'out_of_stock' || p.stockQuantity <= 0).length;
    const lowStock = products.filter(
      (p) => p.isPublished && p.stockStatus !== 'in_stock' && p.stockQuantity > 0
    ).length;
    const usedBytes = assets.reduce((s, a) => s + (Number(a.fileSizeBytes) || 0), 0);
    const openTickets = tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
    const visibleReviews = reviews.filter((r) => r.status === 'visible');
    const avgRating =
      visibleReviews.length > 0
        ? visibleReviews.reduce((s, r) => s + (Number(r.rating) || 0), 0) / visibleReviews.length
        : null;
    return {
      ordersToday,
      awaitingReview,
      verifiedCount: verifiedPaid.length,
      verifiedRevenue,
      pendingOrderValue,
      preparing,
      shipped,
      delivered,
      cancelled,
      publishedCount,
      draftCount,
      outOfStock,
      lowStock,
      usedBytes,
      openTickets,
      avgRating,
      reviewCount: visibleReviews.length,
    };
  }, [orders, filteredOrders, products, assets, tickets, reviews]);

  const handleSeed = async () => {
    setSeeding(true);
    setNotice(null);
    setError(null);
    try {
      const res = await seedInitialDraftCatalog();
      setNotice(
        `Imported ${res.categoriesAdded} categories and ${res.draftsAdded} unpublished draft products using your original 18 lookbook photos. Review pricing & stock in Products before publishing.`
      );
      await Promise.all([loadData(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Draft import failed.');
    } finally {
      setSeeding(false);
    }
  };

  const handleExportAll = () => {
    downloadCsv(
      `form-and-fit-products-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Name', 'Slug', 'Category', 'PriceINR', 'Stock', 'Published', 'SKU'],
      products.map((p) => [p.id, p.name, p.slug, p.categoryName, p.priceInr, p.stockQuantity, p.isPublished, p.sku])
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-6">
        <div>
          <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">Operations Dashboard</p>
          <h1 className="mt-1 font-display text-[36px] font-normal text-[#f3ede2]">Store Overview</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['today', '7d', '30d', '90d', 'all'] as RangeKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`h-9 cursor-pointer border px-3 text-[11px] font-medium uppercase tracking-[0.12em] ${
                range === key
                  ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
                  : 'border-[rgba(243,237,226,0.18)] bg-[#0f0f11] text-[#d4cec3]'
              }`}
            >
              {key === 'today' ? 'Today' : key === 'all' ? 'All Time' : key}
            </button>
          ))}
          <button
            type="button"
            onClick={loadData}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] px-3 text-[11px] text-[#f3ede2]"
            aria-label="Refresh dashboard"
          >
            <RefreshCw size={13} />
          </button>
        </div>
      </div>

      {/* Setup Checklist */}
      {(!settings.upiId || !settings.qrImageUrl || products.length === 0) && (
        <div className="border border-[rgba(216,195,154,0.34)] bg-[#0f0f11] p-6">
          <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]">
            Launch Setup Checklist
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {products.length === 0 && canManageCatalogue && (
              <div className="flex items-center justify-between gap-3 border border-[rgba(243,237,226,0.12)] bg-[#141418] p-4">
                <div>
                  <p className="m-0 text-[13px] font-semibold text-[#f3ede2]">Import 18 Original Looks as Drafts</p>
                  <p className="m-0 mt-0.5 text-[11.5px] text-[#a69e90]">
                    Creates categories &amp; unpublished drafts — no prices invented.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeed}
                  className="btn-champagne inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 px-3.5 text-[11px] font-semibold uppercase tracking-[0.1em]"
                >
                  <Sparkles size={13} />
                  <span>{seeding ? 'Importing...' : 'Import Drafts'}</span>
                </button>
              </div>
            )}
            {(!settings.upiId || !settings.qrImageUrl) && (
              <div className="flex items-center justify-between gap-3 border border-[rgba(243,237,226,0.12)] bg-[#141418] p-4">
                <div>
                  <p className="m-0 text-[13px] font-semibold text-[#f3ede2]">Configure Store UPI ID &amp; QR Image</p>
                  <p className="m-0 mt-0.5 text-[11.5px] text-[#a69e90]">
                    Required for customers to pay via Store UPI QR.
                  </p>
                </div>
                <Link
                  to="/admin/settings"
                  className="btn-outline-luxury inline-flex h-9 shrink-0 items-center px-3.5 text-[11px] uppercase tracking-[0.1em]"
                >
                  Open Settings
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {notice && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-[13px] text-emerald-200">{notice}</p>}
      {error && <p className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">{error}</p>}

      {/* KPI Cards */}
      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Querying database statistics...</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Link
            to="/admin/orders?status=verified"
            className="block border border-[rgba(216,195,154,0.3)] bg-[#0f0f11] p-5 no-underline transition-colors hover:border-[#d8c39a]"
          >
            <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#d8c39a]">
              Verified Collected Revenue
            </p>
            <p className="m-0 mt-2 font-display text-[34px] text-[#f3ede2] tabular-nums">
              {formatInr(metrics.verifiedRevenue)}
            </p>
            <p className="m-0 mt-1 text-[11.5px] text-[#a69e90]">
              Unverified / pending value: {formatInr(metrics.pendingOrderValue)}
            </p>
          </Link>
          <StatCard to="/admin/orders" label="Orders Today" value={metrics.ordersToday} sub={`${filteredOrders.length} in selected range`} />
          <StatCard to="/admin/orders?status=pending_review" label="Awaiting Payment Review" value={metrics.awaitingReview} sub="Not counted in revenue" />
          <StatCard to="/admin/orders?status=verified" label="Verified Paid Orders" value={metrics.verifiedCount} sub="Manually verified" />
          <StatCard to="/admin/orders?status=preparing" label="Preparing / Accepted" value={metrics.preparing} sub={`Delivered: ${metrics.delivered}`} />
          <StatCard to="/admin/orders?status=shipped" label="Shipped / Out for Delivery" value={metrics.shipped} sub={`Cancelled: ${metrics.cancelled}`} />
          <StatCard
            to="/admin/products"
            label="Products (Published / Drafts)"
            value={`${metrics.publishedCount} / ${metrics.draftCount}`}
            sub={`Out of stock: ${metrics.outOfStock} · Low: ${metrics.lowStock}`}
          />
          <StatCard
            to={isAdminOrOwner ? '/admin/customers' : undefined}
            label="Customers"
            value={isAdminOrOwner ? customers.length : '—'}
            sub={isAdminOrOwner ? 'Registered profiles' : 'Admin/Owner only'}
          />
          <StatCard
            to={canManageOrders ? '/admin/support' : undefined}
            label="Open Support Queries"
            value={canManageOrders ? metrics.openTickets : '—'}
            sub={canManageOrders ? `${tickets.length} total tickets` : 'Order staff only'}
          />
          <StatCard
            to="/admin/reviews"
            label="Average Product Rating"
            value={metrics.avgRating !== null ? `${metrics.avgRating.toFixed(1)} / 5` : '—'}
            sub={
              metrics.reviewCount > 0
                ? `${metrics.reviewCount} visible review${metrics.reviewCount === 1 ? '' : 's'}`
                : 'No visible reviews yet'
            }
          />
          <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#a69e90]">
                Actual Uploaded Media
              </p>
              <Link
                to="/admin/storage"
                className="text-[11px] uppercase tracking-[0.12em] text-[#d8c39a] hover:underline"
              >
                Manage Storage →
              </Link>
            </div>
            <p className="m-0 mt-2 text-[24px] font-display text-[#f3ede2] tabular-nums">
              {formatBytes(metrics.usedBytes)}
            </p>
            <p className="m-0 mt-1 text-[11.5px] text-[#7f786b]">
              {assets.length} tracked file{assets.length === 1 ? '' : 's'} in <span className="text-[#a69e90]">form-fit-media</span>. Check Storage for live bucket totals.
            </p>
          </div>
          <div className="flex flex-col justify-between border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5 sm:col-span-2 xl:col-span-4">
            <div className="flex items-center gap-2 text-[12px] text-[#d8c39a]">
              <Database size={15} />
              <span className="uppercase tracking-[0.14em]">Quick Exports &amp; Shortcuts</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link to="/admin/products/new" className="btn-champagne inline-flex h-10 items-center px-5 text-[11px] font-semibold uppercase tracking-[0.1em]">
                + New Product
              </Link>
              <Link to="/admin/inventory" className="btn-outline-luxury inline-flex h-10 items-center px-4 text-[11px] uppercase tracking-[0.1em]">
                Inventory
              </Link>
              <Link to="/admin/coupons" className="btn-outline-luxury inline-flex h-10 items-center px-4 text-[11px] uppercase tracking-[0.1em]">
                Coupons
              </Link>
              <Link to="/admin/announcements" className="btn-outline-luxury inline-flex h-10 items-center px-4 text-[11px] uppercase tracking-[0.1em]">
                Announcements
              </Link>
              <Link to="/admin/support" className="btn-outline-luxury inline-flex h-10 items-center px-4 text-[11px] uppercase tracking-[0.1em]">
                Support Inbox
              </Link>
              <button
                type="button"
                onClick={handleExportAll}
                className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] uppercase tracking-[0.1em]"
              >
                <Download size={13} />
                <span>Export Products CSV</span>
              </button>
              {canManageCatalogue && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeed}
                  className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] uppercase tracking-[0.1em]"
                >
                  <Sparkles size={13} />
                  <span>{seeding ? 'Importing...' : 'Sync Draft Lookbook (18)'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  to,
}: {
  label: string;
  value: number | string;
  sub?: string;
  to?: string;
}) {
  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#a69e90]">{label}</p>
        {to && <span className="text-[11px] text-[#d8c39a]">→</span>}
      </div>
      <p className="m-0 mt-2 font-display text-[34px] text-[#f3ede2] tabular-nums">{value}</p>
      {sub && <p className="m-0 mt-1 text-[11.5px] text-[#7f786b]">{sub}</p>}
    </>
  );
  if (to) {
    return (
      <Link
        to={to}
        className="block border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5 no-underline transition-colors hover:border-[#d8c39a]"
      >
        {inner}
      </Link>
    );
  }
  return <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">{inner}</div>;
}
