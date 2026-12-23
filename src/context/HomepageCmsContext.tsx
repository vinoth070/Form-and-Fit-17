import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  fetchPublishedHomepageSections,
} from '../lib/firestoreService';
import { HOMEPAGE_BODY_KEYS, HOMEPAGE_SECTION_DEFINITIONS } from '../lib/homepageDefaults';
import type {
  HomepagePublishedRecord,
  HomepageSectionContent,
  HomepageSectionKey,
} from '../types/commerce';

export interface HomepageCmsContextValue {
  sections: Partial<Record<HomepageSectionKey, HomepagePublishedRecord>>;
  loaded: boolean;
  isPreviewMode: boolean;
  refreshHomepage: () => Promise<void>;
  /**
   * Returns true if the section should render on the Homepage.
   * Before the Host initializes a section in CMS, it stays visible to preserve the existing site.
   * Once managed in CMS, strictly obeys isEnabled && isPublished.
   */
  isSectionVisible: (key: HomepageSectionKey) => boolean;
  /**
   * Returns published content (or draft content when inside Admin Preview mode).
   */
  getSectionContent: (key: HomepageSectionKey) => HomepageSectionContent | null;
  /**
   * Returns the ordered list of Homepage body section keys.
   */
  orderedBodyKeys: HomepageSectionKey[];
}

const HomepageCmsContext = createContext<HomepageCmsContextValue>({
  sections: {},
  loaded: false,
  isPreviewMode: false,
  refreshHomepage: async () => {},
  isSectionVisible: () => true,
  getSectionContent: () => null,
  orderedBodyKeys: HOMEPAGE_BODY_KEYS,
});

export function HomepageCmsProvider({
  children,
  overrideSections,
  isPreviewMode = false,
}: {
  children: ReactNode;
  overrideSections?: Partial<Record<HomepageSectionKey, HomepagePublishedRecord>>;
  isPreviewMode?: boolean;
}) {
  const [fetched, setFetched] = useState<Partial<Record<HomepageSectionKey, HomepagePublishedRecord>>>({});
  const [loaded, setLoaded] = useState(Boolean(overrideSections));

  const refreshHomepage = useCallback(async () => {
    if (overrideSections) return;
    try {
      const list = await fetchPublishedHomepageSections();
      const map: Partial<Record<HomepageSectionKey, HomepagePublishedRecord>> = {};
      for (const rec of list) {
        map[rec.key] = rec;
      }
      setFetched(map);
    } catch {
      // Non-fatal: keep existing site content if network unavailable
    } finally {
      setLoaded(true);
    }
  }, [overrideSections]);

  useEffect(() => {
    if (overrideSections) {
      setLoaded(true);
      return;
    }
    refreshHomepage();
  }, [overrideSections, refreshHomepage]);

  const sections = overrideSections ?? fetched;

  const isSectionVisible = useCallback(
    (key: HomepageSectionKey) => {
      const rec = sections[key];
      if (!rec) return true; // Preserve existing site sections until explicitly managed in CMS
      return rec.isEnabled === true && rec.isPublished === true;
    },
    [sections]
  );

  const getSectionContent = useCallback(
    (key: HomepageSectionKey): HomepageSectionContent | null => {
      const rec = sections[key];
      if (!rec) return null;
      return rec.content || null;
    },
    [sections]
  );

  const orderedBodyKeys = useMemo<HomepageSectionKey[]>(() => {
    const withOrder = HOMEPAGE_BODY_KEYS.map((key) => {
      const def = HOMEPAGE_SECTION_DEFINITIONS.find((d) => d.key === key);
      const rec = sections[key];
      return {
        key,
        order: rec ? Number(rec.sortOrder) || 0 : def?.defaultSortOrder ?? 99,
      };
    });
    withOrder.sort((a, b) => a.order - b.order);
    return withOrder.map((x) => x.key);
  }, [sections]);

  const value = useMemo<HomepageCmsContextValue>(
    () => ({
      sections,
      loaded,
      isPreviewMode,
      refreshHomepage,
      isSectionVisible,
      getSectionContent,
      orderedBodyKeys,
    }),
    [sections, loaded, isPreviewMode, refreshHomepage, isSectionVisible, getSectionContent, orderedBodyKeys]
  );

  return <HomepageCmsContext.Provider value={value}>{children}</HomepageCmsContext.Provider>;
}

export function useHomepageCms(): HomepageCmsContextValue {
  return useContext(HomepageCmsContext);
}
