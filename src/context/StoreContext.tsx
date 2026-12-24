import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { auth, BOOTSTRAPPED_OWNER_EMAIL, db, googleProvider, testConnection } from '../lib/firebase';
import {
  fetchPublicCategories,
  fetchPublishedProducts,
  fetchStoreSettings,
  subscribePublishedProducts,
  subscribeStoreSettings,
  subscribeVisibleProductReviewsSummary,
} from '../lib/firestoreService';
import { computeProductRatingMap, type ProductRatingSummary } from '../lib/format';
import { DEFAULT_STORE_SETTINGS } from '../lib/seedData';
import type {
  CartItemRecord,
  CategoryRecord,
  ProductRecord,
  StaffRoleType,
  StoreSettings,
  UserProfile,
  WishlistItemRecord,
} from '../types/commerce';

interface StoreContextValue {
  user: User | null;
  authReady: boolean;
  profile: UserProfile | null;
  staffRole: StaffRoleType | null;
  isOwner: boolean;
  isAdminOrOwner: boolean;
  canManageCatalogue: boolean;
  canManageOrders: boolean;
  isAnyStaff: boolean;

  settings: StoreSettings;
  categories: CategoryRecord[];
  products: ProductRecord[];
  ratingByProduct: Record<string, ProductRatingSummary>;
  catalogLoading: boolean;
  catalogError: string | null;
  refreshCatalog: () => Promise<void>;
  refreshSettings: () => Promise<void>;

  cart: CartItemRecord[];
  cartCount: number;
  wishlist: WishlistItemRecord[];
  wishlistCount: number;
  addToCart: (
    product: ProductRecord,
    size: string,
    quantity?: number,
    color?: string,
    alteration?: { types?: string[]; note?: string }
  ) => Promise<void>;
  updateCartQuantity: (itemId: string, quantity: number) => Promise<void>;
  updateCartAlteration: (itemId: string, alterationTypes: string[], alterationNote: string) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
  clearLocalCart: () => void;
  toggleWishlist: (product: ProductRecord) => Promise<void>;
  isInWishlist: (productId: string) => boolean;
  setProfileLocal: (next: Partial<UserProfile>) => void;

  signInGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  sendVerification: () => Promise<void>;
  logout: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const GUEST_CART_KEY = 'ff_guest_cart_v1';
const GUEST_WISH_KEY = 'ff_guest_wish_v1';

function readGuestJson<T>(key: string): T[] {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function safeSessionSet(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage access/quota errors in restricted iframe contexts
  }
}

function safeSessionRemove(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Ignore storage access errors in restricted iframe contexts
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRoleType | null>(null);

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [ratingByProduct, setRatingByProduct] = useState<Record<string, ProductRatingSummary>>({});
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItemRecord[]>(() => readGuestJson<CartItemRecord>(GUEST_CART_KEY));
  const [wishlist, setWishlist] = useState<WishlistItemRecord[]>(() =>
    readGuestJson<WishlistItemRecord>(GUEST_WISH_KEY)
  );

  const refreshSettings = useCallback(async () => {
    const s = await fetchStoreSettings();
    setSettings(s);
  }, []);

  const lastCatalogFetchRef = useRef<number>(0);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [cats, prods, s] = await Promise.all([
        fetchPublicCategories(),
        fetchPublishedProducts(),
        fetchStoreSettings(),
      ]);
      lastCatalogFetchRef.current = Date.now();
      setCategories(cats);
      setProducts(prods);
      setSettings(s);
    } catch {
      setCatalogError('Unable to load the latest catalogue right now. Please try again.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    testConnection();
    refreshCatalog();
  }, [refreshCatalog]);

  // Live single-document sync for store settings (payment QR, UPI ID, runway ON/OFF, announcements).
  useEffect(() => {
    const unsubscribe = subscribeStoreSettings((nextSettings) => {
      setSettings(nextSettings);
    });
    return () => unsubscribe();
  }, []);

