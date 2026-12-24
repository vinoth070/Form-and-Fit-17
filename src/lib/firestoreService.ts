import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  deleteObject,
  ref,
} from 'firebase/storage';
import {
  auth,
  db,
  FIREBASE_STORAGE_BUCKET,
  handleFirestoreError,
  OperationType,
  storage,
} from './firebase';
import {
  compressImageFile,
  computeStockStatus,
  generateId,
  generateOrderNumber,
  slugify,
} from './format';
import {
  buildDraftProductSeeds,
  DEFAULT_STORE_SETTINGS,
  INITIAL_CATEGORY_SEEDS,
  INITIAL_SIZE_GUIDES,
} from './seedData';
import {
  getPublicProductImageUrl,
  getPublicSupabaseClient,
} from './supabasePublic';
import type {
  AdminInvitationRecord,
  AnnouncementRecord,
  AuditLogRecord,
  CartItemRecord,
  CategoryRecord,
  CouponRecord,
  CustomRunwayConfig,
  CustomerAddress,
  HomepageCmsItem,
  HomepageDraftRecord,
  HomepagePublishedRecord,
  HomepageSectionContent,
  HomepageSectionKey,
  MediaAssetRecord,
  NavigationItemRecord,
  OrderItemSnapshot,
  OrderRecord,
  OrderStatus,
  OrderTimelineEvent,
  PaymentMethod,
  PaymentStatus,
  PaymentSubmissionRecord,
  ProductRecord,
  ProductReviewRecord,
  RunwayModelItem,
  RunwayModelRecord,
  ShippingAddressSnapshot,
  SizeGuideRecord,
  StaffRoleRecord,
  StaffRoleType,
  StorageFolder,
  StoreSettings,
  SupportTicketCategory,
  SupportTicketRecord,
  SupportTicketStatus,
  UserProfile,
} from '../types/commerce';

// ---------------------------------------------------------------------------
// Audit Logging Helper (Non-blocking on error only if permissions denied)
// ---------------------------------------------------------------------------
export async function recordAuditLog(params: {
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const id = generateId('audit');
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      actorUid: user.uid,
      actorEmail: user.email || 'unknown',
      action: params.action.slice(0, 80),
      entityType: params.entityType.slice(0, 60),
      entityId: params.entityId.slice(0, 128),
      summary: params.summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err, path);
  }
}

// ---------------------------------------------------------------------------
// Store Settings
// ---------------------------------------------------------------------------
export async function fetchStoreSettings(): Promise<StoreSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (!snap.exists()) return DEFAULT_STORE_SETTINGS;
    return { ...DEFAULT_STORE_SETTINGS, ...(snap.data() as Partial<StoreSettings>) };
  } catch (err) {
    console.warn('Falling back to default store settings:', err);
    return DEFAULT_STORE_SETTINGS;
  }
}

export function subscribeStoreSettings(
  onUpdate: (settings: StoreSettings) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    doc(db, 'settings', 'store'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_STORE_SETTINGS);
        return;
      }
      onUpdate({ ...DEFAULT_STORE_SETTINGS, ...(snap.data() as Partial<StoreSettings>) });
    },
    (err) => {
      console.warn('Live store settings listener failed:', err);
      onError?.(err);
    }
  );
}

export async function saveStoreSettings(settings: Partial<StoreSettings>): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to update store settings.');
  const rawQrUrl = (settings.qrImageUrl ?? '').trim();
  if (rawQrUrl && !/^https:\/\//i.test(rawQrUrl)) {
    throw new Error('Payment QR image URL must start with https:// (or upload a QR image directly).');
  }
  try {
    const current = await fetchStoreSettings();
    const merged: Record<string, unknown> = {
      whatsappNumber: (settings.whatsappNumber ?? current.whatsappNumber).replace(/\D/g, '').slice(0, 20) || '917358802188',
      phoneDisplay: (settings.phoneDisplay ?? current.phoneDisplay ?? '').slice(0, 30),
      upiId: (settings.upiId ?? current.upiId ?? '').slice(0, 120),
      payeeName: (settings.payeeName ?? current.payeeName ?? 'FORM & FIT').slice(0, 120),
      qrImageUrl: (settings.qrImageUrl ?? current.qrImageUrl ?? '').trim().slice(0, 1000),
      qrStoragePath: (settings.qrStoragePath ?? current.qrStoragePath ?? '').slice(0, 400),
      upiInstructions: (settings.upiInstructions ?? current.upiInstructions ?? '').slice(0, 1000),
      shippingFeeInr: Math.max(0, Number(settings.shippingFeeInr ?? current.shippingFeeInr) || 0),
      freeShippingAboveInr: Math.max(0, Number(settings.freeShippingAboveInr ?? current.freeShippingAboveInr ?? 0) || 0),
      deliveryPolicy: (settings.deliveryPolicy ?? current.deliveryPolicy ?? '').slice(0, 2000),
      returnPolicy: (settings.returnPolicy ?? current.returnPolicy ?? '').slice(0, 2500),
      privacyPolicy: (settings.privacyPolicy ?? current.privacyPolicy ?? '').slice(0, 4000),
      termsPolicy: (settings.termsPolicy ?? current.termsPolicy ?? '').slice(0, 4000),
      announcement: (settings.announcement ?? current.announcement ?? '').slice(0, 300),
      maintenanceMode: Boolean(settings.maintenanceMode ?? current.maintenanceMode),
      hoursLabel: (settings.hoursLabel ?? current.hoursLabel ?? '').slice(0, 120),
      address: (settings.address ?? current.address ?? '').slice(0, 300),
      instagramUrl: (settings.instagramUrl ?? current.instagramUrl ?? '').slice(0, 400),
      whatsappGroupUrl: (settings.whatsappGroupUrl ?? current.whatsappGroupUrl ?? '').slice(0, 400),
      mapsUrl: (settings.mapsUrl ?? current.mapsUrl ?? '').slice(0, 400),
      storageQuotaBytes: (() => {
        const rawQuota = Number(settings.storageQuotaBytes ?? current.storageQuotaBytes ?? 0);
        return Number.isFinite(rawQuota) && rawQuota > 0 ? Math.round(rawQuota) : 0;
      })(),
      runwayEnabled: settings.runwayEnabled ?? current.runwayEnabled ?? true,
      activeRunwayMode: settings.activeRunwayMode ?? current.activeRunwayMode ?? 'default',
      activeRunwayId: (settings.activeRunwayId ?? current.activeRunwayId ?? '').slice(0, 128),
      updatedBy: (user.email || user.uid).slice(0, 160),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'settings', 'store'), merged);
    await recordAuditLog({
      action: 'UPDATE_STORE_SETTINGS',
      entityType: 'settings',
      entityId: 'store',
      summary: 'Updated storefront, payment, or policy settings.',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/store');
  }
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
export async function fetchPublicCategories(): Promise<CategoryRecord[]> {
  try {
    const q = query(collection(db, 'categories'), where('isActive', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryRecord, 'id'>) }))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  } catch (err) {
    console.warn('Public categories load failed:', err);
    return [];
  }
}

export async function fetchAllCategoriesAdmin(): Promise<CategoryRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'categories'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryRecord, 'id'>) }))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'categories');
  }
}

export async function saveCategory(
  input: Omit<CategoryRecord, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || `cat_${slugify(input.slug || input.name).replace(/-/g, '_') || generateId('c')}`;
  const cleanSlug = slugify(input.slug || input.name);
  if (!cleanSlug) throw new Error('Please provide a valid category name or slug.');
  try {
    if (existingId) {
      await updateDoc(doc(db, 'categories', existingId), {
        name: input.name.trim().slice(0, 80),
        slug: cleanSlug.slice(0, 100),
        description: (input.description || '').slice(0, 400),
        imageUrl: (input.imageUrl || '').slice(0, 800),
        sortOrder: Number(input.sortOrder) || 0,
        isActive: Boolean(input.isActive),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'categories', id), {
        name: input.name.trim().slice(0, 80),
        slug: cleanSlug.slice(0, 100),
        description: (input.description || '').slice(0, 400),
        imageUrl: (input.imageUrl || '').slice(0, 800),
        sortOrder: Number(input.sortOrder) || 0,
        isActive: Boolean(input.isActive),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await recordAuditLog({
      action: existingId ? 'UPDATE_CATEGORY' : 'CREATE_CATEGORY',
      entityType: 'category',
      entityId: id,
      summary: `${existingId ? 'Updated' : 'Created'} category "${input.name.trim()}"`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `categories/${id}`);
  }
}

export async function deleteCategory(id: string, name: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', id));
    await recordAuditLog({
      action: 'DELETE_CATEGORY',
      entityType: 'category',
      entityId: id,
      summary: `Deleted category "${name}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${id}`);
  }
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------
export async function fetchPublishedProducts(): Promise<ProductRecord[]> {
  try {
    const q = query(
      collection(db, 'products'),
      where('isPublished', '==', true),
      where('isArchived', '==', false),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ProductRecord, 'id'>) }))
      .filter((p) => p.isPublished === true && p.isArchived === false);
  } catch (err) {
    console.warn('Published products load failed:', err);
    return [];
  }
}

export function subscribePublishedProducts(
  onUpdate: (products: ProductRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'products'),
    where('isPublished', '==', true),
    where('isArchived', '==', false),
    limit(120)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ProductRecord, 'id'>) }))
        .filter((p) => p.isPublished === true && p.isArchived === false);
      onUpdate(list);
    },
    (err) => {
      console.warn('Live published products listener failed:', err);
      onError?.(err);
    }
  );
}

export async function fetchAllProductsAdmin(): Promise<ProductRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'products'), limit(200)));
    return snap.docs.map((d) => {
      const data = d.data() as Omit<ProductRecord, 'id'>;
      return {
        id: d.id,
        ...data,
        // Legacy or unclassified products without explicit booleans safely default to Draft.
        isPublished: data.isPublished === true,
        isArchived: data.isArchived === true,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'products');
  }
}

export async function fetchProductBySlug(slug: string, allowDraft = false): Promise<{
  product: ProductRecord | null;
  redirectedToSlug?: string;
}> {
  const cleanSlug = slugify(slug);
  if (!cleanSlug) return { product: null };

  try {
    const constraints = allowDraft
      ? [where('slug', '==', cleanSlug), limit(1)]
      : [where('slug', '==', cleanSlug), where('isPublished', '==', true), where('isArchived', '==', false), limit(1)];
    const snap = await getDocs(query(collection(db, 'products'), ...constraints));
    if (!snap.empty) {
      const d = snap.docs[0];
      const data = d.data() as Omit<ProductRecord, 'id'>;
      const normalized: ProductRecord = {
        id: d.id,
        ...data,
        isPublished: data.isPublished === true,
        isArchived: data.isArchived === true,
      };
      if (!allowDraft && (!normalized.isPublished || normalized.isArchived)) {
        return { product: null };
      }
      return { product: normalized };
    }

    // Check legacy slug redirects
    const redirectSnap = await getDoc(doc(db, 'slugRedirects', cleanSlug));
    if (redirectSnap.exists()) {
      const data = redirectSnap.data() as { newSlug?: string };
      if (data.newSlug && data.newSlug !== cleanSlug) {
        return { product: null, redirectedToSlug: data.newSlug };
      }
    }
    return { product: null };
  } catch (err) {
    console.warn('Product by slug lookup failed:', err);
    return { product: null };
  }
}

export async function fetchProductById(id: string): Promise<ProductRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'products', id));
    if (!snap.exists()) return null;
    const data = snap.data() as Omit<ProductRecord, 'id'>;
    return {
      id: snap.id,
      ...data,
      isPublished: data.isPublished === true,
      isArchived: data.isArchived === true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `products/${id}`);
  }
}

