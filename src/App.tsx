import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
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
import { Header } from './components/Header';
import { HorizontalArrivals } from './components/HorizontalArrivals';
import { hasIntroPlayedThisSession, IntroOverlay } from './components/IntroOverlay';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PieceDetailModal } from './components/PieceDetailModal';
import { RunwaySectionHost } from './components/RunwaySectionHost';
import { ScrollProgressBar } from './components/ScrollProgressBar';
import { SizeFitGuideModal, type SizeGuideTab } from './components/SizeFitGuideModal';
import { StoreExperienceSection } from './components/StoreExperienceSection';
import { TypographicStory } from './components/TypographicStory';
import { VisitSection } from './components/VisitSection';
import { HomepageCmsProvider, useHomepageCms } from './context/HomepageCmsContext';
import { StoreProvider, useStore } from './context/StoreContext';
import type { DiscoveryCategory, RunwayPiece } from './data/brand';
import { fetchActiveAnnouncements } from './lib/firestoreService';
import { AccountPage } from './pages/AccountPage';
import { AdminCategoriesPage } from './pages/admin/AdminCategoriesPage';
import { AdminCmsPage } from './pages/admin/AdminCmsPage';
import { AdminHomepagePage } from './pages/admin/AdminHomepagePage';
import { AdminHomepagePreviewPage } from './pages/admin/AdminHomepagePreviewPage';
import { AdminCustomersPage, AdminInventoryPage } from './pages/admin/AdminInventoryCustomers';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminAnnouncementsPage, AdminCouponsPage } from './pages/admin/AdminMarketingPages';
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { AdminPaymentsPage } from './pages/admin/AdminPaymentsPage';
import { AdminProductEditorPage } from './pages/admin/AdminProductEditorPage';
import { AdminProductsPage } from './pages/admin/AdminProductsPage';
import { AdminRunwayPage } from './pages/admin/AdminRunwayPage';
import { AdminStoragePage } from './pages/admin/AdminStoragePage';
import { AdminReviewsPage, AdminSupportInboxPage } from './pages/admin/AdminSupportReviews';
import {
  AdminAuditLogsPage,
  AdminSettingsPage,
  AdminTeamPage,
} from './pages/admin/AdminTeamSettingsAudit';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { CollectionsPage } from './pages/CollectionsPage';
import { HelpPage } from './pages/HelpPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { OrderDetailCustomerPage } from './pages/OrderDetailCustomerPage';
import { PolicyPage } from './pages/PolicyPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { TrackOrderPage } from './pages/TrackOrderPage';
import { WishlistPage } from './pages/WishlistPage';
import type { AnnouncementRecord, HomepageSectionKey } from './types/commerce';

function ScrollToTopAndHash() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.replace('#', ''));
      if (target) {
        setTimeout(() => target.scrollIntoView({ behavior: 'smooth' }), 60);
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);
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
  const { orderedBodyKeys, isSectionVisible } = useHomepageCms();

  const renderSection = (key: HomepageSectionKey) => {
    if (!isSectionVisible(key)) return null;
    switch (key) {
      case 'runway':
        return (
          <RunwaySectionHost
            key={key}
            onSelectPiece={onSelectPiece}
            onOpenSizeGuide={() => onOpenSizeGuide('shirts')}
          />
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

  return <>{orderedBodyKeys.map(renderSection)}</>;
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
        {introDone && isHome && <ScrollProgressBar />}

        <main>
          <ErrorBoundary>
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
