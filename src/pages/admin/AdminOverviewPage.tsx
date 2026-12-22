import { AlertTriangle, Database, Download, RefreshCw, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import {
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  fetchMediaAssetsAdmin,
  seedInitialDraftCatalog,
} from '../../lib/firestoreService';
import { downloadCsv, formatBytes, formatInr, safeTimestampMs } from '../../lib/format';
import type { MediaAssetRecord, OrderRecord, ProductRecord } from '../../types/commerce';

type RangeKey = 'today' | '7d' | '30d' | '90d' | 'all';

export function AdminOverviewPage() {
  const { settings, canManageCatalogue, canManageOrders, refreshCatalog } = useStore();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [range, setRange] = useState<RangeKey>('30d');
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ords, prods, media] = await Promise.all([
        canManageOrders ? fetchAllOrdersAdmin() : Promise.resolve([]),
        fetchAllProductsAdmin(),
        fetchMediaAssetsAdmin(),
      ]);
      setOrders(ords);
      setProducts(prods);
      setAssets(media);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, [canManageOrders]);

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
      ['reference_submitted', 'under_review', 'not_started', 'instructions_shown'].includes(o.paymentStatus) &&
      o.orderStatus !== 'cancelled'
    ).length;
    const verifiedPaid = filteredOrders.filter((o) => o.paymentStatus === 'verified');
    const verifiedRevenue = verifiedPaid.reduce((s, o) => s + (Number(o.totalInr) || 0), 0);
    const grossOrderValue = filteredOrders
      .filter((o) => o.orderStatus !== 'cancelled')
      .reduce((s, o) => s + (Number(o.totalInr) || 0), 0);
    const preparing = filteredOrders.filter((o) => o.orderStatus === 'preparing' || o.orderStatus === 'accepted').length;
    const shipped = filteredOrders.filter((o) => o.orderStatus === 'shipped' || o.orderStatus === 'out_for_delivery').length;
    const delivered = filteredOrders.filter((o) => o.orderStatus === 'delivered').length;
    const cancelled = filteredOrders.filter((o) => o.orderStatus === 'cancelled').length;
    const lowStock = products.filter((p) => p.isPublished && p.stockStatus !== 'in_stock').length;
    const usedBytes = assets.reduce((s, a) => s + (Number(a.fileSizeBytes) || 0), 0);
    const quotaBytes = settings.storageQuotaBytes || 5 * 1024 * 1024 * 1024;
    const storagePct = Math.min(100, (usedBytes / quotaBytes) * 100);
    return {
      ordersToday,
      awaitingReview,
      verifiedCount: verifiedPaid.length,
      verifiedRevenue,
      grossOrderValue,
      preparing,
      shipped,
      delivered,
      cancelled,
      lowStock,
      usedBytes,
      quotaBytes,
      storagePct,
    };
  }, [orders, filteredOrders, products, assets, settings.storageQuotaBytes]);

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

      {/* Storage warning */}
      {metrics.storagePct >= 80 && (
        <div className="flex items-start gap-3 border border-amber-400/50 bg-amber-400/12 p-4 text-[13px] text-amber-200">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="m-0 font-semibold">
              Storage Usage Warning ({metrics.storagePct.toFixed(1)}%)
            </p>
            <p className="m-0 mt-0.5">
              {metrics.storagePct >= 100
                ? 'Storage quota reached. New uploads are blocked until unused files are deleted.'
                : 'Review unused media files in Admin > Storage before approaching 100%.'}
            </p>
          </div>
        </div>
      )}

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
          <div className="border border-[rgba(216,195,154,0.3)] bg-[#0f0f11] p-5">
            <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#d8c39a]">
              Verified Collected Revenue
            </p>
            <p className="m-0 mt-2 font-display text-[34px] text-[#f3ede2] tabular-nums">
              {formatInr(metrics.verifiedRevenue)}
            </p>
            <p className="m-0 mt-1 text-[11.5px] text-[#a69e90]">
              Gross order value (incl. pending): {formatInr(metrics.grossOrderValue)}
            </p>
          </div>
          <StatCard label="Orders Today" value={metrics.ordersToday} sub={`${filteredOrders.length} in selected range`} />
          <StatCard label="Awaiting Payment Review" value={metrics.awaitingReview} sub="Not counted in revenue" />
          <StatCard label="Verified Paid Orders" value={metrics.verifiedCount} sub="Manually verified" />
          <StatCard label="Preparing / Accepted" value={metrics.preparing} />
          <StatCard label="Shipped / Out for Delivery" value={metrics.shipped} />
          <StatCard label="Delivered" value={metrics.delivered} sub={`Cancelled: ${metrics.cancelled}`} />
          <StatCard
            label="Products / Low Stock"
            value={`${products.length} / ${metrics.lowStock}`}
            sub={`Published: ${products.filter((p) => p.isPublished).length}`}
          />
          <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5 sm:col-span-2">
            <div className="flex items-center justify-between">
              <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#a69e90]">Storage Used (Uploaded Media)</p>
              <span className="text-[12px] text-[#d8c39a] tabular-nums">{metrics.storagePct.toFixed(1)}%</span>
            </div>
            <p className="m-0 mt-2 text-[18px] font-semibold text-[#f3ede2] tabular-nums">
              {formatBytes(metrics.usedBytes)} / {formatBytes(metrics.quotaBytes)}
            </p>
            <div className="mt-3 h-2 w-full bg-[#1a1a20]">
              <div className="h-full bg-[#d8c39a]" style={{ width: `${metrics.storagePct}%` }} />
            </div>
          </div>
          <div className="flex flex-col justify-between border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5 sm:col-span-2">
            <div className="flex items-center gap-2 text-[12px] text-[#d8c39a]">
              <Database size={15} />
              <span className="uppercase tracking-[0.14em]">Quick Exports &amp; Actions</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2.5">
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
              <Link to="/admin/products/new" className="btn-champagne inline-flex h-10 items-center px-5 text-[11px] font-semibold uppercase tracking-[0.1em]">
                + New Product
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">
      <p className="m-0 text-[10.5px] uppercase tracking-[0.16em] text-[#a69e90]">{label}</p>
      <p className="m-0 mt-2 font-display text-[34px] text-[#f3ede2] tabular-nums">{value}</p>
      {sub && <p className="m-0 mt-1 text-[11.5px] text-[#7f786b]">{sub}</p>}
    </div>
  );
}
