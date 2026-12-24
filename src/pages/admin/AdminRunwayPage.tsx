import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MediaDropzone } from '../../components/MediaDropzone';
import { useStore } from '../../context/StoreContext';
import {
  deleteRunwayModelAdmin,
  fetchAllProductsAdmin,
  fetchAllRunwayModelsAdmin,
  fetchPrivateDraftSignedUrl,
  promoteProductImageVisibility,
  saveRunwayModelAdmin,
  uploadPublicImage,
} from '../../lib/firestoreService';
import { CustomRunwayBuilder } from './CustomRunwayBuilder';
import type {
  ProductRecord,
  RunwayModelItem,
  RunwayModelRecord,
} from '../../types/commerce';


function isSafeImageUrl(url: string): boolean {
  const clean = url.trim();
  if (!clean) return false;
  if (clean.startsWith('/')) return true;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isPromotableOtherPath(storagePath?: string): boolean {
  if (!storagePath) return false;
  return /^(products|banners|categories|other)\/[a-zA-Z0-9._-]+$/.test(storagePath);
}

export function AdminRunwayPage() {
  const { settings } = useStore();
  const [activeTab, setActiveTab] = useState<'default' | 'custom'>('default');
  const [models, setModels] = useState<RunwayModelRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [signedPreviews, setSignedPreviews] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingItemIdx, setUploadingItemIdx] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [number, setNumber] = useState('01');
  const [name, setName] = useState('');
  const [alt, setAlt] = useState('');
  const [modelImageUrl, setModelImageUrl] = useState('');
  const [modelImagePreview, setModelImagePreview] = useState('');
  const [modelImageStoragePath, setModelImageStoragePath] = useState('');
  const [modelImageBucket, setModelImageBucket] = useState('');
  const [modelImageIsPrivateDraft, setModelImageIsPrivateDraft] = useState(false);
  const [editorialNote, setEditorialNote] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [showDetails, setShowDetails] = useState(true);
  const [isPublished, setIsPublished] = useState(false);
  const [items, setItems] = useState<RunwayModelItem[]>([]);

  const resolvePreviewMap = async (list: RunwayModelRecord[]) => {
    const nextMap: Record<string, string> = {};
    await Promise.all(
      list.map(async (m) => {
        if (m.modelImageIsPrivateDraft && m.modelImageStoragePath) {
          const url = await fetchPrivateDraftSignedUrl(
            m.modelImageStoragePath,
            m.modelImageBucket || undefined
          );
          if (url) nextMap[m.modelImageStoragePath] = url;
        }
        for (const it of m.items || []) {
          if (it.imageIsPrivateDraft && it.imageStoragePath) {
            const url = await fetchPrivateDraftSignedUrl(
              it.imageStoragePath,
              it.imageBucket || undefined
            );
            if (url) nextMap[it.imageStoragePath] = url;
          }
        }
      })
    );
    setSignedPreviews((prev) => ({ ...prev, ...nextMap }));
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [mList, pList] = await Promise.all([
        fetchAllRunwayModelsAdmin(),
        fetchAllProductsAdmin(),
      ]);
      const sorted = [...mList].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
      setModels(sorted);
      setProducts(pList.filter((p) => !p.isArchived));
      void resolvePreviewMap(sorted);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load runway models.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setNumber(String(models.length + 1).padStart(2, '0'));
    setName('');
    setAlt('');
    setModelImageUrl('');
    setModelImagePreview('');
    setModelImageStoragePath('');
    setModelImageBucket('');
    setModelImageIsPrivateDraft(false);
    setEditorialNote('');
    setSortOrder(models.length + 1);
    setShowDetails(true);
    setIsPublished(false);
    setItems([]);
  };

  const startEdit = async (m: RunwayModelRecord) => {
    setEditingId(m.id);
    setNumber(m.number || '01');
    setName(m.name || '');
    setAlt(m.alt || '');
    setModelImageUrl(m.modelImageUrl || '');
    setModelImageStoragePath(m.modelImageStoragePath || '');
    setModelImageBucket(m.modelImageBucket || '');
    setModelImageIsPrivateDraft(Boolean(m.modelImageIsPrivateDraft));
    setEditorialNote(m.editorialNote || '');
    setSortOrder(m.sortOrder || 0);
    setShowDetails(m.showDetails !== false);
    setIsPublished(Boolean(m.isPublished));
    setItems((m.items || []).map((it) => ({ ...it, isPublished: it.isPublished !== false })));
    setError(null);
    setNotice(null);

    if (m.modelImageIsPrivateDraft && m.modelImageStoragePath) {
      const existing = signedPreviews[m.modelImageStoragePath];
      if (existing) {
        setModelImagePreview(existing);
      } else {
        const fetched = await fetchPrivateDraftSignedUrl(
          m.modelImageStoragePath,
          m.modelImageBucket || undefined
        );
        setModelImagePreview(fetched || '');
        if (fetched) {
          setSignedPreviews((prev) => ({ ...prev, [m.modelImageStoragePath!]: fetched }));
        }
      }
    } else {
      setModelImagePreview(m.modelImageUrl || '');
    }
  };

  const handleModelUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await uploadPublicImage({
        file,
        folder: 'other',
        ownerId: editingId || `runway-${Date.now()}`,
        quotaBytes: settings.storageQuotaBytes || 0,
        usedBytes: 0,
        visibility: 'draft',
      });
      setModelImageUrl(res.url);
      setModelImagePreview(res.previewUrl || res.url);
      setModelImageStoragePath(res.storagePath);
      setModelImageBucket(res.bucket);
      setModelImageIsPrivateDraft(res.isPrivateDraft);
      if (res.isPrivateDraft && res.previewUrl) {
        setSignedPreviews((prev) => ({ ...prev, [res.storagePath]: res.previewUrl! }));
      }
      setNotice(
        res.isPrivateDraft
          ? 'Model image uploaded privately to draft storage. It stays hidden until you publish this look.'
          : 'Runway model image uploaded to storage.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleItemUpload = async (idx: number, file: File | undefined) => {
    if (!file) return;
    setUploadingItemIdx(idx);
    setError(null);
    try {
      const res = await uploadPublicImage({
        file,
        folder: 'other',
        ownerId: `${editingId || 'runway'}-item-${idx + 1}`,
        quotaBytes: settings.storageQuotaBytes || 0,
        usedBytes: 0,
        visibility: 'draft',
      });
      if (res.isPrivateDraft && res.previewUrl) {
        setSignedPreviews((prev) => ({ ...prev, [res.storagePath]: res.previewUrl! }));
      }
      updateItem(idx, {
        image: res.url,
        imageStoragePath: res.storagePath,
        imageBucket: res.bucket,
        imageIsPrivateDraft: res.isPrivateDraft,
      });
      setNotice(`Piece #${idx + 1} image uploaded to private draft storage.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Piece image upload failed.');
    } finally {
      setUploadingItemIdx(null);
    }
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        pinNumber: prev.length + 1,
        productId: '',
        productSlug: '',
        name: '',
        category: 'Menswear',
        image: '',
        description: '',
        isNew: false,
        outOfStock: false,
        isPublished: true,
      },
    ]);
  };

  const linkProduct = (idx: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        if (!prod) return { ...it, productId: '', productSlug: '' };
        const out = prod.stockStatus === 'out_of_stock' || (prod.stockQuantity ?? 0) <= 0;
        return {
          ...it,
          productId: prod.id,
          productSlug: prod.slug,
          name: it.name || prod.name,
          category: it.category || prod.categoryName || 'Menswear',
          image: it.image || prod.primaryImageUrl || '',
          description: it.description || prod.shortDescription || '',
          outOfStock: out,
        };
      })
    );
  };

  const updateItem = (idx: number, patch: Partial<RunwayModelItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    setItems((prev) => {
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return next.map((it, i) => ({ ...it, pinNumber: i + 1 }));
    });
  };

  const removeItem = (idx: number) => {
    setItems((prev) =>
      prev.filter((_, i) => i !== idx).map((it, i) => ({ ...it, pinNumber: i + 1 }))
    );
  };

  const promoteModelMediaIfNeeded = async (
    direction: 'publish' | 'unpublish',
    media: {
      url: string;
      storagePath: string;
      bucket: string;
      isPrivate: boolean;
    },
    lookItems: RunwayModelItem[]
  ) => {
    let nextUrl = media.url;
    let nextBucket = media.bucket;
    let nextPrivate = media.isPrivate;

    if (
      direction === 'publish' &&
      media.isPrivate &&
      isPromotableOtherPath(media.storagePath)
    ) {
      const promoted = await promoteProductImageVisibility({
        storagePath: media.storagePath,
        direction: 'publish',
      });
      nextUrl = promoted.publicUrl || nextUrl;
      nextBucket = promoted.bucket;
      nextPrivate = false;
    } else if (
      direction === 'unpublish' &&
      !media.isPrivate &&
      isPromotableOtherPath(media.storagePath)
    ) {
      try {
        const demoted = await promoteProductImageVisibility({
          storagePath: media.storagePath,
          direction: 'unpublish',
        });
        nextBucket = demoted.bucket;
        nextPrivate = true;
        if (demoted.signedUrl) {
          setSignedPreviews((prev) => ({ ...prev, [media.storagePath]: demoted.signedUrl! }));
        }
      } catch {
        // Keep record unpublished even if external/legacy path isn't movable
      }
    }

    const nextItems: RunwayModelItem[] = [];
    for (const it of lookItems) {
      if (
        direction === 'publish' &&
        it.isPublished !== false &&
        it.imageIsPrivateDraft &&
        isPromotableOtherPath(it.imageStoragePath)
      ) {
        const promoted = await promoteProductImageVisibility({
          storagePath: it.imageStoragePath!,
          direction: 'publish',
        });
        nextItems.push({
          ...it,
          image: promoted.publicUrl || it.image,
          imageBucket: promoted.bucket,
          imageIsPrivateDraft: false,
        });
      } else {
        nextItems.push(it);
      }
    }

    return {
      modelImageUrl: nextUrl,
      modelImageBucket: nextBucket,
      modelImageIsPrivateDraft: nextPrivate,
      items: nextItems,
    };
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!name.trim()) {
      setError('Please enter a look name.');
      return;
    }
    if (!modelImageStoragePath && !isSafeImageUrl(modelImageUrl)) {
      setError('Please upload a model image or provide a valid HTTPS image URL.');
      return;
    }

    setSaving(true);
    try {
      const processed = await promoteModelMediaIfNeeded(
        isPublished ? 'publish' : 'unpublish',
        {
          url: modelImageUrl.trim(),
          storagePath: modelImageStoragePath,
          bucket: modelImageBucket,
          isPrivate: modelImageIsPrivateDraft,
        },
        items
      );

      await saveRunwayModelAdmin(
        {
          number: number.trim() || '01',
          name: name.trim(),
          alt: alt.trim() || name.trim(),
          modelImageUrl: processed.modelImageUrl,
          ...(modelImageStoragePath ? { modelImageStoragePath } : {}),
          ...(processed.modelImageBucket ? { modelImageBucket: processed.modelImageBucket } : {}),
          modelImageIsPrivateDraft: processed.modelImageIsPrivateDraft,
          editorialNote: editorialNote.trim(),
          sortOrder: Number(sortOrder) || 0,
          items: processed.items.map((it, idx) => ({
            ...it,
            pinNumber: idx + 1,
          })),
          showDetails,
          isPublished,
          isArchived: false,
        },
        editingId || undefined
      );
      setNotice(
        isPublished
          ? editingId
            ? 'Runway look published live.'
            : 'Runway look created and published live.'
          : editingId
            ? 'Runway look saved as private Draft.'
            : 'Runway look created as private Draft.'
      );
      await load();
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save runway look.');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (m: RunwayModelRecord) => {
    setError(null);
    setNotice(null);
    const targetPublish = !m.isPublished;
    try {
      const processed = await promoteModelMediaIfNeeded(
        targetPublish ? 'publish' : 'unpublish',
        {
          url: m.modelImageUrl,
          storagePath: m.modelImageStoragePath || '',
          bucket: m.modelImageBucket || '',
          isPrivate: Boolean(m.modelImageIsPrivateDraft),
        },
        m.items || []
      );
      await saveRunwayModelAdmin(
        {
          number: m.number,
          name: m.name,
          alt: m.alt,
          modelImageUrl: processed.modelImageUrl,
          ...(m.modelImageStoragePath ? { modelImageStoragePath: m.modelImageStoragePath } : {}),
          ...(processed.modelImageBucket ? { modelImageBucket: processed.modelImageBucket } : {}),
          modelImageIsPrivateDraft: processed.modelImageIsPrivateDraft,
          editorialNote: m.editorialNote,
          sortOrder: m.sortOrder,
          items: processed.items,
          showDetails: m.showDetails !== false,
          isPublished: targetPublish,
          isArchived: Boolean(m.isArchived),
        },
        m.id
      );
      setNotice(
        `"${m.name}" ${targetPublish ? 'published to live Runway' : 'moved to private Draft'}.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update publish state.');
    }
  };

  const toggleShowDetails = async (m: RunwayModelRecord) => {
    setError(null);
    setNotice(null);
    const nextShowDetails = m.showDetails === false;
    try {
      await saveRunwayModelAdmin(
        {
          number: m.number,
          name: m.name,
          alt: m.alt,
          modelImageUrl: m.modelImageUrl,
          ...(m.modelImageStoragePath ? { modelImageStoragePath: m.modelImageStoragePath } : {}),
          ...(m.modelImageBucket ? { modelImageBucket: m.modelImageBucket } : {}),
          modelImageIsPrivateDraft: Boolean(m.modelImageIsPrivateDraft),
          editorialNote: m.editorialNote,
          sortOrder: m.sortOrder,
          items: m.items || [],
          showDetails: nextShowDetails,
          isPublished: Boolean(m.isPublished),
          isArchived: Boolean(m.isArchived),
        },
        m.id
      );
      if (editingId === m.id) setShowDetails(nextShowDetails);
      setNotice(
        `Runway details ${nextShowDetails ? 'shown' : 'hidden'} for "${m.name}". Underlying detail data is preserved.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update Runway details visibility.');
    }
  };

  const moveModelOrder = async (idx: number, dir: -1 | 1) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= models.length) return;
    const reordered = [...models];
    const tmp = reordered[idx];
    reordered[idx] = reordered[swapIdx];
    reordered[swapIdx] = tmp;

    setModels(reordered.map((m, i) => ({ ...m, sortOrder: i + 1 })));
    setError(null);
    try {
      await Promise.all([
        saveRunwayModelAdmin(
          {
            number: reordered[idx].number,
            name: reordered[idx].name,
            alt: reordered[idx].alt,
            modelImageUrl: reordered[idx].modelImageUrl,
            ...(reordered[idx].modelImageStoragePath
              ? { modelImageStoragePath: reordered[idx].modelImageStoragePath }
              : {}),
            ...(reordered[idx].modelImageBucket
              ? { modelImageBucket: reordered[idx].modelImageBucket }
              : {}),
            modelImageIsPrivateDraft: Boolean(reordered[idx].modelImageIsPrivateDraft),
            editorialNote: reordered[idx].editorialNote,
            sortOrder: idx + 1,
            items: reordered[idx].items || [],
            showDetails: reordered[idx].showDetails !== false,
            isPublished: Boolean(reordered[idx].isPublished),
            isArchived: Boolean(reordered[idx].isArchived),
          },
          reordered[idx].id
        ),
        saveRunwayModelAdmin(
          {
            number: reordered[swapIdx].number,
            name: reordered[swapIdx].name,
            alt: reordered[swapIdx].alt,
            modelImageUrl: reordered[swapIdx].modelImageUrl,
            ...(reordered[swapIdx].modelImageStoragePath
              ? { modelImageStoragePath: reordered[swapIdx].modelImageStoragePath }
              : {}),
            ...(reordered[swapIdx].modelImageBucket
              ? { modelImageBucket: reordered[swapIdx].modelImageBucket }
              : {}),
            modelImageIsPrivateDraft: Boolean(reordered[swapIdx].modelImageIsPrivateDraft),
            editorialNote: reordered[swapIdx].editorialNote,
            sortOrder: swapIdx + 1,
            items: reordered[swapIdx].items || [],
            showDetails: reordered[swapIdx].showDetails !== false,
            isPublished: Boolean(reordered[swapIdx].isPublished),
            isArchived: Boolean(reordered[swapIdx].isArchived),
          },
          reordered[swapIdx].id
        ),
      ]);
      setNotice('Runway model order updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reorder runway looks.');
      await load();
    }
  };

  const handleDelete = async (m: RunwayModelRecord) => {
    setError(null);
    setNotice(null);
    try {
      await deleteRunwayModelAdmin(m.id, m.name);
      setNotice(`Deleted "${m.name}".`);
      setConfirmDeleteId(null);
      if (editingId === m.id) resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete runway look.');
    }
  };

  const resolveModelThumb = (m: RunwayModelRecord): string => {
    if (m.modelImageIsPrivateDraft && m.modelImageStoragePath) {
      return signedPreviews[m.modelImageStoragePath] || '';
    }
    return m.modelImageUrl || '';
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(243,237,226,0.12)] pb-5">
        <div>
          <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.22em] text-[#d8c39a]">
            Runway CMS
          </p>
          <h1 className="mt-1 font-display text-[clamp(1.85rem,3vw,2.6rem)] font-normal text-[#f3ede2]">
            Runway Models &amp; Outfit Links
          </h1>
          <p className="mt-1 text-[13px] text-[#a69e90]">
            New uploads stay private in draft storage until published. Edit the Runway heading,
            subtitle, CTA, and background image or video inside{' '}
            <Link to="/admin/homepage" className="text-[#d8c39a] hover:underline">
              Homepage CMS
            </Link>
            .
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/admin/homepage"
            className="btn-outline-luxury inline-flex h-10 items-center px-4 text-[11px] font-semibold uppercase tracking-[0.14em]"
          >
            Homepage CMS
          </Link>
          {activeTab === 'default' && (
            <button
              type="button"
              onClick={resetForm}
              className="btn-outline-luxury inline-flex h-10 cursor-pointer items-center gap-2 px-5 text-[11px] font-semibold uppercase tracking-[0.14em]"
            >
              <Plus size={14} /> New Look
            </button>
          )}
        </div>
      </div>

      {/* Default vs New Runway Mode Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[rgba(243,237,226,0.12)] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('default')}
          className={`h-10 cursor-pointer border px-5 text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors ${
            activeTab === 'default'
              ? 'border-[#d8c39a] bg-[#d8c39a]/15 text-[#d8c39a]'
              : 'border-[rgba(243,237,226,0.16)] bg-transparent text-[#a69e90] hover:text-[#f3ede2]'
          }`}
        >
          Default Runway
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('custom')}
          className={`h-10 cursor-pointer border px-5 text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors ${
            activeTab === 'custom'
              ? 'border-[#d8c39a] bg-[#d8c39a]/15 text-[#d8c39a]'
              : 'border-[rgba(243,237,226,0.16)] bg-transparent text-[#a69e90] hover:text-[#f3ede2]'
          }`}
        >
          New Runway Builder
        </button>
      </div>

      {activeTab === 'custom' ? (
        <CustomRunwayBuilder />
      ) : (
        <>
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

          <div className="grid grid-cols-1 gap-8 xl:grid-cols-[1.05fr_0.95fr]">
        {/* Editor Form */}
        <form
          onSubmit={handleSave}
          className="space-y-5 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">
              {editingId ? 'Edit Runway Look' : 'Add Runway Look'}
            </h2>
            <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#d4cec3]">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="accent-[#d8c39a]"
              />
              Published Live
            </label>
          </div>

          {/* Show Runway Details Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[rgba(216,195,154,0.28)] bg-[#0b0b0d] px-4 py-3">
            <div className="min-w-0">
              <p className="m-0 text-[12.5px] font-medium text-[#f3ede2]">Show Runway Details</p>
              <p className="m-0 mt-0.5 text-[11px] text-[#a69e90]">
                {showDetails
                  ? 'All Look Details, labels, descriptions, and item cards are shown on the Runway.'
                  : 'All Runway details are hidden for this look on the customer website. Saved data is kept intact.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showDetails}
              aria-label="Show Runway Details"
              onClick={() => setShowDetails((prev) => !prev)}
              className={`inline-flex h-8 min-w-[72px] shrink-0 cursor-pointer items-center justify-center border px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                showDetails
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-[rgba(243,237,226,0.22)] bg-[#141418] text-[#a69e90]'
              }`}
            >
              {showDetails ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[90px_1fr_90px]">
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Number
              <input
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                maxLength={12}
                placeholder="01"
                className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Look Name *
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                required
                placeholder="Midnight Velvet Evening"
                className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Order
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
          </div>

          <div className="space-y-3 border border-[rgba(243,237,226,0.1)] bg-[#0b0b0d] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] uppercase tracking-[0.14em] text-[#d8c39a]">
                  Model Image *
                </span>
                {modelImageIsPrivateDraft && (
                  <span className="inline-flex items-center gap-1 border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] text-amber-200">
                    <Lock size={10} /> Private Draft
                  </span>
                )}
              </div>
              <span className="text-[10.5px] uppercase tracking-[0.12em] text-[#8f887b]">
                Draft bucket by default
              </span>
            </div>
            <MediaDropzone
              compact
              disabled={uploading}
              label="Drag & drop runway model image, or browse"
              hint="Uploaded privately to form-fit-private-drafts until published · Max 10 MB"
              confirmLabel="Confirm & Upload Draft"
              onUploadFile={async (file, onProgress) => {
                setUploading(true);
                setError(null);
                setNotice(null);
                try {
                  const res = await uploadPublicImage({
                    file,
                    folder: 'other',
                    ownerId: editingId || `runway-${Date.now()}`,
                    quotaBytes: settings.storageQuotaBytes || 0,
                    usedBytes: 0,
                    visibility: 'draft',
                    onProgress,
                  });
                  setModelImageUrl(res.url);
                  setModelImagePreview(res.previewUrl || res.url);
                  setModelImageStoragePath(res.storagePath);
                  setModelImageBucket(res.bucket);
                  setModelImageIsPrivateDraft(res.isPrivateDraft);
                  if (res.isPrivateDraft && res.previewUrl) {
                    setSignedPreviews((prev) => ({ ...prev, [res.storagePath]: res.previewUrl! }));
                  }
                  setNotice(
                    res.isPrivateDraft
                      ? 'Model image uploaded privately to draft storage. It stays hidden until you publish this look.'
                      : 'Runway model image uploaded to storage.'
                  );
                } catch (err) {
                  const msg = err instanceof Error ? err.message : 'Image upload failed.';
                  setError(msg);
                  throw new Error(msg);
                } finally {
                  setUploading(false);
                }
              }}
            />
            <input
              value={modelImageUrl}
              onChange={(e) => {
                setModelImageUrl(e.target.value);
                setModelImagePreview(e.target.value);
                setModelImageStoragePath('');
                setModelImageBucket('');
                setModelImageIsPrivateDraft(false);
              }}
              placeholder="https://... (uploaded privately by default or paste HTTPS URL)"
              className="h-10 w-full border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-3 text-[12.5px] text-[#f3ede2]"
            />
            {(modelImagePreview || isSafeImageUrl(modelImageUrl)) && (
              <img
                src={modelImagePreview || modelImageUrl}
                alt={alt || name || 'Preview'}
                className="h-44 w-28 border border-[rgba(243,237,226,0.16)] object-cover"
              />
            )}
          </div>

          <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            Image Alt Text
            <input
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
              maxLength={240}
              placeholder="Model wearing tailored dark charcoal shirt and slim trousers"
              className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
            />
          </label>

          <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
            Editorial Styling Note
            <textarea
              value={editorialNote}
              onChange={(e) => setEditorialNote(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="Tailored evening silhouette crafted for clean shoulder drape."
              className="mt-1.5 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] p-3 text-[13px] text-[#f3ede2]"
            />
          </label>

          {/* Linked Shop Items */}
          <div className="space-y-3 border-t border-[rgba(243,237,226,0.1)] pt-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
                Linked Shop Items ({items.length})
              </span>
              <button
                type="button"
                onClick={addItem}
                className="btn-outline-luxury inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-[10.5px] uppercase tracking-[0.12em]"
              >
                <Plus size={12} /> Add Piece
              </button>
            </div>

            {items.length === 0 ? (
              <p className="m-0 text-[12px] text-[#7f786b]">
                Add one or more pieces to display in the Look Details panel.
              </p>
            ) : (
              <div className="space-y-3">
                {items.map((item, idx) => {
                  const thumb =
                    item.imageIsPrivateDraft && item.imageStoragePath
                      ? signedPreviews[item.imageStoragePath] || ''
                      : item.image;
                  return (
                    <div
                      key={`item-${idx}`}
                      className="space-y-2.5 border border-[rgba(243,237,226,0.12)] bg-[#0b0b0d] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                            Piece #{idx + 1}
                          </span>
                          {item.imageIsPrivateDraft && (
                            <span className="inline-flex items-center gap-1 border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[9.5px] uppercase tracking-[0.1em] text-amber-200">
                              <Lock size={9} /> Draft Img
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveItem(idx, -1)}
                            aria-label="Move piece up"
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] disabled:opacity-35"
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === items.length - 1}
                            onClick={() => moveItem(idx, 1)}
                            aria-label="Move piece down"
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] disabled:opacity-35"
                          >
                            <ArrowDown size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent px-1 text-[11px] text-rose-300 hover:underline"
                          >
                            <Trash2 size={12} /> Remove
                          </button>
                        </div>
                      </div>
                      <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#a69e90]">
                        Link Existing Shop Product
                        <select
                          value={item.productId || ''}
                          onChange={(e) => linkProduct(idx, e.target.value)}
                          className="mt-1 h-9 w-full border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                        >
                          <option value="">— Custom / Unlinked Piece —</option>
                          {products.map((p) => {
                            const oos =
                              p.stockStatus === 'out_of_stock' || (p.stockQuantity ?? 0) <= 0;
                            return (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.isPublished ? 'Published' : 'Draft'}
                                {oos ? ' · Out of Stock' : ` · ${p.stockQuantity} left`})
                              </option>
                            );
                          })}
                        </select>
                      </label>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          value={item.name}
                          onChange={(e) => updateItem(idx, { name: e.target.value })}
                          placeholder="Piece name"
                          className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                        />
                        <input
                          value={item.category}
                          onChange={(e) => updateItem(idx, { category: e.target.value })}
                          placeholder="Category (e.g. Shirts)"
                          className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                        />
                      </div>
                      <input
                        value={item.description || ''}
                        onChange={(e) => updateItem(idx, { description: e.target.value })}
                        placeholder="Short styling description"
                        className="h-9 w-full border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12px] text-[#f3ede2]"
                      />
                      <div className="space-y-2">
                        <input
                          value={item.image}
                          onChange={(e) =>
                            updateItem(idx, {
                              image: e.target.value,
                              imageStoragePath: undefined,
                              imageBucket: undefined,
                              imageIsPrivateDraft: false,
                            })
                          }
                          placeholder="Thumbnail image URL or drag & drop below"
                          className="h-9 w-full border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12px] text-[#f3ede2]"
                        />
                        <MediaDropzone
                          compact
                          disabled={uploadingItemIdx === idx}
                          label="Drop piece thumbnail, or browse"
                          hint="Max 10 MB · Draft storage"
                          confirmLabel="Confirm & Upload"
                          onUploadFile={async (file, onProgress) => {
                            setUploadingItemIdx(idx);
                            setError(null);
                            try {
                              const res = await uploadPublicImage({
                                file,
                                folder: 'other',
                                ownerId: `${editingId || 'runway'}-item-${idx + 1}`,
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
                                image: res.url,
                                imageStoragePath: res.storagePath,
                                imageBucket: res.bucket,
                                imageIsPrivateDraft: res.isPrivateDraft,
                              });
                            } catch (err) {
                              const msg = err instanceof Error ? err.message : 'Item upload failed.';
                              setError(msg);
                              throw new Error(msg);
                            } finally {
                              setUploadingItemIdx(null);
                            }
                          }}
                        />
                      </div>
                      {thumb && (
                        <img
                          src={thumb}
                          alt={item.name || 'Piece preview'}
                          className="h-16 w-14 border border-[rgba(243,237,226,0.14)] object-cover"
                        />
                      )}
                      <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-[#d4cec3]">
                        <label className="flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={item.isPublished !== false}
                            onChange={(e) => updateItem(idx, { isPublished: e.target.checked })}
                            className="accent-emerald-400"
                          />
                          Published item
                        </label>
                        <label className="flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={Boolean(item.isNew)}
                            onChange={(e) => updateItem(idx, { isNew: e.target.checked })}
                            className="accent-[#d8c39a]"
                          />
                          Featured badge
                        </label>
                        <label className="flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={Boolean(item.outOfStock)}
                            onChange={(e) => updateItem(idx, { outOfStock: e.target.checked })}
                            className="accent-rose-400"
                          />
                          Mark Out of Stock
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving || uploading || uploadingItemIdx !== null}
            className="btn-champagne inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.16em]"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            <span>
              {isPublished
                ? editingId
                  ? 'Save & Publish Look'
                  : 'Create & Publish Look'
                : editingId
                  ? 'Save Draft Look'
                  : 'Save New Draft Look'}
            </span>
          </button>
        </form>

        {/* Existing Runway Models List */}
        <div className="space-y-4">
          <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">
            Saved Runway Looks ({models.length})
          </h2>

          {loading ? (
            <div className="flex items-center gap-2 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 text-[13px] text-[#a69e90]">
              <Loader2 size={15} className="animate-spin" /> Loading runway looks...
            </div>
          ) : models.length === 0 ? (
            <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 text-[13px] text-[#a69e90]">
              <Sparkles size={18} className="mb-2 text-[#d8c39a]" />
              No custom Runway looks saved yet. The live storefront continues displaying the
              default curated Runway looks until you publish looks here.
            </div>
          ) : (
            <div className="space-y-3">
              {models.map((m, idx) => {
                const thumb = resolveModelThumb(m);
                const confirmingDelete = confirmDeleteId === m.id;
                return (
                  <div
                    key={m.id}
                    className="flex items-start gap-4 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-4"
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={m.alt || m.name}
                        className="h-28 w-20 shrink-0 border border-[rgba(243,237,226,0.14)] object-cover"
                      />
                    ) : (
                      <div className="flex h-28 w-20 shrink-0 items-center justify-center border border-amber-400/30 bg-amber-500/10 text-amber-200">
                        <Lock size={16} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="m-0 font-medium text-[#f3ede2]">
                          {m.number} · {m.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {m.modelImageIsPrivateDraft && (
                            <span className="inline-flex items-center gap-1 border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[9.5px] uppercase tracking-[0.1em] text-amber-200">
                              <Lock size={9} /> Private
                            </span>
                          )}
                          <span
                            className={`border px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-[0.1em] ${
                              m.showDetails === false
                                ? 'border-[rgba(243,237,226,0.18)] text-[#a69e90]'
                                : 'border-[#d8c39a]/40 text-[#d8c39a]'
                            }`}
                          >
                            {m.showDetails === false ? 'Details: Off' : 'Details: On'}
                          </span>
                          <span
                            className={`text-[10.5px] font-semibold uppercase tracking-[0.14em] ${
                              m.isPublished ? 'text-emerald-300' : 'text-amber-200'
                            }`}
                          >
                            {m.isPublished ? 'Published' : 'Draft'}
                          </span>
                        </div>
                      </div>
                      <p className="m-0 text-[12px] text-[#a69e90]">
                        {(m.items || []).length} linked piece
                        {(m.items || []).length === 1 ? '' : 's'} ·{' '}
                        {(m.items || []).filter((it) => it.isPublished !== false).length} published ·
                        Sort {m.sortOrder}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveModelOrder(idx, -1)}
                          aria-label="Move model up"
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] disabled:opacity-35"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === models.length - 1}
                          onClick={() => moveModelOrder(idx, 1)}
                          aria-label="Move model down"
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] disabled:opacity-35"
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(m)}
                          className="btn-outline-luxury h-8 cursor-pointer px-3 text-[10.5px] uppercase tracking-[0.12em]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleShowDetails(m)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 border border-[rgba(243,237,226,0.2)] bg-transparent px-3 text-[10.5px] uppercase tracking-[0.12em] text-[#d4cec3] hover:border-[#d8c39a]"
                        >
                          {m.showDetails === false ? <Eye size={12} /> : <EyeOff size={12} />}
                          {m.showDetails === false ? 'Show Details' : 'Hide Details'}
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePublish(m)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 border border-[rgba(243,237,226,0.2)] bg-transparent px-3 text-[10.5px] uppercase tracking-[0.12em] text-[#d4cec3] hover:border-[#d8c39a]"
                        >
                          {m.isPublished ? <EyeOff size={12} /> : <Eye size={12} />}
                          {m.isPublished ? 'Unpublish' : 'Publish'}
                        </button>
                        {confirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDelete(m)}
                              className="inline-flex h-8 cursor-pointer items-center gap-1 border border-rose-400 bg-rose-600/80 px-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-8 cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent px-2.5 text-[10.5px] uppercase tracking-[0.1em] text-[#a69e90]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(m.id)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 border border-rose-500/40 bg-transparent px-3 text-[10.5px] uppercase tracking-[0.12em] text-rose-300 hover:bg-rose-500/10"
                          >
                            <Trash2 size={12} /> Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
}
