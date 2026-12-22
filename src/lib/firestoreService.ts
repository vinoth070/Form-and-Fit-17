import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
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
  getDownloadURL,
  ref,
  uploadBytesResumable,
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
import type {
  AdminInvitationRecord,
  AuditLogRecord,
  CartItemRecord,
  CategoryRecord,
  CustomerAddress,
  MediaAssetRecord,
  OrderItemSnapshot,
  OrderRecord,
  OrderStatus,
  OrderTimelineEvent,
  PaymentMethod,
  PaymentStatus,
  PaymentSubmissionRecord,
  ProductRecord,
  ShippingAddressSnapshot,
  SizeGuideRecord,
  StaffRoleRecord,
  StaffRoleType,
  StoreSettings,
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

export async function saveStoreSettings(settings: Partial<StoreSettings>): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to update store settings.');
  try {
    const current = await fetchStoreSettings();
    const merged: Record<string, unknown> = {
      whatsappNumber: (settings.whatsappNumber ?? current.whatsappNumber).replace(/\D/g, '').slice(0, 20) || '917358802188',
      phoneDisplay: (settings.phoneDisplay ?? current.phoneDisplay ?? '').slice(0, 30),
      upiId: (settings.upiId ?? current.upiId ?? '').slice(0, 120),
      payeeName: (settings.payeeName ?? current.payeeName ?? 'FORM & FIT').slice(0, 120),
      qrImageUrl: (settings.qrImageUrl ?? current.qrImageUrl ?? '').slice(0, 1000),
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
      storageQuotaBytes: Math.max(1024 * 1024, Number(settings.storageQuotaBytes ?? current.storageQuotaBytes) || DEFAULT_STORE_SETTINGS.storageQuotaBytes),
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
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductRecord, 'id'>) }));
  } catch (err) {
    console.warn('Published products load failed:', err);
    return [];
  }
}

