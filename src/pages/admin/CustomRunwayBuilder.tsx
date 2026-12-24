import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useState, type FormEvent, type MouseEvent } from 'react';
import { useStore } from '../../context/StoreContext';
import {
  deleteCustomRunwayAdmin,
  fetchAllCustomRunwaysAdmin,
  fetchAllProductsAdmin,
  fetchPrivateDraftSignedUrl,
  promoteProductImageVisibility,
  saveCustomRunwayAdmin,
  saveStoreSettings,
  uploadPublicImage,
} from '../../lib/firestoreService';
import type {
  CustomRunwayConfig,
  CustomRunwayModel,
  CustomRunwayPin,
  ProductRecord,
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

function makeModelId(): string {
  return `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function CustomRunwayBuilder() {
  const { settings, refreshSettings } = useStore();
  const [runways, setRunways] = useState<CustomRunwayConfig[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [signedPreviews, setSignedPreviews] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'draft' | 'published'>('draft');
  const [spacing, setSpacing] = useState(340);
  const [depth, setDepth] = useState(180);
  const [autoplay, setAutoplay] = useState(true);
  const [models, setModels] = useState<CustomRunwayModel[]>([]);
  const [selectedModelIdx, setSelectedModelIdx] = useState(0);
  const [activePinPlacementIdx, setActivePinPlacementIdx] = useState<number | null>(null);

  const activeMode = settings.activeRunwayMode || 'default';
  const activeRunwayId = settings.activeRunwayId || '';

  const resolvePreviews = async (list: CustomRunwayConfig[]) => {
    const map: Record<string, string> = {};
    const jobs: Array<Promise<void>> = [];
    for (const rwy of list) {
      for (const m of rwy.models || []) {
        if (m.modelImageIsPrivateDraft && m.modelImageStoragePath) {
          jobs.push(
            fetchPrivateDraftSignedUrl(m.modelImageStoragePath, m.modelImageBucket || undefined).then(
              (url) => {
                if (url) map[m.modelImageStoragePath!] = url;
              }
            )
          );
        }
        for (const p of m.pins || []) {
          if (p.imageIsPrivateDraft && p.imageStoragePath) {
            jobs.push(
              fetchPrivateDraftSignedUrl(p.imageStoragePath, p.imageBucket || undefined).then(
                (url) => {
                  if (url) map[p.imageStoragePath!] = url;
                }
              )
            );
          }
        }
      }
    }
    if (jobs.length > 0) {
      await Promise.all(jobs);
      setSignedPreviews((prev) => ({ ...prev, ...map }));
    }
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [rList, pList] = await Promise.all([
        fetchAllCustomRunwaysAdmin(),
        fetchAllProductsAdmin(),
      ]);
      setRunways(rList);
      setProducts(pList.filter((p) => !p.isArchived));
      void resolvePreviews(rList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load custom runways.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setStatus('draft');
    setSpacing(340);
    setDepth(180);
    setAutoplay(true);
    setModels([]);
    setSelectedModelIdx(0);
    setActivePinPlacementIdx(null);
  };

  const startEdit = (rwy: CustomRunwayConfig) => {
    setEditingId(rwy.id);
    setName(rwy.name || '');
    setDescription(rwy.description || '');
    setStatus(rwy.status === 'published' ? 'published' : 'draft');
    setSpacing(rwy.spacing || 340);
    setDepth(typeof rwy.depth === 'number' ? rwy.depth : 180);
    setAutoplay(Boolean(rwy.autoplay));
    setModels(
      (rwy.models || []).map((m, idx) => ({
        ...m,
        sortOrder: typeof m.sortOrder === 'number' ? m.sortOrder : idx + 1,
        showDetails: m.showDetails !== false,
        pins: (m.pins || []).map((p, pIdx) => ({
          ...p,
          pinNumber: pIdx + 1,
          xPercent: Math.min(95, Math.max(5, Number(p.xPercent) || 50)),
          yPercent: Math.min(95, Math.max(5, Number(p.yPercent) || 35 + pIdx * 20)),
          isPublished: p.isPublished !== false,
        })),
      }))
    );
    setSelectedModelIdx(0);
    setActivePinPlacementIdx(null);
    setError(null);
    setNotice(null);
  };

  const addModel = () => {
    const nextIdx = models.length;
    const next: CustomRunwayModel = {
      id: makeModelId(),
      number: String(nextIdx + 1).padStart(2, '0'),
      name: `Look ${String(nextIdx + 1).padStart(2, '0')}`,
      alt: '',
      description: '',
      modelImageUrl: '',
      showDetails: true,
      sortOrder: nextIdx + 1,
      pins: [],
    };
    setModels((prev) => [...prev, next]);
    setSelectedModelIdx(nextIdx);
    setActivePinPlacementIdx(null);
  };

  const updateModel = (idx: number, patch: Partial<CustomRunwayModel>) => {
    setModels((prev) => prev.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
  };

  const moveModel = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= models.length) return;
    setModels((prev) => {
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return next.map((m, i) => ({
        ...m,
        sortOrder: i + 1,
        number: m.number || String(i + 1).padStart(2, '0'),
      }));
    });
    setSelectedModelIdx(target);
  };

  const removeModel = (idx: number) => {
    setModels((prev) => {
      const next = prev.filter((_, i) => i !== idx).map((m, i) => ({ ...m, sortOrder: i + 1 }));
      setSelectedModelIdx((cur) => Math.max(0, Math.min(cur, next.length - 1)));
      return next;
    });
    setActivePinPlacementIdx(null);
  };

  const addPin = (mIdx: number) => {
    setModels((prev) =>
      prev.map((m, i) => {
        if (i !== mIdx) return m;
        const pIdx = m.pins.length;
        const newPin: CustomRunwayPin = {
          pinNumber: pIdx + 1,
          productId: '',
          productSlug: '',
          name: '',
          category: 'Menswear',
          image: '',
          description: '',
          xPercent: 48 + (pIdx % 2) * 8,
          yPercent: Math.min(86, 32 + pIdx * 20),
          isPublished: true,
        };
        return { ...m, pins: [...m.pins, newPin] };
      })
    );
  };

  const updatePin = (mIdx: number, pIdx: number, patch: Partial<CustomRunwayPin>) => {
    setModels((prev) =>
      prev.map((m, i) =>
        i !== mIdx
          ? m
          : {
              ...m,
              pins: m.pins.map((p, j) => (j === pIdx ? { ...p, ...patch } : p)),
            }
      )
    );
  };

  const removePin = (mIdx: number, pIdx: number) => {
    setModels((prev) =>
      prev.map((m, i) =>
        i !== mIdx
          ? m
          : {
              ...m,
              pins: m.pins
                .filter((_, j) => j !== pIdx)
                .map((p, j) => ({ ...p, pinNumber: j + 1 })),
            }
      )
    );
    if (activePinPlacementIdx === pIdx) setActivePinPlacementIdx(null);
  };

  const linkProductToPin = (mIdx: number, pIdx: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) {
      updatePin(mIdx, pIdx, { productId: '', productSlug: '' });
      return;
    }
    const currentPin = models[mIdx]?.pins[pIdx];
    updatePin(mIdx, pIdx, {
      productId: prod.id,
      productSlug: prod.slug,
      name: currentPin?.name || prod.name,
      category: currentPin?.category || prod.categoryName || 'Menswear',
      image: currentPin?.image || prod.primaryImageUrl || '',
      description: currentPin?.description || prod.shortDescription || '',
    });
  };

  const handleModelImageUpload = async (mIdx: number, file: File | undefined) => {
    if (!file) return;
    const key = `model-${mIdx}`;
    setUploadingKey(key);
    setError(null);
    setNotice(null);
    try {
      const res = await uploadPublicImage({
        file,
        folder: 'other',
        ownerId: `custom-rwy-${editingId || 'new'}-${mIdx + 1}`,
        quotaBytes: settings.storageQuotaBytes || 0,
        usedBytes: 0,
        visibility: status === 'published' ? 'published' : 'draft',
      });
      if (res.isPrivateDraft && res.previewUrl) {
        setSignedPreviews((prev) => ({ ...prev, [res.storagePath]: res.previewUrl! }));
      }
      updateModel(mIdx, {
        modelImageUrl: res.url,
        modelImageStoragePath: res.storagePath,
        modelImageBucket: res.bucket,
        modelImageIsPrivateDraft: res.isPrivateDraft,
      });
      setNotice(
        res.isPrivateDraft
          ? 'Model image uploaded privately to draft storage. It will promote automatically when published.'
          : 'Model image uploaded to public storage.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Model image upload failed.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handlePinImageUpload = async (mIdx: number, pIdx: number, file: File | undefined) => {
    if (!file) return;
    const key = `pin-${mIdx}-${pIdx}`;
    setUploadingKey(key);
    setError(null);
    try {
      const res = await uploadPublicImage({
        file,
        folder: 'other',
        ownerId: `custom-rwy-${editingId || 'new'}-${mIdx + 1}-p${pIdx + 1}`,
        quotaBytes: settings.storageQuotaBytes || 0,
        usedBytes: 0,
        visibility: status === 'published' ? 'published' : 'draft',
      });
      if (res.isPrivateDraft && res.previewUrl) {
        setSignedPreviews((prev) => ({ ...prev, [res.storagePath]: res.previewUrl! }));
      }
      updatePin(mIdx, pIdx, {
        image: res.url,
        imageStoragePath: res.storagePath,
        imageBucket: res.bucket,
        imageIsPrivateDraft: res.isPrivateDraft,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pin image upload failed.');
    } finally {
      setUploadingKey(null);
    }
  };

  const promoteModelsForPublish = async (
    list: CustomRunwayModel[]
  ): Promise<CustomRunwayModel[]> => {
    const out: CustomRunwayModel[] = [];
    for (const m of list) {
      let nextModelUrl = m.modelImageUrl;
      let nextModelBucket = m.modelImageBucket;
      let nextModelPrivate = Boolean(m.modelImageIsPrivateDraft);

      if (nextModelPrivate && isPromotableOtherPath(m.modelImageStoragePath)) {
        const promoted = await promoteProductImageVisibility({
          storagePath: m.modelImageStoragePath!,
          direction: 'publish',
        });
        nextModelUrl = promoted.publicUrl || nextModelUrl;
        nextModelBucket = promoted.bucket;
        nextModelPrivate = false;
      }

      const nextPins: CustomRunwayPin[] = [];
      for (const p of m.pins || []) {
        if (p.isPublished !== false && p.imageIsPrivateDraft && isPromotableOtherPath(p.imageStoragePath)) {
          const promoted = await promoteProductImageVisibility({
            storagePath: p.imageStoragePath!,
            direction: 'publish',
          });
          nextPins.push({
            ...p,
            image: promoted.publicUrl || p.image,
            imageBucket: promoted.bucket,
            imageIsPrivateDraft: false,
          });
        } else {
          nextPins.push(p);
        }
      }

      out.push({
        ...m,
        modelImageUrl: nextModelUrl,
        ...(nextModelBucket ? { modelImageBucket: nextModelBucket } : {}),
        modelImageIsPrivateDraft: nextModelPrivate,
        pins: nextPins,
      });
    }
    return out;
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!name.trim()) {
      setError('Please enter a name for this custom runway.');
      return;
    }
    if (status === 'published') {
      if (models.length === 0) {
        setError('Add at least one runway model before publishing.');
        return;
      }
      const missingImage = models.find((m) => !isSafeImageUrl(m.modelImageUrl) && !m.modelImageStoragePath);
      if (missingImage) {
        setError(`Model "${missingImage.name || missingImage.number}" needs an image before publishing.`);
        return;
      }
    }

    setSaving(true);
    try {
      const finalModels = status === 'published' ? await promoteModelsForPublish(models) : models;
      const savedId = await saveCustomRunwayAdmin(
        {
          name: name.trim(),
          description: description.trim(),
          status,
          spacing: Math.min(900, Math.max(120, Number(spacing) || 340)),
          depth: Math.min(600, Math.max(0, Number(depth) || 180)),
          autoplay,
          models: finalModels.map((m, i) => ({
            ...m,
            sortOrder: i + 1,
            pins: m.pins.map((p, pIdx) => ({ ...p, pinNumber: pIdx + 1 })),
          })),
        },
        editingId || undefined
      );
      setEditingId(savedId);
      setModels(finalModels);
      setNotice(
        status === 'published'
          ? `"${name.trim()}" saved and published. You can activate it live from the Saved Runways list or Store Settings.`
          : `"${name.trim()}" saved as draft.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save custom runway.');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (rwy: CustomRunwayConfig) => {
    setError(null);
    setNotice(null);
    try {
      await saveCustomRunwayAdmin({
        name: `${rwy.name} (Copy)`,
        description: rwy.description || '',
        status: 'draft',
        spacing: rwy.spacing || 340,
        depth: typeof rwy.depth === 'number' ? rwy.depth : 180,
        autoplay: Boolean(rwy.autoplay),
        models: (rwy.models || []).map((m) => ({
          ...m,
          id: makeModelId(),
          pins: (m.pins || []).map((p) => ({ ...p })),
        })),
      });
      setNotice(`Duplicated "${rwy.name}" as a new draft.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to duplicate runway.');
    }
  };

  const handleActivateCustom = async (rwy: CustomRunwayConfig) => {
    if (rwy.status !== 'published' || !rwy.models?.length) {
      setError('Only a published custom runway with at least one model can be activated live.');
      return;
    }
    setActivatingId(rwy.id);
    setError(null);
    setNotice(null);
    try {
      await saveStoreSettings({
        ...settings,
        activeRunwayMode: 'custom',
        activeRunwayId: rwy.id,
      });
      await refreshSettings();
      setNotice(`"${rwy.name}" is now the active live runway on the storefront.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate custom runway.');
    } finally {
      setActivatingId(null);
    }
  };

  const handleSwitchToDefault = async () => {
    setActivatingId('default');
    setError(null);
    setNotice(null);
    try {
      await saveStoreSettings({
        ...settings,
        activeRunwayMode: 'default',
        activeRunwayId: '',
      });
      await refreshSettings();
      setNotice('Storefront switched back to the Default Runway.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch to Default Runway.');
    } finally {
      setActivatingId(null);
    }
  };

  const handleDelete = async (rwy: CustomRunwayConfig) => {
    setError(null);
    setNotice(null);
    try {
      await deleteCustomRunwayAdmin(rwy.id, rwy.name);
      if (activeMode === 'custom' && activeRunwayId === rwy.id) {
        await saveStoreSettings({ ...settings, activeRunwayMode: 'default', activeRunwayId: '' });
        await refreshSettings();
      }
      if (editingId === rwy.id) resetForm();
      setConfirmDeleteId(null);
      setNotice(`Deleted "${rwy.name}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete custom runway.');
    }
  };

  const activeModel = models[selectedModelIdx];
  const activeModelPreviewSrc = activeModel
    ? activeModel.modelImageIsPrivateDraft && activeModel.modelImageStoragePath
      ? signedPreviews[activeModel.modelImageStoragePath] || ''
      : activeModel.modelImageUrl
    : '';

  const handlePreviewClick = (e: MouseEvent<HTMLDivElement>) => {
    if (activePinPlacementIdx === null || !activeModel) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.min(95, Math.max(5, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.min(95, Math.max(5, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    updatePin(selectedModelIdx, activePinPlacementIdx, { xPercent: xPct, yPercent: yPct });
    setActivePinPlacementIdx(null);
  };

  return (
    <div className="space-y-6">
      {/* Live Mode Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-[rgba(216,195,154,0.3)] bg-[#0f0f11] px-5 py-4">
        <div className="min-w-0">
          <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]">
            Active Storefront Runway
          </p>
          <p className="m-0 mt-1 text-[13.5px] text-[#f3ede2]">
            {settings.runwayEnabled === false ? (
              <span className="text-amber-200">Runway section is currently HIDDEN on the storefront (enable in Settings).</span>
            ) : activeMode === 'custom' && activeRunwayId ? (
              <>
                Custom Runway:{' '}
                <strong className="text-[#d8c39a]">
                  {runways.find((r) => r.id === activeRunwayId)?.name || activeRunwayId}
                </strong>
              </>
            ) : (
              'Default Runway (original 6-model ring experience)'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {activeMode === 'custom' && (
            <button
              type="button"
              disabled={activatingId === 'default'}
              onClick={handleSwitchToDefault}
              className="btn-outline-luxury inline-flex h-9 cursor-pointer items-center gap-1.5 px-4 text-[10.5px] font-semibold uppercase tracking-[0.12em]"
            >
              {activatingId === 'default' && <Loader2 size={12} className="animate-spin" />}
              Switch to Default Runway
            </button>
          )}
          <button
            type="button"
            onClick={resetForm}
            className="btn-champagne inline-flex h-9 cursor-pointer items-center gap-1.5 px-4 text-[10.5px] font-semibold uppercase tracking-[0.12em]"
          >
            <Plus size={13} /> New Custom Runway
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

      {/* Saved Custom Runways List */}
      <div className="space-y-3">
        <h2 className="m-0 font-display text-[22px] font-normal text-[#f3ede2]">
          Saved Custom Runways ({runways.length})
        </h2>
        {loading ? (
          <div className="flex items-center gap-2 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5 text-[13px] text-[#a69e90]">
            <Loader2 size={14} className="animate-spin" /> Loading custom runways...
          </div>
        ) : runways.length === 0 ? (
          <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5 text-[13px] text-[#a69e90]">
            <Sparkles size={16} className="mb-1.5 text-[#d8c39a]" />
            No custom runways created yet. Build a new draft below — the Default Runway remains untouched until you publish and activate a custom runway.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {runways.map((rwy) => {
              const isLive = activeMode === 'custom' && activeRunwayId === rwy.id;
              const confirmingDelete = confirmDeleteId === rwy.id;
              return (
                <div
                  key={rwy.id}
                  className={`space-y-3 border bg-[#0f0f11] p-4 ${
                    isLive ? 'border-[#d8c39a]/70' : 'border-[rgba(243,237,226,0.12)]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="m-0 font-medium text-[#f3ede2]">{rwy.name}</p>
                      <p className="m-0 mt-0.5 text-[12px] text-[#a69e90]">
                        {(rwy.models || []).length} model{(rwy.models || []).length === 1 ? '' : 's'} · spacing {rwy.spacing}px · depth {rwy.depth}px · autoplay {rwy.autoplay ? 'on' : 'off'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isLive && (
                        <span className="inline-flex items-center gap-1 border border-[#d8c39a]/50 bg-[#d8c39a]/15 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#d8c39a]">
                          <CheckCircle2 size={10} /> Active
                        </span>
                      )}
                      <span
                        className={`border px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] ${
                          rwy.status === 'published'
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                            : 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                        }`}
                      >
                        {rwy.status}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(rwy)}
                      className="btn-outline-luxury h-8 cursor-pointer px-3 text-[10.5px] uppercase tracking-[0.12em]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(rwy)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 border border-[rgba(243,237,226,0.2)] bg-transparent px-3 text-[10.5px] uppercase tracking-[0.12em] text-[#d4cec3] hover:border-[#d8c39a]"
                    >
                      <Copy size={11} /> Duplicate
                    </button>
                    {!isLive && rwy.status === 'published' && (rwy.models || []).length > 0 && (
                      <button
                        type="button"
                        disabled={activatingId === rwy.id}
                        onClick={() => handleActivateCustom(rwy)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 border border-emerald-500/45 bg-emerald-500/15 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-emerald-200"
                      >
                        {activatingId === rwy.id && <Loader2 size={11} className="animate-spin" />}
                        Activate Live
                      </button>
                    )}
                    {confirmingDelete ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDelete(rwy)}
                          className="h-8 cursor-pointer border border-rose-400 bg-rose-600/80 px-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-8 cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent px-2.5 text-[10.5px] uppercase text-[#a69e90]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(rwy.id)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 border border-rose-500/40 bg-transparent px-3 text-[10.5px] uppercase tracking-[0.12em] text-rose-300 hover:bg-rose-500/10"
                      >
                        <Trash2 size={11} /> Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Builder Form + Safe Live Preview */}
      <form
        onSubmit={handleSave}
        className="grid grid-cols-1 gap-6 xl:grid-cols-[1.2fr_0.8fr]"
      >
        <div className="space-y-5 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">
              {editingId ? 'Edit Custom Runway' : 'Create Custom Runway'}
            </h2>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value === 'published' ? 'published' : 'draft')}
              className="h-9 border border-[rgba(243,237,226,0.22)] bg-[#0b0b0d] px-3 text-[12px] text-[#f3ede2]"
            >
              <option value="draft">Draft (Hidden)</option>
              <option value="published">Published (Ready to Activate)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90] sm:col-span-2">
              Runway Name *
              <input
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Festive Edit 2026"
                className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90] sm:col-span-2">
              Description
              <textarea
                rows={2}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Seasonal capsule curation shown inside the Runway section."
                className="mt-1.5 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] p-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Spacing (px, 120–900)
              <input
                type="number"
                min={120}
                max={900}
                value={spacing}
                onChange={(e) => setSpacing(Number(e.target.value) || 340)}
                className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
              Depth (px, 0–600)
              <input
                type="number"
                min={0}
                max={600}
                value={depth}
                onChange={(e) => setDepth(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[#f3ede2] sm:col-span-2">
              <input
                type="checkbox"
                checked={autoplay}
                onChange={(e) => setAutoplay(e.target.checked)}
                className="accent-[#d8c39a]"
              />
              Enable Runway Autoplay
            </label>
          </div>

          {/* Models Section */}
          <div className="space-y-3 border-t border-[rgba(243,237,226,0.12)] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
                Models ({models.length}/20)
              </span>
              <button
                type="button"
                disabled={models.length >= 20}
                onClick={addModel}
                className="btn-outline-luxury inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-[10.5px] uppercase tracking-[0.12em] disabled:opacity-40"
              >
                <Plus size={12} /> Add Model
              </button>
            </div>

            {models.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {models.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedModelIdx(idx);
                      setActivePinPlacementIdx(null);
                    }}
                    className={`cursor-pointer border px-3 py-1.5 text-[11px] transition-colors ${
                      idx === selectedModelIdx
                        ? 'border-[#d8c39a] bg-[#d8c39a]/15 text-[#d8c39a]'
                        : 'border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] text-[#c7c0b3]'
                    }`}
                  >
                    {m.number || String(idx + 1).padStart(2, '0')} · {m.name || 'Untitled'}
                  </button>
                ))}
              </div>
            )}

            {activeModel ? (
              <div className="space-y-4 border border-[rgba(243,237,226,0.14)] bg-[#0b0b0d] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#f3ede2]">
                    Editing Model #{selectedModelIdx + 1}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={selectedModelIdx === 0}
                      onClick={() => moveModel(selectedModelIdx, -1)}
                      aria-label="Move model up"
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] disabled:opacity-35"
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      type="button"
                      disabled={selectedModelIdx === models.length - 1}
                      onClick={() => moveModel(selectedModelIdx, 1)}
                      aria-label="Move model down"
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] disabled:opacity-35"
                    >
                      <ArrowDown size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateModel(selectedModelIdx, { showDetails: activeModel.showDetails === false })
                      }
                      className="inline-flex h-7 cursor-pointer items-center gap-1 border border-[rgba(243,237,226,0.2)] bg-transparent px-2.5 text-[10px] uppercase text-[#d8c39a]"
                    >
                      {activeModel.showDetails === false ? <EyeOff size={11} /> : <Eye size={11} />}
                      Details {activeModel.showDetails === false ? 'Off' : 'On'}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeModel(selectedModelIdx)}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 border border-rose-500/40 bg-transparent px-2.5 text-[10px] uppercase text-rose-300"
                    >
                      <Trash2 size={11} /> Remove
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[80px_1fr]">
                  <input
                    value={activeModel.number}
                    onChange={(e) => updateModel(selectedModelIdx, { number: e.target.value })}
                    placeholder="01"
                    maxLength={12}
                    className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                  />
                  <input
                    value={activeModel.name}
                    onChange={(e) => updateModel(selectedModelIdx, { name: e.target.value })}
                    placeholder="Model / Look name"
                    maxLength={120}
                    className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12.5px] text-[#f3ede2]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={activeModel.modelImageUrl}
                    onChange={(e) =>
                      updateModel(selectedModelIdx, {
                        modelImageUrl: e.target.value,
                        modelImageStoragePath: undefined,
                        modelImageBucket: undefined,
                        modelImageIsPrivateDraft: false,
                      })
                    }
                    placeholder="Model image HTTPS URL or upload"
                    className="h-9 flex-1 min-w-[200px] border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12px] text-[#f3ede2]"
                  />
                  <label className="btn-outline-luxury inline-flex h-9 cursor-pointer items-center gap-1.5 px-3 text-[10px] uppercase tracking-[0.12em]">
                    {uploadingKey === `model-${selectedModelIdx}` ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Upload size={12} />
                    )}
                    <span>Upload Image</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      className="sr-only"
                      disabled={uploadingKey === `model-${selectedModelIdx}`}
                      onChange={(e) => handleModelImageUpload(selectedModelIdx, e.target.files?.[0])}
                    />
                  </label>
                </div>

                {activeModel.modelImageIsPrivateDraft && (
                  <p className="m-0 flex items-center gap-1.5 text-[11px] text-amber-200">
                    <Lock size={11} /> Stored privately as draft until you switch status to Published and save.
                  </p>
                )}

                <input
                  value={activeModel.alt}
                  onChange={(e) => updateModel(selectedModelIdx, { alt: e.target.value })}
                  placeholder="Image alt text"
                  maxLength={240}
                  className="h-9 w-full border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12px] text-[#f3ede2]"
                />
                <input
                  value={activeModel.description || ''}
                  onChange={(e) => updateModel(selectedModelIdx, { description: e.target.value })}
                  placeholder="Editorial styling note"
                  maxLength={500}
                  className="h-9 w-full border border-[rgba(243,237,226,0.16)] bg-[#0f0f11] px-2.5 text-[12px] text-[#f3ede2]"
                />

                {/* Pins */}
                <div className="space-y-2.5 border-t border-[rgba(243,237,226,0.1)] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                      Outfit Pins ({activeModel.pins.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => addPin(selectedModelIdx)}
                      className="btn-outline-luxury inline-flex h-7 cursor-pointer items-center gap-1 px-2.5 text-[10px] uppercase tracking-[0.12em]"
                    >
                      <Plus size={11} /> Add Pin
                    </button>
                  </div>

                  {activeModel.pins.map((pin, pIdx) => (
                    <div
                      key={`pin-${pIdx}`}
                      className="space-y-2 border border-[rgba(243,237,226,0.1)] bg-[#0f0f11] p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#d8c39a]">
                          Pin #{pIdx + 1} ({pin.xPercent}%, {pin.yPercent}%)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setActivePinPlacementIdx((cur) => (cur === pIdx ? null : pIdx))
                            }
                            className={`inline-flex h-6 cursor-pointer items-center gap-1 border px-2 text-[9.5px] uppercase ${
                              activePinPlacementIdx === pIdx
                                ? 'border-[#d8c39a] bg-[#d8c39a]/20 text-[#d8c39a]'
                                : 'border-[rgba(243,237,226,0.18)] bg-transparent text-[#c7c0b3]'
                            }`}
                          >
                            <MapPin size={10} />
                            {activePinPlacementIdx === pIdx ? 'Click Preview…' : 'Place on Image'}
                          </button>
                          <button
                            type="button"
                            onClick={() => removePin(selectedModelIdx, pIdx)}
                            className="inline-flex cursor-pointer items-center border-0 bg-transparent text-[10.5px] text-rose-300 hover:underline"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                      <select
                        value={pin.productId || ''}
                        onChange={(e) => linkProductToPin(selectedModelIdx, pIdx, e.target.value)}
                        className="h-8 w-full border border-[rgba(243,237,226,0.14)] bg-[#0b0b0d] px-2 text-[12px] text-[#f3ede2]"
                      >
                        <option value="">— Link Shop Product (optional) —</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          value={pin.name}
                          onChange={(e) => updatePin(selectedModelIdx, pIdx, { name: e.target.value })}
                          placeholder="Piece name"
                          className="h-8 border border-[rgba(243,237,226,0.14)] bg-[#0b0b0d] px-2 text-[12px] text-[#f3ede2]"
                        />
                        <input
                          value={pin.category}
                          onChange={(e) => updatePin(selectedModelIdx, pIdx, { category: e.target.value })}
                          placeholder="Category"
                          className="h-8 border border-[rgba(243,237,226,0.14)] bg-[#0b0b0d] px-2 text-[12px] text-[#f3ede2]"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={pin.image}
                          onChange={(e) =>
                            updatePin(selectedModelIdx, pIdx, {
                              image: e.target.value,
                              imageStoragePath: undefined,
                              imageBucket: undefined,
                              imageIsPrivateDraft: false,
                            })
                          }
                          placeholder="Pin thumbnail URL"
                          className="h-8 flex-1 min-w-[160px] border border-[rgba(243,237,226,0.14)] bg-[#0b0b0d] px-2 text-[11.5px] text-[#f3ede2]"
                        />
                        <label className="btn-outline-luxury inline-flex h-8 cursor-pointer items-center gap-1 px-2.5 text-[9.5px] uppercase">
                          {uploadingKey === `pin-${selectedModelIdx}-${pIdx}` ? (
                            <Loader2 size={11} className="animate-spin" />
                          ) : (
                            <Upload size={11} />
                          )}
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/avif"
                            className="sr-only"
                            onChange={(e) =>
                              handlePinImageUpload(selectedModelIdx, pIdx, e.target.files?.[0])
                            }
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[10px] text-[#a69e90]">
                          X %
                          <input
                            type="number"
                            min={5}
                            max={95}
                            value={pin.xPercent}
                            onChange={(e) =>
                              updatePin(selectedModelIdx, pIdx, {
                                xPercent: Math.min(95, Math.max(5, Number(e.target.value) || 50)),
                              })
                            }
                            className="mt-0.5 h-8 w-full border border-[rgba(243,237,226,0.14)] bg-[#0b0b0d] px-2 text-[12px] text-[#f3ede2]"
                          />
                        </label>
                        <label className="text-[10px] text-[#a69e90]">
                          Y %
                          <input
                            type="number"
                            min={5}
                            max={95}
                            value={pin.yPercent}
                            onChange={(e) =>
                              updatePin(selectedModelIdx, pIdx, {
                                yPercent: Math.min(95, Math.max(5, Number(e.target.value) || 50)),
                              })
                            }
                            className="mt-0.5 h-8 w-full border border-[rgba(243,237,226,0.14)] bg-[#0b0b0d] px-2 text-[12px] text-[#f3ede2]"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="m-0 text-[12.5px] text-[#7f786b]">
                Click &ldquo;Add Model&rdquo; to start adding looks to this custom runway.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={saving || uploadingKey !== null}
            className="btn-champagne inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.16em]"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            <span>{editingId ? 'Save Custom Runway' : 'Create Custom Runway'}</span>
          </button>
        </div>

        {/* Live Safe Preview Panel */}
        <div className="space-y-4 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="m-0 font-display text-[20px] font-normal text-[#f3ede2]">
              Safe Runway Preview
            </h3>
            {activePinPlacementIdx !== null && (
              <span className="border border-[#d8c39a]/50 bg-[#d8c39a]/15 px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] text-[#d8c39a]">
                Click image to place Pin #{activePinPlacementIdx + 1}
              </span>
            )}
          </div>
          {activeModel && activeModelPreviewSrc ? (
            <div className="space-y-3">
              <div
                onClick={handlePreviewClick}
                className={`relative mx-auto aspect-[9/16] max-w-[300px] overflow-hidden border border-[rgba(243,237,226,0.16)] bg-[#0b0b0c] ${
                  activePinPlacementIdx !== null ? 'cursor-crosshair ring-1 ring-[#d8c39a]' : ''
                }`}
              >
                <img
                  src={activeModelPreviewSrc}
                  alt={activeModel.alt || activeModel.name}
                  className="h-full w-full object-cover"
                />
                {activeModel.showDetails !== false &&
                  activeModel.pins.map((pin, pIdx) => (
                    <span
                      key={`preview-pin-${pIdx}`}
                      style={{ left: `${pin.xPercent}%`, top: `${pin.yPercent}%` }}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border border-[#d8c39a] bg-[#0b0b0c]/85 text-[11px] font-semibold text-[#d8c39a]"
                    >
                      {pIdx + 1}
                    </span>
                  ))}
              </div>
              <div className="border-t border-[rgba(243,237,226,0.1)] pt-3">
                <p className="m-0 text-[13px] font-medium text-[#f3ede2]">
                  {activeModel.number} · {activeModel.name}
                </p>
                {activeModel.description && (
                  <p className="m-0 mt-1 text-[12px] text-[#a69e90]">{activeModel.description}</p>
                )}
                <p className="m-0 mt-1.5 text-[11px] text-[#7f786b]">
                  Details: {activeModel.showDetails === false ? 'Hidden' : 'Visible'} · {activeModel.pins.length} pin{activeModel.pins.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex aspect-[9/16] max-h-[380px] items-center justify-center border border-dashed border-[rgba(243,237,226,0.18)] bg-[#0b0b0c] px-6 text-center text-[12.5px] text-[#7f786b]">
              Select a model and add an image to preview pin positions before publishing.
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
