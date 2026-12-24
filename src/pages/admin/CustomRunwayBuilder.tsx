import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FolderOpen,
  Layers,
  Loader2,
  Lock,
  MapPin,
  MoreHorizontal,
  Plus,
  Rocket,
  Save,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { MediaDropzone } from '../../components/MediaDropzone';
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
import { formatDateTime } from '../../lib/format';
import type {
  CustomRunwayConfig,
  CustomRunwayModel,
  CustomRunwayPin,
  CustomRunwaySection,
  ProductRecord,
} from '../../types/commerce';

const MAX_MODELS = 20;
const MAX_SECTIONS = 20;
const MAX_UNDO_STEPS = 20;

interface RunwayWorkspaceSnapshot {
  name: string;
  description: string;
  spacing: number;
  depth: number;
  autoplay: boolean;
  sections: CustomRunwaySection[];
  models: CustomRunwayModel[];
}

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

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function normalizeRunwayToWorkspace(rwy: CustomRunwayConfig): RunwayWorkspaceSnapshot {
  const rawModels = (rwy.models || []).map((m, idx) => ({
    ...m,
    enabled: m.enabled !== false,
    sortOrder: typeof m.sortOrder === 'number' ? m.sortOrder : idx + 1,
    showDetails: m.showDetails !== false,
    pins: (m.pins || []).map((p, pIdx) => ({
      ...p,
      pinNumber: pIdx + 1,
      xPercent: Math.min(95, Math.max(5, Number(p.xPercent) || 50)),
      yPercent: Math.min(95, Math.max(5, Number(p.yPercent) || 35 + pIdx * 20)),
      isPublished: p.isPublished !== false,
    })),
  }));

  if (Array.isArray(rwy.sections) && rwy.sections.length > 0) {
    const secList = [...rwy.sections]
      .map((s, idx) => ({
        ...s,
        enabled: s.enabled !== false,
        sortOrder: typeof s.sortOrder === 'number' ? s.sortOrder : idx + 1,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const validIds = new Set(secList.map((s) => s.id));
    const fallbackSecId = secList[0].id;
    return {
      name: rwy.name || '',
      description: rwy.description || '',
      spacing: rwy.spacing || 340,
      depth: typeof rwy.depth === 'number' ? rwy.depth : 180,
      autoplay: Boolean(rwy.autoplay),
      sections: secList,
      models: rawModels.map((m) => ({
        ...m,
        sectionId: m.sectionId && validIds.has(m.sectionId) ? m.sectionId : fallbackSecId,
      })),
    };
  }

  // Legacy runway without explicit sections: group all existing looks into one section cleanly
  const defaultSecId = 'sec_main';
  return {
    name: rwy.name || '',
    description: rwy.description || '',
    spacing: rwy.spacing || 340,
    depth: typeof rwy.depth === 'number' ? rwy.depth : 180,
    autoplay: Boolean(rwy.autoplay),
    sections: [
      {
        id: defaultSecId,
        title: 'Main Runway Looks',
        description: rwy.description || 'Primary curated lookbook sequence.',
        enabled: true,
        sortOrder: 1,
      },
    ],
    models: rawModels.map((m) => ({
      ...m,
      sectionId: defaultSecId,
    })),
  };
}

function serializeSnapshot(snap: RunwayWorkspaceSnapshot): string {
  return JSON.stringify(snap);
}

export function CustomRunwayBuilder() {
  const { settings, refreshSettings, user } = useStore();
  const [runways, setRunways] = useState<CustomRunwayConfig[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [signedPreviews, setSignedPreviews] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savePhase, setSavePhase] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Navigation mode: 'list' | 'sections' | 'section'
  const [view, setView] = useState<'list' | 'sections' | 'section'>('list');
  const [listSearch, setListSearch] = useState('');
  const [sectionSearch, setSectionSearch] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  // Active runway identity
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] = useState<'draft' | 'published'>('draft');
  const [publishedFromId, setPublishedFromId] = useState<string | null>(null);

  // Workspace editable state + undo history
  const [workspace, setWorkspace] = useState<RunwayWorkspaceSnapshot>({
    name: '',
    description: '',
    spacing: 340,
    depth: 180,
    autoplay: true,
    sections: [],
    models: [],
  });
  const [baselineSerialized, setBaselineSerialized] = useState<string>('');
  const [undoStack, setUndoStack] = useState<RunwayWorkspaceSnapshot[]>([]);

  // Active section & model inside workspace
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [activePinPlacementIdx, setActivePinPlacementIdx] = useState<number | null>(null);

  // Dialog states
  const [confirmDeleteRunway, setConfirmDeleteRunway] = useState<CustomRunwayConfig | null>(null);
  const [confirmDeleteSectionId, setConfirmDeleteSectionId] = useState<string | null>(null);
  const [confirmDeleteModelId, setConfirmDeleteModelId] = useState<string | null>(null);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
  const [previewScope, setPreviewScope] = useState<null | { type: 'runway' | 'section'; sectionId?: string }>(null);

  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const activeMode = settings.activeRunwayMode || 'default';
  const activeRunwayId = settings.activeRunwayId || '';
  const isDirty = view !== 'list' && serializeSnapshot(workspace) !== baselineSerialized;

  // Warn browser tab close/reload when there are unsaved changes
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  // Close More options menu on outside click / Escape
  useEffect(() => {
    if (!moreOpen) return;
    const onClick = (e: globalThis.MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [moreOpen]);

  const mutateWorkspace = (updater: (prev: RunwayWorkspaceSnapshot) => RunwayWorkspaceSnapshot) => {
    setWorkspace((prev) => {
      const next = updater(prev);
      setUndoStack((stack) => [...stack.slice(-(MAX_UNDO_STEPS - 1)), prev]);
      setSavePhase('idle');
      return next;
    });
  };

  const handleUndo = () => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setWorkspace(previous);
      setNotice('Reverted last change.');
      return stack.slice(0, -1);
    });
    setMoreOpen(false);
  };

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
      const msg = err instanceof Error ? err.message : 'Unable to load custom runways.';
      if (
        msg.toLowerCase().includes('missing or insufficient permissions') ||
        msg.toLowerCase().includes('permission-denied')
      ) {
        setError(
          'Firestore denied access to customRunways. Verify that the updated firestore.rules file is deployed in Firebase Console / CLI and that your verified owner account (formandfit17@gmail.com) has an active staffRoles document or verified Google sign-in.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openNewRunway = () => {
    const initialSec: CustomRunwaySection = {
      id: makeId('sec'),
      title: 'Section 01 — Featured Looks',
      description: 'Curated looks displayed in the runway ring.',
      enabled: true,
      sortOrder: 1,
    };
    const snap: RunwayWorkspaceSnapshot = {
      name: '',
      description: '',
      spacing: 340,
      depth: 180,
      autoplay: true,
      sections: [initialSec],
      models: [],
    };
    setEditingId(null);
    setEditingStatus('draft');
    setPublishedFromId(null);
    setWorkspace(snap);
    setBaselineSerialized(serializeSnapshot(snap));
    setUndoStack([]);
    setActiveSectionId(null);
    setSelectedModelId(null);
    setActivePinPlacementIdx(null);
    setSettingsOpen(true);
    setLastSavedAt(null);
    setSavePhase('idle');
    setError(null);
    setNotice(null);
    setView('sections');
  };

  const openEditRunway = (rwy: CustomRunwayConfig) => {
    const snap = normalizeRunwayToWorkspace(rwy);
    setEditingId(rwy.id);
    setEditingStatus(rwy.status === 'published' ? 'published' : 'draft');
    setPublishedFromId(rwy.publishedFromId || null);
    setWorkspace(snap);
    setBaselineSerialized(serializeSnapshot(snap));
    setUndoStack([]);
    setActiveSectionId(null);
    setSelectedModelId(null);
    setActivePinPlacementIdx(null);
    setSettingsOpen(false);
    setLastSavedAt(rwy.updatedAt ? formatDateTime(rwy.updatedAt) : null);
    setSavePhase(rwy.updatedAt ? 'saved' : 'idle');
    setError(null);
    setNotice(null);
    setView('sections');
  };

  const requestBackToList = () => {
    setMoreOpen(false);
    if (isDirty) {
      setConfirmLeaveOpen(true);
      return;
    }
    setView('list');
    setActiveSectionId(null);
    setSelectedModelId(null);
    setActivePinPlacementIdx(null);
  };

  // --- Section actions ---
  const addSection = () => {
    if (workspace.sections.length >= MAX_SECTIONS) {
      setError(`Maximum of ${MAX_SECTIONS} sections reached.`);
      return;
    }
    const nextIdx = workspace.sections.length + 1;
    const sec: CustomRunwaySection = {
      id: makeId('sec'),
      title: `Section ${String(nextIdx).padStart(2, '0')}`,
      description: '',
      enabled: true,
      sortOrder: nextIdx,
    };
    mutateWorkspace((prev) => ({ ...prev, sections: [...prev.sections, sec] }));
    setActiveSectionId(sec.id);
    setSelectedModelId(null);
    setView('section');
  };

  const updateSection = (secId: string, patch: Partial<CustomRunwaySection>) => {
    mutateWorkspace((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === secId ? { ...s, ...patch } : s)),
    }));
  };

  const moveSection = (secId: string, dir: -1 | 1) => {
    mutateWorkspace((prev) => {
      const idx = prev.sections.findIndex((s) => s.id === secId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.sections.length) return prev;
      const copy = [...prev.sections];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return {
        ...prev,
        sections: copy.map((s, i) => ({ ...s, sortOrder: i + 1 })),
      };
    });
  };

  const duplicateSection = (secId: string) => {
    if (workspace.sections.length >= MAX_SECTIONS) {
      setError(`Maximum of ${MAX_SECTIONS} sections reached.`);
      return;
    }
    const source = workspace.sections.find((s) => s.id === secId);
    if (!source) return;
    const srcModels = workspace.models.filter((m) => m.sectionId === secId);
    if (workspace.models.length + srcModels.length > MAX_MODELS) {
      setError(
        `Duplicating this section would exceed the ${MAX_MODELS}-model limit across this runway.`
      );
      return;
    }
    const newSecId = makeId('sec');
    const newSec: CustomRunwaySection = {
      ...source,
      id: newSecId,
      title: `${source.title} (Copy)`.slice(0, 120),
      sortOrder: workspace.sections.length + 1,
    };
    const clonedModels: CustomRunwayModel[] = srcModels.map((m, idx) => ({
      ...m,
      id: makeId('m'),
      sectionId: newSecId,
      sortOrder: workspace.models.length + idx + 1,
      pins: (m.pins || []).map((p) => ({ ...p })),
    }));
    mutateWorkspace((prev) => ({
      ...prev,
      sections: [...prev.sections, newSec],
      models: [...prev.models, ...clonedModels],
    }));
    setNotice(`Duplicated section "${source.title}".`);
  };

  const deleteSectionConfirmed = (secId: string) => {
    const target = workspace.sections.find((s) => s.id === secId);
    mutateWorkspace((prev) => ({
      ...prev,
      sections: prev.sections
        .filter((s) => s.id !== secId)
        .map((s, i) => ({ ...s, sortOrder: i + 1 })),
      models: prev.models
        .filter((m) => m.sectionId !== secId)
        .map((m, i) => ({ ...m, sortOrder: i + 1 })),
    }));
    setConfirmDeleteSectionId(null);
    if (activeSectionId === secId) {
      setActiveSectionId(null);
      setSelectedModelId(null);
      setView('sections');
    }
    setNotice(`Removed section "${target?.title || 'Section'}". Save Draft to persist.`);
  };

  // --- Model / Look actions (scoped to active section) ---
  const addModelToSection = (secId: string) => {
    if (workspace.models.length >= MAX_MODELS) {
      setError(`Maximum of ${MAX_MODELS} models reached for this runway.`);
      return;
    }
    const nextGlobalIdx = workspace.models.length + 1;
    const newModel: CustomRunwayModel = {
      id: makeId('m'),
      sectionId: secId,
      enabled: true,
      number: String(nextGlobalIdx).padStart(2, '0'),
      name: `Look ${String(nextGlobalIdx).padStart(2, '0')}`,
      alt: '',
      description: '',
      modelImageUrl: '',
      showDetails: true,
      sortOrder: nextGlobalIdx,
      pins: [],
    };
    mutateWorkspace((prev) => ({ ...prev, models: [...prev.models, newModel] }));
    setSelectedModelId(newModel.id);
    setActivePinPlacementIdx(null);
  };

  const duplicateModel = (modelId: string) => {
    if (workspace.models.length >= MAX_MODELS) {
      setError(`Maximum of ${MAX_MODELS} models reached for this runway.`);
      return;
    }
    const src = workspace.models.find((m) => m.id === modelId);
    if (!src) return;
    const cloned: CustomRunwayModel = {
      ...src,
      id: makeId('m'),
      name: `${src.name} (Copy)`.slice(0, 120),
      sortOrder: workspace.models.length + 1,
      pins: (src.pins || []).map((p) => ({ ...p })),
    };
    mutateWorkspace((prev) => ({ ...prev, models: [...prev.models, cloned] }));
    setSelectedModelId(cloned.id);
    setNotice(`Duplicated look "${src.name}".`);
  };

  const updateModelById = (modelId: string, patch: Partial<CustomRunwayModel>) => {
    mutateWorkspace((prev) => ({
      ...prev,
      models: prev.models.map((m) => (m.id === modelId ? { ...m, ...patch } : m)),
    }));
  };

  const moveModelWithinSection = (secId: string, modelId: string, dir: -1 | 1) => {
    mutateWorkspace((prev) => {
      const secModels = prev.models.filter((m) => m.sectionId === secId);
      const otherModels = prev.models.filter((m) => m.sectionId !== secId);
      const idx = secModels.findIndex((m) => m.id === modelId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= secModels.length) return prev;
      const reordered = [...secModels];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(target, 0, moved);
      const combined = [...otherModels, ...reordered];
      // Preserve section ordering for sortOrder
      const orderedIds = new Map<string, number>();
      let cursor = 1;
      for (const sec of prev.sections) {
        const list = sec.id === secId ? reordered : prev.models.filter((m) => m.sectionId === sec.id);
        for (const item of list) {
          orderedIds.set(item.id, cursor++);
        }
      }
      return {
        ...prev,
        models: combined.map((m) => ({
          ...m,
          sortOrder: orderedIds.get(m.id) || m.sortOrder,
        })),
      };
    });
  };

  const deleteModelConfirmed = (modelId: string) => {
    mutateWorkspace((prev) => {
      const nextModels = prev.models
        .filter((m) => m.id !== modelId)
        .map((m, i) => ({ ...m, sortOrder: i + 1 }));
      return { ...prev, models: nextModels };
    });
    if (selectedModelId === modelId) setSelectedModelId(null);
    setConfirmDeleteModelId(null);
    setActivePinPlacementIdx(null);
    setNotice('Removed look from section. Save Draft to persist.');
  };

  // --- Pin actions ---
  const addPin = (modelId: string) => {
    mutateWorkspace((prev) => ({
      ...prev,
      models: prev.models.map((m) => {
        if (m.id !== modelId) return m;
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
      }),
    }));
  };

  const updatePin = (modelId: string, pIdx: number, patch: Partial<CustomRunwayPin>) => {
    mutateWorkspace((prev) => ({
      ...prev,
      models: prev.models.map((m) =>
        m.id !== modelId
          ? m
          : {
              ...m,
              pins: m.pins.map((p, j) => (j === pIdx ? { ...p, ...patch } : p)),
            }
      ),
    }));
  };

  const removePin = (modelId: string, pIdx: number) => {
    mutateWorkspace((prev) => ({
      ...prev,
      models: prev.models.map((m) =>
        m.id !== modelId
          ? m
          : {
              ...m,
              pins: m.pins
                .filter((_, j) => j !== pIdx)
                .map((p, j) => ({ ...p, pinNumber: j + 1 })),
            }
      ),
    }));
    if (activePinPlacementIdx === pIdx) setActivePinPlacementIdx(null);
  };

  const linkProductToPin = (modelId: string, pIdx: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) {
      updatePin(modelId, pIdx, { productId: '', productSlug: '' });
      return;
    }
    const targetModel = workspace.models.find((m) => m.id === modelId);
    const curPin = targetModel?.pins[pIdx];
    updatePin(modelId, pIdx, {
      productId: prod.id,
      productSlug: prod.slug,
      name: curPin?.name || prod.name,
      category: curPin?.category || prod.categoryName || 'Menswear',
      image: curPin?.image || prod.primaryImageUrl || '',
      description: curPin?.description || prod.shortDescription || '',
    });
  };

  // --- Promote private draft images safely on Publish ---
  const promoteModelsForPublish = async (list: CustomRunwayModel[]): Promise<CustomRunwayModel[]> => {
    const out: CustomRunwayModel[] = [];
    for (const m of list) {
      let nextModelUrl = m.modelImageUrl;
      let nextModelBucket = m.modelImageBucket;
      let nextModelPrivate = Boolean(m.modelImageIsPrivateDraft);

      if (m.enabled !== false && nextModelPrivate && isPromotableOtherPath(m.modelImageStoragePath)) {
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
        if (
          m.enabled !== false &&
          p.isPublished !== false &&
          p.imageIsPrivateDraft &&
          isPromotableOtherPath(p.imageStoragePath)
        ) {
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

  const buildOrderedModels = (snap: RunwayWorkspaceSnapshot): CustomRunwayModel[] => {
    const ordered: CustomRunwayModel[] = [];
    const sortedSecs = [...snap.sections].sort((a, b) => a.sortOrder - b.sortOrder);
    for (const sec of sortedSecs) {
      const secModels = snap.models
        .filter((m) => m.sectionId === sec.id)
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
      ordered.push(...secModels);
    }
    // Include any orphaned models defensively
    const seen = new Set(ordered.map((m) => m.id));
    for (const m of snap.models) {
      if (!seen.has(m.id)) ordered.push(m);
    }
    return ordered.map((m, i) => ({
      ...m,
      sortOrder: i + 1,
      pins: (m.pins || []).map((p, pIdx) => ({ ...p, pinNumber: pIdx + 1 })),
    }));
  };

  // --- Save Draft (NEVER overwrites an already published live version!) ---
  const handleSaveDraft = async () => {
    setError(null);
    setNotice(null);
    setMoreOpen(false);
    const trimmedName = workspace.name.trim();
    if (!trimmedName) {
      setError('Please enter a runway name before saving (open More → Runway Settings).');
      setSettingsOpen(true);
      return;
    }

    setSaving(true);
    setSavePhase('saving');
    try {
      const orderedModels = buildOrderedModels(workspace);
      // If the currently open runway is PUBLISHED, save edits to a safe separate draft copy!
      const saveAsSeparateDraft = editingStatus === 'published' && Boolean(editingId);
      const targetDraftId = saveAsSeparateDraft ? undefined : editingId || undefined;
      const targetPublishedFrom = saveAsSeparateDraft
        ? editingId || undefined
        : publishedFromId || undefined;

      const savedId = await saveCustomRunwayAdmin(
        {
          name: saveAsSeparateDraft ? `${trimmedName} (Draft)` : trimmedName,
          description: workspace.description.trim(),
          status: 'draft',
          spacing: Math.min(900, Math.max(120, Number(workspace.spacing) || 340)),
          depth: Math.min(600, Math.max(0, Number(workspace.depth) || 180)),
          autoplay: workspace.autoplay,
          sections: workspace.sections.map((s, i) => ({ ...s, sortOrder: i + 1 })),
          models: orderedModels,
          ...(targetPublishedFrom ? { publishedFromId: targetPublishedFrom } : {}),
        },
        targetDraftId
      );

      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const nextSnap: RunwayWorkspaceSnapshot = {
        ...workspace,
        name: saveAsSeparateDraft ? `${trimmedName} (Draft)` : trimmedName,
        models: orderedModels,
      };
      setEditingId(savedId);
      setEditingStatus('draft');
      setPublishedFromId(targetPublishedFrom || null);
      setWorkspace(nextSnap);
      setBaselineSerialized(serializeSnapshot(nextSnap));
      setLastSavedAt(`Today at ${nowStr}`);
      setSavePhase('saved');
      setNotice(
        saveAsSeparateDraft
          ? 'Saved changes as a separate Draft copy. Your live published runway remains completely unchanged until you click Publish.'
          : `"${trimmedName}" saved as draft.`
      );
      await load();
    } catch (err) {
      setSavePhase('error');
      setError(err instanceof Error ? err.message : 'Unable to save draft.');
    } finally {
      setSaving(false);
    }
  };

  // --- Validate before Publish Confirmation ---
  const openPublishDialog = () => {
    setError(null);
    setMoreOpen(false);
    if (!workspace.name.trim()) {
      setError('Please enter a runway name before publishing.');
      setSettingsOpen(true);
      return;
    }
    const disabledSecIds = new Set(
      workspace.sections.filter((s) => !s.enabled).map((s) => s.id)
    );
    const liveModels = workspace.models.filter(
      (m) => m.enabled !== false && (!m.sectionId || !disabledSecIds.has(m.sectionId))
    );
    if (liveModels.length === 0) {
      setError('Enable at least one section with at least one look before publishing.');
      return;
    }
    const missingImg = liveModels.find(
      (m) => !isSafeImageUrl(m.modelImageUrl) && !m.modelImageStoragePath
    );
    if (missingImg) {
      setError(
        `Look "${missingImg.name || missingImg.number}" is missing an image. Add an image or disable that look before publishing.`
      );
      return;
    }
    setConfirmPublishOpen(true);
  };

  const handleConfirmPublish = async () => {
    setConfirmPublishOpen(false);
    setSaving(true);
    setSavePhase('saving');
    setError(null);
    setNotice(null);
    try {
      const orderedModels = buildOrderedModels(workspace);
      const promotedModels = await promoteModelsForPublish(orderedModels);
      const targetPublishId = publishedFromId || editingId || undefined;
      const cleanName = workspace.name.replace(/\s*\(Draft\)\s*$/i, '').trim();

      const savedId = await saveCustomRunwayAdmin(
        {
          name: cleanName,
          description: workspace.description.trim(),
          status: 'published',
          spacing: Math.min(900, Math.max(120, Number(workspace.spacing) || 340)),
          depth: Math.min(600, Math.max(0, Number(workspace.depth) || 180)),
          autoplay: workspace.autoplay,
          sections: workspace.sections.map((s, i) => ({ ...s, sortOrder: i + 1 })),
          models: promotedModels,
        },
        targetPublishId
      );

      // Clean up temporary draft fork once merged into the live published runway
      if (publishedFromId && editingId && editingId !== publishedFromId) {
        try {
          await deleteCustomRunwayAdmin(editingId, `${cleanName} (Draft)`);
        } catch {
          // Non-fatal if cleanup skipped
        }
      }

      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const nextSnap: RunwayWorkspaceSnapshot = {
        ...workspace,
        name: cleanName,
        models: promotedModels,
      };
      setEditingId(savedId);
      setEditingStatus('published');
      setPublishedFromId(null);
      setWorkspace(nextSnap);
      setBaselineSerialized(serializeSnapshot(nextSnap));
      setLastSavedAt(`Today at ${nowStr}`);
      setSavePhase('saved');
      setNotice(
        `"${cleanName}" is published. ${
          activeMode === 'custom' && activeRunwayId === savedId
            ? 'The live storefront is now showing this updated version.'
            : 'Use More → Activate Live to display it on the storefront.'
        }`
      );
      await load();
    } catch (err) {
      setSavePhase('error');
      setError(err instanceof Error ? err.message : 'Unable to publish custom runway.');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateRunway = async (rwy: CustomRunwayConfig) => {
    setError(null);
    setNotice(null);
    setMoreOpen(false);
    try {
      await saveCustomRunwayAdmin({
        name: `${rwy.name} (Copy)`,
        description: rwy.description || '',
        status: 'draft',
        spacing: rwy.spacing || 340,
        depth: typeof rwy.depth === 'number' ? rwy.depth : 180,
        autoplay: Boolean(rwy.autoplay),
        ...(Array.isArray(rwy.sections) ? { sections: rwy.sections } : {}),
        models: (rwy.models || []).map((m) => ({
          ...m,
          id: makeId('m'),
          pins: (m.pins || []).map((p) => ({ ...p })),
        })),
      });
      setNotice(`Duplicated "${rwy.name}" as a new draft.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to duplicate runway.');
    }
  };

  const handleActivateCustom = async (rwyId: string, rwyName: string) => {
    setActivatingId(rwyId);
    setError(null);
    setNotice(null);
    setMoreOpen(false);
    try {
      await saveStoreSettings({
        ...settings,
        activeRunwayMode: 'custom',
        activeRunwayId: rwyId,
      });
      await refreshSettings();
      setNotice(`"${rwyName}" is now the active live runway on the storefront.`);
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
    setMoreOpen(false);
    try {
      await saveStoreSettings({
        ...settings,
        activeRunwayMode: 'default',
        activeRunwayId: '',
      });
      await refreshSettings();
      setNotice('Storefront switched back to the Default 6-model Runway.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch to Default Runway.');
    } finally {
      setActivatingId(null);
    }
  };

  const handleDeleteRunwayConfirmed = async (rwy: CustomRunwayConfig) => {
    setError(null);
    setNotice(null);
    setConfirmDeleteRunway(null);
    setMoreOpen(false);
    try {
      await deleteCustomRunwayAdmin(rwy.id, rwy.name);
      if (activeMode === 'custom' && activeRunwayId === rwy.id) {
        await saveStoreSettings({ ...settings, activeRunwayMode: 'default', activeRunwayId: '' });
        await refreshSettings();
      }
      if (editingId === rwy.id) {
        setView('list');
        setEditingId(null);
        setActiveSectionId(null);
        setSelectedModelId(null);
      }
      setNotice(`Deleted "${rwy.name}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete custom runway.');
    }
  };

  const filteredRunways = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return runways;
    return runways.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
    );
  }, [runways, listSearch]);

  const filteredSections = useMemo(() => {
    const q = sectionSearch.trim().toLowerCase();
    if (!q) return workspace.sections;
    return workspace.sections.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q)
    );
  }, [workspace.sections, sectionSearch]);

  const activeSection = useMemo(
    () => workspace.sections.find((s) => s.id === activeSectionId) || null,
    [workspace.sections, activeSectionId]
  );

  const sectionModels = useMemo(
    () =>
      activeSectionId
        ? workspace.models.filter((m) => m.sectionId === activeSectionId)
        : [],
    [workspace.models, activeSectionId]
  );

  const activeModel = useMemo(
    () => sectionModels.find((m) => m.id === selectedModelId) || sectionModels[0] || null,
    [sectionModels, selectedModelId]
  );

  const resolveModelSrc = (m: CustomRunwayModel) =>
    m.modelImageIsPrivateDraft && m.modelImageStoragePath
      ? signedPreviews[m.modelImageStoragePath] || ''
      : m.modelImageUrl;

  const activeModelPreviewSrc = activeModel ? resolveModelSrc(activeModel) : '';

  const handlePreviewClick = (e: MouseEvent<HTMLDivElement>) => {
    if (activePinPlacementIdx === null || !activeModel) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.min(95, Math.max(5, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.min(95, Math.max(5, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    updatePin(activeModel.id, activePinPlacementIdx, { xPercent: xPct, yPercent: yPct });
    setActivePinPlacementIdx(null);
  };

  const previewModels = useMemo(() => {
    if (!previewScope) return [];
    if (previewScope.type === 'section' && previewScope.sectionId) {
      return workspace.models.filter((m) => m.sectionId === previewScope.sectionId);
    }
    const disabledSecIds = new Set(
      workspace.sections.filter((s) => !s.enabled).map((s) => s.id)
    );
    return workspace.models.filter(
      (m) => m.enabled !== false && (!m.sectionId || !disabledSecIds.has(m.sectionId))
    );
  }, [previewScope, workspace.models, workspace.sections]);

  // ========================== VIEW 1: RUNWAY LIST ==========================
  if (view === 'list') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] px-4 py-3.5">
          <div className="min-w-0">
            <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]">
              Active Storefront Runway
            </p>
            <p className="m-0 mt-0.5 text-[13px] text-[#f3ede2]">
              {settings.runwayEnabled === false ? (
                <span className="text-amber-200">
                  Runway section is currently HIDDEN on the storefront (enable in Settings).
                </span>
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
          <div className="flex flex-wrap items-center gap-2">
            {activeMode === 'custom' && (
              <button
                type="button"
                disabled={activatingId === 'default'}
                onClick={handleSwitchToDefault}
                className="btn-outline-luxury inline-flex h-9 cursor-pointer items-center gap-1.5 px-3.5 text-[10.5px] font-semibold uppercase tracking-[0.12em]"
              >
                {activatingId === 'default' && <Loader2 size={12} className="animate-spin" />}
                Switch to Default
              </button>
            )}
            <button
              type="button"
              onClick={openNewRunway}
              className="btn-champagne inline-flex h-9 cursor-pointer items-center gap-1.5 px-4 text-[10.5px] font-semibold uppercase tracking-[0.12em]"
            >
              <Plus size={13} /> New Runway
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
            {error}
            {!user?.emailVerified && (
              <p className="m-0 mt-1 text-[12px] text-amber-200">
                Note: Your signed-in email is not marked verified yet. Sign in with verified Google Auth.
              </p>
            )}
          </div>
        )}
        {notice && (
          <div role="status" className="border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-[13px] text-emerald-200">
            {notice}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 font-display text-[22px] font-normal text-[#f3ede2]">
            Own Runways ({runways.length})
          </h2>
          {runways.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7f786b]" />
              <input
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Search runways..."
                aria-label="Search custom runways"
                className="h-9 w-full border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] pl-8 pr-3 text-[12.5px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
              />
            </div>
          )}
        </div>

        {loading ? (
          <div className="flex items-center gap-2 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 text-[13px] text-[#a69e90]">
            <Loader2 size={14} className="animate-spin" /> Loading custom runways...
          </div>
        ) : filteredRunways.length === 0 ? (
          <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-8 text-center">
            <Sparkles size={18} className="mx-auto mb-2 text-[#d8c39a]" />
            <p className="m-0 text-[13.5px] text-[#c7c0b3]">
              {runways.length === 0
                ? 'No custom runways created yet. Start a draft — your Default 6-model Runway stays safe and live.'
                : 'No runways match your search.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredRunways.map((rwy) => {
              const isLive = activeMode === 'custom' && activeRunwayId === rwy.id;
              const secCount = Array.isArray(rwy.sections) && rwy.sections.length > 0 ? rwy.sections.length : 1;
              return (
                <div
                  key={rwy.id}
                  className={`space-y-3 border bg-[#0f0f11] p-4 transition-colors ${
                    isLive ? 'border-[#d8c39a]/70' : 'border-[rgba(243,237,226,0.12)] hover:border-[rgba(216,195,154,0.35)]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="m-0 truncate font-medium text-[#f3ede2]">{rwy.name}</p>
                      <p className="m-0 mt-0.5 text-[11.5px] text-[#a69e90]">
                        {secCount} section{secCount === 1 ? '' : 's'} · {(rwy.models || []).length} look
                        {(rwy.models || []).length === 1 ? '' : 's'}
                        {rwy.publishedFromId ? ' · Draft update' : ''}
                      </p>
                      {rwy.updatedAt != null && (
                        <p className="m-0 mt-0.5 text-[10.5px] text-[#7f786b]">
                          Saved {formatDateTime(rwy.updatedAt)}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isLive && (
                        <span className="inline-flex items-center gap-1 border border-[#d8c39a]/50 bg-[#d8c39a]/15 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#d8c39a]">
                          <CheckCircle2 size={10} /> Live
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
                      onClick={() => openEditRunway(rwy)}
                      className="btn-champagne inline-flex h-8 cursor-pointer items-center gap-1 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em]"
                    >
                      <FolderOpen size={12} /> Open Builder
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateRunway(rwy)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 border border-[rgba(243,237,226,0.2)] bg-transparent px-2.5 text-[10.5px] uppercase tracking-[0.1em] text-[#d4cec3] hover:border-[#d8c39a]"
                    >
                      <Copy size={11} /> Duplicate
                    </button>
                    {!isLive && rwy.status === 'published' && (rwy.models || []).length > 0 && (
                      <button
                        type="button"
                        disabled={activatingId === rwy.id}
                        onClick={() => handleActivateCustom(rwy.id, rwy.name)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 border border-emerald-500/45 bg-emerald-500/15 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-emerald-200"
                      >
                        {activatingId === rwy.id && <Loader2 size={11} className="animate-spin" />}
                        Activate
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteRunway(rwy)}
                      aria-label={`Delete ${rwy.name}`}
                      className="ml-auto inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-rose-500/35 bg-transparent text-rose-300 hover:bg-rose-500/10"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {confirmDeleteRunway && (
          <ConfirmModal
            title={`Delete "${confirmDeleteRunway.name}"?`}
            message="This permanently removes this custom runway configuration. If it is currently active live, the storefront will automatically fall back to the Default Runway."
            confirmLabel="Delete Runway"
            danger
            onCancel={() => setConfirmDeleteRunway(null)}
            onConfirm={() => handleDeleteRunwayConfirmed(confirmDeleteRunway)}
          />
        )}
      </div>
    );
  }

  // ==================== VIEW 2 & 3: COMPACT TOP-LEFT TOOLBAR WORKSPACE ====================
  return (
    <div className="space-y-4">
      {/* Compact Top-Left Toolbar (NO oversized floating popups or bottom bar!) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={requestBackToList}
            title="Back to Runway list"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 border border-[rgba(243,237,226,0.2)] bg-[#141418] px-2.5 text-[11px] font-medium text-[#f3ede2] hover:border-[#d8c39a]"
          >
            <ArrowLeft size={13} />
            <span>Back</span>
          </button>

          <button
            type="button"
            disabled={saving || uploadingKey !== null}
            onClick={handleSaveDraft}
            title="Save changes as a safe draft without overwriting the live published version"
            className="btn-outline-luxury inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.1em] disabled:opacity-45"
          >
            {saving && savePhase === 'saving' ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <Save size={12} />
            )}
            <span>Save Draft</span>
          </button>

          <button
            type="button"
            disabled={saving || uploadingKey !== null}
            onClick={openPublishDialog}
            title="Validate, preview, and publish this runway"
            className="btn-champagne inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.1em] disabled:opacity-45"
          >
            <Rocket size={12} />
            <span>Publish</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setPreviewScope(
                view === 'section' && activeSectionId
                  ? { type: 'section', sectionId: activeSectionId }
                  : { type: 'runway' }
              )
            }
            title="Preview before publishing"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 border border-[rgba(243,237,226,0.2)] bg-transparent px-2.5 text-[11px] text-[#e6dfd3] hover:border-[#d8c39a] hover:text-[#d8c39a]"
          >
            <Eye size={13} />
            <span>Preview</span>
          </button>

          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              aria-label="More options"
              title="More options"
              className="inline-flex h-8 cursor-pointer items-center gap-1 border border-[rgba(243,237,226,0.2)] bg-transparent px-2.5 text-[11px] text-[#e6dfd3] hover:border-[#d8c39a]"
            >
              <MoreHorizontal size={14} />
              <span className="hidden sm:inline">More</span>
            </button>

            {moreOpen && (
              <div className="ff-panel-in absolute left-0 top-9 z-40 w-52 border border-[rgba(216,195,154,0.35)] bg-[#141418] py-1 shadow-[0_14px_38px_rgba(0,0,0,0.75)]">
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen((v) => !v);
                    setMoreOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-3.5 py-2 text-left text-[12px] text-[#f3ede2] hover:bg-[#1e1e26]"
                >
                  <Layers size={13} className="text-[#d8c39a]" />
                  <span>{settingsOpen ? 'Hide Settings' : 'Runway Settings'}</span>
                </button>
                <button
                  type="button"
                  disabled={undoStack.length === 0}
                  onClick={handleUndo}
                  className="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-3.5 py-2 text-left text-[12px] text-[#f3ede2] hover:bg-[#1e1e26] disabled:opacity-40"
                >
                  <Undo2 size={13} className="text-[#d8c39a]" />
                  <span>Undo ({undoStack.length})</span>
                </button>
                {editingId && (
                  <button
                    type="button"
                    onClick={() => {
                      const existing = runways.find((r) => r.id === editingId);
                      if (existing) void handleDuplicateRunway(existing);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-3.5 py-2 text-left text-[12px] text-[#f3ede2] hover:bg-[#1e1e26]"
                  >
                    <Copy size={13} className="text-[#d8c39a]" />
                    <span>Duplicate Runway</span>
                  </button>
                )}
                {editingId && editingStatus === 'published' && activeRunwayId !== editingId && (
                  <button
                    type="button"
                    onClick={() => handleActivateCustom(editingId, workspace.name)}
                    className="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-3.5 py-2 text-left text-[12px] text-emerald-300 hover:bg-[#1e1e26]"
                  >
                    <CheckCircle2 size={13} />
                    <span>Activate Live</span>
                  </button>
                )}
                {activeMode === 'custom' && (
                  <button
                    type="button"
                    onClick={handleSwitchToDefault}
                    className="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-3.5 py-2 text-left text-[12px] text-[#c7c0b3] hover:bg-[#1e1e26]"
                  >
                    <Sparkles size={13} />
                    <span>Switch to Default</span>
                  </button>
                )}
                {editingId && (
                  <button
                    type="button"
                    onClick={() => {
                      const existing = runways.find((r) => r.id === editingId);
                      if (existing) setConfirmDeleteRunway(existing);
                      setMoreOpen(false);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 border-t border-[rgba(243,237,226,0.08)] bg-transparent px-3.5 py-2 text-left text-[12px] text-rose-300 hover:bg-rose-500/10"
                  >
                    <Trash2 size={13} />
                    <span>Delete Runway</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Save Status + Runway Status Pill */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span
            className={`border px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] ${
              editingStatus === 'published'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-400/35 bg-amber-500/10 text-amber-200'
            }`}
          >
            {editingStatus}
          </span>
          <span
            className={`font-medium ${
              savePhase === 'saving'
                ? 'text-[#d8c39a]'
                : isDirty
                ? 'text-amber-300'
                : savePhase === 'error'
                ? 'text-rose-300'
                : 'text-emerald-300'
            }`}
          >
            {savePhase === 'saving'
              ? 'Saving...'
              : isDirty
              ? 'Unsaved changes'
              : savePhase === 'error'
              ? 'Save failed'
              : lastSavedAt
              ? `Saved · ${lastSavedAt}`
              : 'Draft ready'}
          </span>
        </div>
      </div>

      {/* Collapsible Runway Settings Panel */}
      {settingsOpen && (
        <div className="ff-panel-in border border-[rgba(243,237,226,0.14)] bg-[#0f0f11] p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
              Runway Settings
            </p>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="cursor-pointer border-0 bg-transparent p-1 text-[#a69e90] hover:text-[#f3ede2]"
              aria-label="Close runway settings"
            >
              <X size={14} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#a69e90] sm:col-span-2">
              Runway Name *
              <input
                maxLength={120}
                value={workspace.name}
                onChange={(e) => mutateWorkspace((p) => ({ ...p, name: e.target.value }))}
                placeholder="Festive Edit 2026"
                className="mt-1 h-9 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#a69e90]">
              Spacing (120–900px)
              <input
                type="number"
                min={120}
                max={900}
                value={workspace.spacing}
                onChange={(e) =>
                  mutateWorkspace((p) => ({ ...p, spacing: Number(e.target.value) || 340 }))
                }
                className="mt-1 h-9 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#a69e90]">
              Depth (0–600px)
              <input
                type="number"
                min={0}
                max={600}
                value={workspace.depth}
                onChange={(e) =>
                  mutateWorkspace((p) => ({ ...p, depth: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="mt-1 h-9 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#a69e90] sm:col-span-2 lg:col-span-3">
              Description
              <input
                maxLength={600}
                value={workspace.description}
                onChange={(e) => mutateWorkspace((p) => ({ ...p, description: e.target.value }))}
                placeholder="Seasonal capsule curation shown inside the Runway section."
                className="mt-1 h-9 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
              />
            </label>
            <label className="flex h-9 cursor-pointer items-center gap-2 self-end text-[12.5px] text-[#f3ede2]">
              <input
                type="checkbox"
                checked={workspace.autoplay}
                onChange={(e) => mutateWorkspace((p) => ({ ...p, autoplay: e.target.checked }))}
                className="accent-[#d8c39a]"
              />
              <span>Autoplay Enabled</span>
            </label>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[12.5px] text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[12.5px] text-emerald-200">
          {notice}
        </div>
      )}

      {/* ==================== VIEW 2: SECTIONS OVERVIEW ==================== */}
      {view === 'sections' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]">
                Section-Based Workspace · {workspace.models.length}/{MAX_MODELS} total looks
              </p>
              <h2 className="m-0 mt-0.5 font-display text-[26px] font-normal text-[#f3ede2]">
                {workspace.name || 'Untitled Runway'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {workspace.sections.length > 2 && (
                <div className="relative">
                  <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7f786b]" />
                  <input
                    value={sectionSearch}
                    onChange={(e) => setSectionSearch(e.target.value)}
                    placeholder="Filter sections..."
                    aria-label="Filter runway sections"
                    className="h-9 w-44 border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] pl-8 pr-2.5 text-[12px] text-[#f3ede2]"
                  />
                </div>
              )}
              <button
                type="button"
                onClick={addSection}
                className="btn-champagne inline-flex h-9 cursor-pointer items-center gap-1.5 px-3.5 text-[10.5px] font-semibold uppercase tracking-[0.12em]"
              >
                <Plus size={13} /> Add Section
              </button>
            </div>
          </div>

          {filteredSections.length === 0 ? (
            <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-8 text-center">
              <Layers size={20} className="mx-auto mb-2 text-[#d8c39a]" />
              <p className="m-0 text-[13.5px] text-[#c7c0b3]">
                {workspace.sections.length === 0
                  ? 'No sections yet. Click "Add Section" to organize looks cleanly.'
                  : 'No sections match your filter.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredSections.map((sec, idx) => {
                const count = workspace.models.filter((m) => m.sectionId === sec.id).length;
                return (
                  <div
                    key={sec.id}
                    className={`flex flex-wrap items-center justify-between gap-3 border bg-[#0f0f11] p-4 transition-colors ${
                      sec.enabled
                        ? 'border-[rgba(243,237,226,0.12)] hover:border-[rgba(216,195,154,0.4)]'
                        : 'border-[rgba(243,237,226,0.06)] opacity-65'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSectionId(sec.id);
                        setSelectedModelId(null);
                        setActivePinPlacementIdx(null);
                        setView('section');
                      }}
                      className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-[20px] text-[#f3ede2] hover:text-[#d8c39a]">
                          {sec.title}
                        </span>
                        <span
                          className={`border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] ${
                            sec.enabled
                              ? 'border-emerald-500/35 text-emerald-300'
                              : 'border-[rgba(243,237,226,0.18)] text-[#8f887b]'
                          }`}
                        >
                          {sec.enabled ? 'Enabled' : 'Disabled'}
                        </span>
                        <span className="text-[11px] text-[#8f887b] tabular-nums">
                          {count} look{count === 1 ? '' : 's'}
                        </span>
                      </div>
                      {sec.description && (
                        <p className="m-0 mt-0.5 truncate text-[12px] text-[#a69e90]">
                          {sec.description}
                        </p>
                      )}
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSectionId(sec.id);
                          setSelectedModelId(null);
                          setActivePinPlacementIdx(null);
                          setView('section');
                        }}
                        className="btn-outline-luxury inline-flex h-8 cursor-pointer items-center gap-1 px-2.5 text-[10.5px] uppercase tracking-[0.1em]"
                      >
                        <FolderOpen size={12} /> Open
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSection(sec.id, -1)}
                        aria-label={`Move ${sec.title} up`}
                        title="Move up"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] disabled:opacity-30"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === workspace.sections.length - 1}
                        onClick={() => moveSection(sec.id, 1)}
                        aria-label={`Move ${sec.title} down`}
                        title="Move down"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] disabled:opacity-30"
                      >
                        <ArrowDown size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSection(sec.id, { enabled: !sec.enabled })}
                        title={sec.enabled ? 'Disable section' : 'Enable section'}
                        aria-label={sec.enabled ? 'Disable section' : 'Enable section'}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d8c39a]"
                      >
                        {sec.enabled ? <Eye size={13} /> : <EyeOff size={13} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewScope({ type: 'section', sectionId: sec.id })}
                        title="Preview section"
                        className="inline-flex h-8 cursor-pointer items-center gap-1 border border-[rgba(243,237,226,0.18)] bg-transparent px-2 text-[10px] uppercase text-[#c7c0b3] hover:border-[#d8c39a]"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateSection(sec.id)}
                        title="Duplicate section with content"
                        aria-label={`Duplicate ${sec.title}`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#c7c0b3] hover:border-[#d8c39a]"
                      >
                        <Copy size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSectionId(sec.id)}
                        title="Delete section"
                        aria-label={`Delete ${sec.title}`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-rose-500/35 bg-transparent text-rose-300 hover:bg-rose-500/10"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== VIEW 3: ISOLATED SECTION EDITOR ==================== */}
      {view === 'section' && activeSection && (
        <div className="space-y-4">
          {/* Section Header (shows ONLY this section's content!) */}
          <div className="space-y-3 border border-[rgba(243,237,226,0.14)] bg-[#0f0f11] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setView('sections');
                  setActiveSectionId(null);
                  setSelectedModelId(null);
                  setActivePinPlacementIdx(null);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a] hover:underline"
              >
                <ArrowLeft size={13} /> All Sections
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateSection(activeSection.id, { enabled: !activeSection.enabled })}
                  className={`inline-flex h-8 cursor-pointer items-center gap-1.5 border px-2.5 text-[10.5px] uppercase tracking-[0.1em] ${
                    activeSection.enabled
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-[rgba(243,237,226,0.2)] text-[#8f887b]'
                  }`}
                >
                  {activeSection.enabled ? <Eye size={12} /> : <EyeOff size={12} />}
                  {activeSection.enabled ? 'Enabled' : 'Disabled'}
                </button>
                <button
                  type="button"
                  disabled={workspace.models.length >= MAX_MODELS}
                  onClick={() => addModelToSection(activeSection.id)}
                  className="btn-champagne inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] disabled:opacity-40"
                >
                  <Plus size={12} /> Add Look
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-[10px] uppercase tracking-[0.12em] text-[#a69e90]">
                Section Name
                <input
                  maxLength={120}
                  value={activeSection.title}
                  onChange={(e) => updateSection(activeSection.id, { title: e.target.value })}
                  className="mt-1 h-9 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
                />
              </label>
              <label className="block text-[10px] uppercase tracking-[0.12em] text-[#a69e90]">
                Section Description
                <input
                  maxLength={400}
                  value={activeSection.description || ''}
                  onChange={(e) => updateSection(activeSection.id, { description: e.target.value })}
                  placeholder="Optional editorial note for this section"
                  className="mt-1 h-9 w-full border border-[rgba(243,237,226,0.18)] bg-[#0b0b0d] px-3 text-[13px] text-[#f3ede2]"
                />
              </label>
            </div>
          </div>

          {sectionModels.length === 0 ? (
            <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-10 text-center">
              <Sparkles size={18} className="mx-auto mb-2 text-[#d8c39a]" />
              <p className="m-0 text-[13.5px] text-[#c7c0b3]">
                This section has no looks yet. Click &ldquo;Add Look&rdquo; to upload your first model.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.25fr_0.75fr]">
              {/* Looks selector + Editor */}
              <div className="space-y-4 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-4 sm:p-5">
                <div className="flex flex-wrap gap-2">
                  {sectionModels.map((m, idx) => {
                    const isSelected = activeModel?.id === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setSelectedModelId(m.id);
                          setActivePinPlacementIdx(null);
                        }}
                        className={`cursor-pointer border px-3 py-1.5 text-[11px] transition-colors ${
                          isSelected
                            ? 'border-[#d8c39a] bg-[#d8c39a]/15 text-[#d8c39a]'
                            : 'border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] text-[#c7c0b3] hover:border-[#d8c39a]/60'
                        }`}
                      >
                        {m.number || String(idx + 1).padStart(2, '0')} · {m.name || 'Untitled'}
                        {m.enabled === false ? ' (Off)' : ''}
                      </button>
                    );
                  })}
                </div>

                {activeModel && (
                  <div className="space-y-4 border-t border-[rgba(243,237,226,0.1)] pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#f3ede2]">
                        Editing: {activeModel.name || 'Untitled Look'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={sectionModels.findIndex((x) => x.id === activeModel.id) === 0}
                          onClick={() => moveModelWithinSection(activeSection.id, activeModel.id, -1)}
                          aria-label="Move look up"
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] disabled:opacity-30"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={
                            sectionModels.findIndex((x) => x.id === activeModel.id) ===
                            sectionModels.length - 1
                          }
                          onClick={() => moveModelWithinSection(activeSection.id, activeModel.id, 1)}
                          aria-label="Move look down"
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[rgba(243,237,226,0.18)] bg-transparent text-[#d4cec3] disabled:opacity-30"
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateModelById(activeModel.id, {
                              showDetails: activeModel.showDetails === false,
                            })
                          }
                          className="inline-flex h-7 cursor-pointer items-center gap-1 border border-[rgba(243,237,226,0.2)] bg-transparent px-2 text-[10px] uppercase text-[#d8c39a]"
                        >
                          {activeModel.showDetails === false ? <EyeOff size={11} /> : <Eye size={11} />}
                          Details {activeModel.showDetails === false ? 'Off' : 'On'}
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateModel(activeModel.id)}
                          title="Duplicate look"
                          className="inline-flex h-7 cursor-pointer items-center gap-1 border border-[rgba(243,237,226,0.2)] bg-transparent px-2 text-[10px] uppercase text-[#c7c0b3]"
                        >
                          <Copy size={11} /> Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteModelId(activeModel.id)}
                          className="inline-flex h-7 cursor-pointer items-center gap-1 border border-rose-500/40 bg-transparent px-2 text-[10px] uppercase text-rose-300"
                        >
                          <Trash2 size={11} /> Delete
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[80px_1fr]">
                      <input
                        value={activeModel.number}
                        onChange={(e) => updateModelById(activeModel.id, { number: e.target.value })}
                        placeholder="01"
                        maxLength={12}
                        aria-label="Look number"
                        className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-2.5 text-[12.5px] text-[#f3ede2]"
                      />
                      <input
                        value={activeModel.name}
                        onChange={(e) => updateModelById(activeModel.id, { name: e.target.value })}
                        placeholder="Look title"
                        maxLength={120}
                        aria-label="Look title"
                        className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-2.5 text-[12.5px] text-[#f3ede2]"
                      />
                    </div>

                    <input
                      value={activeModel.modelImageUrl}
                      onChange={(e) =>
                        updateModelById(activeModel.id, {
                          modelImageUrl: e.target.value,
                          modelImageStoragePath: undefined,
                          modelImageBucket: undefined,
                          modelImageIsPrivateDraft: false,
                        })
                      }
                      placeholder="Model image HTTPS URL or drag & drop below"
                      className="h-9 w-full border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-2.5 text-[12px] text-[#f3ede2]"
                    />

                    <MediaDropzone
                      compact
                      disabled={uploadingKey === `model-${activeModel.id}`}
                      label="Drag & drop look image here, or browse"
                      hint="Target: form-fit-private-drafts (promoted on Publish) · Max 10 MB"
                      confirmLabel="Confirm & Upload"
                      onUploadFile={async (file, onProgress) => {
                        const key = `model-${activeModel.id}`;
                        setUploadingKey(key);
                        setError(null);
                        try {
                          const res = await uploadPublicImage({
                            file,
                            folder: 'other',
                            ownerId: `custom-rwy-${editingId || 'new'}-${activeModel.id}`,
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
                          updateModelById(activeModel.id, {
                            modelImageUrl: res.url,
                            modelImageStoragePath: res.storagePath,
                            modelImageBucket: res.bucket,
                            modelImageIsPrivateDraft: res.isPrivateDraft,
                          });
                          setNotice('Look image uploaded privately to draft storage.');
                        } catch (err) {
                          const msg = err instanceof Error ? err.message : 'Look image upload failed.';
                          setError(msg);
                          throw new Error(msg);
                        } finally {
                          setUploadingKey(null);
                        }
                      }}
                    />

                    {activeModel.modelImageIsPrivateDraft && (
                      <p className="m-0 flex items-center gap-1.5 text-[11px] text-amber-200">
                        <Lock size={11} /> Stored privately until you Publish this runway.
                      </p>
                    )}

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input
                        value={activeModel.alt}
                        onChange={(e) => updateModelById(activeModel.id, { alt: e.target.value })}
                        placeholder="Image alt text"
                        maxLength={240}
                        className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-2.5 text-[12px] text-[#f3ede2]"
                      />
                      <input
                        value={activeModel.description || ''}
                        onChange={(e) =>
                          updateModelById(activeModel.id, { description: e.target.value })
                        }
                        placeholder="Editorial styling note"
                        maxLength={500}
                        className="h-9 border border-[rgba(243,237,226,0.16)] bg-[#0b0b0d] px-2.5 text-[12px] text-[#f3ede2]"
                      />
                    </div>

                    {/* Product Pins */}
                    <div className="space-y-2.5 border-t border-[rgba(243,237,226,0.1)] pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                          Product Pins ({activeModel.pins.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => addPin(activeModel.id)}
                          className="btn-outline-luxury inline-flex h-7 cursor-pointer items-center gap-1 px-2.5 text-[10px] uppercase tracking-[0.12em]"
                        >
                          <Plus size={11} /> Add Pin
                        </button>
                      </div>

                      {activeModel.pins.map((pin, pIdx) => (
                        <div
                          key={`pin-${activeModel.id}-${pIdx}`}
                          className="space-y-2 border border-[rgba(243,237,226,0.1)] bg-[#0b0b0d] p-3"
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
                                {activePinPlacementIdx === pIdx ? 'Click Preview…' : 'Place Pin'}
                              </button>
                              <button
                                type="button"
                                onClick={() => removePin(activeModel.id, pIdx)}
                                aria-label={`Remove pin ${pIdx + 1}`}
                                className="inline-flex cursor-pointer items-center border-0 bg-transparent text-rose-300"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </div>

                          <select
                            value={pin.productId || ''}
                            onChange={(e) => linkProductToPin(activeModel.id, pIdx, e.target.value)}
                            className="h-8 w-full border border-[rgba(243,237,226,0.14)] bg-[#0f0f11] px-2 text-[12px] text-[#f3ede2]"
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
                              onChange={(e) => updatePin(activeModel.id, pIdx, { name: e.target.value })}
                              placeholder="Piece name"
                              className="h-8 border border-[rgba(243,237,226,0.14)] bg-[#0f0f11] px-2 text-[12px] text-[#f3ede2]"
                            />
                            <input
                              value={pin.category}
                              onChange={(e) =>
                                updatePin(activeModel.id, pIdx, { category: e.target.value })
                              }
                              placeholder="Category"
                              className="h-8 border border-[rgba(243,237,226,0.14)] bg-[#0f0f11] px-2 text-[12px] text-[#f3ede2]"
                            />
                          </div>

                          <input
                            value={pin.image}
                            onChange={(e) =>
                              updatePin(activeModel.id, pIdx, {
                                image: e.target.value,
                                imageStoragePath: undefined,
                                imageBucket: undefined,
                                imageIsPrivateDraft: false,
                              })
                            }
                            placeholder="Pin thumbnail HTTPS URL or upload below"
                            className="h-8 w-full border border-[rgba(243,237,226,0.14)] bg-[#0f0f11] px-2 text-[11.5px] text-[#f3ede2]"
                          />

                          <MediaDropzone
                            compact
                            disabled={uploadingKey === `pin-${activeModel.id}-${pIdx}`}
                            label="Drop pin thumbnail, or browse"
                            hint="Max 10 MB · Uploaded privately until published"
                            confirmLabel="Upload Thumbnail"
                            onUploadFile={async (file, onProgress) => {
                              const key = `pin-${activeModel.id}-${pIdx}`;
                              setUploadingKey(key);
                              setError(null);
                              try {
                                const res = await uploadPublicImage({
                                  file,
                                  folder: 'other',
                                  ownerId: `custom-rwy-${editingId || 'new'}-${activeModel.id}-p${pIdx + 1}`,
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
                                updatePin(activeModel.id, pIdx, {
                                  image: res.url,
                                  imageStoragePath: res.storagePath,
                                  imageBucket: res.bucket,
                                  imageIsPrivateDraft: res.isPrivateDraft,
                                });
                              } catch (err) {
                                const msg = err instanceof Error ? err.message : 'Pin upload failed.';
                                setError(msg);
                                throw new Error(msg);
                              } finally {
                                setUploadingKey(null);
                              }
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Compact Side Preview */}
              <div className="space-y-3 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="m-0 font-display text-[20px] font-normal text-[#f3ede2]">
                    Pin Preview
                  </h3>
                  {activePinPlacementIdx !== null && (
                    <span className="border border-[#d8c39a]/50 bg-[#d8c39a]/15 px-2 py-0.5 text-[9.5px] uppercase tracking-[0.1em] text-[#d8c39a]">
                      Click image
                    </span>
                  )}
                </div>

                {activeModel && activeModelPreviewSrc ? (
                  <div className="space-y-2.5">
                    <div
                      onClick={handlePreviewClick}
                      className={`relative mx-auto aspect-[9/16] max-w-[270px] overflow-hidden border border-[rgba(243,237,226,0.16)] bg-[#0b0b0c] ${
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
                            className="pointer-events-none absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#d8c39a] bg-[#0b0b0c]/85 text-[10px] font-semibold text-[#d8c39a]"
                          >
                            {pIdx + 1}
                          </span>
                        ))}
                    </div>
                    <p className="m-0 text-center text-[11.5px] text-[#a69e90]">
                      {activeModel.number} · {activeModel.name} · {activeModel.pins.length} pin
                      {activeModel.pins.length === 1 ? '' : 's'}
                    </p>
                  </div>
                ) : (
                  <div className="flex aspect-[9/16] max-h-[340px] items-center justify-center border border-dashed border-[rgba(243,237,226,0.18)] bg-[#0b0b0c] px-5 text-center text-[12px] text-[#7f786b]">
                    Upload or paste a look image to preview pin positions.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modals */}
      {confirmDeleteSectionId && (
        <ConfirmModal
          title="Delete this section?"
          message="All looks inside this section will be removed from the draft workspace. Your live published runway stays unchanged until you Publish."
          confirmLabel="Delete Section"
          danger
          onCancel={() => setConfirmDeleteSectionId(null)}
          onConfirm={() => deleteSectionConfirmed(confirmDeleteSectionId)}
        />
      )}

      {confirmDeleteModelId && (
        <ConfirmModal
          title="Delete this look?"
          message="This removes the look and its product pins from this section."
          confirmLabel="Delete Look"
          danger
          onCancel={() => setConfirmDeleteModelId(null)}
          onConfirm={() => deleteModelConfirmed(confirmDeleteModelId)}
        />
      )}

      {confirmDeleteRunway && (
        <ConfirmModal
          title={`Delete "${confirmDeleteRunway.name}"?`}
          message="This permanently removes this custom runway. If it is active live, the storefront will automatically fall back to the Default Runway."
          confirmLabel="Delete Runway"
          danger
          onCancel={() => setConfirmDeleteRunway(null)}
          onConfirm={() => handleDeleteRunwayConfirmed(confirmDeleteRunway)}
        />
      )}

      {confirmLeaveOpen && (
        <ConfirmModal
          title="Unsaved changes"
          message="You have unsaved changes in this runway workspace. Save Draft first, or discard and return to the runway list?"
          confirmLabel="Discard Changes"
          danger
          onCancel={() => setConfirmLeaveOpen(false)}
          onConfirm={() => {
            setConfirmLeaveOpen(false);
            setView('list');
            setActiveSectionId(null);
            setSelectedModelId(null);
          }}
        />
      )}

      {confirmPublishOpen && (
        <ConfirmModal
          title={`Publish "${workspace.name.replace(/\s*\(Draft\)\s*$/i, '')}"?`}
          message={`Ready to publish ${workspace.sections.filter((s) => s.enabled).length} enabled section(s) and promote draft images to public storage. ${
            publishedFromId
              ? 'This will replace the published version you branched from.'
              : 'It will be ready to activate on the storefront.'
          }`}
          confirmLabel="Confirm Publish"
          onCancel={() => setConfirmPublishOpen(false)}
          onConfirm={handleConfirmPublish}
        />
      )}

      {/* Preview Modal */}
      {previewScope && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Runway Preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewScope(null);
          }}
          className="ff-modal-backdrop fixed inset-0 z-[160] flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
        >
          <div className="ff-modal-panel flex max-h-[88vh] w-full max-w-[920px] flex-col border border-[rgba(216,195,154,0.35)] bg-[#0b0b0d]">
            <div className="flex items-center justify-between border-b border-[rgba(243,237,226,0.12)] px-5 py-3.5">
              <div>
                <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]">
                  {previewScope.type === 'section' ? 'Section Preview' : 'Runway Preview'}
                </p>
                <h3 className="m-0 font-display text-[22px] text-[#f3ede2]">
                  {previewScope.type === 'section'
                    ? activeSection?.title || 'Section'
                    : workspace.name || 'Untitled Runway'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewScope(null)}
                aria-label="Close preview"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.2)] bg-transparent text-[#f3ede2]"
              >
                <X size={15} />
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              {previewModels.length === 0 ? (
                <p className="py-10 text-center text-[13px] text-[#a69e90]">
                  No enabled looks to preview yet.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {previewModels.map((m) => {
                    const src = resolveModelSrc(m);
                    return (
                      <div key={m.id} className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-2">
                        <div className="relative aspect-[9/16] overflow-hidden bg-[#141418]">
                          {src ? (
                            <img src={src} alt={m.alt || m.name} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full items-center justify-center text-[11px] text-[#7f786b]">
                              No image
                            </div>
                          )}
                          {m.showDetails !== false &&
                            (m.pins || []).map((p, idx) => (
                              <span
                                key={idx}
                                style={{ left: `${p.xPercent}%`, top: `${p.yPercent}%` }}
                                className="absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#d8c39a] bg-black/80 text-[9px] font-semibold text-[#d8c39a]"
                              >
                                {idx + 1}
                              </span>
                            ))}
                        </div>
                        <p className="m-0 mt-2 truncate text-[12px] font-medium text-[#f3ede2]">
                          {m.number} · {m.name}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ConfirmModal({
  title,
  message,
  confirmLabel,
  danger = false,
  onCancel,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="ff-modal-backdrop fixed inset-0 z-[170] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
    >
      <div className="ff-modal-panel w-full max-w-[420px] border border-[rgba(216,195,154,0.32)] bg-[#0f0f11] p-5 text-[#f3ede2]">
        <h3 className="m-0 font-display text-[22px] font-normal text-[#f3ede2]">{title}</h3>
        <p className="m-0 mt-2 text-[13px] leading-relaxed text-[#b9b2a4]">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent px-4 text-[11px] uppercase tracking-[0.1em] text-[#c7c0b3]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`h-9 cursor-pointer border px-4 text-[11px] font-semibold uppercase tracking-[0.12em] ${
              danger
                ? 'border-rose-400 bg-rose-600/85 text-white'
                : 'btn-champagne border-[#d8c39a]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
