import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  Loader2,
  Lock,
  Plus,
  Rocket,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MediaDropzone } from '../../components/MediaDropzone';
import { useStore } from '../../context/StoreContext';
import {
  fetchAllHomepageDraftsAdmin,
  fetchPrivateDraftSignedUrl,
  initializeHomepageCmsFromDefaults,
  publishHomepageSectionAdmin,
  reorderHomepageSectionsAdmin,
  saveHomepageDraftAdmin,
  unpublishHomepageSectionAdmin,
  uploadPublicImage,
} from '../../lib/firestoreService';
import {
  createInitialDraftRecord,
  getHomepageDefinition,
  HOMEPAGE_SECTION_DEFINITIONS,
} from '../../lib/homepageDefaults';
import type {
  HomepageCmsItem,
  HomepageDraftRecord,
  HomepageSectionContent,
  HomepageSectionKey,
} from '../../types/commerce';


const EXTRA_FIELD_LABELS: Record<string, Array<{ key: string; label: string; placeholder?: string }>> = {
  announcement_bar: [
    { key: 'fallbackFromSettings', label: 'Fallback to Store Settings / Announcements ("true" or "false")', placeholder: 'true' },
  ],
  fashion_discovery: [
    { key: 'discoveryEyebrow', label: 'Discovery Hub Eyebrow', placeholder: 'Fashion Discovery' },
    { key: 'discoveryHeading', label: 'Discovery Hub Heading', placeholder: 'Explore by Style' },
  ],
  collection_gallery: [
    { key: 'helixEyebrow', label: 'Helix Sequence Eyebrow', placeholder: 'Helix Sequence' },
    { key: 'helixSubtitle', label: 'Helix Sequence Subtitle', placeholder: 'Scroll or step through the curved archive ribbon.' },
  ],
  editorial_showcase: [
    { key: 'pairsEyebrow', label: 'Outfit Inspiration Eyebrow', placeholder: 'Pairing Notes' },
    { key: 'pairsHeading', label: 'Outfit Inspiration Heading', placeholder: 'Outfit Inspiration' },
    { key: 'storiesEyebrow', label: 'Journal Eyebrow', placeholder: 'The Journal' },
    { key: 'storiesHeading', label: 'Journal Heading', placeholder: 'Fashion Editorial Stories' },
    { key: 'storiesSubtitle', label: 'Journal Subtitle' },
  ],
  about: [
    { key: 'servicesLabel', label: 'Services Heading', placeholder: 'Store Services' },
    { key: 'services', label: 'Services Description' },
    { key: 'paymentsLabel', label: 'Payments Heading', placeholder: 'In-Store Payments' },
    { key: 'payments', label: 'Payments Description' },
  ],
  visit: [
    { key: 'rating', label: 'Google Rating', placeholder: '4.9' },
    { key: 'reviewCount', label: 'Review Count', placeholder: '120' },
    { key: 'address', label: 'Store Address' },
    { key: 'secondaryLocation', label: 'Secondary Location / Landmark' },
    { key: 'phoneDisplay', label: 'Display Phone Number' },
    { key: 'phoneHref', label: 'Phone Link (tel:+91...)' },
    { key: 'hoursLabel', label: 'Store Hours' },
    { key: 'hoursNote', label: 'Hours Note' },
  ],
  contact: [
    { key: 'storeName', label: 'Store Display Name' },
    { key: 'phoneDisplay', label: 'Display Phone Number' },
    { key: 'phoneHref', label: 'Phone Link (tel:+91...)' },
    { key: 'address', label: 'Full Address' },
    { key: 'hoursLabel', label: 'Store Hours' },
    { key: 'hoursNote', label: 'Hours Note' },
    { key: 'whatsappGroupUrl', label: 'WhatsApp Community URL' },
    { key: 'whatsappGroupLabel', label: 'WhatsApp Community Button Label' },
    { key: 'whatsappUrl', label: 'Direct WhatsApp URL' },
    { key: 'instagramUrl', label: 'Instagram URL' },
    { key: 'instagramHandle', label: 'Instagram Handle' },
    { key: 'mapsUrl', label: 'Google Maps URL' },
  ],
  footer: [
    { key: 'copyrightBrand', label: 'Copyright Brand Name' },
    { key: 'rightNote', label: 'Footer Right-Side Note' },
  ],
};

