import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AboutSection } from './components/AboutSection';
import { AccessoriesSection } from './components/AccessoriesSection';
import { AppInstallSection } from './components/AppInstallSection';
import { CollectionGallery } from './components/CollectionGallery';
import { ContactSection } from './components/ContactSection';
import { DesktopCursorAccent } from './components/DesktopCursorAccent';
import { EditorialShowcaseSection } from './components/EditorialShowcaseSection';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FashionDiscoverySection } from './components/FashionDiscoverySection';
import { FeaturedCollections } from './components/FeaturedCollections';
import { FloatingActions } from './components/FloatingActions';
import { Footer } from './components/Footer';
import { FreeAlterationBanner } from './components/FreeAlterationBanner';
import { Header } from './components/Header';
import { HorizontalArrivals } from './components/HorizontalArrivals';
import { hasIntroPlayedThisSession, IntroOverlay } from './components/IntroOverlay';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PieceDetailModal } from './components/PieceDetailModal';
import { ScrollProgressBar } from './components/ScrollProgressBar';
import { SizeFitGuideModal, type SizeGuideTab } from './components/SizeFitGuideModal';
import { StoreExperienceSection } from './components/StoreExperienceSection';
import { TypographicStory } from './components/TypographicStory';
import { VisitSection } from './components/VisitSection';
import { WelcomeCustomerBar } from './components/WelcomeCustomerBar';
import { HomepageCmsProvider, useHomepageCms } from './context/HomepageCmsContext';
import { StoreProvider, useStore } from './context/StoreContext';
import type { DiscoveryCategory, RunwayPiece } from './data/brand';
import { fetchActiveAnnouncements } from './lib/firestoreService';
import type { AnnouncementRecord, HomepageSectionKey } from './types/commerce';

const RunwaySectionHost = lazy(() =>
  import('./components/RunwaySectionHost').then((m) => ({ default: m.RunwaySectionHost }))
);

