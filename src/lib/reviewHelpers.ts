import type { ProductRecord, ProductReviewRecord } from '../types/commerce';

/**
 * Approved quick-reply suggestions for store owners replying to customer reviews.
 * The FIRST item must remain "Thank you!". Selecting a chip ONLY fills the input;
 * the owner must explicitly review and click Send to publish.
 */
export const REVIEW_QUICK_REPLIES = [
  'Thank you!',
  'Thank you for your feedback.',
  'We appreciate your support.',
  'Thank you for shopping with FORM & FIT.',
  'Glad you liked it!',
  'We will look into this. Thank you for letting us know.',
  'We appreciate your suggestion.',
] as const;

export const MAX_REVIEW_REPLY_LENGTH = 600;
export const ACCEPTED_MEDIA_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
] as const;
export const MAX_MEDIA_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per-file limit

export interface RatingBreakdownRow {
  star: 5 | 4 | 3 | 2 | 1;
  count: number;
  percentage: number;
}

export interface ReviewRatingStats {
  total: number;
  average: number;
  rows: RatingBreakdownRow[];
}

export function computeReviewBreakdown(
  reviews: Array<Pick<ProductReviewRecord, 'rating'>>
): ReviewRatingStats {
  const valid = reviews.filter(
    (r) => typeof r.rating === 'number' && Number.isFinite(r.rating) && r.rating >= 1 && r.rating <= 5
  );
  const total = valid.length;
  const average =
    total > 0 ? valid.reduce((sum, r) => sum + Math.round(r.rating), 0) / total : 0;

  const stars: Array<5 | 4 | 3 | 2 | 1> = [5, 4, 3, 2, 1];
  const rows = stars.map((star) => {
    const count = valid.filter((r) => Math.round(r.rating) === star).length;
    const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
    return { star, count, percentage };
  });

  return { total, average, rows };
}

/**
 * Privacy-safe reviewer display name. Never exposes an email address or full phone number.
 */
export function formatReviewerDisplayName(rawName: string | undefined | null): string {
  const cleaned = (rawName || '').trim();
  if (!cleaned) return 'Customer';
  if (cleaned.includes('@')) {
    const local = cleaned.split('@')[0]?.trim() || 'Customer';
    return local.slice(0, 24);
  }
  if (/^\+?\d[\d\s-]{6,}$/.test(cleaned)) {
    return 'Verified Customer';
  }
  return cleaned.slice(0, 40);
}

/**
 * Filter products eligible for the "Available Products" carousel on PDP:
 * - Excludes current product
 * - Must be published and not archived
 * - Must genuinely be in stock (stockStatus !== 'out_of_stock' and stockQuantity > 0,
 *   or at least one available variant with positive stock)
 */
export function filterAvailableProducts(
  products: ProductRecord[],
  currentProduct: Pick<ProductRecord, 'id' | 'categoryId'>,
  maxItems = 12
): ProductRecord[] {
  const eligible = products.filter((p) => {
    if (p.id === currentProduct.id) return false;
    if (!p.isPublished || p.isArchived) return false;
    if (p.stockStatus === 'out_of_stock') return false;
    const variants = p.variants || [];
    if (variants.length > 0) {
      const hasInStockVariant = variants.some((v) => v.available && v.stock > 0);
      if (!hasInStockVariant) return false;
    } else if ((p.stockQuantity ?? 0) <= 0) {
      return false;
    }
    return true;
  });

  const sameCat = eligible.filter((p) => p.categoryId === currentProduct.categoryId);
  const otherCat = eligible.filter((p) => p.categoryId !== currentProduct.categoryId);
  return [...sameCat, ...otherCat].slice(0, maxItems);
}

export function validateReviewReplyText(text: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a reply before sending.' };
  }
  if (trimmed.length > MAX_REVIEW_REPLY_LENGTH) {
    return {
      ok: false,
      error: `Reply must be ${MAX_REVIEW_REPLY_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, value: trimmed };
}

export function validateMediaFileCandidate(file: {
  name: string;
  type: string;
  size: number;
}, maxBytes: number = MAX_MEDIA_FILE_BYTES): string | null {
  if (!ACCEPTED_MEDIA_MIME_TYPES.includes(file.type as (typeof ACCEPTED_MEDIA_MIME_TYPES)[number])) {
    return `Unsupported file type (${file.type || 'unknown'}). Use JPEG, PNG, WEBP, or AVIF.`;
  }
  if (file.size <= 0) {
    return `"${file.name}" is empty.`;
  }
  if (file.size > maxBytes) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    return `"${file.name}" (${mb} MB) exceeds the ${limitMb} MB per-file limit.`;
  }
  return null;
}

export function buildProductShareMessage(
  productName: string,
  canonicalUrl: string,
  formattedPrice?: string
): string {
  const priceSuffix = formattedPrice ? ` (${formattedPrice})` : '';
  return `Check out ${productName}${priceSuffix} at FORM & FIT: ${canonicalUrl}`;
}

export function buildWhatsAppShareUrl(shareText: string): string {
  return `https://wa.me/?text=${encodeURIComponent(shareText)}`;
}