export async function saveProduct(
  input: Omit<ProductRecord, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'stockStatus'>,
  options?: { existingId?: string; previousSlug?: string }
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const id = options?.existingId || generateId('prod');
  const cleanSlug = slugify(input.slug || input.name);
  if (!cleanSlug) throw new Error('Please enter a valid product slug.');

  const variants = (input.variants || []).slice(0, 24).map((v) => ({
    size: String(v.size).trim().slice(0, 24),
    stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
    available: Boolean(v.available && Math.max(0, Number(v.stock) || 0) > 0),
    sku: (v.sku || '').slice(0, 64),
  }));

  const computedStock = variants.length > 0
    ? variants.reduce((sum, v) => sum + v.stock, 0)
    : Math.max(0, Math.floor(Number(input.stockQuantity) || 0));

  const images = (input.images || []).slice(0, 12).map((img, i) => {
    const isPrivate = Boolean(img.isPrivateDraft || img.bucket === SUPABASE_PRIVATE_DRAFT_BUCKET);
    return {
      url: isPrivate ? '' : (img.url || '').slice(0, 1000),
      storagePath: (img.storagePath || img.url || '').slice(0, 400),
      alt: (img.alt || input.name).slice(0, 200),
      isPrimary: Boolean(img.isPrimary),
      sortOrder: i,
      sizeBytes: Math.max(0, Number(img.sizeBytes) || 0),
      mimeType: (img.mimeType || 'image/jpeg').slice(0, 80),
      ...(img.bucket ? { bucket: img.bucket.slice(0, 80) } : {}),
      ...(isPrivate ? { isPrivateDraft: true } : {}),
    };
  });
  const primaryImg = images.find((i) => i.isPrimary) || images[0];
  const primaryIsPrivate = Boolean(primaryImg?.isPrivateDraft);

  const payload = {
    slug: cleanSlug.slice(0, 140),
    name: input.name.trim().slice(0, 140),
    shortDescription: (input.shortDescription || '').slice(0, 300),
    fullDescription: (input.fullDescription || '').slice(0, 4000),
    categoryId: input.categoryId.slice(0, 128),
    categorySlug: input.categorySlug.slice(0, 100),
    categoryName: input.categoryName.slice(0, 80),
    productType: input.productType,
    styleTags: (input.styleTags || []).map((t) => String(t).trim()).filter(Boolean).slice(0, 12),
    fabric: (input.fabric || '').slice(0, 120),
    fit: (input.fit || '').slice(0, 80),
    color: (input.color || '').slice(0, 80),
    colors: (input.colors || []).map((c) => String(c).trim()).filter(Boolean).slice(0, 12),
    careInstructions: (input.careInstructions || '').slice(0, 600),
    priceInr: Math.max(0, Number(input.priceInr) || 0),
    compareAtPriceInr:
      input.compareAtPriceInr !== null && input.compareAtPriceInr !== undefined && input.compareAtPriceInr > 0
        ? Number(input.compareAtPriceInr)
        : null,
    sku: (input.sku || '').slice(0, 64),
    variants,
    stockQuantity: computedStock,
    stockStatus: computeStockStatus(computedStock),
    images,
    primaryImageUrl: primaryIsPrivate ? '' : (primaryImg?.url || input.primaryImageUrl || '').slice(0, 1000),
    // Every newly created product strictly starts as Draft; publish explicitly after saving.
    isPublished: options?.existingId ? Boolean(input.isPublished) : false,
    isFeatured: Boolean(input.isFeatured),
    isNewArrival: Boolean(input.isNewArrival),
    isTrending: Boolean(input.isTrending),
    isArchived: Boolean(input.isArchived),
    isSeedDraft: options?.existingId ? Boolean(input.isSeedDraft && !input.isPublished) : Boolean(input.isSeedDraft),
    visiblePages: (input.visiblePages || []).map((p) => String(p).trim()).filter(Boolean).slice(0, 12),
    updatedAt: serverTimestamp(),
  };

  try {
    if (options?.existingId) {
      await updateDoc(doc(db, 'products', id), payload);
      if (options.previousSlug && options.previousSlug !== cleanSlug) {
        await setDoc(doc(db, 'slugRedirects', options.previousSlug), {
          oldSlug: options.previousSlug,
          newSlug: cleanSlug,
          productId: id,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(doc(db, 'products', id), {
        ...payload,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
    }
    await recordAuditLog({
      action: options?.existingId ? 'UPDATE_PRODUCT' : 'CREATE_PRODUCT',
      entityType: 'product',
      entityId: id,
      summary: `${options?.existingId ? 'Updated' : 'Created'} "${payload.name}" (${payload.isPublished ? 'published' : 'draft'})`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, options?.existingId ? OperationType.UPDATE : OperationType.CREATE, `products/${id}`);
  }
}

export async function toggleProductPublish(product: ProductRecord, publish: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'products', product.id), {
      isPublished: publish,
      isSeedDraft: publish ? false : Boolean(product.isSeedDraft),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: publish ? 'PUBLISH_PRODUCT' : 'UNPUBLISH_PRODUCT',
      entityType: 'product',
      entityId: product.id,
      summary: `${publish ? 'Published' : 'Unpublished'} "${product.name}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function deleteProductDoc(product: ProductRecord): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', product.id));
    await recordAuditLog({
      action: 'DELETE_PRODUCT',
      entityType: 'product',
      entityId: product.id,
      summary: `Deleted product "${product.name}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${product.id}`);
  }
}

export interface DemoProductMatch {
  product: ProductRecord;
  reasons: string[];
}

/**
 * Safely identifies likely demo/test/seed products without deleting anything.
 * Genuinely priced, non-seed products uploaded directly to Supabase remain unmatched.
 */
export function identifyDemoProducts(products: ProductRecord[]): DemoProductMatch[] {
  const matches: DemoProductMatch[] = [];
  for (const p of products) {
    const reasons: string[] = [];
    if (p.isSeedDraft === true) reasons.push('Marked as seed draft');
    if (p.id.startsWith('seed_look_')) reasons.push('Lookbook seed ID');
    if (typeof p.sku === 'string' && p.sku.toUpperCase().startsWith('FF-DRAFT-')) {
      reasons.push('Draft SKU prefix (FF-DRAFT-)');
    }
    const imgUrl = p.primaryImageUrl || p.images?.[0]?.url || '';
    if (imgUrl.startsWith('/assets/aistudio/') || imgUrl.startsWith('/src/assets/')) {
      reasons.push('Uses local demo lookbook image');
    }
    if ((Number(p.priceInr) || 0) <= 0) {
      reasons.push('Unpriced (₹0)');
    }
    if (reasons.length > 0) {
      matches.push({ product: p, reasons });
    }
  }
  return matches;
}

/**
 * Non-destructively moves selected products to Draft (isPublished: false).
 * Never deletes product documents or stored images.
 */
export async function moveProductsToDraftBatch(products: ProductRecord[]): Promise<number> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const toUpdate = products.filter((p) => p.isPublished === true);
  if (toUpdate.length === 0) return 0;

  try {
    const chunkSize = 400;
    for (let i = 0; i < toUpdate.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = toUpdate.slice(i, i + chunkSize);
      for (const p of chunk) {
        batch.update(doc(db, 'products', p.id), {
          isPublished: false,
          isSeedDraft: true,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    await recordAuditLog({
      action: 'BULK_MOVE_DEMO_TO_DRAFT',
      entityType: 'product',
      entityId: `batch_${toUpdate.length}`,
      summary: `Moved ${toUpdate.length} demo product${toUpdate.length === 1 ? '' : 's'} to Draft without deleting records or images.`,
    });
    return toUpdate.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'products/bulk_draft');
  }
}

// ---------------------------------------------------------------------------
// Initial Safe Draft Seed Action (Explicit Admin Trigger Only)
// ---------------------------------------------------------------------------
export async function seedInitialDraftCatalog(): Promise<{ categoriesAdded: number; draftsAdded: number }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in as owner/admin to import initial draft looks.');
  let categoriesAdded = 0;
  let draftsAdded = 0;

  try {
    const batch = writeBatch(db);
    const existingCats = await getDocs(query(collection(db, 'categories'), limit(100)));
    const catIds = new Set(existingCats.docs.map((d) => d.id));
    for (const cat of INITIAL_CATEGORY_SEEDS) {
      if (!catIds.has(cat.id)) {
        batch.set(doc(db, 'categories', cat.id), {
          name: cat.name,
          slug: cat.slug,
          description: cat.description || '',
          imageUrl: cat.imageUrl || '',
          sortOrder: cat.sortOrder,
          isActive: cat.isActive,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        categoriesAdded += 1;
      }
    }

    const existingProds = await getDocs(query(collection(db, 'products'), limit(200)));
    const prodIds = new Set(existingProds.docs.map((d) => d.id));
    for (const prod of buildDraftProductSeeds(user.uid)) {
      if (!prodIds.has(prod.id)) {
        const { id, ...data } = prod;
        batch.set(doc(db, 'products', id), {
          ...data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        draftsAdded += 1;
      }
    }

    const existingGuides = await getDocs(query(collection(db, 'sizeGuides'), limit(20)));
    const guideIds = new Set(existingGuides.docs.map((d) => d.id));
    for (const g of INITIAL_SIZE_GUIDES) {
      if (!guideIds.has(g.id)) {
        const { id, ...data } = g;
        batch.set(doc(db, 'sizeGuides', id), {
          ...data,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    await recordAuditLog({
      action: 'IMPORT_DRAFT_SEED',
      entityType: 'catalog',
      entityId: 'initial_18_looks',
      summary: `Imported ${categoriesAdded} categories and ${draftsAdded} unpublished draft lookbook products.`,
    });
    return { categoriesAdded, draftsAdded };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'products/seed');
  }
}

// ---------------------------------------------------------------------------
// Storage Media Upload & Safe Deletion
// ---------------------------------------------------------------------------
export const SUPABASE_MEDIA_BUCKET = 'form-fit-media';
export const SUPABASE_PRIVATE_DRAFT_BUCKET = 'form-fit-private-drafts';
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const MAX_MEDIA_UPLOAD_BYTES = 10 * 1024 * 1024;
const SUPABASE_FOLDER_SET = new Set<string>(['products', 'payment-qr', 'banners', 'categories', 'other']);

export interface SupabaseStorageObjectInfo {
  bucket?: string;
  isPrivate?: boolean;
  path: string;
  folder: StorageFolder;
  name: string;
  sizeBytes: number;
  mimeType: string;
  isImage: boolean;
  updatedAt: string | null;
  publicUrl: string | null;
}

export interface SupabaseStorageUsageResponse {
  bucket: string;
  bucketPublic?: boolean | null;
  usedBytes: number;
  fileCount: number;
  imageCount: number;
  byFolder: Record<
    StorageFolder,
    { count: number; imageCount: number; bytes: number; lastUpdated?: string | null }
  >;
  objects: SupabaseStorageObjectInfo[];
  truncated?: boolean;
  folderErrors?: string[];

  privateDraftBucket?: string;
  privateDraftBucketAvailable?: boolean;
  privateDraftBucketIsPrivate?: boolean;
  privateDraftUsedBytes?: number;
  privateDraftFileCount?: number;
  privateDraftImageCount?: number;
  privateDraftByFolder?: Record<
    StorageFolder,
    { count: number; imageCount: number; bytes: number; lastUpdated?: string | null }
  >;
  privateDraftObjects?: SupabaseStorageObjectInfo[];
  privateDraftTruncated?: boolean;
  privateDraftFolderErrors?: string[];

  combinedUsedBytes?: number;
  combinedFileCount?: number;
  combinedImageCount?: number;

  maxAppStorageBytes?: number;
  maxAppStorageLabel?: string;
  maxAppStorageRemainingBytes?: number;
  maxAppStorageUsagePercent?: number;

  maxFileSizeBytes: number;
  allowedMimeTypes: string[];
  configuredQuotaBytes: number | null;
  configuredRemainingBytes?: number | null;
  configuredUsagePercent?: number | null;
  remainingBytes: number | null;
  usagePercent: number | null;
  quotaSource: 'env' | 'settings' | 'none';
  providerQuotaAvailable: boolean;
  providerQuotaBytes?: number | null;
  providerPlan?: string | null;
  providerQuotaIsIncludedLimit?: boolean;
  providerQuotaSource?: 'supabase_management_api' | 'unavailable';
  providerRemainingBytes?: number | null;
  providerUsagePercent?: number | null;
  providerQuotaNote?: string;
  lastUpdated?: string | null;
  generatedAt?: string;
  quotaNote: string;
}

function resolveCanonicalFolder(folder: StorageFolder): StorageFolder {
  return SUPABASE_FOLDER_SET.has(folder) ? folder : 'other';
}

function ownerTypeForFolder(folder: StorageFolder): MediaAssetRecord['ownerType'] {
  switch (folder) {
    case 'products':
      return 'product';
    case 'payment-qr':
      return 'qr';
    case 'banners':
      return 'banner';
    case 'categories':
      return 'category';
    default:
      return 'other';
  }
}

async function readApiErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = (await res.json()) as { error?: string; code?: string };
      const code = typeof json?.code === 'string' && json.code.trim() ? json.code.trim() : '';
      if (json?.error) {
        return code && !json.error.includes(code) ? `${json.error} (${code})` : json.error;
      }
      if (code) return `${fallback} (${code})`;
    } else {
      const text = (await res.text()).trim();
      if (text && !text.startsWith('<')) return text.slice(0, 220);
    }
  } catch {
    // ignore parse failure
  }
  return fallback;
}

const TOKEN_REFRESH_BUFFER_MS = 60_000;

function isLikelyJwt(token: string): boolean {
  const parts = token.split('.');
  return parts.length === 3 && parts.every((part) => part.length > 0);
}

/**
 * Calls a protected /api/storage/* route using a fresh Firebase ID token.
 * - Waits for auth.authStateReady() before reading auth.currentUser.
 * - Proactively refreshes tokens expiring within 60 seconds.
 * - Retries strictly ONCE with getIdToken(true) on a retryable HTTP 401.
 * - Always returns the server response so callers surface the real error/code.
 */
async function fetchWithFreshFirebaseToken(url: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with an authorized admin account to continue.');

  let needsRefresh = false;
  try {
    const tokenResult = await user.getIdTokenResult(false);
    const expiresAtMs = Date.parse(tokenResult.expirationTime);
    if (!Number.isFinite(expiresAtMs) || expiresAtMs - Date.now() <= TOKEN_REFRESH_BUFFER_MS) {
      needsRefresh = true;
    }
  } catch {
    needsRefresh = true;
  }

  let didForceRefresh = false;
  const getValidatedToken = async (forceRefresh: boolean): Promise<string> => {
    if (forceRefresh) didForceRefresh = true;
    const raw = (await user.getIdToken(forceRefresh)).trim();
    if (!raw || !isLikelyJwt(raw)) {
      if (!didForceRefresh) {
        didForceRefresh = true;
        const retried = (await user.getIdToken(true)).trim();
        if (retried && isLikelyJwt(retried)) return retried;
      }
      throw new Error('Unable to obtain a valid sign-in token. Please sign out and sign in again.');
    }
    return raw;
  };

  const execute = async (forceRefresh: boolean) => {
    const idToken = await getValidatedToken(forceRefresh);
    const headers = new Headers(init.headers || {});
    headers.set('Authorization', `Bearer ${idToken}`);
    return fetch(url, { ...init, headers });
  };

  let res = await execute(needsRefresh);
  if (res.status === 401 && !didForceRefresh) {
    let retryable = true;
    try {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const body = (await res.clone().json()) as { retryable?: boolean };
        if (body?.retryable === false) {
          retryable = false;
        }
      }
    } catch {
      // If the error body is not JSON, still allow one forced refresh retry.
    }

    if (retryable) {
      res = await execute(true);
    }
  }

  return res;
}

export async function fetchPrivateDraftSignedUrl(
  storagePath: string,
  bucket: string = SUPABASE_PRIVATE_DRAFT_BUCKET
): Promise<string | null> {
  if (!storagePath || storagePath.startsWith('/')) return null;
  await auth.authStateReady();
  if (!auth.currentUser) return null;
  try {
    const res = await fetchWithFreshFirebaseToken('/api/storage/signed-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: storagePath, bucket }),
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    const payload = (await res.json()) as { signedUrl?: string };
    return payload?.signedUrl || null;
  } catch {
    return null;
  }
}

export async function promoteProductImageVisibility(params: {
  storagePath: string;
  direction: 'publish' | 'unpublish';
}): Promise<{
  bucket: string;
  storagePath: string;
  publicUrl: string | null;
  signedUrl: string | null;
  isPrivate: boolean;
}> {
  const res = await fetchWithFreshFirebaseToken('/api/storage/promote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      storagePath: params.storagePath,
      direction: params.direction,
    }),
  });
  if (!res.ok) {
    const msg = await readApiErrorMessage(
      res,
      res.status === 404
        ? 'Image visibility API route (/api/storage/promote) is unavailable on this preview host. Deploy to Vercel to move product images between private and public buckets.'
        : `Unable to update image visibility (HTTP ${res.status}).`
    );
    throw new Error(msg);
  }
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error('Image visibility API route (/api/storage/promote) returned HTML instead of JSON.');
  }
  return (await res.json()) as {
    bucket: string;
    storagePath: string;
    publicUrl: string | null;
    signedUrl: string | null;
    isPrivate: boolean;
  };
}

export async function deleteStorageObjectByPath(
  storagePath: string,
  publicUrl?: string,
  bucket: string = SUPABASE_MEDIA_BUCKET,
  mode: 'permanent' | 'trash' | 'restore' = 'permanent'
): Promise<{ deleted?: true; trashed?: true; restored?: true; path: string }> {
  const res = await fetchWithFreshFirebaseToken('/api/storage/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      path: storagePath,
      bucket,
      mode,
      ...(publicUrl ? { publicUrl } : {}),
    }),
  });
  if (!res.ok) {
    const msg = await readApiErrorMessage(
      res,
      res.status === 404
        ? 'Delete API route (/api/storage/delete) is not available in this preview host. Deploy to Vercel with server env vars to delete Supabase objects securely.'
        : `Unable to update image in Supabase Storage (HTTP ${res.status}).`
    );
    throw new Error(msg);
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Delete API route (/api/storage/delete) returned HTML instead of JSON. This preview host does not run Vercel serverless routes; no file was modified.'
    );
  }
  const payload = (await res.json().catch(() => null)) as {
    deleted?: boolean;
    trashed?: boolean;
    restored?: boolean;
    error?: string;
    path?: string;
  } | null;
  if (!payload || (!payload.deleted && !payload.trashed && !payload.restored)) {
    throw new Error(payload?.error || 'Server did not confirm the storage operation.');
  }
  return {
    ...(payload.deleted ? { deleted: true as const } : {}),
    ...(payload.trashed ? { trashed: true as const } : {}),
    ...(payload.restored ? { restored: true as const } : {}),
    path: payload.path || storagePath,
  };
}

export async function releaseStorageReservation(reservationId: string): Promise<void> {
  if (!reservationId) return;
  try {
    await fetchWithFreshFirebaseToken('/api/storage/release', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reservationId }),
    });
  } catch {
    // TTL expiration cleans up stale reservations automatically
  }
}

