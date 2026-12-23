import { ArrowLeft, Eye, Loader2, Rocket } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HomepageSectionsContent } from '../../App';
import { Footer } from '../../components/Footer';
import { Header } from '../../components/Header';
import { PieceDetailModal } from '../../components/PieceDetailModal';
import { SizeFitGuideModal, type SizeGuideTab } from '../../components/SizeFitGuideModal';
import { HomepageCmsProvider } from '../../context/HomepageCmsContext';
import type { DiscoveryCategory, RunwayPiece } from '../../data/brand';
import {
  fetchAllHomepageDraftsAdmin,
  fetchPrivateDraftSignedUrl,
  publishHomepageSectionAdmin,
} from '../../lib/firestoreService';
import {
  createInitialDraftRecord,
  HOMEPAGE_SECTION_DEFINITIONS,
} from '../../lib/homepageDefaults';
import type {
  HomepageDraftRecord,
  HomepagePublishedRecord,
  HomepageSectionContent,
  HomepageSectionKey,
} from '../../types/commerce';

export function AdminHomepagePreviewPage() {
  const [drafts, setDrafts] = useState<Array<Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>>>([]);
  const [overrideMap, setOverrideMap] = useState<Partial<Record<HomepageSectionKey, HomepagePublishedRecord>>>({});
  const [includeUnpublishedItems, setIncludeUnpublishedItems] = useState(true);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedPiece, setSelectedPiece] = useState<RunwayPiece | null>(null);
  const [activeCategory, setActiveCategory] = useState<DiscoveryCategory>('ALL LOOKS');
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [sizeGuideTab, setSizeGuideTab] = useState<SizeGuideTab>('shirts');

  const buildPreviewMap = useCallback(
    async (
      list: Array<Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>>,
      showDraftItems: boolean
    ) => {
      const map: Partial<Record<HomepageSectionKey, HomepagePublishedRecord>> = {};
      await Promise.all(
        list.map(async (sec) => {
          const content: HomepageSectionContent = structuredClone(sec.draft);
          if (content.mediaIsPrivateDraft && content.mediaStoragePath) {
            const signed = await fetchPrivateDraftSignedUrl(
              content.mediaStoragePath,
              content.mediaBucket || undefined
            );
            if (signed) content.mediaUrl = signed;
          }
          if (Array.isArray(content.items)) {
            content.items = await Promise.all(
              content.items.map(async (it) => {
                const nextItem = { ...it };
                if (nextItem.imageIsPrivateDraft && nextItem.imageStoragePath) {
                  const signed = await fetchPrivateDraftSignedUrl(
                    nextItem.imageStoragePath,
                    nextItem.imageBucket || undefined
                  );
                  if (signed) nextItem.imageUrl = signed;
                }
                if (showDraftItems) nextItem.isPublished = true;
                return nextItem;
              })
            );
          }
          map[sec.key] = {
            key: sec.key,
            label: sec.label,
            zone: sec.zone,
            sortOrder: sec.sortOrder,
            isEnabled: sec.isEnabled,
            isPublished: sec.isEnabled,
            content,
          };
        })
      );
      setOverrideMap(map);
    },
    []
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const saved = await fetchAllHomepageDraftsAdmin();
      const byKey = new Map(saved.map((r) => [r.key, r]));
      const merged = HOMEPAGE_SECTION_DEFINITIONS.map((def) => {
        const existing = byKey.get(def.key);
        if (!existing) return createInitialDraftRecord(def);
        return {
          key: existing.key,
          label: existing.label || def.label,
          description: existing.description || def.description,
          zone: existing.zone || def.zone,
          sortOrder: existing.sortOrder ?? def.defaultSortOrder,
          isEnabled: existing.isEnabled !== false,
          status: existing.status || 'published',
          hasUnpublishedChanges: Boolean(existing.hasUnpublishedChanges),
          draft: existing.draft ? structuredClone(existing.draft) : structuredClone(def.defaultContent),
        };
      });
      setDrafts(merged);
      await buildPreviewMap(merged, includeUnpublishedItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load draft preview.');
    } finally {
      setLoading(false);
    }
  }, [buildPreviewMap, includeUnpublishedItems]);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggleDraftItems = async (nextVal: boolean) => {
    setIncludeUnpublishedItems(nextVal);
    await buildPreviewMap(drafts, nextVal);
  };

  const handlePublishAll = async () => {
    const pending = drafts.filter((d) => d.hasUnpublishedChanges);
    if (pending.length === 0) return;
    setPublishing(true);
    setError(null);
    setNotice(null);
    try {
      for (const sec of pending) {
        await publishHomepageSectionAdmin(sec);
      }
      setNotice(`Published ${pending.length} section${pending.length === 1 ? '' : 's'} live.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish draft changes.');
    } finally {
      setPublishing(false);
    }
  };

  const pendingCount = drafts.filter((d) => d.hasUnpublishedChanges).length;
  const announcementDraft = overrideMap.announcement_bar;

  return (
    <div className="space-y-4">
      {/* Sticky Admin Preview Banner */}
      <div className="sticky top-0 z-[100] flex flex-wrap items-center justify-between gap-3 border border-[#d8c39a]/40 bg-[#141418]/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2.5 text-[12.5px] text-[#f3ede2]">
          <Eye size={15} className="text-[#d8c39a]" />
          <span className="font-semibold uppercase tracking-[0.12em] text-[#d8c39a]">
            Draft Preview
          </span>
          <span className="hidden text-[#a69e90] sm:inline">
            Visible only to authorized Admins. Private draft images use temporary signed URLs.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex cursor-pointer items-center gap-1.5 text-[11.5px] text-[#d4cec3]">
            <input
              type="checkbox"
              checked={includeUnpublishedItems}
              onChange={(e) => handleToggleDraftItems(e.target.checked)}
              className="accent-[#d8c39a]"
            />
            Show Draft Items
          </label>
          <Link
            to="/admin/homepage"
            className="btn-outline-luxury inline-flex h-9 items-center gap-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em]"
          >
            <ArrowLeft size={13} /> Back to Editor
          </Link>
          <button
            type="button"
            disabled={publishing || pendingCount === 0}
            onClick={handlePublishAll}
            className="btn-champagne inline-flex h-9 cursor-pointer items-center gap-1.5 px-4 text-[10.5px] font-semibold uppercase tracking-[0.12em] disabled:opacity-45"
          >
            {publishing ? <Loader2 size={13} className="animate-spin" /> : <Rocket size={13} />}
            Publish All ({pendingCount})
          </button>
        </div>
      </div>

      {error && (
        <div className="border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-[13px] text-emerald-200">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[50vh] items-center justify-center gap-2 border border-[rgba(243,237,226,0.12)] bg-[#080809] text-[13px] text-[#a69e90]">
          <Loader2 size={16} className="animate-spin" /> Building live draft preview...
        </div>
      ) : (
        <div className="overflow-hidden border border-[rgba(243,237,226,0.14)] bg-[#080809]">
          <HomepageCmsProvider overrideSections={overrideMap} isPreviewMode={true}>
            {announcementDraft?.isEnabled && announcementDraft.content.heading && (
              <div className="border-b border-[rgba(216,195,154,0.28)] bg-[#141418] px-4 py-2 text-center text-[12px] tracking-[0.04em] text-[#d8c39a]">
                {announcementDraft.content.heading}
              </div>
            )}
            <Header />
            <HomepageSectionsContent
              onSelectPiece={setSelectedPiece}
              activeCategory={activeCategory}
              onCategoryChange={setActiveCategory}
              onOpenSizeGuide={(tab = 'shirts') => {
                setSizeGuideTab(tab);
                setSizeGuideOpen(true);
              }}
            />
            <Footer />
          </HomepageCmsProvider>
        </div>
      )}

      <PieceDetailModal
        piece={selectedPiece}
        onClose={() => setSelectedPiece(null)}
        onOpenSizeGuide={(tab = 'shirts') => {
          setSizeGuideTab(tab);
          setSizeGuideOpen(true);
        }}
      />
      <SizeFitGuideModal
        open={sizeGuideOpen}
        initialTab={sizeGuideTab}
        onClose={() => setSizeGuideOpen(false)}
      />
    </div>
  );
}