// Lazy-loaded Public Commerce & Account Routes
const CollectionsPage = lazy(() =>
  import('./pages/CollectionsPage').then((m) => ({ default: m.CollectionsPage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const CartPage = lazy(() => import('./pages/CartPage').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const OrderConfirmationPage = lazy(() =>
  import('./pages/OrderConfirmationPage').then((m) => ({ default: m.OrderConfirmationPage }))
);
const OrderDetailCustomerPage = lazy(() =>
  import('./pages/OrderDetailCustomerPage').then((m) => ({ default: m.OrderDetailCustomerPage }))
);
const TrackOrderPage = lazy(() =>
  import('./pages/TrackOrderPage').then((m) => ({ default: m.TrackOrderPage }))
);
const WishlistPage = lazy(() =>
  import('./pages/WishlistPage').then((m) => ({ default: m.WishlistPage }))
);
const HelpPage = lazy(() => import('./pages/HelpPage').then((m) => ({ default: m.HelpPage })));
const AccountPage = lazy(() =>
  import('./pages/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const PolicyPage = lazy(() =>
  import('./pages/PolicyPage').then((m) => ({ default: m.PolicyPage }))
);

// Lazy-loaded Admin Portal Routes (keeps Three.js & Admin CMS out of initial storefront bundle)
const AdminLayout = lazy(() =>
  import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminOverviewPage = lazy(() =>
  import('./pages/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage }))
);
const AdminProductsPage = lazy(() =>
  import('./pages/admin/AdminProductsPage').then((m) => ({ default: m.AdminProductsPage }))
);
const AdminProductEditorPage = lazy(() =>
  import('./pages/admin/AdminProductEditorPage').then((m) => ({ default: m.AdminProductEditorPage }))
);
const AdminCategoriesPage = lazy(() =>
  import('./pages/admin/AdminCategoriesPage').then((m) => ({ default: m.AdminCategoriesPage }))
);
const AdminOrdersPage = lazy(() =>
  import('./pages/admin/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage }))
);
const AdminPaymentsPage = lazy(() =>
  import('./pages/admin/AdminPaymentsPage').then((m) => ({ default: m.AdminPaymentsPage }))
);
const AdminInventoryPage = lazy(() =>
  import('./pages/admin/AdminInventoryCustomers').then((m) => ({ default: m.AdminInventoryPage }))
);
const AdminCustomersPage = lazy(() =>
  import('./pages/admin/AdminInventoryCustomers').then((m) => ({ default: m.AdminCustomersPage }))
);
const AdminCouponsPage = lazy(() =>
  import('./pages/admin/AdminMarketingPages').then((m) => ({ default: m.AdminCouponsPage }))
);
const AdminAnnouncementsPage = lazy(() =>
  import('./pages/admin/AdminMarketingPages').then((m) => ({ default: m.AdminAnnouncementsPage }))
);
const AdminRunwayPage = lazy(() =>
  import('./pages/admin/AdminRunwayPage').then((m) => ({ default: m.AdminRunwayPage }))
);
const AdminHomepagePage = lazy(() =>
  import('./pages/admin/AdminHomepagePage').then((m) => ({ default: m.AdminHomepagePage }))
);
const AdminHomepagePreviewPage = lazy(() =>
  import('./pages/admin/AdminHomepagePreviewPage').then((m) => ({
    default: m.AdminHomepagePreviewPage,
  }))
);
const AdminCmsPage = lazy(() =>
  import('./pages/admin/AdminCmsPage').then((m) => ({ default: m.AdminCmsPage }))
);
const AdminStoragePage = lazy(() =>
  import('./pages/admin/AdminStoragePage').then((m) => ({ default: m.AdminStoragePage }))
);
const AdminSupportInboxPage = lazy(() =>
  import('./pages/admin/AdminSupportReviews').then((m) => ({ default: m.AdminSupportInboxPage }))
);
const AdminReviewsPage = lazy(() =>
  import('./pages/admin/AdminSupportReviews').then((m) => ({ default: m.AdminReviewsPage }))
);
const AdminTeamPage = lazy(() =>
  import('./pages/admin/AdminTeamSettingsAudit').then((m) => ({ default: m.AdminTeamPage }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminTeamSettingsAudit').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminAuditLogsPage = lazy(() =>
  import('./pages/admin/AdminTeamSettingsAudit').then((m) => ({ default: m.AdminAuditLogsPage }))
);

function RouteLoadingFallback() {
  return (
    <div
      className="flex min-h-[45vh] items-center justify-center bg-[#080809] px-6 py-16 text-[12px] uppercase tracking-[0.2em] text-[#d8c39a]"
      role="status"
      aria-live="polite"
    >
      Loading...
    </div>
  );
}

function RunwayRedirectRoute() {
  const { settings } = useStore();
  return <Navigate to={settings.runwayEnabled === false ? '/' : '/#runway'} replace />;
}

function ScrollToTopAndHash() {
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const { settings } = useStore();
  useEffect(() => {
    if (hash === '#runway' && settings.runwayEnabled === false) {
      navigate('/', { replace: true });
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    if (hash) {
      const target = document.getElementById(hash.replace('#', ''));
      if (target) {
        setTimeout(() => target.scrollIntoView({ behavior: 'smooth' }), 60);
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash, settings.runwayEnabled, navigate]);
  return null;
}

function AnnouncementBar() {
  const { settings } = useStore();
  const { isSectionVisible, getSectionContent } = useHomepageCms();
  const [banner, setBanner] = useState<AnnouncementRecord | null>(null);

  useEffect(() => {
    let active = true;
    fetchActiveAnnouncements()
      .then((list) => {
        if (!active) return;
        const top = list.find((a) => a.location === 'top_banner') || null;
        setBanner(top);
      })
      .catch(() => {
        // Non-critical announcement fetch failure silently falls back to store settings
      });
    return () => {
      active = false;
    };
  }, []);

  if (settings.maintenanceMode) {
    return (
      <div
        role="status"
        className="border-b border-amber-400/40 bg-amber-500/15 px-4 py-2 text-center text-[12px] tracking-[0.04em] text-amber-200"
      >
        Store maintenance notice: browsing remains available while updates are in progress.
      </div>
    );
  }

  if (!isSectionVisible('announcement_bar')) return null;

  const cms = getSectionContent('announcement_bar');
  const cmsText = cms?.heading?.trim() || '';
  const allowFallback = !cms || cms.extra?.fallbackFromSettings !== 'false';

  const fallbackText = banner
    ? [banner.title, banner.description].filter(Boolean).join(' — ')
    : settings.announcement;

  const text = cmsText || (allowFallback ? fallbackText : '');
  if (!text) return null;

  const linkUrl = cmsText ? cms?.ctaHref || '' : banner?.linkUrl || '';
  const isSafeRelativeOrHttps =
    linkUrl && (linkUrl.startsWith('/') || linkUrl.startsWith('https://'));

  return (
    <div
      role="status"
      className="border-b border-[rgba(216,195,154,0.28)] bg-[#141418] px-4 py-2 text-center text-[12px] tracking-[0.04em] text-[#d8c39a]"
    >
      {isSafeRelativeOrHttps && linkUrl ? (
        linkUrl.startsWith('/') ? (
          <Link to={linkUrl} className="hover:underline">
            {text}
          </Link>
        ) : (
          <a href={linkUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
            {text}
          </a>
        )
      ) : (
        text
      )}
    </div>
  );
}

export function HomepageSectionsContent({
  onSelectPiece,
  activeCategory,
  onCategoryChange,
  onOpenSizeGuide,
}: {
  onSelectPiece: (piece: RunwayPiece) => void;
  activeCategory: DiscoveryCategory;
  onCategoryChange: (cat: DiscoveryCategory) => void;
  onOpenSizeGuide: (tab?: SizeGuideTab) => void;
}) {
  const { settings } = useStore();
  const { orderedBodyKeys, isSectionVisible } = useHomepageCms();

  const renderSection = (key: HomepageSectionKey) => {
    if (!isSectionVisible(key)) return null;
    switch (key) {
      case 'runway':
        if (settings.runwayEnabled === false) return null;
        return (
          <Suspense
            key={key}
            fallback={
              <div className="flex min-h-[60vh] items-center justify-center bg-[#0b0b0c] text-[12px] uppercase tracking-[0.2em] text-[#d8c39a]">
                Loading Runway...
              </div>
            }
          >
            <RunwaySectionHost
              onSelectPiece={onSelectPiece}
              onOpenSizeGuide={() => onOpenSizeGuide('shirts')}
            />
          </Suspense>
        );
      case 'typographic_story':
        return <TypographicStory key={key} />;
      case 'featured_collections':
        return <FeaturedCollections key={key} onSelectCategory={onCategoryChange} />;
      case 'fashion_discovery':
        return (
          <FashionDiscoverySection
            key={key}
            activeCategory={activeCategory}
            onCategoryChange={onCategoryChange}
            onOpenSizeGuide={onOpenSizeGuide}
          />
        );
      case 'collection_gallery':
        return <CollectionGallery key={key} onOpenSizeGuide={onOpenSizeGuide} />;
      case 'new_arrivals':
        return <HorizontalArrivals key={key} />;
      case 'editorial_showcase':
        return <EditorialShowcaseSection key={key} />;
      case 'accessories':
        return <AccessoriesSection key={key} />;
      case 'about':
        return <AboutSection key={key} />;
      case 'store_experience':
        return <StoreExperienceSection key={key} />;
      case 'visit':
        return <VisitSection key={key} />;
      case 'contact':
        return <ContactSection key={key} />;
      case 'app_install':
        return <AppInstallSection key={key} />;
      default:
        return null;
    }
  };

  return (
    <>
      <div className="mx-auto max-w-[1400px] px-4 pt-4 sm:px-8 lg:px-14">
        <FreeAlterationBanner compact />
      </div>
      {orderedBodyKeys.map(renderSection)}
    </>
  );
}

function AppShell() {
  const location = useLocation();
  const isHome = location.pathname === '/';

  // Only show the cinematic intro overlay on the homepage entry
  const [introDone, setIntroDone] = useState<boolean>(() =>
    !isHome || hasIntroPlayedThisSession()
  );
  const [selectedPiece, setSelectedPiece] = useState<RunwayPiece | null>(null);
  const [activeCategory, setActiveCategory] = useState<DiscoveryCategory>('ALL LOOKS');
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [sizeGuideTab, setSizeGuideTab] = useState<SizeGuideTab>('shirts');

  const openSizeGuide = useCallback((tab: SizeGuideTab = 'shirts') => {
    setSizeGuideTab(tab);
    setSizeGuideOpen(true);
  }, []);

  const handleIntroComplete = useCallback(() => {
    setIntroDone(true);
  }, []);

  useEffect(() => {
    if (!introDone && isHome) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [introDone, isHome]);

  return (
    <div id="home" className="min-h-screen bg-[#080809] text-[#f3ede2]">
      <ScrollToTopAndHash />
      {!introDone && isHome && <IntroOverlay onComplete={handleIntroComplete} />}

      <div
        aria-hidden={!introDone && isHome}
        inert={!introDone && isHome ? true : undefined}
        className="transition-opacity duration-500"
      >
        <AnnouncementBar />
        <Header />
        {isHome && <WelcomeCustomerBar />}
        {introDone && isHome && <ScrollProgressBar />}

        <main>
          <ErrorBoundary>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
              {/* Preserved Original Homepage Showcase + 3D Runway (Host CMS Controlled) */}
              <Route
                path="/"
                element={
                  <HomepageSectionsContent
                    onSelectPiece={setSelectedPiece}
                    activeCategory={activeCategory}
                    onCategoryChange={setActiveCategory}
                    onOpenSizeGuide={openSizeGuide}
                  />
                }
              />

              {/* Runway direct route obeys global ON/OFF toggle */}
              <Route path="/runway" element={<RunwayRedirectRoute />} />

              {/* Public Commerce Routes */}
              <Route path="/collections" element={<CollectionsPage />} />
              <Route path="/collections/:categorySlug" element={<CollectionsPage />} />
              <Route
                path="/products/:productSlug"
                element={<ProductDetailPage onOpenSizeGuide={openSizeGuide} />}
              />
              <Route
                path="/product/:productSlug"
                element={<ProductDetailPage onOpenSizeGuide={openSizeGuide} />}
              />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route
                path="/order-confirmation/:publicOrderNumber"
                element={<OrderConfirmationPage />}
              />
              <Route path="/track-order" element={<TrackOrderPage />} />
              <Route path="/wishlist" element={<WishlistPage />} />
              <Route path="/help" element={<HelpPage />} />

              {/* Customer Account Routes */}
              <Route path="/account" element={<AccountPage />} />
              <Route path="/account/orders" element={<AccountPage />} />
              <Route path="/account/addresses" element={<AccountPage />} />
              <Route
                path="/account/orders/:publicOrderNumber"
                element={<OrderDetailCustomerPage />}
              />

              {/* Info & Policies */}
              <Route path="/contact" element={<PolicyPage type="contact" />} />
              <Route path="/privacy" element={<PolicyPage type="privacy" />} />
              <Route path="/terms" element={<PolicyPage type="terms" />} />
              <Route path="/returns" element={<PolicyPage type="returns" />} />

              {/* Protected Admin Routes */}
              <Route
                path="/admin"
                element={
                  <AdminLayout>
                    <AdminOverviewPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/products"
                element={
                  <AdminLayout>
                    <AdminProductsPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/products/new"
                element={
                  <AdminLayout>
                    <AdminProductEditorPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/products/:id/edit"
                element={
                  <AdminLayout>
                    <AdminProductEditorPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/categories"
                element={
                  <AdminLayout>
                    <AdminCategoriesPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/orders"
                element={
                  <AdminLayout>
                    <AdminOrdersPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/orders/:id"
                element={
                  <AdminLayout>
                    <AdminOrdersPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/payments"
                element={
                  <AdminLayout>
                    <AdminPaymentsPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/inventory"
                element={
                  <AdminLayout>
                    <AdminInventoryPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/customers"
                element={
                  <AdminLayout>
                    <AdminCustomersPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/coupons"
                element={
                  <AdminLayout>
                    <AdminCouponsPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/announcements"
                element={
                  <AdminLayout>
                    <AdminAnnouncementsPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/runway"
                element={
                  <AdminLayout>
                    <AdminRunwayPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/homepage"
                element={
                  <AdminLayout>
                    <AdminHomepagePage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/homepage/preview"
                element={
                  <AdminLayout>
                    <AdminHomepagePreviewPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/cms"
                element={
                  <AdminLayout>
                    <AdminCmsPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/storage"
                element={
                  <AdminLayout>
                    <AdminStoragePage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/support"
                element={
                  <AdminLayout>
                    <AdminSupportInboxPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/reviews"
                element={
                  <AdminLayout>
                    <AdminReviewsPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/team"
                element={
                  <AdminLayout>
                    <AdminTeamPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/settings"
                element={
                  <AdminLayout>
                    <AdminSettingsPage />
                  </AdminLayout>
                }
              />
              <Route
                path="/admin/audit-logs"
                element={
                  <AdminLayout>
                    <AdminAuditLogsPage />
                  </AdminLayout>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </main>

        <Footer />
      </div>

      {introDone && isHome && <FloatingActions />}
      {introDone && isHome && <DesktopCursorAccent />}
      <OfflineIndicator />

      <PieceDetailModal
        piece={selectedPiece}
        onClose={() => setSelectedPiece(null)}
        onOpenSizeGuide={openSizeGuide}
      />

      <SizeFitGuideModal
        open={sizeGuideOpen}
        initialTab={sizeGuideTab}
        onClose={() => setSizeGuideOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <HomepageCmsProvider>
          <AppShell />
        </HomepageCmsProvider>
      </StoreProvider>
    </BrowserRouter>
  );
}