async function requestOrphanSupabaseDelete(storagePath: string, bucket: string): Promise<void> {
  try {
    await deleteStorageObjectByPath(storagePath, undefined, bucket, 'permanent');
  } catch {
    // Best-effort orphan cleanup only; primary error is still raised.
  }
}

export async function fetchSupabaseStorageUsage(): Promise<SupabaseStorageUsageResponse> {
  const res = await fetchWithFreshFirebaseToken('/api/storage/usage', {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    const msg = await readApiErrorMessage(
      res,
      res.status === 404
        ? 'Storage API route (/api/storage/usage) is not available in this preview host. Deploy to Vercel with server env vars to query live Supabase usage.'
        : `Unable to fetch live storage usage (HTTP ${res.status}).`
    );
    throw new Error(msg);
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Storage API route (/api/storage/usage) returned HTML instead of JSON. Deploy on Vercel with server environment variables configured.'
    );
  }
  return (await res.json()) as SupabaseStorageUsageResponse;
}

export async function uploadPublicImage(params: {
  file: File;
  folder: StorageFolder;
  ownerId: string;
  onProgress?: (pct: number) => void;
  quotaBytes: number;
  usedBytes: number;
  visibility?: 'draft' | 'published';
  signal?: AbortSignal;
}): Promise<{
  url: string;
  previewUrl?: string;
  storagePath: string;
  bucket: string;
  isPrivateDraft: boolean;
  sizeBytes: number;
  mimeType: string;
  assetId: string;
}> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in before uploading images.');
  if (!ALLOWED_IMAGE_MIME_TYPES.has(params.file.type)) {
    throw new Error('This file type is not supported. Please upload a JPEG, PNG, WEBP, or AVIF image.');
  }
  if (params.file.size > MAX_MEDIA_UPLOAD_BYTES) {
    throw new Error('This image exceeds the 10 MB maximum upload limit.');
  }
  if (params.quotaBytes > 0 && params.usedBytes >= params.quotaBytes) {
    throw new Error('Configured storage limit is full (100%). Delete unused assets before uploading.');
  }

  const canonicalFolder = resolveCanonicalFolder(params.folder);
  const requestedVisibility: 'draft' | 'published' =
    canonicalFolder !== 'payment-qr' && params.visibility === 'draft' ? 'draft' : 'published';
  const compressed = await compressImageFile(params.file);
  if (params.signal?.aborted) {
    throw new Error('Upload cancelled.');
  }
  if (compressed.blob.size > MAX_MEDIA_UPLOAD_BYTES) {
    throw new Error('Processed image exceeds the 10 MB maximum upload limit.');
  }
  if (params.quotaBytes > 0 && params.usedBytes + compressed.blob.size > params.quotaBytes) {
    throw new Error('Upload would exceed configured storage limit. Free space first.');
  }

  params.onProgress?.(10);
  const safeOwnerId = slugify(params.ownerId) || 'general';
  const safeBaseName = slugify(params.file.name.replace(/\.[^/.]+$/, '')) || 'image';

  // Step 1: Request server-verified signed upload URL (enforces 700 MiB app cap + durable Firestore reservation)
  const authRes = await fetchWithFreshFirebaseToken('/api/storage/upload', {
    method: 'POST',
    signal: params.signal,
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      folder: canonicalFolder,
      contentType: compressed.mimeType,
      sizeBytes: compressed.blob.size,
      fileName: safeBaseName,
      visibility: requestedVisibility,
    }),
  });

  if (!authRes.ok) {
    const msg = await readApiErrorMessage(
      authRes,
      authRes.status === 404
        ? 'Upload API route (/api/storage/upload) is unavailable on this static preview. Deploy on Vercel with SUPABASE_URL, SUPABASE_SECRET_KEY, and Firebase Admin env vars.'
        : `Upload authorization failed (HTTP ${authRes.status}).`
    );
    throw new Error(msg);
  }

  const contentType = authRes.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Upload API route (/api/storage/upload) is not running in this environment. Deploy to Vercel with server env vars configured.'
    );
  }

  const uploadAuth = (await authRes.json()) as {
    bucket: string;
    path: string;
    fileName?: string;
    reservationId?: string;
    token: string;
    signedUrl: string;
    publicUrl?: string | null;
    isPrivate?: boolean;
  };

  if (!uploadAuth?.path || !uploadAuth?.token) {
    if (uploadAuth?.reservationId) await releaseStorageReservation(uploadAuth.reservationId);
    throw new Error('Server returned an incomplete upload authorization.');
  }

  const reservationId = uploadAuth.reservationId || '';
  const targetBucket = uploadAuth.bucket || SUPABASE_MEDIA_BUCKET;
  const isPrivateDraft = Boolean(uploadAuth.isPrivate || targetBucket === SUPABASE_PRIVATE_DRAFT_BUCKET);

  params.onProgress?.(35);

  try {
    // Step 2: Upload bytes directly to Supabase Storage (supports AbortSignal cancellation)
    const publicClient = getPublicSupabaseClient();
    if (uploadAuth.signedUrl && params.signal) {
      const putRes = await fetch(uploadAuth.signedUrl, {
        method: 'PUT',
        signal: params.signal,
        headers: {
          'Content-Type': compressed.mimeType,
          'x-upsert': 'false',
        },
        body: compressed.blob,
      });
      if (!putRes.ok) {
        throw new Error(`Supabase signed upload failed (HTTP ${putRes.status}). Check VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.`);
      }
    } else if (publicClient) {
      const { error: uploadErr } = await publicClient.storage
        .from(targetBucket)
        .uploadToSignedUrl(uploadAuth.path, uploadAuth.token, compressed.blob, {
          contentType: compressed.mimeType,
          cacheControl: isPrivateDraft ? '300' : '31536000',
          upsert: false,
        });
      if (uploadErr) {
        throw new Error(`Supabase upload failed: ${uploadErr.message}`);
      }
    } else if (uploadAuth.signedUrl) {
      const putRes = await fetch(uploadAuth.signedUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': compressed.mimeType,
          'x-upsert': 'false',
        },
        body: compressed.blob,
      });
      if (!putRes.ok) {
        throw new Error(`Supabase signed upload failed (HTTP ${putRes.status}). Check VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.`);
      }
    } else {
      throw new Error('Supabase public client is not configured (set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY).');
    }

    params.onProgress?.(80);

    let url = '';
    let previewUrl: string | undefined;

    if (isPrivateDraft) {
      const signedPreview = await fetchPrivateDraftSignedUrl(uploadAuth.path, targetBucket);
      previewUrl = signedPreview || undefined;
    } else {
      url =
        getPublicProductImageUrl(uploadAuth.path, targetBucket) ||
        uploadAuth.publicUrl ||
        '';
      if (!url) {
        await requestOrphanSupabaseDelete(uploadAuth.path, targetBucket);
        throw new Error(
          'Image uploaded, but its public URL could not be resolved. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.'
        );
      }
      previewUrl = url;
    }

    const finalFileName = (uploadAuth.fileName || uploadAuth.path.split('/').pop() || `${safeBaseName}.webp`).slice(0, 200);
    const assetId = generateId('asset');

    // Step 3: Save metadata record in Firestore (clean up orphan in Supabase on failure)
    try {
      await setDoc(doc(db, 'mediaAssets', assetId), {
        bucket: targetBucket,
        storagePath: uploadAuth.path,
        publicUrl: url,
        ownerType: ownerTypeForFolder(canonicalFolder),
        ownerId: safeOwnerId.slice(0, 128),
        fileName: finalFileName,
        fileSizeBytes: compressed.blob.size,
        mimeType: compressed.mimeType,
        uploadedBy: (user.email || user.uid).slice(0, 160),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      await requestOrphanSupabaseDelete(uploadAuth.path, targetBucket);
      handleFirestoreError(err, OperationType.CREATE, `mediaAssets/${assetId}`);
    }

    await recordAuditLog({
      action: isPrivateDraft ? 'UPLOAD_PRIVATE_DRAFT_MEDIA' : 'UPLOAD_MEDIA',
      entityType: 'mediaAsset',
      entityId: assetId,
      summary: `Uploaded ${finalFileName} to ${targetBucket}/${canonicalFolder} (${compressed.blob.size} bytes)`,
    });

    params.onProgress?.(100);

    return {
      url,
      previewUrl,
      storagePath: uploadAuth.path,
      bucket: targetBucket,
      isPrivateDraft,
      sizeBytes: compressed.blob.size,
      mimeType: compressed.mimeType,
      assetId,
    };
  } finally {
    if (reservationId) {
      void releaseStorageReservation(reservationId);
    }
  }
}