  // Live sync for published products (price, stock status, newly published/unpublished items).
  useEffect(() => {
    const unsubscribe = subscribePublishedProducts((nextProducts) => {
      lastCatalogFetchRef.current = Date.now();
      setProducts(nextProducts);
      setCatalogLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Live sync for real product ratings derived strictly from visible productReviews.
  useEffect(() => {
    const unsubscribe = subscribeVisibleProductReviewsSummary((reviews) => {
      setRatingByProduct(computeProductRatingMap(reviews));
    });
    return () => unsubscribe();
  }, []);

  // Re-sync published catalogue when an open tab becomes visible again (throttled to >60s).
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastCatalogFetchRef.current > 60_000) {
        refreshCatalog();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [refreshCatalog]);

  // Sync user profile, staff role (incl. pending invitation acceptance), cart & wishlist
  useEffect(() => {
    let active = true;
    const safetyTimer = window.setTimeout(() => {
      if (active) setAuthReady(true);
    }, 5000);
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setStaffRole(null);
        setCart(readGuestJson<CartItemRecord>(GUEST_CART_KEY));
        setWishlist(readGuestJson<WishlistItemRecord>(GUEST_WISH_KEY));
        setAuthReady(true);
        return;
      }

      try {
        // Ensure customer profile doc exists
        const profRef = doc(db, 'users', nextUser.uid);
        const profSnap = await getDoc(profRef);
        if (profSnap.exists()) {
          setProfile(profSnap.data() as UserProfile);
        } else {
          const newProfile: UserProfile = {
            uid: nextUser.uid,
            fullName: (nextUser.displayName || nextUser.email?.split('@')[0] || 'Customer').slice(0, 120),
            email: (nextUser.email || '').slice(0, 160),
            photoUrl: (nextUser.photoURL || '').slice(0, 600),
          };
          await setDoc(profRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setProfile(newProfile);
        }

        // Check authoritative staff role
        const emailLower = (nextUser.email || '').toLowerCase();
        if (nextUser.emailVerified && emailLower === BOOTSTRAPPED_OWNER_EMAIL) {
          setStaffRole('owner');
        } else {
          const roleSnap = await getDoc(doc(db, 'staffRoles', nextUser.uid));
          if (roleSnap.exists() && roleSnap.data().isActive === true) {
            setStaffRole(roleSnap.data().role as StaffRoleType);
          } else if (nextUser.emailVerified && emailLower) {
            // Check pending invitation matching verified email
            try {
              const invSnap = await getDoc(doc(db, 'adminInvitations', emailLower));
              if (invSnap.exists()) {
                const inv = invSnap.data();
                if (inv.status === 'pending' && new Date(inv.expiresAt).getTime() > Date.now()) {
                  await setDoc(doc(db, 'staffRoles', nextUser.uid), {
                    uid: nextUser.uid,
                    email: emailLower,
                    role: inv.role,
                    isActive: true,
                    invitedBy: inv.invitedBy,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  await updateDoc(doc(db, 'adminInvitations', emailLower), {
                    status: 'accepted',
                    acceptedByUid: nextUser.uid,
                    updatedAt: serverTimestamp(),
                  });
                  setStaffRole(inv.role as StaffRoleType);
                } else {
                  setStaffRole(null);
                }
              } else {
                setStaffRole(null);
              }
            } catch {
              setStaffRole(null);
            }
          } else {
            setStaffRole(null);
          }
        }

        // Merge any temporary guest cart into Firestore cart
        const guestCart = readGuestJson<CartItemRecord>(GUEST_CART_KEY);
        if (guestCart.length > 0) {
          for (const g of guestCart) {
            const safeItemId = `${g.productId}_${g.size}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
            await setDoc(
              doc(db, 'users', nextUser.uid, 'cart', safeItemId),
              {
                productId: g.productId,
                slug: g.slug,
                size: g.size,
                color: g.color || '',
                quantity: Math.min(20, Math.max(1, g.quantity)),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          }
          safeSessionRemove(GUEST_CART_KEY);
        }

        const guestWish = readGuestJson<WishlistItemRecord>(GUEST_WISH_KEY);
        if (guestWish.length > 0) {
          for (const w of guestWish) {
            await setDoc(doc(db, 'users', nextUser.uid, 'wishlist', w.productId), {
              productId: w.productId,
              slug: w.slug,
              createdAt: serverTimestamp(),
            });
          }
          safeSessionRemove(GUEST_WISH_KEY);
        }

        const [cartSnap, wishSnap] = await Promise.all([
          getDocs(collection(db, 'users', nextUser.uid, 'cart')),
          getDocs(collection(db, 'users', nextUser.uid, 'wishlist')),
        ]);
        setCart(cartSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CartItemRecord, 'id'>) })));
        setWishlist(wishSnap.docs.map((d) => d.data() as WishlistItemRecord));
      } catch (err) {
        console.warn('Auth sync warning:', err);
      } finally {
        window.clearTimeout(safetyTimer);
        if (active) setAuthReady(true);
      }
    });
    return () => {
      active = false;
      window.clearTimeout(safetyTimer);
      unsub();
    };
  }, []);

  const addToCart = useCallback(
    async (
      product: ProductRecord,
      size: string,
      quantity = 1,
      color = '',
      alteration?: { types?: string[]; note?: string }
    ) => {
      const safeSize = size.trim() || 'Standard';
      const itemId = `${product.id}_${safeSize}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      const existing = cart.find((i) => i.id === itemId);
      const nextQty = Math.min(20, (existing?.quantity || 0) + quantity);
      const nextAltTypes = alteration?.types ?? existing?.alterationTypes ?? [];
      const nextAltNote = (alteration?.note ?? existing?.alterationNote ?? '').trim().slice(0, 400);

      if (user) {
        await setDoc(doc(db, 'users', user.uid, 'cart', itemId), {
          productId: product.id,
          slug: product.slug,
          size: safeSize,
          color: color || product.color || '',
          quantity: nextQty,
          ...(nextAltTypes.length > 0 ? { alterationTypes: nextAltTypes } : {}),
          ...(nextAltNote ? { alterationNote: nextAltNote } : {}),
          updatedAt: serverTimestamp(),
        });
      }

      setCart((prev) => {
        const next = prev.some((i) => i.id === itemId)
          ? prev.map((i) =>
              i.id === itemId
                ? { ...i, quantity: nextQty, alterationTypes: nextAltTypes, alterationNote: nextAltNote }
                : i
            )
          : [
              ...prev,
              {
                id: itemId,
                productId: product.id,
                slug: product.slug,
                size: safeSize,
                color: color || product.color || '',
                quantity: nextQty,
                ...(nextAltTypes.length > 0 ? { alterationTypes: nextAltTypes } : {}),
                ...(nextAltNote ? { alterationNote: nextAltNote } : {}),
              },
            ];
        if (!user) safeSessionSet(GUEST_CART_KEY, JSON.stringify(next));
        return next;
      });
    },
    [cart, user]
  );

  const updateCartQuantity = useCallback(
    async (itemId: string, quantity: number) => {
      const nextQty = Math.max(1, Math.min(20, Math.floor(quantity)));
      if (user) {
        await updateDoc(doc(db, 'users', user.uid, 'cart', itemId), {
          quantity: nextQty,
          updatedAt: serverTimestamp(),
        });
      }
      setCart((prev) => {
        const next = prev.map((i) => (i.id === itemId ? { ...i, quantity: nextQty } : i));
        if (!user) safeSessionSet(GUEST_CART_KEY, JSON.stringify(next));
        return next;
      });
    },
    [user]
  );

  const updateCartAlteration = useCallback(
    async (itemId: string, alterationTypes: string[], alterationNote: string) => {
      const cleanTypes = alterationTypes.slice(0, 6);
      const cleanNote = alterationNote.trim().slice(0, 400);
      if (user) {
        await updateDoc(doc(db, 'users', user.uid, 'cart', itemId), {
          alterationTypes: cleanTypes,
          alterationNote: cleanNote,
          updatedAt: serverTimestamp(),
        });
      }
      setCart((prev) => {
        const next = prev.map((i) =>
          i.id === itemId
            ? { ...i, alterationTypes: cleanTypes, alterationNote: cleanNote }
            : i
        );
        if (!user) safeSessionSet(GUEST_CART_KEY, JSON.stringify(next));
        return next;
      });
    },
    [user]
  );

  const setProfileLocal = useCallback((next: Partial<UserProfile>) => {
    setProfile((prev) => (prev ? { ...prev, ...next } : null));
  }, []);

  const removeFromCart = useCallback(
    async (itemId: string) => {
      if (user) {
        await deleteDoc(doc(db, 'users', user.uid, 'cart', itemId));
      }
      setCart((prev) => {
        const next = prev.filter((i) => i.id !== itemId);
        if (!user) safeSessionSet(GUEST_CART_KEY, JSON.stringify(next));
        return next;
      });
    },
    [user]
  );

  const clearLocalCart = useCallback(() => {
    setCart([]);
    safeSessionRemove(GUEST_CART_KEY);
  }, []);

  const toggleWishlist = useCallback(
    async (product: ProductRecord) => {
      const exists = wishlist.some((w) => w.productId === product.id);
      if (user) {
        const ref = doc(db, 'users', user.uid, 'wishlist', product.id);
        if (exists) await deleteDoc(ref);
        else await setDoc(ref, { productId: product.id, slug: product.slug, createdAt: serverTimestamp() });
      }
      setWishlist((prev) => {
        const next = exists
          ? prev.filter((w) => w.productId !== product.id)
          : [...prev, { productId: product.id, slug: product.slug }];
        if (!user) safeSessionSet(GUEST_WISH_KEY, JSON.stringify(next));
        return next;
      });
    },
    [user, wishlist]
  );

  const isInWishlist = useCallback(
    (productId: string) => wishlist.some((w) => w.productId === productId),
    [wishlist]
  );

  const signInGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpEmail = useCallback(async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: name.trim().slice(0, 120) });
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Verification email may be rate-limited or disabled in dev
    }
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const sendVerification = useCallback(async () => {
    if (auth.currentUser) await sendEmailVerification(auth.currentUser);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const value = useMemo<StoreContextValue>(() => {
    const isOwner = staffRole === 'owner';
    const isAdminOrOwner = staffRole === 'owner' || staffRole === 'admin';
    const canManageCatalogue = isAdminOrOwner || staffRole === 'catalogue_manager';
    const canManageOrders = isAdminOrOwner || staffRole === 'order_manager';
    const isAnyStaff = staffRole !== null;
    return {
      user,
      authReady,
      profile,
      staffRole,
      isOwner,
      isAdminOrOwner,
      canManageCatalogue,
      canManageOrders,
      isAnyStaff,
      settings,
      categories,
      products,
      ratingByProduct,
      catalogLoading,
      catalogError,
      refreshCatalog,
      refreshSettings,
      cart,
      cartCount: cart.reduce((s, i) => s + i.quantity, 0),
      wishlist,
      wishlistCount: wishlist.length,
      addToCart,
      updateCartQuantity,
      updateCartAlteration,
      removeFromCart,
      clearLocalCart,
      toggleWishlist,
      isInWishlist,
      setProfileLocal,
      signInGoogle,
      signInEmail,
      signUpEmail,
      resetPassword,
      sendVerification,
      logout,
    };
  }, [
    user,
    authReady,
    profile,
    staffRole,
    settings,
    categories,
    products,
    ratingByProduct,
    catalogLoading,
    catalogError,
    refreshCatalog,
    refreshSettings,
    cart,
    wishlist,
    addToCart,
    updateCartQuantity,
    updateCartAlteration,
    removeFromCart,
    clearLocalCart,
    toggleWishlist,
    isInWishlist,
    setProfileLocal,
    signInGoogle,
    signInEmail,
    signUpEmail,
    resetPassword,
    sendVerification,
    logout,
  ]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
