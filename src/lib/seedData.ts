import { BRAND, COLLECTION_IMAGES } from '../data/brand';
import type { CategoryRecord, ProductType, SizeGuideRecord, StoreSettings } from '../types/commerce';
import { slugify } from './format';
import { MAX_APP_STORAGE_BYTES } from './storageLimits';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  whatsappNumber: '917358802188',
  phoneDisplay: BRAND.phoneDisplay,
  upiId: '',
  payeeName: 'FORM & FIT',
  qrImageUrl: '',
  qrStoragePath: '',
  upiInstructions:
    'Scan the official FORM & FIT UPI QR code or tap Pay via UPI App. After transferring the exact order total, submit your 12-digit UTR/reference number below. Orders are verified manually before dispatch.',
  shippingFeeInr: 0,
  freeShippingAboveInr: 0,
  deliveryPolicy:
    'Delivery estimates are confirmed manually by the FORM & FIT team after payment verification. Contact us on WhatsApp for urgent dispatch requests.',
  returnPolicy:
    'Please review garment measurements before ordering. Contact FORM & FIT via WhatsApp with your order number for exchange eligibility questions. (Owner: review and customize this policy before launch.)',
  privacyPolicy:
    'FORM & FIT collects only the contact and delivery information required to process your order, confirm manual UPI payments, and provide order support. We do not collect card numbers, CVV, or banking passwords. (Owner: review and customize this policy before launch.)',
  termsPolicy:
    'All prices are listed in INR. Cash on Delivery is not available. Orders are confirmed only after manual verification of UPI payment by our store team. (Owner: review and customize these terms before launch.)',
  announcement: '',
  maintenanceMode: false,
  hoursLabel: BRAND.hoursLabel,
  address: BRAND.address,
  instagramUrl: BRAND.instagramUrl,
  whatsappGroupUrl: BRAND.whatsappGroupUrl,
  mapsUrl: BRAND.mapsUrl,
  storageQuotaBytes: MAX_APP_STORAGE_BYTES,
  runwayEnabled: true,
  activeRunwayMode: 'default',
  activeRunwayId: '',
};

export const INITIAL_CATEGORY_SEEDS: Array<Omit<CategoryRecord, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'cat_formal',
    name: 'Formal Wear',
    slug: 'formal-wear',
    description: 'Structured tailoring and refined silhouettes for sharp occasions.',
    imageUrl: COLLECTION_IMAGES[4]?.src || '',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'cat_casual',
    name: 'Casual Wear',
    slug: 'casual-wear',
    description: 'Crisp everyday button-downs, earth tones, and relaxed layers.',
    imageUrl: COLLECTION_IMAGES[0]?.src || '',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'cat_party',
    name: 'Party Wear',
    slug: 'party-wear',
    description: 'Botanical, paisley, and metallic evening edits.',
    imageUrl: COLLECTION_IMAGES[10]?.src || '',
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 'cat_shirts',
    name: 'Shirts',
    slug: 'shirts',
    description: 'Statement prints, textured weaves, and classic solids.',
    imageUrl: COLLECTION_IMAGES[15]?.src || '',
    sortOrder: 4,
    isActive: true,
  },
  {
    id: 'cat_trousers',
    name: 'Trousers',
    slug: 'trousers',
    description: 'Front-pleated tailored and relaxed drawstring trousers.',
    imageUrl: COLLECTION_IMAGES[4]?.src || '',
    sortOrder: 5,
    isActive: true,
  },
  {
    id: 'cat_jeans',
    name: 'Jeans & Denim',
    slug: 'jeans',
    description: 'Clean ivory and mid-wash denim foundations.',
    imageUrl: COLLECTION_IMAGES[2]?.src || '',
    sortOrder: 6,
    isActive: true,
  },
  {
    id: 'cat_ethnic',
    name: 'Ethnic / Festive',
    slug: 'ethnic-wear',
    description: 'Traditional gold-bordered veshti pairings and festive wear.',
    imageUrl: COLLECTION_IMAGES[11]?.src || '',
    sortOrder: 7,
    isActive: true,
  },
  {
    id: 'cat_accessories',
    name: 'Accessories',
    slug: 'accessories',
    description: 'Belts, wallets, eyewear, caps, and signature fragrances.',
    imageUrl: '/src/assets/images/accessory_leather_belt_1797924026688.jpg',
    sortOrder: 8,
    isActive: true,
  },
];