export async function fetchMediaAssetsAdmin(): Promise<MediaAssetRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'mediaAssets'), limit(250)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaAssetRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'mediaAssets');
  }
}

export async function deleteMediaAssetSafely(asset: MediaAssetRecord): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required to delete media assets.');

  // Check if any product, category, banner/announcement, or store setting currently references this URL/path
  const [prodSnap, catSnap, annSnap, settingsSnap] = await Promise.all([
    getDocs(query(collection(db, 'products'), limit(200))),
    getDocs(query(collection(db, 'categories'), limit(100))),
    getDocs(query(collection(db, 'announcements'), limit(100))),
    getDoc(doc(db, 'settings', 'store')),
  ]);

  const assetUrl = (asset.publicUrl || '').trim();
  const assetPath = (asset.storagePath || '').trim();
  const activeRefs: string[] = [];
  for (const d of prodSnap.docs) {
    const p = d.data() as ProductRecord;
    const hit =
      (p.primaryImageUrl &&
        ((assetUrl && p.primaryImageUrl === assetUrl) || (assetPath && p.primaryImageUrl.includes(assetPath)))) ||
      (p.images || []).some(
        (img) =>
          (assetPath && img.storagePath === assetPath) ||
          (assetUrl && img.url === assetUrl) ||
          (assetPath && img.url ? img.url.includes(assetPath) : false)
      );
    if (hit) activeRefs.push(`Product: ${p.name}`);
  }
  for (const d of catSnap.docs) {
    const c = d.data() as CategoryRecord;
    if (c.imageUrl && ((assetUrl && c.imageUrl === assetUrl) || (assetPath && c.imageUrl.includes(assetPath)))) {
      activeRefs.push(`Category: ${c.name}`);
    }
  }
  for (const d of annSnap.docs) {
    const a = d.data() as AnnouncementRecord;
    if (a.imageUrl && ((assetUrl && a.imageUrl === assetUrl) || (assetPath && a.imageUrl.includes(assetPath)))) {
      activeRefs.push(`Banner: ${a.title}`);
    }
  }
  if (settingsSnap.exists()) {
    const s = settingsSnap.data() as StoreSettings;
    if (
      (assetPath && s.qrStoragePath === assetPath) ||
      (s.qrImageUrl && ((assetUrl && s.qrImageUrl === assetUrl) || (assetPath && s.qrImageUrl.includes(assetPath))))
    ) {
      activeRefs.push('Store Payment QR');
    }
  }
  if (activeRefs.length > 0) {
    throw new Error(`This image is currently referenced by: ${activeRefs.join(', ')}. Replace or unlink it first.`);
  }

  // Delete object from Supabase via authorized server API when it belongs to either media bucket
  const isSupabaseObject =
    asset.bucket === SUPABASE_MEDIA_BUCKET ||
    asset.bucket === SUPABASE_PRIVATE_DRAFT_BUCKET ||
    SUPABASE_FOLDER_SET.has(asset.storagePath.split('/')[0] || '');

  if (!asset.storagePath.startsWith('/')) {
    if (isSupabaseObject) {
      const targetBucket =
        asset.bucket === SUPABASE_PRIVATE_DRAFT_BUCKET
          ? SUPABASE_PRIVATE_DRAFT_BUCKET
          : SUPABASE_MEDIA_BUCKET;
      await deleteStorageObjectByPath(asset.storagePath, asset.publicUrl, targetBucket);
    } else if (FIREBASE_STORAGE_BUCKET && asset.bucket === FIREBASE_STORAGE_BUCKET) {
      // Preserve legacy Firebase Storage deletion for any pre-migration records
      if (!storage) {
        throw new Error('Legacy Firebase Storage is unavailable in this environment.');
      }
      await deleteObject(ref(storage, asset.storagePath));
    }
  }

  await deleteDoc(doc(db, 'mediaAssets', asset.id));
  await recordAuditLog({
    action: 'DELETE_MEDIA',
    entityType: 'mediaAsset',
    entityId: asset.id,
    summary: `Deleted storage asset "${asset.fileName}"`,
  });
}

// ---------------------------------------------------------------------------
// Customer Addresses
// ---------------------------------------------------------------------------
export async function fetchAddresses(uid: string): Promise<CustomerAddress[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'addresses'), limit(25)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomerAddress, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/addresses`);
  }
}

export async function saveAddress(
  uid: string,
  input: Omit<CustomerAddress, 'id' | 'uid' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateId('addr');
  try {
    if (existingId) {
      await updateDoc(doc(db, 'users', uid, 'addresses', existingId), {
        recipientName: input.recipientName.trim().slice(0, 120),
        phone: input.phone.trim().slice(0, 16),
        addressLine1: input.addressLine1.trim().slice(0, 200),
        addressLine2: (input.addressLine2 || '').trim().slice(0, 200),
        landmark: (input.landmark || '').trim().slice(0, 120),
        city: input.city.trim().slice(0, 80),
        district: input.district.trim().slice(0, 80),
        state: input.state.trim().slice(0, 80),
        postalCode: input.postalCode.trim().slice(0, 6),
        deliveryInstructions: (input.deliveryInstructions || '').trim().slice(0, 300),
        isDefault: Boolean(input.isDefault),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'addresses', id), {
        uid,
        recipientName: input.recipientName.trim().slice(0, 120),
        phone: input.phone.trim().slice(0, 16),
        addressLine1: input.addressLine1.trim().slice(0, 200),
        addressLine2: (input.addressLine2 || '').trim().slice(0, 200),
        landmark: (input.landmark || '').trim().slice(0, 120),
        city: input.city.trim().slice(0, 80),
        district: input.district.trim().slice(0, 80),
        state: input.state.trim().slice(0, 80),
        postalCode: input.postalCode.trim().slice(0, 6),
        deliveryInstructions: (input.deliveryInstructions || '').trim().slice(0, 300),
        isDefault: Boolean(input.isDefault),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `users/${uid}/addresses/${id}`);
  }
}

export async function removeAddress(uid: string, addressId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'addresses', addressId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/addresses/${addressId}`);
  }
}

// ---------------------------------------------------------------------------
// Orders & Transactional Price/Stock Verification
// ---------------------------------------------------------------------------
export async function createOrderTransactional(params: {
  idempotencyKey: string;
  cartItems: CartItemRecord[];
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: ShippingAddressSnapshot;
  paymentMethod: PaymentMethod;
  customerNote?: string;
  alterationNote?: string;
  couponCode?: string;
  preserveCart?: boolean;
}): Promise<OrderRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to place an order.');
  if (params.cartItems.length === 0) throw new Error('Your cart is empty.');

  // Route order creation exclusively through the trusted atomic server API (/api/orders/create)
  // so customers can never tamper with prices, coupons, or product inventory directly.
  const res = await fetchWithFreshFirebaseToken('/api/orders/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idempotencyKey: params.idempotencyKey,
      items: params.cartItems.map((ci) => ({
        productId: ci.productId,
        size: ci.size,
        color: ci.color || '',
        quantity: ci.quantity,
        alterationTypes: ci.alterationTypes || [],
        alterationNote: ci.alterationNote || '',
      })),
      customerName: params.customerName,
      customerEmail: params.customerEmail,
      customerPhone: params.customerPhone,
      shippingAddress: params.shippingAddress,
      paymentMethod: params.paymentMethod,
      customerNote: params.customerNote || '',
      alterationNote: params.alterationNote || '',
      couponCode: params.couponCode || '',
      preserveCart: Boolean(params.preserveCart),
    }),
  });

  if (!res.ok) {
    const fallbackMsg =
      res.status === 404 || res.status === 503
        ? 'Secure checkout service (/api/orders/create) is currently unavailable in this preview environment. Please deploy on Vercel with Firebase Admin env vars or confirm your order via WhatsApp.'
        : `Order could not be placed (HTTP ${res.status}).`;
    const msg = await readApiErrorMessage(res, fallbackMsg);
    throw new Error(msg);
  }

  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error(
      'Secure checkout API (/api/orders/create) returned HTML instead of JSON. Deploy on Vercel with server environment variables configured.'
    );
  }

  const payload = (await res.json()) as { order?: OrderRecord; error?: string };
  if (!payload?.order?.publicOrderNumber) {
    throw new Error(payload?.error || 'Order service did not return a valid order reference.');
  }
  return payload.order;
}

export async function fetchCustomerOrders(uid: string): Promise<OrderRecord[]> {
  try {
    const q = query(collection(db, 'orders'), where('customerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function fetchOrderByPublicNumber(
  publicOrderNumber: string,
  uid?: string,
  isStaff = false
): Promise<OrderRecord | null> {
  try {
    const clean = publicOrderNumber.trim().toUpperCase();
    const constraints = isStaff
      ? [where('publicOrderNumber', '==', clean), limit(1)]
      : [where('publicOrderNumber', '==', clean), where('customerId', '==', uid || ''), limit(1)];
    const snap = await getDocs(query(collection(db, 'orders'), ...constraints));
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) };
  } catch (err) {
    console.warn('Order lookup denied or not found:', err);
    return null;
  }
}

export async function fetchOrderTimeline(orderId: string, isStaff = false): Promise<OrderTimelineEvent[]> {
  try {
    const col = collection(db, 'orders', orderId, 'timeline');
    const q = isStaff ? query(col, limit(80)) : query(col, where('visibleToCustomer', '==', true), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderTimelineEvent, 'id'>) }));
  } catch (err) {
    console.warn('Timeline fetch failed:', err);
    return [];
  }
}

export function subscribeOrderDoc(
  orderId: string,
  onUpdate: (order: OrderRecord | null) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    doc(db, 'orders', orderId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate({ id: snap.id, ...(snap.data() as Omit<OrderRecord, 'id'>) });
    },
    (err) => {
      console.warn('Live order listener failed:', err);
      onError?.(err);
    }
  );
}

export function subscribeOrderTimeline(
  orderId: string,
  isStaff: boolean,
  onUpdate: (events: OrderTimelineEvent[]) => void,
  onError?: (err: Error) => void
): () => void {
  const col = collection(db, 'orders', orderId, 'timeline');
  const q = isStaff ? query(col, limit(80)) : query(col, where('visibleToCustomer', '==', true), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const seen = new Set<string>();
      const list: OrderTimelineEvent[] = [];
      for (const d of snap.docs) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        list.push({ id: d.id, ...(d.data() as Omit<OrderTimelineEvent, 'id'>) });
      }
      onUpdate(list);
    },
    (err) => {
      console.warn('Live order timeline listener failed:', err);
      onError?.(err);
    }
  );
}