export async function fetchAllProductsAdmin(): Promise<ProductRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'products'), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductRecord, 'id'>) }));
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
      return { product: { id: d.id, ...(d.data() as Omit<ProductRecord, 'id'>) } };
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
    return { id: snap.id, ...(snap.data() as Omit<ProductRecord, 'id'>) };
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

  const images = (input.images || []).slice(0, 12).map((img, i) => ({
    url: img.url.slice(0, 1000),
    storagePath: (img.storagePath || img.url).slice(0, 400),
    alt: (img.alt || input.name).slice(0, 200),
    isPrimary: Boolean(img.isPrimary),
    sortOrder: i,
    sizeBytes: Math.max(0, Number(img.sizeBytes) || 0),
    mimeType: (img.mimeType || 'image/jpeg').slice(0, 80),
  }));
  const primaryImg = images.find((i) => i.isPrimary) || images[0];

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
    primaryImageUrl: (primaryImg?.url || input.primaryImageUrl || '').slice(0, 1000),
    isPublished: Boolean(input.isPublished),
    isFeatured: Boolean(input.isFeatured),
    isNewArrival: Boolean(input.isNewArrival),
    isTrending: Boolean(input.isTrending),
    isArchived: Boolean(input.isArchived),
    isSeedDraft: Boolean(input.isSeedDraft && !input.isPublished),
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
export async function uploadPublicImage(params: {
  file: File;
  folder: 'product-media' | 'store-public-assets' | 'category-media';
  ownerId: string;
  onProgress?: (pct: number) => void;
  quotaBytes: number;
  usedBytes: number;
}): Promise<{ url: string; storagePath: string; sizeBytes: number; mimeType: string; assetId: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  if (params.file.size > 10 * 1024 * 1024) {
    throw new Error('File exceeds 10 MB maximum upload limit.');
  }
  if (params.usedBytes >= params.quotaBytes) {
    throw new Error('Configured storage quota is full (100%). Delete unused assets before uploading.');
  }

  const compressed = await compressImageFile(params.file);
  if (params.usedBytes + compressed.blob.size > params.quotaBytes) {
    throw new Error('Upload would exceed configured storage quota. Free space first.');
  }

  const ext = compressed.mimeType === 'image/png' ? 'png' : 'webp';
  const safeName = slugify(params.file.name.replace(/\.[^/.]+$/, '')) || 'image';
  const storagePath = `${params.folder}/${params.ownerId}/${Date.now()}-${safeName}.${ext}`;
  const storageRef = ref(storage, storagePath);

  await new Promise<void>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, compressed.blob, {
      contentType: compressed.mimeType,
      cacheControl: 'public, max-age=31536000, immutable',
    });
    task.on(
      'state_changed',
      (snap) => {
        const pct = snap.totalBytes > 0 ? Math.round((snap.bytesTransferred / snap.totalBytes) * 100) : 0;
        params.onProgress?.(pct);
      },
      (error) => reject(error),
      () => resolve()
    );
  });

  const url = await getDownloadURL(storageRef);
  const assetId = generateId('asset');
  await setDoc(doc(db, 'mediaAssets', assetId), {
    bucket: FIREBASE_STORAGE_BUCKET || 'default',
    storagePath,
    publicUrl: url,
    ownerType: params.folder === 'store-public-assets' ? 'qr' : params.folder === 'category-media' ? 'category' : 'product',
    ownerId: params.ownerId.slice(0, 128),
    fileName: `${safeName}.${ext}`.slice(0, 200),
    fileSizeBytes: compressed.blob.size,
    mimeType: compressed.mimeType,
    uploadedBy: (user.email || user.uid).slice(0, 160),
    createdAt: serverTimestamp(),
  });

  await recordAuditLog({
    action: 'UPLOAD_MEDIA',
    entityType: 'mediaAsset',
    entityId: assetId,
    summary: `Uploaded ${safeName}.${ext} (${compressed.blob.size} bytes)`,
  });

  return {
    url,
    storagePath,
    sizeBytes: compressed.blob.size,
    mimeType: compressed.mimeType,
    assetId,
  };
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
  // Check if any product or store setting currently references this URL/path
  const [prodSnap, settingsSnap] = await Promise.all([
    getDocs(query(collection(db, 'products'), limit(200))),
    getDoc(doc(db, 'settings', 'store')),
  ]);

  const activeRefs: string[] = [];
  for (const d of prodSnap.docs) {
    const p = d.data() as ProductRecord;
    const hit =
      p.primaryImageUrl === asset.publicUrl ||
      (p.images || []).some((img) => img.storagePath === asset.storagePath || img.url === asset.publicUrl);
    if (hit) activeRefs.push(p.name);
  }
  if (settingsSnap.exists()) {
    const s = settingsSnap.data() as StoreSettings;
    if (s.qrStoragePath === asset.storagePath || s.qrImageUrl === asset.publicUrl) {
      activeRefs.push('Store Payment QR');
    }
  }
  if (activeRefs.length > 0) {
    throw new Error(`This image is currently referenced by: ${activeRefs.join(', ')}. Replace or unlink it first.`);
  }

  // Delete from storage first (only if it is a storage object path, not a static public asset)
  if (!asset.storagePath.startsWith('/')) {
    await deleteObject(ref(storage, asset.storagePath));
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
}): Promise<OrderRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to place an order.');
  if (params.cartItems.length === 0) throw new Error('Your cart is empty.');

  // Idempotency guard: prevent duplicate orders from repeated taps
  const existingSnap = await getDocs(
    query(
      collection(db, 'orders'),
      where('customerId', '==', user.uid),
      where('idempotencyKey', '==', params.idempotencyKey),
      limit(1)
    )
  );
  if (!existingSnap.empty) {
    const d = existingSnap.docs[0];
    return { id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) };
  }

  const settings = await fetchStoreSettings();
  const orderId = generateId('ord');
  const publicOrderNumber = generateOrderNumber();

  try {
    const createdOrder = await runTransaction(db, async (tx) => {
      const items: OrderItemSnapshot[] = [];
      let subtotalInr = 0;

      for (const ci of params.cartItems) {
        const prodRef = doc(db, 'products', ci.productId);
        const prodSnap = await tx.get(prodRef);
        if (!prodSnap.exists()) {
          throw new Error('One of the items in your cart is no longer available.');
        }
        const prod = prodSnap.data() as ProductRecord;
        if (!prod.isPublished || prod.isArchived) {
          throw new Error(`"${prod.name}" is currently unavailable.`);
        }
        if (prod.priceInr <= 0) {
          throw new Error(`"${prod.name}" does not have a confirmed price yet.`);
        }
        const variant = (prod.variants || []).find((v) => v.size === ci.size);
        const availableStock = variant ? variant.stock : prod.stockQuantity;
        if (ci.quantity < 1 || ci.quantity > availableStock) {
          throw new Error(`Only ${availableStock} left for "${prod.name}" (Size ${ci.size}).`);
        }

        const unitPriceInr = Number(prod.priceInr);
        const lineTotalInr = unitPriceInr * ci.quantity;
        subtotalInr += lineTotalInr;

        items.push({
          productId: ci.productId,
          name: prod.name,
          slug: prod.slug,
          imageUrl: prod.primaryImageUrl || prod.images?.[0]?.url || '',
          size: ci.size,
          color: ci.color || prod.color || '',
          unitPriceInr,
          quantity: ci.quantity,
          lineTotalInr,
        });
      }

      const qualifiesFree =
        (settings.freeShippingAboveInr || 0) > 0 && subtotalInr >= (settings.freeShippingAboveInr || 0);
      const shippingFeeInr = qualifiesFree ? 0 : Math.max(0, Number(settings.shippingFeeInr) || 0);
      const discountInr = 0;
      const totalInr = subtotalInr + shippingFeeInr - discountInr;

      const orderDoc = {
        publicOrderNumber,
        idempotencyKey: params.idempotencyKey,
        customerId: user.uid,
        customerName: params.customerName.trim().slice(0, 120),
        customerEmail: params.customerEmail.trim().slice(0, 160),
        customerPhone: params.customerPhone.trim().slice(0, 20),
        shippingAddress: params.shippingAddress,
        items,
        subtotalInr,
        shippingFeeInr,
        discountInr,
        totalInr,
        currency: 'INR' as const,
        paymentMethod: params.paymentMethod,
        paymentStatus: params.paymentMethod === 'upi_qr' ? ('instructions_shown' as const) : ('not_started' as const),
        orderStatus: 'placed' as const,
        customerNote: (params.customerNote || '').trim().slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(doc(db, 'orders', orderId), orderDoc);

      const evId = generateId('ev');
      tx.set(doc(db, 'orders', orderId, 'timeline', evId), {
        orderId,
        oldStatus: 'new',
        newStatus: 'placed',
        message:
          params.paymentMethod === 'upi_qr'
            ? 'Order placed. Awaiting manual UPI payment & UTR submission.'
            : 'Order placed. Awaiting confirmation on WhatsApp.',
        visibleToCustomer: true,
        changedBy: user.email || user.uid,
        createdAt: serverTimestamp(),
      });

      return { id: orderId, ...orderDoc } as unknown as OrderRecord;
    });

    // Clear signed-in user's cart after confirmed order creation
    const cartSnap = await getDocs(collection(db, 'users', user.uid, 'cart'));
    if (!cartSnap.empty) {
      const b = writeBatch(db);
      cartSnap.docs.forEach((d) => b.delete(d.ref));
      await b.commit();
    }

    return createdOrder;
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
  }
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
  const utr = params.utrReference.trim().toUpperCase().slice(0, 64);
  if (utr.length < 6) {
    throw new Error('Please enter a valid UTR / UPI transaction reference (at least 6 characters).');
  }
  const amount = Number(params.submittedAmountInr);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Please enter the exact INR amount you transferred.');
  }

  const subId = generateId('pay');
  const amountMismatch = Math.abs(amount - params.order.totalInr) > 0.5;

  try {
    await setDoc(doc(db, 'paymentSubmissions', subId), {
      orderId: params.order.id,
      publicOrderNumber: params.order.publicOrderNumber,
      customerId: user.uid,
      method: params.order.paymentMethod,
      expectedAmountInr: params.order.totalInr,
      submittedAmountInr: amount,
      utrReference: utr,
      payerName: (params.payerName || '').trim().slice(0, 120),
      isDuplicateUtr: false,
      amountMismatch,
      verificationStatus: 'submitted',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'orders', params.order.id), {
      paymentStatus: 'reference_submitted',
      latestUtr: utr,
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'orders', params.order.id, 'timeline', generateId('ev')), {
      orderId: params.order.id,
      oldStatus: params.order.paymentStatus,
      newStatus: 'reference_submitted',
      message: `Payment reference submitted (${utr}) — awaiting manual verification by the store.`,
      visibleToCustomer: true,
      changedBy: user.email || user.uid,
      createdAt: serverTimestamp(),
    });

    return {
      id: subId,
      orderId: params.order.id,
      publicOrderNumber: params.order.publicOrderNumber,
      customerId: user.uid,
      method: params.order.paymentMethod,
      expectedAmountInr: params.order.totalInr,
      submittedAmountInr: amount,
      utrReference: utr,
      payerName: params.payerName,
      amountMismatch,
      verificationStatus: 'submitted',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `paymentSubmissions/${subId}`);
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

  try {
    await updateDoc(doc(db, 'orders', params.order.id), updates);

    if (params.orderStatus && params.orderStatus !== params.order.orderStatus || params.customerMessage?.trim()) {
      await setDoc(doc(db, 'orders', params.order.id, 'timeline', generateId('ev')), {
        orderId: params.order.id,
        oldStatus: params.order.orderStatus,
        newStatus: params.orderStatus || params.order.orderStatus,
        message: (params.customerMessage?.trim() || `Order status updated to ${params.orderStatus}.`).slice(0, 400),
        visibleToCustomer: true,
        changedBy: user.email || user.uid,
        createdAt: serverTimestamp(),
      });
    }

    await recordAuditLog({
      action: 'UPDATE_ORDER',
      entityType: 'order',
      entityId: params.order.id,
      summary: `Updated ${params.order.publicOrderNumber}${params.orderStatus ? ` -> ${params.orderStatus}` : ''}`,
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