function inferProductMeta(item: (typeof COLLECTION_IMAGES)[number]): {
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  productType: ProductType;
} {
  if (item.categories.includes('ETHNIC / TRADITIONAL WEAR')) {
    return { categoryId: 'cat_ethnic', categorySlug: 'ethnic-wear', categoryName: 'Ethnic / Festive', productType: 'ethnic' };
  }
  if (item.categories.includes('PARTY WEAR')) {
    return { categoryId: 'cat_party', categorySlug: 'party-wear', categoryName: 'Party Wear', productType: 'shirt' };
  }
  if (item.categories.includes('FORMAL WEAR') && !item.categories.includes('SHIRTS')) {
    return { categoryId: 'cat_trousers', categorySlug: 'trousers', categoryName: 'Trousers', productType: 'trouser' };
  }
  if (item.categories.includes('TROUSERS') && !item.categories.includes('SHIRTS')) {
    return { categoryId: 'cat_trousers', categorySlug: 'trousers', categoryName: 'Trousers', productType: 'trouser' };
  }
  return { categoryId: 'cat_casual', categorySlug: 'casual-wear', categoryName: 'Casual Wear', productType: 'combo' };
}

export function buildDraftProductSeeds(ownerUid: string) {
  return COLLECTION_IMAGES.map((item) => {
    const meta = inferProductMeta(item);
    return {
      id: `seed_look_${String(item.id).padStart(2, '0')}`,
      slug: slugify(item.label),
      name: item.label,
      shortDescription: item.fabricNote,
      fullDescription: `${item.alt}. Imported as an unpublished draft from the original FORM & FIT lookbook photography. Confirm final product name, price in INR, fabric details, sizes, and stock before publishing.`,
      categoryId: meta.categoryId,
      categorySlug: meta.categorySlug,
      categoryName: meta.categoryName,
      productType: meta.productType,
      styleTags: item.categories.slice(0, 6),
      fabric: '',
      fit: '',
      color: '',
      colors: [],
      careInstructions: '',
      priceInr: 0,
      compareAtPriceInr: null,
      sku: `FF-DRAFT-${String(item.id).padStart(2, '0')}`,
      variants: [],
      stockQuantity: 0,
      stockStatus: 'out_of_stock' as const,
      images: [
        {
          url: item.src,
          storagePath: item.src,
          alt: item.alt,
          isPrimary: true,
          sortOrder: 0,
          mimeType: 'image/jpeg',
        },
      ],
      primaryImageUrl: item.src,
      isPublished: false,
      isFeatured: [11, 13, 5, 18].includes(item.id),
      isNewArrival: item.categories.includes('NEW ARRIVALS'),
      isTrending: item.categories.includes('TRENDING STYLES'),
      isArchived: false,
      isSeedDraft: true,
      createdBy: ownerUid,
    };
  });
}

export const INITIAL_SIZE_GUIDES: Array<Omit<SizeGuideRecord, 'updatedAt'>> = [
  {
    id: 'guide_shirts',
    productType: 'shirt',
    title: 'Shirts & Tops',
    unit: 'in',
    columns: ['Size', 'Chest', 'Neck', 'Shoulder', 'Length'],
    rows: [],
    notes: 'Please contact the store for garment-specific sizing help until exact measurements are added in Admin > Settings.',
  },
  {
    id: 'guide_bottoms',
    productType: 'trouser',
    title: 'Trousers & Denim',
    unit: 'in',
    columns: ['Size', 'Waist', 'Hip', 'Inseam'],
    rows: [],
    notes: 'Please contact the store for garment-specific sizing help until exact measurements are added in Admin > Settings.',
  },
  {
    id: 'guide_combos',
    productType: 'combo',
    title: 'Combo Sets',
    unit: 'in',
    columns: ['Size', 'Top Chest', 'Bottom Waist'],
    rows: [],
    notes: 'Please contact the store for sizing help on coordinated sets.',
  },
];