// ---------------------------------------------------------------------------
// Manual UPI UTR Submission (Customer) & Verification (Admin/Order Staff)
// ---------------------------------------------------------------------------
export async function submitPaymentReference(params: {
  order: OrderRecord;
  utrReference: string;
  submittedAmountInr: number;
  payerName?: string;
}): Promise<PaymentSubmissionRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to submit your payment reference.');
  if (params.order.customerId !== user.uid) {
    throw new Error('You can only submit a payment reference for your own order.');
  }
  if (!['not_started', 'instructions_shown', 'rejected'].includes(params.order.paymentStatus)) {
    throw new Error(
      `Payment reference cannot be submitted while payment status is "${params.order.paymentStatus}".`
    );
  }

  const utr = params.utrReference.trim().toUpperCase().slice(0, 64);
  if (utr.length < 6 || !/^[A-Z0-9._/-]+$/.test(utr)) {
    throw new Error('Please enter a valid UTR / UPI transaction reference (6+ letters/digits).');
  }
  const amount = Number(params.submittedAmountInr);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Please enter the exact INR amount you transferred.');
  }

  // Prevent duplicate submission of the exact same UTR on this order while pending/verified
  const existingSubs = await getDocs(
    query(
      collection(db, 'paymentSubmissions'),
      where('customerId', '==', user.uid),
      where('orderId', '==', params.order.id),
      where('utrReference', '==', utr),
      limit(5)
    )
  );
  const hasActiveDuplicate = existingSubs.docs.some((d) => {
    const status = (d.data() as PaymentSubmissionRecord).verificationStatus;
    return (
      status === 'pending_review' ||
      status === 'submitted' ||
      status === 'under_review' ||
      status === 'verified'
    );
  });
  if (hasActiveDuplicate) {
    throw new Error(`UTR "${utr}" has already been submitted for this order.`);
  }

  const subId = generateId('pay');
  const eventId = generateId('ev');
  const amountMismatch = Math.abs(amount - params.order.totalInr) > 0.5;
  const payerNameClean = (params.payerName || '').trim().slice(0, 120);
  const customerNameClean = (params.order.customerName || '').trim().slice(0, 120);
  const customerEmailClean = (params.order.customerEmail || '').trim().slice(0, 160);
  const customerPhoneClean = (params.order.customerPhone || '').trim().slice(0, 20);

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'paymentSubmissions', subId), {
      orderId: params.order.id,
      publicOrderNumber: params.order.publicOrderNumber,
      customerId: user.uid,
      customerName: customerNameClean,
      customerEmail: customerEmailClean,
      customerPhone: customerPhoneClean,
      method: params.order.paymentMethod,
      expectedAmountInr: params.order.totalInr,
      submittedAmountInr: amount,
      utrReference: utr,
      payerName: payerNameClean,
      isDuplicateUtr: false,
      amountMismatch,
      verificationStatus: 'pending_review',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'orders', params.order.id), {
      paymentStatus: 'pending_review',
      latestUtr: utr,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'orders', params.order.id, 'timeline', eventId), {
      orderId: params.order.id,
      oldStatus: params.order.paymentStatus,
      newStatus: 'pending_review',
      message: `Payment reference submitted (${utr}) — pending manual review by the store.`,
      visibleToCustomer: true,
      changedBy: user.email || user.uid,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      id: subId,
      orderId: params.order.id,
      publicOrderNumber: params.order.publicOrderNumber,
      customerId: user.uid,
      customerName: customerNameClean,
      customerEmail: customerEmailClean,
      customerPhone: customerPhoneClean,
      method: params.order.paymentMethod,
      expectedAmountInr: params.order.totalInr,
      submittedAmountInr: amount,
      utrReference: utr,
      payerName: payerNameClean,
      amountMismatch,
      verificationStatus: 'pending_review',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${params.order.id}/paymentSubmissions/${subId}`);
  }
}

export async function clearRemoteUserCart(uid: string): Promise<void> {
  const cartSnap = await getDocs(collection(db, 'users', uid, 'cart'));
  if (!cartSnap.empty) {
    const b = writeBatch(db);
    cartSnap.docs.forEach((d) => b.delete(d.ref));
    await b.commit();
  }
}

export async function fetchAllOrdersAdmin(): Promise<OrderRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'orders'), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export function subscribeAllOrdersAdmin(
  onUpdate: (orders: OrderRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'orders'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) })));
    },
    (err) => {
      console.warn('Live admin orders listener failed:', err);
      onError?.(err);
    }
  );
}

export async function fetchAllPaymentSubmissionsAdmin(): Promise<PaymentSubmissionRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'paymentSubmissions'), limit(250)));
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentSubmissionRecord, 'id'>) }));
    // Detect duplicate UTR references across different orders
    const utrMap = new Map<string, Set<string>>();
    for (const s of list) {
      const key = s.utrReference.trim().toUpperCase();
      if (!utrMap.has(key)) utrMap.set(key, new Set());
      utrMap.get(key)!.add(s.orderId);
    }
    return list.map((s) => ({
      ...s,
      isDuplicateUtr: (utrMap.get(s.utrReference.trim().toUpperCase())?.size || 0) > 1,
      amountMismatch: Math.abs(s.submittedAmountInr - s.expectedAmountInr) > 0.5,
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'paymentSubmissions');
  }
}

export async function reviewPaymentSubmission(params: {
  submission: PaymentSubmissionRecord;
  order: OrderRecord;
  decision: 'verified' | 'rejected' | 'under_review';
  note: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  if (params.decision === 'rejected' && !params.note.trim()) {
    throw new Error('Please enter a reason when rejecting a payment reference.');
  }
  if (
    params.decision === 'verified' &&
    (params.submission.verificationStatus === 'verified' || params.order.paymentStatus === 'verified')
  ) {
    throw new Error('This payment has already been verified.');
  }

  const nextPaymentStatus: PaymentStatus =
    params.decision === 'verified' ? 'verified' : params.decision === 'rejected' ? 'rejected' : 'under_review';

  try {
    await updateDoc(doc(db, 'paymentSubmissions', params.submission.id), {
      verificationStatus: params.decision,
      isDuplicateUtr: Boolean(params.submission.isDuplicateUtr),
      amountMismatch: Boolean(params.submission.amountMismatch),
      reviewedBy: (user.email || user.uid).slice(0, 160),
      reviewedAt: serverTimestamp(),
      reviewNote: params.note.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'orders', params.order.id), {
      paymentStatus: nextPaymentStatus,
      hasDuplicateUtr: Boolean(params.submission.isDuplicateUtr),
      hasAmountMismatch: Boolean(params.submission.amountMismatch),
      ...(params.decision === 'verified'
        ? { verifiedBy: (user.email || user.uid).slice(0, 160), verifiedAt: serverTimestamp() }
        : {}),
      ...(params.decision === 'rejected' ? { rejectionReason: params.note.trim().slice(0, 400) } : {}),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'orders', params.order.id, 'timeline', generateId('ev')), {
      orderId: params.order.id,
      oldStatus: params.order.paymentStatus,
      newStatus: nextPaymentStatus,
      message:
        params.decision === 'verified'
          ? `Payment verified by store team.${params.note.trim() ? ` Note: ${params.note.trim()}` : ''}`
          : params.decision === 'rejected'
          ? `Payment verification rejected. Reason: ${params.note.trim()}`
          : `Payment reference marked under review.`,
      visibleToCustomer: true,
      changedBy: user.email || user.uid,
      createdAt: serverTimestamp(),
    });

    await recordAuditLog({
      action: `PAYMENT_${params.decision.toUpperCase()}`,
      entityType: 'order',
      entityId: params.order.id,
      summary: `${params.decision} UTR ${params.submission.utrReference} for ${params.order.publicOrderNumber}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `paymentSubmissions/${params.submission.id}`);
  }
}

export async function updateOrderAdmin(params: {
  order: OrderRecord;
  orderStatus?: OrderStatus;
  paymentStatus?: PaymentStatus;
  estimatedDeliveryText?: string;
  trackingCarrier?: string;
  trackingNumber?: string;
  adminNote?: string;
  cancelReason?: string;
  customerMessage?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (params.orderStatus !== undefined) updates.orderStatus = params.orderStatus;
  if (params.paymentStatus !== undefined) {
    updates.paymentStatus = params.paymentStatus;
    if (params.paymentStatus === 'verified') {
      updates.verifiedBy = (user.email || user.uid).slice(0, 160);
      updates.verifiedAt = serverTimestamp();
    }
  }
  if (params.estimatedDeliveryText !== undefined) {
    updates.estimatedDeliveryText = params.estimatedDeliveryText.trim().slice(0, 160);
  }
  if (params.trackingCarrier !== undefined) {
    updates.trackingCarrier = params.trackingCarrier.trim().slice(0, 80);
  }
  if (params.trackingNumber !== undefined) {
    updates.trackingNumber = params.trackingNumber.trim().slice(0, 80);
  }
  if (params.adminNote !== undefined) {
    updates.adminNote = params.adminNote.trim().slice(0, 1000);
  }
  if (params.cancelReason !== undefined) {
    updates.cancelReason = params.cancelReason.trim().slice(0, 400);
  }

  const shouldRestoreStock =
    params.orderStatus === 'cancelled' &&
    params.order.orderStatus !== 'cancelled' &&
    !params.order.stockRestored;

  try {
    if (shouldRestoreStock) {
      await runTransaction(db, async (tx) => {
        const orderRef = doc(db, 'orders', params.order.id);
        const freshOrderSnap = await tx.get(orderRef);
        if (!freshOrderSnap.exists()) throw new Error('Order not found.');
        const freshOrder = freshOrderSnap.data() as OrderRecord;

        const productMap = new Map<string, ProductRecord>();
        if (!freshOrder.stockRestored && freshOrder.orderStatus !== 'cancelled') {
          const uniqueIds = Array.from(new Set((freshOrder.items || []).map((it) => it.productId).filter(Boolean)));
          for (const pid of uniqueIds) {
            const pSnap = await tx.get(doc(db, 'products', pid));
            if (pSnap.exists()) {
              const pd = pSnap.data() as ProductRecord;
              productMap.set(pid, {
                ...pd,
                variants: (pd.variants || []).map((v) => ({ ...v })),
              });
            }
          }

          for (const it of freshOrder.items || []) {
            const prod = productMap.get(it.productId);
            if (!prod) continue;
            const variants = prod.variants || [];
            const vIdx = variants.findIndex((v) => v.size === it.size);
            if (vIdx >= 0) {
              const nextStock = Math.max(0, Number(variants[vIdx].stock) || 0) + Math.max(0, Number(it.quantity) || 0);
              variants[vIdx] = { ...variants[vIdx], stock: nextStock, available: nextStock > 0 };
              prod.variants = variants;
              prod.stockQuantity = variants.reduce((s, v) => s + Math.max(0, Number(v.stock) || 0), 0);
            } else {
              prod.stockQuantity = Math.max(0, Number(prod.stockQuantity) || 0) + Math.max(0, Number(it.quantity) || 0);
            }
            prod.stockStatus = computeStockStatus(prod.stockQuantity);
          }

          for (const [pid, prod] of productMap.entries()) {
            tx.update(doc(db, 'products', pid), {
              variants: prod.variants || [],
              stockQuantity: prod.stockQuantity,
              stockStatus: prod.stockStatus,
              updatedAt: serverTimestamp(),
            });
          }
          updates.stockRestored = true;
        }

        tx.update(orderRef, updates);
      });
    } else {
      await updateDoc(doc(db, 'orders', params.order.id), updates);
    }

    if (params.orderStatus && params.orderStatus !== params.order.orderStatus || params.customerMessage?.trim()) {
      await setDoc(doc(db, 'orders', params.order.id, 'timeline', generateId('ev')), {
        orderId: params.order.id,
        oldStatus: params.order.orderStatus,
        newStatus: params.orderStatus || params.order.orderStatus,
        message: (params.customerMessage?.trim() || `Order status updated to ${params.orderStatus}.${shouldRestoreStock ? ' Stock restored to inventory.' : ''}`).slice(0, 400),
        visibleToCustomer: true,
        changedBy: user.email || user.uid,
        createdAt: serverTimestamp(),
      });
    }

    await recordAuditLog({
      action: 'UPDATE_ORDER',
      entityType: 'order',
      entityId: params.order.id,
      summary: `Updated ${params.order.publicOrderNumber}${params.orderStatus ? ` -> ${params.orderStatus}` : ''}${shouldRestoreStock ? ' (stock restored)' : ''}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${params.order.id}`);
  }
}

// ---------------------------------------------------------------------------
// Team & Invitations (Owner Only)
// ---------------------------------------------------------------------------
export async function fetchStaffRolesAdmin(): Promise<StaffRoleRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'staffRoles'), limit(100)));
    return snap.docs.map((d) => ({ ...(d.data() as StaffRoleRecord) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffRoles');
  }
}

export async function fetchInvitationsAdmin(): Promise<AdminInvitationRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'adminInvitations'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminInvitationRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adminInvitations');
  }
}

export async function inviteStaffMember(email: string, role: Exclude<StaffRoleType, 'owner'>): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const cleanEmail = email.trim().toLowerCase();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  try {
    await setDoc(doc(db, 'adminInvitations', cleanEmail), {
      email: cleanEmail,
      role,
      status: 'pending',
      invitedBy: user.uid,
      expiresAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: 'INVITE_STAFF',
      entityType: 'adminInvitation',
      entityId: cleanEmail,
      summary: `Invited ${cleanEmail} as ${role}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `adminInvitations/${cleanEmail}`);
  }
}

export async function revokeInvitation(email: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'adminInvitations', email), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: 'REVOKE_INVITE',
      entityType: 'adminInvitation',
      entityId: email,
      summary: `Revoked invitation for ${email}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adminInvitations/${email}`);
  }
}

export async function setStaffActive(uid: string, email: string, role: StaffRoleType, isActive: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'staffRoles', uid), {
      role,
      isActive,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: isActive ? 'ENABLE_STAFF' : 'DISABLE_STAFF',
      entityType: 'staffRole',
      entityId: uid,
      summary: `${isActive ? 'Enabled' : 'Disabled'} ${email} (${role})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staffRoles/${uid}`);
  }
}

export async function fetchAuditLogsAdmin(): Promise<AuditLogRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(120))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogRecord, 'id'>) }));
  } catch (err) {
    console.warn('Audit log ordered read failed, falling back to unordered:', err);
    const snap = await getDocs(query(collection(db, 'auditLogs'), limit(120)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogRecord, 'id'>) }));
  }
}

export async function fetchSizeGuides(): Promise<SizeGuideRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'sizeGuides'), limit(20)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SizeGuideRecord, 'id'>) }));
  } catch {
    return [];
  }
}

export async function saveSizeGuide(guide: Omit<SizeGuideRecord, 'updatedAt'>): Promise<void> {
  try {
    const { id, ...rest } = guide;
    await setDoc(doc(db, 'sizeGuides', id), {
      ...rest,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: 'UPDATE_SIZE_GUIDE',
      entityType: 'sizeGuide',
      entityId: id,
      summary: `Updated size guide "${guide.title}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `sizeGuides/${guide.id}`);
  }
}

// ---------------------------------------------------------------------------
// Quick Inventory Stock Adjustment (Admin / Catalogue Manager)
// ---------------------------------------------------------------------------
export async function updateProductStockAdmin(params: {
  product: ProductRecord;
  variants: Array<{ size: string; stock: number; available: boolean; sku?: string }>;
  totalStock: number;
}): Promise<void> {
  try {
    const stockQuantity = Math.max(0, Math.floor(params.totalStock));
    await updateDoc(doc(db, 'products', params.product.id), {
      variants: params.variants,
      stockQuantity,
      stockStatus: computeStockStatus(stockQuantity),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: 'UPDATE_STOCK',
      entityType: 'product',
      entityId: params.product.id,
      summary: `Updated stock for "${params.product.name}" to ${stockQuantity}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${params.product.id}`);
  }
}

// ---------------------------------------------------------------------------
// Customers Directory (Admin / Owner)
// ---------------------------------------------------------------------------
export async function fetchCustomersAdmin(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(250)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

// ---------------------------------------------------------------------------
// Coupons & Checkout Validation
// ---------------------------------------------------------------------------
export async function fetchAllCouponsAdmin(): Promise<CouponRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'coupons'), limit(150)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CouponRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'coupons');
  }
}