function mergeDraftsWithDefaults(
  saved: HomepageDraftRecord[]
): Array<Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>> {
  const byKey = new Map<HomepageSectionKey, HomepageDraftRecord>();
  for (const r of saved) byKey.set(r.key, r);

  return HOMEPAGE_SECTION_DEFINITIONS.map((def) => {
    const existing = byKey.get(def.key);
    if (!existing) {
      return createInitialDraftRecord(def);
    }
    return {
      key: existing.key,
      label: existing.label || def.label,
      description: existing.description || def.description,
      zone: existing.zone || def.zone,
      sortOrder: Number.isFinite(Number(existing.sortOrder))
        ? Number(existing.sortOrder)
        : def.defaultSortOrder,
      isEnabled: existing.isEnabled !== false,
      status: existing.status || 'published',
      hasUnpublishedChanges: Boolean(existing.hasUnpublishedChanges),
      draft: existing.draft ? structuredClone(existing.draft) : structuredClone(def.defaultContent),
      updatedBy: existing.updatedBy,
    };
  });
}

export function AdminHomepagePage() {
  const { settings } = useStore();
  const [sections, setSections] = useState<Array<Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>>>(() =>
    HOMEPAGE_SECTION_DEFINITIONS.map(createInitialDraftRecord)
  );
  const [initializedKeys, setInitializedKeys] = useState<Set<HomepageSectionKey>>(new Set());
  const [selectedKey, setSelectedKey] = useState<HomepageSectionKey>('runway');
  const [signedPreviews, setSignedPreviews] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState<string | null>(null);
  const [dragKey, setDragKey] = useState<HomepageSectionKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const resolvePrivatePreviews = async (
    list: Array<Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>>
  ) => {
    const next: Record<string, string> = {};
    const tasks: Array<Promise<void>> = [];
    for (const sec of list) {
      if (sec.draft.mediaIsPrivateDraft && sec.draft.mediaStoragePath) {
        const path = sec.draft.mediaStoragePath;
        const bucket = sec.draft.mediaBucket;
        tasks.push(
          fetchPrivateDraftSignedUrl(path, bucket || undefined).then((u) => {
            if (u) next[path] = u;
          })
        );
      }
      for (const it of sec.draft.items || []) {
        if (it.imageIsPrivateDraft && it.imageStoragePath) {
          const path = it.imageStoragePath;
          const bucket = it.imageBucket;
          tasks.push(
            fetchPrivateDraftSignedUrl(path, bucket || undefined).then((u) => {
              if (u) next[path] = u;
            })
          );
        }
      }
    }
    if (tasks.length > 0) {
      await Promise.all(tasks);
      setSignedPreviews((prev) => ({ ...prev, ...next }));
    }
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const saved = await fetchAllHomepageDraftsAdmin();
      setInitializedKeys(new Set(saved.map((d) => d.key)));
      const merged = mergeDraftsWithDefaults(saved);
      setSections(merged);
      void resolvePrivatePreviews(merged);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Homepage CMS sections.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const chromeSections = useMemo(
    () => sections.filter((s) => s.zone === 'chrome'),
    [sections]
  );

  const bodySections = useMemo(
    () =>
      sections
        .filter((s) => s.zone === 'body')
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
    [sections]
  );

  const pendingCount = useMemo(
    () => sections.filter((s) => s.hasUnpublishedChanges).length,
    [sections]
  );

  const activeSection = useMemo(
    () => sections.find((s) => s.key === selectedKey) || sections[0],
    [sections, selectedKey]
  );

  const activeDef = getHomepageDefinition(activeSection.key);

  const updateActiveSection = (
    updater: (
      sec: Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>
    ) => Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>
  ) => {
    setSections((prev) =>
      prev.map((sec) =>
        sec.key === selectedKey ? { ...updater(sec), hasUnpublishedChanges: true } : sec
      )
    );
  };

  const updateContent = (patch: Partial<HomepageSectionContent>) => {
    updateActiveSection((sec) => ({
      ...sec,
      draft: { ...sec.draft, ...patch },
    }));
  };

  const updateExtra = (key: string, value: string) => {
    updateActiveSection((sec) => ({
      ...sec,
      draft: {
        ...sec.draft,
        extra: { ...(sec.draft.extra || {}), [key]: value },
      },
    }));
  };

  const updateItem = (idx: number, patch: Partial<HomepageCmsItem>) => {
    updateActiveSection((sec) => {
      const items = [...(sec.draft.items || [])];
      if (!items[idx]) return sec;
      items[idx] = { ...items[idx], ...patch };
      return { ...sec, draft: { ...sec.draft, items } };
    });
  };

  const addItem = () => {
    updateActiveSection((sec) => {
      const items = [...(sec.draft.items || [])];
      items.push({
        id: `${sec.key}-${Date.now()}`,
        title: 'New Item',
        description: '',
        category: '',
        tag:
          sec.key === 'editorial_showcase'
            ? 'showcase'
            : sec.key === 'footer'
              ? 'explore'
              : sec.key === 'typographic_story'
                ? 'normal'
                : '',
        imageUrl: '',
        linkUrl: '',
        isPublished: false,
        sortOrder: items.length + 1,
      });
      return { ...sec, draft: { ...sec.draft, items } };
    });
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    updateActiveSection((sec) => {
      const items = [...(sec.draft.items || [])];
      const target = idx + dir;
      if (target < 0 || target >= items.length) return sec;
      const tmp = items[idx];
      items[idx] = items[target];
      items[target] = tmp;
      return {
        ...sec,
        draft: {
          ...sec.draft,
          items: items.map((it, i) => ({ ...it, sortOrder: i + 1 })),
        },
      };
    });
  };

  const deleteItem = (idx: number) => {
    updateActiveSection((sec) => {
      const items = (sec.draft.items || [])
        .filter((_, i) => i !== idx)
        .map((it, i) => ({ ...it, sortOrder: i + 1 }));
      return { ...sec, draft: { ...sec.draft, items } };
    });
    setConfirmDeleteItemId(null);
  };

  const handleUploadSectionMedia = async (file: File | undefined) => {
    if (!file) return;
    setUploadingKey('section');
    setError(null);
    setNotice(null);
    try {
      const res = await uploadPublicImage({
        file,
        folder: 'banners',
        ownerId: `home-${selectedKey}`,
        quotaBytes: settings.storageQuotaBytes || 0,
        usedBytes: 0,
        visibility: 'draft',
      });
      if (res.isPrivateDraft && res.previewUrl) {
        setSignedPreviews((prev) => ({ ...prev, [res.storagePath]: res.previewUrl! }));
      }
      updateContent({
        mediaUrl: res.url,
        mediaStoragePath: res.storagePath,
        mediaBucket: res.bucket,
        mediaIsPrivateDraft: res.isPrivateDraft,
      });
      setNotice(
        res.isPrivateDraft
          ? 'Section image uploaded to private draft storage. Publish this section to make it live.'
          : 'Section image uploaded.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload section image.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleUploadItemImage = async (idx: number, file: File | undefined) => {
    if (!file) return;
    setUploadingKey(`item-${idx}`);
    setError(null);
    try {
      const res = await uploadPublicImage({
        file,
        folder: 'banners',
        ownerId: `home-${selectedKey}-${idx + 1}`,
        quotaBytes: settings.storageQuotaBytes || 0,
        usedBytes: 0,
        visibility: 'draft',
      });
      if (res.isPrivateDraft && res.previewUrl) {
        setSignedPreviews((prev) => ({ ...prev, [res.storagePath]: res.previewUrl! }));
      }
      updateItem(idx, {
        imageUrl: res.url,
        imageStoragePath: res.storagePath,
        imageBucket: res.bucket,
        imageIsPrivateDraft: res.isPrivateDraft,
      });
      setNotice(`Item #${idx + 1} image uploaded to private draft storage.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload item image.');
    } finally {
      setUploadingKey(null);
    }
  };

  const persistReorder = async (orderedBody: Array<Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>>) => {
    const normalized = orderedBody.map((s, i) => ({
      ...s,
      sortOrder: i + 1,
      hasUnpublishedChanges: true,
    }));
    setSections((prev) => [
      ...prev.filter((s) => s.zone === 'chrome'),
      ...normalized,
    ]);
    try {
      await reorderHomepageSectionsAdmin(normalized);
      setNotice('Section order saved to Draft. Click "Publish All Pending" to push the new order live.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save section order.');
    }
  };

  const moveBodySection = async (key: HomepageSectionKey, dir: -1 | 1) => {
    const idx = bodySections.findIndex((s) => s.key === key);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= bodySections.length) return;
    const next = [...bodySections];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    await persistReorder(next);
  };

  const handleDropOnSection = async (targetKey: HomepageSectionKey) => {
    if (!dragKey || dragKey === targetKey) return;
    const fromIdx = bodySections.findIndex((s) => s.key === dragKey);
    const toIdx = bodySections.findIndex((s) => s.key === targetKey);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...bodySections];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDragKey(null);
    await persistReorder(next);
  };

  const handleInitializeDefaults = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await initializeHomepageCmsFromDefaults(
        HOMEPAGE_SECTION_DEFINITIONS.map(createInitialDraftRecord)
      );
      setNotice('All Homepage sections initialized from the current live website.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initialize Homepage CMS.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDraft = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await saveHomepageDraftAdmin(activeSection);
      setInitializedKeys((prev) => new Set(prev).add(activeSection.key));
      setSections((prev) =>
        prev.map((s) =>
          s.key === activeSection.key ? { ...s, hasUnpublishedChanges: true } : s
        )
      );
      setNotice(`Saved draft for "${activeSection.label}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save draft.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishSection = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const promoted = await publishHomepageSectionAdmin(activeSection);
      setInitializedKeys((prev) => new Set(prev).add(activeSection.key));
      setSections((prev) =>
        prev.map((s) =>
          s.key === activeSection.key
            ? {
                ...s,
                draft: promoted,
                status: 'published',
                hasUnpublishedChanges: false,
              }
            : s
        )
      );
      setNotice(`Published "${activeSection.label}" live to the storefront.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish section.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnpublishSection = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await unpublishHomepageSectionAdmin(activeSection);
      setInitializedKeys((prev) => new Set(prev).add(activeSection.key));
      setSections((prev) =>
        prev.map((s) =>
          s.key === activeSection.key
            ? {
                ...s,
                isEnabled: false,
                status: 'draft',
                hasUnpublishedChanges: false,
              }
            : s
        )
      );
      setNotice(`Unpublished "${activeSection.label}". It is now hidden from customers.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unpublish section.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishAllPending = async () => {
    const pending = sections.filter((s) => s.hasUnpublishedChanges);
    if (pending.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      for (const sec of pending) {
        const promoted = await publishHomepageSectionAdmin(sec);
        setSections((prev) =>
          prev.map((s) =>
            s.key === sec.key
              ? { ...s, draft: promoted, status: 'published', hasUnpublishedChanges: false }
              : s
          )
        );
      }
      setNotice(`Published ${pending.length} pending section${pending.length === 1 ? '' : 's'} live.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish all pending sections.');
    } finally {
      setBusy(false);
    }
  };

  const renderSectionRow = (
    sec: Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>,
    draggable: boolean,
    idx: number,
    total: number
  ) => {
    const selected = sec.key === selectedKey;
    const statusLabel = !sec.isEnabled
      ? 'Hidden'
      : sec.hasUnpublishedChanges
        ? 'Unpublished Changes'
        : sec.status === 'published'
          ? 'Published'
          : 'Draft';
    const statusColor = !sec.isEnabled
      ? 'text-zinc-400'
      : sec.hasUnpublishedChanges
        ? 'text-amber-300'
        : sec.status === 'published'
          ? 'text-emerald-300'
          : 'text-amber-200';

    return (
      <div
        key={sec.key}
        draggable={draggable}
        onDragStart={() => draggable && setDragKey(sec.key)}
        onDragOver={(e) => draggable && e.preventDefault()}
        onDrop={() => draggable && handleDropOnSection(sec.key)}
        className={`flex items-center gap-2 border p-3 transition-colors ${
          selected
            ? 'border-[#d8c39a] bg-[rgba(216,195,154,0.08)]'
            : 'border-[rgba(243,237,226,0.1)] bg-[#0b0b0d] hover:border-[rgba(243,237,226,0.24)]'
        }`}
      >
        {draggable && (
          <GripVertical size={14} className="shrink-0 cursor-grab text-[#7f786b]" aria-hidden="true" />
        )}
        <button
          type="button"
          onClick={() => setSelectedKey(sec.key)}
          className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left"
        >
          <p className="m-0 truncate text-[13px] font-medium text-[#f3ede2]">{sec.label}</p>
          <p className={`m-0 mt-0.5 text-[10.5px] uppercase tracking-[0.12em] ${statusColor}`}>
            {statusLabel}
          </p>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          {draggable && (
            <>
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => moveBodySection(sec.key, -1)}
                aria-label={`Move ${sec.label} up`}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.16)] bg-transparent text-[#c7c0b3] disabled:opacity-30"
              >
                <ArrowUp size={12} />
              </button>
              <button
                type="button"
                disabled={idx === total - 1}
                onClick={() => moveBodySection(sec.key, 1)}
                aria-label={`Move ${sec.label} down`}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.16)] bg-transparent text-[#c7c0b3] disabled:opacity-30"
              >
                <ArrowDown size={12} />
              </button>
            </>
          )}
          <button
            type="button"
            title={sec.isEnabled ? 'Hide section' : 'Enable section'}
            onClick={() => {
              setSections((prev) =>
                prev.map((s) =>
                  s.key === sec.key
                    ? { ...s, isEnabled: !s.isEnabled, hasUnpublishedChanges: true }
                    : s
                )
              );
            }}
            className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center border bg-transparent ${
              sec.isEnabled
                ? 'border-emerald-500/40 text-emerald-300'
                : 'border-[rgba(243,237,226,0.18)] text-zinc-400'
            }`}
          >
            {sec.isEnabled ? <Eye size={12} /> : <EyeOff size={12} />}
          </button>
        </div>
      </div>
    );
  };

  const sectionMediaPreview =
    activeSection.draft.mediaIsPrivateDraft && activeSection.draft.mediaStoragePath
      ? signedPreviews[activeSection.draft.mediaStoragePath] || ''
      : activeSection.draft.mediaUrl || '';

  const extraFields = EXTRA_FIELD_LABELS[activeSection.key] || [];

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-5">
        <div>
          <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.22em] text-[#d8c39a]">
            Complete Host Control CMS
          </p>
          <h1 className="mt-1 font-display text-[clamp(1.85rem,3vw,2.6rem)] font-normal text-[#f3ede2]">
            Homepage Manager
          </h1>
          <p className="mt-1 max-w-2xl text-[13px] text-[#a69e90]">
            Control every visible section, text, image, order, and visibility with strict
            Draft/Publish isolation. New image uploads stay private until published.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {initializedKeys.size < HOMEPAGE_SECTION_DEFINITIONS.length && (
            <button
              type="button"
              disabled={busy}
              onClick={handleInitializeDefaults}
              className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] font-semibold uppercase tracking-[0.12em]"
            >
              <Sparkles size={13} /> Initialize Current Site
            </button>
          )}
          <Link
            to="/admin/homepage/preview"
            className="btn-outline-luxury inline-flex h-10 items-center gap-2 px-4 text-[11px] font-semibold uppercase tracking-[0.12em]"
          >
            <Eye size={13} /> Preview Drafts
          </Link>
          <button
            type="button"
            disabled={busy || pendingCount === 0}
            onClick={handlePublishAllPending}
            className="btn-champagne inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] font-semibold uppercase tracking-[0.12em] disabled:opacity-45"
          >
            <Rocket size={13} /> Publish All Pending ({pendingCount})
          </button>
        </div>
      </div>

      {/* Quick links */}
      <div className="flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.12em]">
        <Link to="/admin/runway" className="border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-3 py-1.5 text-[#d8c39a] hover:border-[#d8c39a]">
          Runway Models &amp; Outfits →
        </Link>
        <Link to="/admin/cms" className="border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-3 py-1.5 text-[#c7c0b3] hover:border-[#d8c39a]">
          Header Navigation Menu →
        </Link>
        <Link to="/admin/announcements" className="border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-3 py-1.5 text-[#c7c0b3] hover:border-[#d8c39a]">
          Promotional Banners →
        </Link>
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
        <div className="flex items-center gap-2 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 text-[13px] text-[#a69e90]">
          <Loader2 size={15} className="animate-spin" /> Loading Homepage sections...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[330px_1fr]">
          {/* Left Panel: Section List & Reorder */}
          <div className="space-y-5">
            <div className="space-y-2 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-4">
              <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]">
                Site Chrome
              </p>
              <div className="space-y-2">
                {chromeSections.map((sec, idx) =>
                  renderSectionRow(sec, false, idx, chromeSections.length)
                )}
              </div>
            </div>

            <div className="space-y-2 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]">
                  Homepage Sections
                </p>
                <span className="text-[10px] text-[#7f786b]">Drag or ↑↓</span>
              </div>
              <div className="space-y-2">
                {bodySections.map((sec, idx) =>
                  renderSectionRow(sec, true, idx, bodySections.length)
                )}
              </div>
            </div>
          </div>

          {/* Right Panel: Selected Section Editor */}
          <div className="space-y-5 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[rgba(243,237,226,0.1)] pb-4">
              <div>
                <p className="m-0 text-[10.5px] uppercase tracking-[0.18em] text-[#d8c39a]">
                  {activeSection.zone === 'chrome' ? 'Site Chrome Zone' : `Body Section #${activeSection.sortOrder}`}
                </p>
                <h2 className="mt-1 font-display text-[26px] font-normal text-[#f3ede2]">
                  {activeSection.label}
                </h2>
                <p className="mt-1 text-[12.5px] text-[#a69e90]">{activeSection.description}</p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-3 py-2 text-[12px] text-[#f3ede2]">
                <input
                  type="checkbox"
                  checked={activeSection.isEnabled}
                  onChange={(e) =>
                    updateActiveSection((sec) => ({ ...sec, isEnabled: e.target.checked }))
                  }
                  className="accent-emerald-400"
                />
                Section Visible
              </label>
            </div>

            {/* Standard Text & CTA Fields */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
                Eyebrow / Kicker
                <input
                  value={activeSection.draft.eyebrow || ''}
                  onChange={(e) => updateContent({ eyebrow: e.target.value })}
                  className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
                />
              </label>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
                Heading
                <input
                  value={activeSection.draft.heading || ''}
                  onChange={(e) => updateContent({ heading: e.target.value })}
                  className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
                />
              </label>
            </div>

            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Subtitle
              <textarea
                rows={2}
                value={activeSection.draft.subtitle || ''}
                onChange={(e) => updateContent({ subtitle: e.target.value })}
                className="mt-1.5 w-full border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] p-3 text-[13px] text-[#f3ede2]"
              />
            </label>

            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Body / Description
              <textarea
                rows={3}
                value={activeSection.draft.body || ''}
                onChange={(e) => updateContent({ body: e.target.value })}
                className="mt-1.5 w-full border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] p-3 text-[13px] text-[#f3ede2]"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
                Primary Button Label
                <input
                  value={activeSection.draft.ctaLabel || ''}
                  onChange={(e) => updateContent({ ctaLabel: e.target.value })}
                  className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
                />
              </label>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
                Primary Button Link
                <input
                  value={activeSection.draft.ctaHref || ''}
                  onChange={(e) => updateContent({ ctaHref: e.target.value })}
                  placeholder="/collections or https://..."
                  className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
                />
              </label>
            </div>

            {activeSection.key === 'collection_gallery' && (
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
                Secondary Button Label (Size Guide)
                <input
                  value={activeSection.draft.secondaryCtaLabel || ''}
                  onChange={(e) => updateContent({ secondaryCtaLabel: e.target.value })}
                  className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
                />
              </label>
            )}

            {/* Section Image Upload (Draft-first) */}
            {activeDef.supportsMedia && (
              <div className="space-y-3 border border-[rgba(243,237,226,0.1)] bg-[#0b0b0d] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] uppercase tracking-[0.14em] text-[#d8c39a]">
                      {activeDef.mediaLabel || 'Section Image'}
                    </span>
                    {activeSection.draft.mediaIsPrivateDraft && (
                      <span className="inline-flex items-center gap-1 border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] text-amber-200">
                        <Lock size={10} /> Private Draft
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {activeSection.draft.mediaUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          updateContent({
                            mediaUrl: '',
                            mediaStoragePath: undefined,
                            mediaBucket: undefined,
                            mediaIsPrivateDraft: false,
                          })
                        }
                        className="h-9 cursor-pointer border border-rose-500/40 bg-transparent px-3 text-[10.5px] uppercase tracking-[0.1em] text-rose-300"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <MediaDropzone
                  compact
                  disabled={uploadingKey === 'section'}
                  label="Drag & drop section banner image, or browse"
                  hint="Target: form-fit-private-drafts/banners · Max 10 MB"
                  confirmLabel="Confirm & Upload"
                  onUploadFile={async (file, onProgress) => {
                    setUploadingKey('section');
                    setError(null);
                    setNotice(null);
                    try {
                      const res = await uploadPublicImage({
                        file,
                        folder: 'banners',
                        ownerId: `home-${selectedKey}`,
                        quotaBytes: settings.storageQuotaBytes || 0,
                        usedBytes: 0,
                        visibility: 'draft',
                        onProgress,
                      });
                      if (res.isPrivateDraft && res.previewUrl) {
                        setSignedPreviews((prev) => ({ ...prev, [res.storagePath]: res.previewUrl! }));
                      }
                      updateContent({
                        mediaUrl: res.url,
                        mediaStoragePath: res.storagePath,
                        mediaBucket: res.bucket,
                        mediaIsPrivateDraft: res.isPrivateDraft,
                      });
                      setNotice(
                        res.isPrivateDraft
                          ? 'Section image uploaded to private draft storage. Publish this section to make it live.'
                          : 'Section image uploaded.'
                      );
                    } catch (err) {
                      const msg = err instanceof Error ? err.message : 'Unable to upload section image.';
                      setError(msg);
                      throw new Error(msg);
                    } finally {
                      setUploadingKey(null);
                    }
                  }}
                />
                <input
                  value={activeSection.draft.mediaUrl || ''}
                  onChange={(e) =>
                    updateContent({
                      mediaUrl: e.target.value,
                      mediaStoragePath: undefined,
                      mediaBucket: undefined,
                      mediaIsPrivateDraft: false,
                    })
                  }
                  placeholder="https://... or /assets/..."
                  className="h-10 w-full border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-3 text-[12.5px] text-[#f3ede2]"
                />
                {sectionMediaPreview && (
                  <img
                    src={sectionMediaPreview}
                    alt={activeSection.label}
                    className="max-h-40 border border-[rgba(243,237,226,0.16)] object-contain"
                  />
                )}
              </div>
            )}

            {/* Video URL (HTTPS) for Runway */}
            {activeDef.supportsVideo && (
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
                Optional Background Video URL (HTTPS .mp4/.webm)
                <input
                  value={activeSection.draft.videoUrl || ''}
                  onChange={(e) => updateContent({ videoUrl: e.target.value })}
                  placeholder="https://..."
                  className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
                />
                <span className="mt-1 block text-[11px] normal-case tracking-normal text-[#7f786b]">
                  Existing image storage buckets allow image files only, so videos use direct HTTPS URLs.
                </span>
              </label>
            )}

            {/* Extra section-specific fields */}
            {extraFields.length > 0 && (
              <div className="space-y-3 border-t border-[rgba(243,237,226,0.1)] pt-4">
                <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
                  Section Details
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {extraFields.map((f) => (
                    <label key={f.key} className="block text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">
                      {f.label}
                      <input
                        value={activeSection.draft.extra?.[f.key] || ''}
                        onChange={(e) => updateExtra(f.key, e.target.value)}
                        placeholder={f.placeholder || ''}
                        className="mt-1 h-9 w-full border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-3 text-[12.5px] text-[#f3ede2]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Items Manager */}
            {activeDef.supportsItems && (
              <div className="space-y-3 border-t border-[rgba(243,237,226,0.1)] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
                    {activeDef.itemsLabel || 'Items'} ({(activeSection.draft.items || []).length})
                  </p>
                  <button
                    type="button"
                    onClick={addItem}
                    className="btn-outline-luxury inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-[10.5px] uppercase tracking-[0.12em]"
                  >
                    <Plus size={12} /> Add Item
                  </button>
                </div>

                <div className="space-y-3">
                  {(activeSection.draft.items || []).map((item, idx) => {
                    const thumb =
                      item.imageIsPrivateDraft && item.imageStoragePath
                        ? signedPreviews[item.imageStoragePath] || ''
                        : item.imageUrl || '';
                    const isDeleting = confirmDeleteItemId === item.id;

                    return (
                      <div
                        key={item.id || idx}
                        className="space-y-2.5 border border-[rgba(243,237,226,0.12)] bg-[#0b0b0d] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                              #{idx + 1} · {item.title || item.label || 'Untitled'}
                            </span>
                            {item.imageIsPrivateDraft && (
                              <span className="inline-flex items-center gap-1 border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[9.5px] uppercase tracking-[0.1em] text-amber-200">
                                <Lock size={9} /> Private Img
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <label className="mr-2 flex cursor-pointer items-center gap-1.5 text-[11px] text-[#d4cec3]">
                              <input
                                type="checkbox"
                                checked={item.isPublished !== false}
                                onChange={(e) => updateItem(idx, { isPublished: e.target.checked })}
                                className="accent-emerald-400"
                              />
                              Published
                            </label>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveItem(idx, -1)}
                              aria-label="Move item up"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.16)] bg-transparent text-[#c7c0b3] disabled:opacity-30"
                            >
                              <ArrowUp size={12} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === (activeSection.draft.items || []).length - 1}
                              onClick={() => moveItem(idx, 1)}
                              aria-label="Move item down"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.16)] bg-transparent text-[#c7c0b3] disabled:opacity-30"
                            >
                              <ArrowDown size={12} />
                            </button>
                            {isDeleting ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => deleteItem(idx)}
                                  className="h-7 cursor-pointer border border-rose-400 bg-rose-600/80 px-2 text-[10px] font-semibold uppercase text-white"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteItemId(null)}
                                  className="h-7 cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent px-2 text-[10px] uppercase text-[#a69e90]"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteItemId(item.id)}
                                aria-label="Delete item"
                                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-rose-500/40 bg-transparent text-rose-300"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            value={item.title || ''}
                            onChange={(e) => updateItem(idx, { title: e.target.value, label: e.target.value })}
                            placeholder="Title / Label"
                            className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                          />
                          <input
                            value={item.subtitle || ''}
                            onChange={(e) => updateItem(idx, { subtitle: e.target.value })}
                            placeholder="Subtitle / Chapter"
                            className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                          />
                          <input
                            value={item.category || ''}
                            onChange={(e) => updateItem(idx, { category: e.target.value })}
                            placeholder="Category (comma-separated if multiple)"
                            className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                          />
                          <input
                            value={item.tag || ''}
                            onChange={(e) => updateItem(idx, { tag: e.target.value })}
                            placeholder={
                              activeSection.key === 'editorial_showcase'
                                ? 'Tag: showcase | pair | story'
                                : activeSection.key === 'footer'
                                  ? 'Tag: explore | social'
                                  : activeSection.key === 'typographic_story'
                                    ? 'Tag: normal | accent'
                                    : activeSection.key === 'fashion_discovery'
                                      ? 'Tag: trending (optional)'
                                      : 'Tag (optional)'
                            }
                            className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            value={item.linkUrl || ''}
                            onChange={(e) => updateItem(idx, { linkUrl: e.target.value })}
                            placeholder="Link URL (/collections, #discover, https://...)"
                            className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                          />
                          {activeSection.key === 'editorial_showcase' && item.tag === 'pair' && (
                            <input
                              value={item.extra?.secondImageUrl || ''}
                              onChange={(e) =>
                                updateItem(idx, {
                                  extra: { ...(item.extra || {}), secondImageUrl: e.target.value },
                                })
                              }
                              placeholder="Second pair image URL"
                              className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                            />
                          )}
                        </div>

                        <textarea
                          rows={2}
                          value={item.description || ''}
                          onChange={(e) => updateItem(idx, { description: e.target.value })}
                          placeholder="Description / fabric note / excerpt"
                          className="w-full border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] p-2.5 text-[12.5px] text-[#f3ede2]"
                        />

                        {activeSection.key !== 'typographic_story' &&
                          activeSection.key !== 'footer' &&
                          activeSection.key !== 'store_experience' && (
                            <div className="flex flex-wrap items-center gap-2">
                              {thumb && (
                                <img
                                  src={thumb}
                                  alt={item.title || 'Preview'}
                                  className="h-14 w-12 shrink-0 border border-[rgba(243,237,226,0.14)] object-cover"
                                />
                              )}
                              <input
                                value={item.imageUrl || ''}
                                onChange={(e) =>
                                  updateItem(idx, {
                                    imageUrl: e.target.value,
                                    imageStoragePath: undefined,
                                    imageBucket: undefined,
                                    imageIsPrivateDraft: false,
                                  })
                                }
                                placeholder="Image URL or upload privately"
                                className="h-9 flex-1 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12px] text-[#f3ede2]"
                              />
                              <div className="w-full">
                                <MediaDropzone
                                  compact
                                  disabled={uploadingKey === `item-${idx}`}
                                  label="Drop item image, or browse"
                                  hint="Target: form-fit-private-drafts/banners · Max 10 MB"
                                  confirmLabel="Confirm & Upload"
                                  onUploadFile={async (file, onProgress) => {
                                    setUploadingKey(`item-${idx}`);
                                    setError(null);
                                    try {
                                      const res = await uploadPublicImage({
                                        file,
                                        folder: 'banners',
                                        ownerId: `home-${selectedKey}-${idx + 1}`,
                                        quotaBytes: settings.storageQuotaBytes || 0,
                                        usedBytes: 0,
                                        visibility: 'draft',
                                        onProgress,
                                      });
                                      if (res.isPrivateDraft && res.previewUrl) {
                                        setSignedPreviews((prev) => ({
                                          ...prev,
                                          [res.storagePath]: res.previewUrl!,
                                        }));
                                      }
                                      updateItem(idx, {
                                        imageUrl: res.url,
                                        imageStoragePath: res.storagePath,
                                        imageBucket: res.bucket,
                                        imageIsPrivateDraft: res.isPrivateDraft,
                                      });
                                      setNotice(`Item #${idx + 1} image uploaded to private draft storage.`);
                                    } catch (err) {
                                      const msg = err instanceof Error ? err.message : 'Unable to upload item image.';
                                      setError(msg);
                                      throw new Error(msg);
                                    } finally {
                                      setUploadingKey(null);
                                    }
                                  }}
                                />
                              </div>
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Action Bar */}
            <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 border border-[rgba(216,195,154,0.3)] bg-[#0c0c0f]/95 p-3.5 backdrop-blur">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveDraft}
                  className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-[11px] font-semibold uppercase tracking-[0.12em]"
                >
                  {busy ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                  Save Draft
                </button>
                <Link
                  to="/admin/homepage/preview"
                  className="btn-outline-luxury inline-flex h-10 items-center gap-2 px-4 text-[11px] font-semibold uppercase tracking-[0.12em]"
                >
                  <Eye size={13} /> Preview
                </Link>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleUnpublishSection}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 border border-rose-500/40 bg-transparent px-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-rose-300 hover:bg-rose-500/10"
                >
                  <EyeOff size={13} /> Unpublish
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePublishSection}
                  className="btn-champagne inline-flex h-10 cursor-pointer items-center gap-2 px-5 text-[11px] font-semibold uppercase tracking-[0.14em]"
                >
                  <Rocket size={13} /> Publish Section
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