export async function saveCouponAdmin(
  input: Omit<CouponRecord, 'id' | 'usedCount' | 'createdAt' | 'updatedAt'>,
  existingUsedCount = 0
): Promise<string> {
  const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 2) throw new Error('Coupon code must be at least 2 letters or numbers.');
  if (input.discountValue <= 0) throw new Error('Discount value must be greater than zero.');
  try {
    await setDoc(doc(db, 'coupons', code), {
      code,
      description: (input.description || '').trim().slice(0, 240),
      discountType: input.discountType,
      discountValue: Number(input.discountValue),
      minOrderInr: Math.max(0, Number(input.minOrderInr) || 0),
      maxDiscountInr: input.maxDiscountInr && input.maxDiscountInr > 0 ? Number(input.maxDiscountInr) : null,
      usageLimit: input.usageLimit && input.usageLimit > 0 ? Math.floor(input.usageLimit) : null,
      perCustomerLimit: input.perCustomerLimit && input.perCustomerLimit > 0 ? Math.floor(input.perCustomerLimit) : null,
      usedCount: existingUsedCount,
      categorySlugs: input.categorySlugs || [],
      expiresAt: input.expiresAt || null,
      isActive: Boolean(input.isActive),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: 'SAVE_COUPON',
      entityType: 'coupon',
      entityId: code,
      summary: `Saved coupon ${code} (${input.discountType} ${input.discountValue})`,
    });
    return code;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `coupons/${code}`);
  }
}

export async function deleteCouponAdmin(code: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'coupons', code));
    await recordAuditLog({
      action: 'DELETE_COUPON',
      entityType: 'coupon',
      entityId: code,
      summary: `Deleted coupon ${code}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `coupons/${code}`);
  }
}

export async function validateCouponForSubtotal(
  rawCode: string,
  subtotalInr: number
): Promise<{ valid: boolean; discountInr: number; coupon?: CouponRecord; message: string }> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) return { valid: false, discountInr: 0, message: 'Enter a coupon code.' };
  try {
    const snap = await getDoc(doc(db, 'coupons', code));
    if (!snap.exists()) return { valid: false, discountInr: 0, message: `Coupon "${code}" was not found or is inactive.` };
    const c = { id: snap.id, ...(snap.data() as Omit<CouponRecord, 'id'>) };
    if (!c.isActive) return { valid: false, discountInr: 0, message: `Coupon "${code}" is currently disabled.` };
    if (c.expiresAt && new Date(c.expiresAt).getTime() < Date.now()) {
      return { valid: false, discountInr: 0, message: `Coupon "${code}" has expired.` };
    }
    if (subtotalInr < (c.minOrderInr || 0)) {
      return { valid: false, discountInr: 0, message: `Add ₹${Math.ceil(c.minOrderInr - subtotalInr)} more to use "${code}".` };
    }
    if (c.usageLimit && c.usedCount >= c.usageLimit) {
      return { valid: false, discountInr: 0, message: `Coupon "${code}" has reached its usage limit.` };
    }
    const raw = c.discountType === 'percentage' ? Math.round((subtotalInr * c.discountValue) / 100) : c.discountValue;
    const capped = c.maxDiscountInr && c.maxDiscountInr > 0 ? Math.min(raw, c.maxDiscountInr) : raw;
    const discountInr = Math.max(0, Math.min(subtotalInr, Math.round(capped)));
    return { valid: true, discountInr, coupon: c, message: `Coupon "${code}" applied — you save ₹${discountInr}.` };
  } catch {
    return { valid: false, discountInr: 0, message: `Coupon "${code}" is invalid or unavailable.` };
  }
}

// ---------------------------------------------------------------------------
// Storefront Announcements
// ---------------------------------------------------------------------------
export async function fetchActiveAnnouncements(): Promise<AnnouncementRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'announcements'), where('isActive', '==', true), limit(20))
    );
    const now = Date.now();
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementRecord, 'id'>) }))
      .filter((a) => {
        if (a.startDate && new Date(a.startDate).getTime() > now) return false;
        if (a.endDate && new Date(a.endDate).getTime() < now) return false;
        return true;
      })
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));
  } catch {
    return [];
  }
}

export async function fetchAllAnnouncementsAdmin(): Promise<AnnouncementRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'announcements'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementRecord, 'id'>) }))
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'announcements');
  }
}

export async function saveAnnouncementAdmin(
  input: Omit<AnnouncementRecord, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateId('ann');
  try {
    await setDoc(doc(db, 'announcements', id), {
      title: input.title.trim().slice(0, 160),
      description: input.description.trim().slice(0, 800),
      imageUrl: (input.imageUrl || '').trim().slice(0, 800),
      linkUrl: (input.linkUrl || '').trim().slice(0, 400),
      location: input.location,
      priority: Number(input.priority) || 1,
      startDate: input.startDate || null,
      endDate: input.endDate || null,
      isActive: Boolean(input.isActive),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: existingId ? 'UPDATE_ANNOUNCEMENT' : 'CREATE_ANNOUNCEMENT',
      entityType: 'announcement',
      entityId: id,
      summary: `Saved announcement "${input.title}"`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `announcements/${id}`);
  }
}

export async function deleteAnnouncementAdmin(id: string, title: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', id));
    await recordAuditLog({
      action: 'DELETE_ANNOUNCEMENT',
      entityType: 'announcement',
      entityId: id,
      summary: `Deleted announcement "${title}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
  }
}

// ---------------------------------------------------------------------------
// Customer Help & Support Inbox
// ---------------------------------------------------------------------------
export async function submitSupportTicket(params: {
  customerId?: string | null;
  customerName: string;
  email: string;
  phone: string;
  orderNumber?: string;
  category: SupportTicketCategory;
  subject: string;
  message: string;
}): Promise<string> {
  // Prefer rate-limited server endpoint (/api/support/create); send verified ID token when signed in
  try {
    const reqInit: RequestInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    };
    const res = auth.currentUser
      ? await fetchWithFreshFirebaseToken('/api/support/create', reqInit)
      : await fetch('/api/support/create', reqInit);
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const data = (await res.json()) as { ticketId?: string; error?: string; code?: string };
      if (res.ok && data.ticketId) return data.ticketId;
      if (res.status !== 404 && res.status !== 503 && data.code !== 'CONFIG_MISSING') {
        throw new Error(data.error || 'Unable to submit your query.');
      }
    }
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Too many') || err.message.includes('already received') || err.message.includes('valid'))) {
      throw err;
    }
  }

  const id = generateId('tkt');
  try {
    await setDoc(doc(db, 'supportTickets', id), {
      customerId: params.customerId || null,
      customerName: params.customerName.trim().slice(0, 120),
      email: params.email.trim().slice(0, 160),
      phone: params.phone.trim().slice(0, 20),
      ...(params.orderNumber?.trim() ? { orderNumber: params.orderNumber.trim().toUpperCase().slice(0, 40) } : {}),
      category: params.category,
      subject: params.subject.trim().slice(0, 160),
      message: params.message.trim().slice(0, 2500),
      status: 'open',
      adminReply: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export async function fetchMySupportTickets(uid: string): Promise<SupportTicketRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'supportTickets'), where('customerId', '==', uid), limit(40))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicketRecord, 'id'>) }));
  } catch {
    return [];
  }
}

export async function fetchAllSupportTicketsAdmin(): Promise<SupportTicketRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'supportTickets'), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicketRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'supportTickets');
  }
}

export async function updateSupportTicketAdmin(params: {
  id: string;
  status: SupportTicketStatus;
  adminReply?: string;
  internalNote?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  try {
    await updateDoc(doc(db, 'supportTickets', params.id), {
      status: params.status,
      ...(params.adminReply !== undefined ? { adminReply: params.adminReply.trim().slice(0, 2500) } : {}),
      ...(params.internalNote !== undefined ? { internalNote: params.internalNote.trim().slice(0, 1000) } : {}),
      repliedBy: (user.email || user.uid).slice(0, 160),
      repliedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: 'UPDATE_SUPPORT_TICKET',
      entityType: 'supportTicket',
      entityId: params.id,
      summary: `Updated ticket ${params.id} -> ${params.status}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${params.id}`);
  }
}

// ---------------------------------------------------------------------------
// Product Ratings & Reviews
// ---------------------------------------------------------------------------
export async function fetchVisibleProductReviews(productId: string): Promise<ProductReviewRecord[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'productReviews'),
        where('productId', '==', productId),
        where('status', '==', 'visible'),
        limit(100)
      )
    );
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductReviewRecord, 'id'>) }));
    list.sort((a, b) => {
      const aMs = (a.createdAt as { toMillis?: () => number } | null)?.toMillis?.() ?? 0;
      const bMs = (b.createdAt as { toMillis?: () => number } | null)?.toMillis?.() ?? 0;
      return bMs - aMs;
    });
    return list;
  } catch {
    return [];
  }
}

export function subscribeVisibleProductReviews(
  productId: string,
  onUpdate: (reviews: ProductReviewRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'productReviews'),
    where('productId', '==', productId),
    where('status', '==', 'visible'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductReviewRecord, 'id'>) }));
      list.sort((a, b) => {
        const aMs = (a.createdAt as { toMillis?: () => number } | null)?.toMillis?.() ?? 0;
        const bMs = (b.createdAt as { toMillis?: () => number } | null)?.toMillis?.() ?? 0;
        return bMs - aMs;
      });
      onUpdate(list);
    },
    (err) => {
      console.warn('Live product reviews listener failed:', err);
      onError?.(err);
    }
  );
}

export function subscribeVisibleProductReviewsSummary(
  onUpdate: (reviews: ProductReviewRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'productReviews'),
    where('status', '==', 'visible'),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductReviewRecord, 'id'>) })));
    },
    (err) => {
      console.warn('Live reviews summary listener failed:', err);
      onError?.(err);
    }
  );
}

export async function fetchEligibleDeliveredOrderForReview(
  uid: string,
  productId: string
): Promise<OrderRecord | null> {
  try {
    const orders = await fetchCustomerOrders(uid);
    return (
      orders.find(
        (o) =>
          o.orderStatus === 'delivered' &&
          (o.items || []).some((item) => item.productId === productId)
      ) || null
    );
  } catch {
    return null;
  }
}

export async function submitProductReview(params: {
  product: ProductRecord;
  orderId?: string | null;
  rating: number;
  title?: string;
  comment: string;
  customerName: string;
}): Promise<{ verifiedPurchase: boolean }> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to submit a product review.');
  const rating = Math.min(5, Math.max(1, Math.round(params.rating)));
  const comment = params.comment.trim();
  if (comment.length < 5) throw new Error('Please write at least a short review (5+ characters).');

  // Optional verified delivered-order check: any signed-in customer may review,
  // and verifiedPurchase is set to true strictly when backed by a delivered order.
  let verifiedOrderId: string | null = null;
  let verifiedPurchase = false;
  if (params.orderId && /^[a-zA-Z0-9_-]{1,128}$/.test(params.orderId)) {
    try {
      const orderSnap = await getDoc(doc(db, 'orders', params.orderId));
      if (orderSnap.exists()) {
        const orderData = orderSnap.data() as OrderRecord;
        const ownsDeliveredProduct =
          orderData.customerId === user.uid &&
          orderData.orderStatus === 'delivered' &&
          (orderData.items || []).some((item) => item.productId === params.product.id);
        if (ownsDeliveredProduct) {
          verifiedOrderId = params.orderId;
          verifiedPurchase = true;
        }
      }
    } catch {
      // Non-fatal: proceed as an unverified customer review if order lookup is unavailable.
    }
  }

  // Deterministic review ID prevents duplicate reviews per customer per product.
  const reviewId = `${params.product.id}_${user.uid}`;
  try {
    const existing = await getDoc(doc(db, 'productReviews', reviewId));
    if (existing.exists()) {
      throw new Error('You have already submitted a review for this product.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('already submitted')) throw err;
    // Ignore transient read denial on non-existent docs; create rule enforces uniqueness.
  }

  const rawName = (
    params.customerName ||
    user.displayName ||
    user.email?.split('@')[0] ||
    'Customer'
  ).trim();
  const safeCustomerName = rawName.length >= 2 ? rawName.slice(0, 120) : 'Customer';
  const safeTitle = (params.title || '').trim().slice(0, 140);

  const payload: Record<string, unknown> = {
    productId: params.product.id,
    productSlug: String(params.product.slug || params.product.id).slice(0, 160),
    productName: String(params.product.name || 'Product').slice(0, 160),
    customerId: user.uid,
    customerName: safeCustomerName,
    rating,
    comment: comment.slice(0, 1500),
    verifiedPurchase,
    status: 'visible',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (verifiedOrderId) {
    payload.orderId = verifiedOrderId;
  }
  if (safeTitle) {
    payload.title = safeTitle;
  }

  try {
    await setDoc(doc(db, 'productReviews', reviewId), payload);
    return { verifiedPurchase };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `productReviews/${reviewId}`);
  }
}

export async function fetchAllReviewsAdmin(): Promise<ProductReviewRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'productReviews'), limit(250)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductReviewRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'productReviews');
  }
}

export async function moderateReviewAdmin(
  reviewId: string,
  status: 'visible' | 'hidden' | 'flagged',
  adminNote = ''
): Promise<void> {
  try {
    await updateDoc(doc(db, 'productReviews', reviewId), {
      status,
      adminNote: adminNote.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: `REVIEW_${status.toUpperCase()}`,
      entityType: 'productReview',
      entityId: reviewId,
      summary: `Marked review ${reviewId} as ${status}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `productReviews/${reviewId}`);
  }
}

export async function replyToReviewAdmin(
  reviewId: string,
  replyText: string,
  repliedByLabel = 'FORM & FIT'
): Promise<void> {
  const cleaned = replyText.trim();
  if (!cleaned) {
    throw new Error('Please enter a reply before sending.');
  }
  if (cleaned.length > 600) {
    throw new Error('Reply must be 600 characters or fewer.');
  }
  const safeAuthor = (auth.currentUser?.displayName || auth.currentUser?.email || repliedByLabel || 'FORM & FIT')
    .trim()
    .slice(0, 160);
  try {
    await updateDoc(doc(db, 'productReviews', reviewId), {
      adminReply: cleaned,
      adminRepliedBy: safeAuthor,
      adminRepliedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: 'REVIEW_REPLY',
      entityType: 'productReview',
      entityId: reviewId,
      summary: `Published store-owner reply on review ${reviewId}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `productReviews/${reviewId}`);
  }
}

export async function deleteReviewAdmin(reviewId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'productReviews', reviewId));
    await recordAuditLog({
      action: 'DELETE_REVIEW',
      entityType: 'productReview',
      entityId: reviewId,
      summary: `Deleted review ${reviewId}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `productReviews/${reviewId}`);
  }
}

// ---------------------------------------------------------------------------
// Host CMS: Runway Models & Navigation Items
// ---------------------------------------------------------------------------
export async function fetchPublishedRunwayModels(): Promise<RunwayModelRecord[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'runwayModels'),
        where('isPublished', '==', true),
        where('isArchived', '==', false),
        limit(40)
      )
    );
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RunwayModelRecord, 'id'>) }));
    list.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    return list;
  } catch {
    return [];
  }
}

export async function fetchAllRunwayModelsAdmin(): Promise<RunwayModelRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'runwayModels'), limit(60)));
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RunwayModelRecord, 'id'>) }));
    list.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'runwayModels');
  }
}

export async function saveRunwayModelAdmin(
  input: Omit<RunwayModelRecord, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateId('rwm');
  const cleanItems: RunwayModelItem[] = (input.items || []).slice(0, 12).map((item, idx) => ({
    pinNumber: idx + 1,
    ...(item.productId ? { productId: item.productId.slice(0, 128) } : {}),
    ...(item.productSlug ? { productSlug: item.productSlug.slice(0, 140) } : {}),
    name: String(item.name || '').trim().slice(0, 120),
    category: String(item.category || 'Menswear').trim().slice(0, 60),
    image: String(item.image || '').trim().slice(0, 1000),
    ...(item.imageStoragePath ? { imageStoragePath: item.imageStoragePath.slice(0, 400) } : {}),
    ...(item.imageBucket ? { imageBucket: item.imageBucket.slice(0, 100) } : {}),
    ...(item.imageIsPrivateDraft !== undefined
      ? { imageIsPrivateDraft: Boolean(item.imageIsPrivateDraft) }
      : {}),
    description: String(item.description || '').trim().slice(0, 260),
    isNew: Boolean(item.isNew),
    outOfStock: Boolean(item.outOfStock),
    isPublished: item.isPublished === undefined ? true : Boolean(item.isPublished),
  }));

  const payload = {
    number: String(input.number || '01').trim().slice(0, 12),
    name: String(input.name || '').trim().slice(0, 120),
    alt: String(input.alt || input.name || 'Runway look').trim().slice(0, 240),
    modelImageUrl: String(input.modelImageUrl || '').trim().slice(0, 1000),
    ...(input.modelImageStoragePath
      ? { modelImageStoragePath: input.modelImageStoragePath.slice(0, 400) }
      : {}),
    ...(input.modelImageBucket ? { modelImageBucket: input.modelImageBucket.slice(0, 100) } : {}),
    ...(input.modelImageIsPrivateDraft !== undefined
      ? { modelImageIsPrivateDraft: Boolean(input.modelImageIsPrivateDraft) }
      : {}),
    editorialNote: String(input.editorialNote || '').trim().slice(0, 500),
    sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : 0,
    items: cleanItems,
    showDetails: input.showDetails === undefined ? true : Boolean(input.showDetails),
    isPublished: Boolean(input.isPublished),
    isArchived: Boolean(input.isArchived),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, 'runwayModels', id), payload);
    } else {
      await setDoc(doc(db, 'runwayModels', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    await recordAuditLog({
      action: existingId ? 'UPDATE_RUNWAY_MODEL' : 'CREATE_RUNWAY_MODEL',
      entityType: 'runwayModel',
      entityId: id,
      summary: `${existingId ? 'Updated' : 'Created'} runway model "${payload.name}" (${payload.isPublished ? 'published' : 'draft'})`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `runwayModels/${id}`);
  }
}

export async function deleteRunwayModelAdmin(id: string, name: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'runwayModels', id));
    await recordAuditLog({
      action: 'DELETE_RUNWAY_MODEL',
      entityType: 'runwayModel',
      entityId: id,
      summary: `Deleted runway model "${name}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `runwayModels/${id}`);
  }
}

// ---------------------------------------------------------------------------
// Host CMS: Custom "New Runway" Configurations (separate from Default Runway)
// ---------------------------------------------------------------------------
export async function fetchPublishedCustomRunwayById(id: string): Promise<CustomRunwayConfig | null> {
  if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) return null;
  try {
    const snap = await getDoc(doc(db, 'customRunways', id));
    if (!snap.exists()) return null;
    const data = snap.data() as Omit<CustomRunwayConfig, 'id'>;
    if (data.status !== 'published' || !Array.isArray(data.models) || data.models.length === 0) {
      return null;
    }
    return { id: snap.id, ...data };
  } catch {
    return null;
  }
}

export async function fetchAllCustomRunwaysAdmin(): Promise<CustomRunwayConfig[]> {
  try {
    const snap = await getDocs(query(collection(db, 'customRunways'), limit(40)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomRunwayConfig, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'customRunways');
  }
}

export async function saveCustomRunwayAdmin(
  input: Omit<CustomRunwayConfig, 'id' | 'createdAt' | 'updatedAt' | 'updatedBy'>,
  existingId?: string
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const id = existingId || generateId('rwy');
  const payload: Record<string, unknown> = {
    name: String(input.name || 'New Runway').trim().slice(0, 120),
    description: String(input.description || '').trim().slice(0, 600),
    status: input.status === 'published' ? 'published' : 'draft',
    spacing: Math.min(900, Math.max(120, Math.round(Number(input.spacing) || 340))),
    depth: Math.min(600, Math.max(0, Math.round(Number(input.depth) || 180))),
    autoplay: Boolean(input.autoplay),
    models: (input.models || []).slice(0, 20),
    updatedBy: (user.email || user.uid).slice(0, 160),
    updatedAt: serverTimestamp(),
  };

  if (Array.isArray(input.sections)) {
    payload.sections = input.sections.slice(0, 20).map((sec, idx) => ({
      id: String(sec.id || `sec_${idx + 1}`).slice(0, 64),
      title: String(sec.title || `Section ${idx + 1}`).trim().slice(0, 120),
      description: String(sec.description || '').trim().slice(0, 400),
      enabled: sec.enabled !== false,
      sortOrder: typeof sec.sortOrder === 'number' ? sec.sortOrder : idx + 1,
    }));
  }
  if (input.publishedFromId && /^[a-zA-Z0-9_-]+$/.test(input.publishedFromId)) {
    payload.publishedFromId = input.publishedFromId.slice(0, 128);
  }

  if (payload.status === 'published' && (payload.models as unknown[]).length === 0) {
    throw new Error('Add at least one runway model before publishing a custom runway.');
  }

  try {
    if (existingId) {
      await updateDoc(doc(db, 'customRunways', id), payload);
    } else {
      await setDoc(doc(db, 'customRunways', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    await recordAuditLog({
      action: existingId ? 'UPDATE_CUSTOM_RUNWAY' : 'CREATE_CUSTOM_RUNWAY',
      entityType: 'customRunway',
      entityId: id,
      summary: `${existingId ? 'Updated' : 'Created'} custom runway "${payload.name}" (${payload.status})`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `customRunways/${id}`);
  }
}

export async function deleteCustomRunwayAdmin(id: string, name: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'customRunways', id));
    await recordAuditLog({
      action: 'DELETE_CUSTOM_RUNWAY',
      entityType: 'customRunway',
      entityId: id,
      summary: `Deleted custom runway "${name}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `customRunways/${id}`);
  }
}

export async function updateCustomerProfile(
  uid: string,
  updates: { fullName: string; phone?: string }
): Promise<void> {
  const fullName = updates.fullName.trim().slice(0, 120);
  const phone = (updates.phone || '').trim().slice(0, 24);
  if (fullName.length < 1) throw new Error('Full name cannot be empty.');
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName,
      phone,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchVisibleNavigationItems(): Promise<NavigationItemRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'navigationItems'), where('isVisible', '==', true), limit(40))
    );
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NavigationItemRecord, 'id'>) }));
    list.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    return list;
  } catch {
    return [];
  }
}

export async function fetchAllNavigationItemsAdmin(): Promise<NavigationItemRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'navigationItems'), limit(60)));
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NavigationItemRecord, 'id'>) }));
    list.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'navigationItems');
  }
}

export async function saveNavigationItemAdmin(
  input: Omit<NavigationItemRecord, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateId('nav');
  const payload = {
    label: String(input.label || '').trim().slice(0, 60),
    href: String(input.href || '#home').trim().slice(0, 240),
    to: String(input.to || '/').trim().slice(0, 240),
    isRoute: Boolean(input.isRoute),
    sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : 0,
    isVisible: Boolean(input.isVisible),
    updatedAt: serverTimestamp(),
  };
  try {
    if (existingId) {
      await updateDoc(doc(db, 'navigationItems', id), payload);
    } else {
      await setDoc(doc(db, 'navigationItems', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    await recordAuditLog({
      action: existingId ? 'UPDATE_NAV_ITEM' : 'CREATE_NAV_ITEM',
      entityType: 'navigationItem',
      entityId: id,
      summary: `${existingId ? 'Updated' : 'Created'} nav link "${payload.label}"`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `navigationItems/${id}`);
  }
}

export async function deleteNavigationItemAdmin(id: string, label: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'navigationItems', id));
    await recordAuditLog({
      action: 'DELETE_NAV_ITEM',
      entityType: 'navigationItem',
      entityId: id,
      summary: `Deleted nav link "${label}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `navigationItems/${id}`);
  }
}

// ---------------------------------------------------------------------------
// Host CMS: Complete Homepage Management (Strict Draft vs Published Isolation)
// ---------------------------------------------------------------------------
function sanitizeCmsExtra(extra?: Record<string, string>): Record<string, string> | undefined {
  if (!extra || typeof extra !== 'object') return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(extra)) {
    const cleanKey = String(k).trim().slice(0, 60);
    if (!cleanKey) continue;
    out[cleanKey] = String(v ?? '').slice(0, 1200);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeCmsItem(item: HomepageCmsItem, idx: number): HomepageCmsItem {
  const cleanExtra = sanitizeCmsExtra(item.extra);
  return {
    id: String(item.id || generateId('item')).slice(0, 80),
    title: String(item.title || '').trim().slice(0, 160),
    ...(item.subtitle !== undefined ? { subtitle: String(item.subtitle || '').slice(0, 260) } : {}),
    ...(item.description !== undefined
      ? { description: String(item.description || '').slice(0, 800) }
      : {}),
    ...(item.label !== undefined ? { label: String(item.label || '').slice(0, 140) } : {}),
    ...(item.category !== undefined ? { category: String(item.category || '').slice(0, 180) } : {}),
    ...(item.tag !== undefined ? { tag: String(item.tag || '').slice(0, 60) } : {}),
    ...(item.imageUrl !== undefined ? { imageUrl: String(item.imageUrl || '').trim().slice(0, 1200) } : {}),
    ...(item.imageStoragePath ? { imageStoragePath: String(item.imageStoragePath).slice(0, 400) } : {}),
    ...(item.imageBucket ? { imageBucket: String(item.imageBucket).slice(0, 100) } : {}),
    ...(item.imageIsPrivateDraft !== undefined
      ? { imageIsPrivateDraft: Boolean(item.imageIsPrivateDraft) }
      : {}),
    ...(item.linkUrl !== undefined ? { linkUrl: String(item.linkUrl || '').trim().slice(0, 500) } : {}),
    ...(item.productId ? { productId: String(item.productId).slice(0, 128) } : {}),
    ...(item.productSlug ? { productSlug: String(item.productSlug).slice(0, 140) } : {}),
    isPublished: Boolean(item.isPublished),
    sortOrder: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : idx + 1,
    ...(cleanExtra ? { extra: cleanExtra } : {}),
  };
}

function sanitizeSectionContent(content: HomepageSectionContent): HomepageSectionContent {
  const cleanExtra = sanitizeCmsExtra(content.extra);
  const cleanItems = Array.isArray(content.items)
    ? content.items.slice(0, 40).map((it, idx) => sanitizeCmsItem(it, idx))
    : undefined;
  return {
    ...(content.eyebrow !== undefined ? { eyebrow: String(content.eyebrow || '').slice(0, 140) } : {}),
    ...(content.heading !== undefined ? { heading: String(content.heading || '').slice(0, 200) } : {}),
    ...(content.subtitle !== undefined ? { subtitle: String(content.subtitle || '').slice(0, 500) } : {}),
    ...(content.body !== undefined ? { body: String(content.body || '').slice(0, 2000) } : {}),
    ...(content.ctaLabel !== undefined ? { ctaLabel: String(content.ctaLabel || '').slice(0, 80) } : {}),
    ...(content.ctaHref !== undefined ? { ctaHref: String(content.ctaHref || '').slice(0, 500) } : {}),
    ...(content.secondaryCtaLabel !== undefined
      ? { secondaryCtaLabel: String(content.secondaryCtaLabel || '').slice(0, 80) }
      : {}),
    ...(content.secondaryCtaHref !== undefined
      ? { secondaryCtaHref: String(content.secondaryCtaHref || '').slice(0, 500) }
      : {}),
    ...(content.mediaUrl !== undefined ? { mediaUrl: String(content.mediaUrl || '').trim().slice(0, 1200) } : {}),
    ...(content.mediaStoragePath ? { mediaStoragePath: String(content.mediaStoragePath).slice(0, 400) } : {}),
    ...(content.mediaBucket ? { mediaBucket: String(content.mediaBucket).slice(0, 100) } : {}),
    ...(content.mediaIsPrivateDraft !== undefined
      ? { mediaIsPrivateDraft: Boolean(content.mediaIsPrivateDraft) }
      : {}),
    ...(content.videoUrl !== undefined ? { videoUrl: String(content.videoUrl || '').trim().slice(0, 1000) } : {}),
    ...(cleanExtra ? { extra: cleanExtra } : {}),
    ...(cleanItems ? { items: cleanItems } : {}),
  };
}

export async function fetchPublishedHomepageSections(): Promise<HomepagePublishedRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'homepagePublished'), limit(30)));
    return snap.docs.map((d) => d.data() as HomepagePublishedRecord);
  } catch {
    return [];
  }
}

export async function fetchAllHomepageDraftsAdmin(): Promise<HomepageDraftRecord[]> {
  try {
    await auth.authStateReady();
    const snap = await getDocs(query(collection(db, 'homepageDrafts'), limit(40)));
    const list = snap.docs.map((d) => d.data() as HomepageDraftRecord);
    list.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'homepageDrafts');
  }
}

export async function saveHomepageDraftAdmin(
  record: Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>
): Promise<void> {
  const user = auth.currentUser;
  const cleanDraft = sanitizeSectionContent(record.draft);
  const payload = {
    key: record.key,
    label: String(record.label || record.key).slice(0, 120),
    description: String(record.description || '').slice(0, 320),
    zone: record.zone,
    sortOrder: Number.isFinite(Number(record.sortOrder)) ? Number(record.sortOrder) : 0,
    isEnabled: Boolean(record.isEnabled),
    status: record.status,
    hasUnpublishedChanges: true,
    draft: cleanDraft,
    updatedBy: user?.email || user?.uid || 'admin',
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'homepageDrafts', record.key), payload, { merge: true });
    await recordAuditLog({
      action: 'SAVE_HOMEPAGE_DRAFT',
      entityType: 'homepageSection',
      entityId: record.key,
      summary: `Saved draft for homepage section "${payload.label}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `homepageDrafts/${record.key}`);
  }
}

/**
 * Promotes any private draft images referenced inside a section's draft content
 * from `form-fit-private-drafts` to `form-fit-media` before publishing.
 * Leaves already-public URLs and existing published assets completely untouched.
 */
async function promoteSectionDraftMedia(
  content: HomepageSectionContent
): Promise<HomepageSectionContent> {
  const next = structuredClone(content);

  if (next.mediaIsPrivateDraft && next.mediaStoragePath && !next.mediaStoragePath.startsWith('payment-qr/')) {
    const promoted = await promoteProductImageVisibility({
      storagePath: next.mediaStoragePath,
      direction: 'publish',
    });
    if (promoted.publicUrl) {
      next.mediaUrl = promoted.publicUrl;
      next.mediaBucket = promoted.bucket;
      next.mediaIsPrivateDraft = false;
    }
  }

  if (Array.isArray(next.items)) {
    const updatedItems: HomepageCmsItem[] = [];
    for (const item of next.items) {
      if (
        item.isPublished &&
        item.imageIsPrivateDraft &&
        item.imageStoragePath &&
        !item.imageStoragePath.startsWith('payment-qr/')
      ) {
        const promoted = await promoteProductImageVisibility({
          storagePath: item.imageStoragePath,
          direction: 'publish',
        });
        updatedItems.push({
          ...item,
          imageUrl: promoted.publicUrl || item.imageUrl,
          imageBucket: promoted.bucket,
          imageIsPrivateDraft: false,
        });
      } else {
        updatedItems.push(item);
      }
    }
    next.items = updatedItems;
  }

  return next;
}

export async function publishHomepageSectionAdmin(
  record: Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>
): Promise<HomepageSectionContent> {
  const user = auth.currentUser;
  const promotedContent = await promoteSectionDraftMedia(sanitizeSectionContent(record.draft));

  // Public snapshot contains ONLY explicitly published items (never private draft URLs or unpublished items).
  const publicContent: HomepageSectionContent = {
    ...promotedContent,
    ...(promotedContent.mediaIsPrivateDraft ? { mediaUrl: '', mediaStoragePath: undefined, mediaBucket: undefined } : {}),
    ...(Array.isArray(promotedContent.items)
      ? {
          items: promotedContent.items
            .filter((it) => it.isPublished === true)
            .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
            .map((it) =>
              it.imageIsPrivateDraft
                ? { ...it, imageUrl: '', imageStoragePath: undefined, imageBucket: undefined }
                : it
            ),
        }
      : {}),
  };

  try {
    await setDoc(doc(db, 'homepagePublished', record.key), {
      key: record.key,
      label: String(record.label || record.key).slice(0, 120),
      zone: record.zone,
      sortOrder: Number.isFinite(Number(record.sortOrder)) ? Number(record.sortOrder) : 0,
      isEnabled: Boolean(record.isEnabled),
      isPublished: true,
      content: sanitizeSectionContent(publicContent),
      publishedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(
      doc(db, 'homepageDrafts', record.key),
      {
        key: record.key,
        label: String(record.label || record.key).slice(0, 120),
        description: String(record.description || '').slice(0, 320),
        zone: record.zone,
        sortOrder: Number.isFinite(Number(record.sortOrder)) ? Number(record.sortOrder) : 0,
        isEnabled: Boolean(record.isEnabled),
        status: 'published',
        hasUnpublishedChanges: false,
        draft: sanitizeSectionContent(promotedContent),
        publishedAt: serverTimestamp(),
        updatedBy: user?.email || user?.uid || 'admin',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    await recordAuditLog({
      action: 'PUBLISH_HOMEPAGE_SECTION',
      entityType: 'homepageSection',
      entityId: record.key,
      summary: `Published homepage section "${record.label}" (${record.isEnabled ? 'visible' : 'hidden'})`,
    });

    return promotedContent;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `homepagePublished/${record.key}`);
  }
}

export async function unpublishHomepageSectionAdmin(
  record: Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>
): Promise<void> {
  const user = auth.currentUser;
  try {
    // Store an explicit unpublished/hidden state so public storefront hides it strictly (no fallback).
    await setDoc(doc(db, 'homepagePublished', record.key), {
      key: record.key,
      label: String(record.label || record.key).slice(0, 120),
      zone: record.zone,
      sortOrder: Number.isFinite(Number(record.sortOrder)) ? Number(record.sortOrder) : 0,
      isEnabled: false,
      isPublished: false,
      content: {},
      updatedAt: serverTimestamp(),
    });

    await setDoc(
      doc(db, 'homepageDrafts', record.key),
      {
        key: record.key,
        label: String(record.label || record.key).slice(0, 120),
        description: String(record.description || '').slice(0, 320),
        zone: record.zone,
        sortOrder: Number.isFinite(Number(record.sortOrder)) ? Number(record.sortOrder) : 0,
        isEnabled: false,
        status: 'draft',
        hasUnpublishedChanges: false,
        draft: sanitizeSectionContent(record.draft),
        updatedBy: user?.email || user?.uid || 'admin',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    await recordAuditLog({
      action: 'UNPUBLISH_HOMEPAGE_SECTION',
      entityType: 'homepageSection',
      entityId: record.key,
      summary: `Unpublished homepage section "${record.label}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `homepagePublished/${record.key}`);
  }
}

export async function reorderHomepageSectionsAdmin(
  ordered: Array<Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>>
): Promise<void> {
  const user = auth.currentUser;
  try {
    await auth.authStateReady();
    const batch = writeBatch(db);
    for (const entry of ordered) {
      batch.set(
        doc(db, 'homepageDrafts', entry.key),
        {
          key: entry.key,
          label: String(entry.label || entry.key).slice(0, 120),
          description: String(entry.description || '').slice(0, 320),
          zone: entry.zone,
          sortOrder: Number.isFinite(Number(entry.sortOrder)) ? Number(entry.sortOrder) : 0,
          isEnabled: Boolean(entry.isEnabled),
          status: entry.status === 'published' ? 'published' : 'draft',
          hasUnpublishedChanges: true,
          draft: sanitizeSectionContent(entry.draft || {}),
          updatedBy: user?.email || user?.uid || 'admin',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'homepageDrafts');
  }
}

export async function initializeHomepageCmsFromDefaults(
  defaults: Array<Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'>>
): Promise<void> {
  const existing = await fetchAllHomepageDraftsAdmin();
  const existingKeys = new Set(existing.map((d) => d.key));
  const user = auth.currentUser;

  for (const def of defaults) {
    if (existingKeys.has(def.key)) continue;
    const clean = sanitizeSectionContent(def.draft);
    await setDoc(doc(db, 'homepageDrafts', def.key), {
      ...def,
      draft: clean,
      updatedBy: user?.email || user?.uid || 'admin',
      updatedAt: serverTimestamp(),
      publishedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'homepagePublished', def.key), {
      key: def.key,
      label: def.label,
      zone: def.zone,
      sortOrder: def.sortOrder,
      isEnabled: def.isEnabled,
      isPublished: true,
      content: clean,
      publishedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await recordAuditLog({
    action: 'INITIALIZE_HOMEPAGE_CMS',
    entityType: 'homepageSection',
    entityId: 'all',
    summary: 'Initialized Homepage CMS sections from current live storefront content',
  });
}

/**
 * Safely moves a Draft-only public product image to `form-fit-private-drafts`
 * and updates referencing Draft product documents ONLY after verified promotion.
 */
export async function migrateDraftOnlyProductImageToPrivateAdmin(params: {
  storagePath: string;
  draftProducts: ProductRecord[];
}): Promise<{ bucket: string; storagePath: string; updatedProducts: number }> {
  const promoted = await promoteProductImageVisibility({
    storagePath: params.storagePath,
    direction: 'unpublish',
  });

  let updatedProducts = 0;
  for (const product of params.draftProducts) {
    if (product.isPublished) continue; // Safety guard: never mutate published products here.
    let changed = false;
    const nextImages = (product.images || []).map((img) => {
      const matches =
        img.storagePath === params.storagePath ||
        (Boolean(img.url) && img.url.includes(params.storagePath));
      if (!matches) return img;
      changed = true;
      return {
        ...img,
        url: '',
        storagePath: promoted.storagePath,
        bucket: promoted.bucket,
        isPrivateDraft: true,
      };
    });

    const primaryMatches =
      typeof product.primaryImageUrl === 'string' &&
      product.primaryImageUrl.includes(params.storagePath);
    if (changed || primaryMatches) {
      await updateDoc(doc(db, 'products', product.id), {
        images: nextImages,
        ...(primaryMatches ? { primaryImageUrl: '' } : {}),
        updatedAt: serverTimestamp(),
      });
      updatedProducts += 1;
    }
  }

  await recordAuditLog({
    action: 'MIGRATE_DRAFT_MEDIA_PRIVATE',
    entityType: 'mediaAsset',
    entityId: params.storagePath.slice(0, 128),
    summary: `Moved draft-only image "${params.storagePath}" to private draft bucket (${updatedProducts} product record(s) updated)`,
  });

  return {
    bucket: promoted.bucket,
    storagePath: promoted.storagePath,
    updatedProducts,
  };
}




