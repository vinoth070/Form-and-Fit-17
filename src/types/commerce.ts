export type StaffRoleType = 'owner' | 'admin' | 'catalogue_manager' | 'order_manager';

export type ProductType =
  | 'shirt'
  | 'trouser'
  | 'jeans'
  | 'combo'
  | 'ethnic'
  | 'accessory'
  | 'footwear'
  | 'outerwear';

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export type PaymentMethod = 'whatsapp' | 'upi_qr';

export type StorageFolder = 'products' | 'payment-qr' | 'banners' | 'categories' | 'other' | 'trash';

export type AlterationOption =
  | 'Sleeve adjustment'
  | 'Side fitting'
  | 'Length adjustment'
  | 'Hem adjustment'
  | 'Other';

export const ALTERATION_OPTIONS: AlterationOption[] = [
  'Sleeve adjustment',
  'Side fitting',
  'Length adjustment',
  'Hem adjustment',
  'Other',
];

export type PaymentStatus =
  | 'not_started'
  | 'instructions_shown'
  | 'pending_review'
  | 'reference_submitted'
  | 'under_review'
  | 'verified'
  | 'rejected'
  | 'refund_pending'
  | 'refunded';

export type OrderStatus =
  | 'placed'
  | 'accepted'
  | 'preparing'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type VerificationStatus = 'pending_review' | 'submitted' | 'under_review' | 'verified' | 'rejected';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  photoUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffRoleRecord {
  uid: string;
  email: string;
  role: StaffRoleType;
  isActive: boolean;
  invitedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminInvitationRecord {
  id: string;
  email: string;
  role: Exclude<StaffRoleType, 'owner'>;
  status: 'pending' | 'accepted' | 'revoked';
  invitedBy: string;
  expiresAt: string;
  acceptedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerAddress {
  id: string;
  uid: string;
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  district: string;
  state: string;
  postalCode: string;
  deliveryInstructions?: string;
  isDefault: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductImage {
  url: string;
  storagePath: string;
  alt: string;
  isPrimary: boolean;
  sortOrder: number;
  sizeBytes?: number;
  mimeType?: string;
  bucket?: string;
  isPrivateDraft?: boolean;
}

export interface ProductVariant {
  size: string;
  stock: number;
  available: boolean;
  sku?: string;
}

export interface ProductRecord {
  id: string;
  slug: string;
  name: string;
  shortDescription?: string;
  fullDescription?: string;
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  productType: ProductType;
  styleTags?: string[];
  fabric?: string;
  fit?: string;
  color?: string;
  colors?: string[];
  careInstructions?: string;
  priceInr: number;
  compareAtPriceInr?: number | null;
  sku?: string;
  variants?: ProductVariant[];
  stockQuantity: number;
  stockStatus: StockStatus;
  images?: ProductImage[];
  primaryImageUrl?: string;
  isPublished: boolean;
  isFeatured: boolean;
  isNewArrival: boolean;
  isTrending: boolean;
  isArchived: boolean;
  isSeedDraft?: boolean;
  visiblePages?: string[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SizeGuideRecord {
  id: string;
  productType: string;
  title: string;
  unit: 'in' | 'cm';
  columns: string[];
  rows: Array<Record<string, string | number>>;
  notes?: string;
  updatedAt?: unknown;
}

export interface CartItemRecord {
  id: string;
  productId: string;
  slug: string;
  size: string;
  color?: string;
  quantity: number;
  alterationTypes?: string[];
  alterationNote?: string;
  updatedAt?: unknown;
}

export interface WishlistItemRecord {
  productId: string;
  slug: string;
  createdAt?: unknown;
}

export interface OrderItemSnapshot {
  productId: string;
  name: string;
  slug: string;
  imageUrl: string;
  size: string;
  color?: string;
  unitPriceInr: number;
  quantity: number;
  lineTotalInr: number;
  alterationTypes?: string[];
  alterationNote?: string;
}

export interface ShippingAddressSnapshot {
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  district: string;
  state: string;
  postalCode: string;
  deliveryInstructions?: string;
}

export interface OrderRecord {
  id: string;
  publicOrderNumber: string;
  idempotencyKey: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: ShippingAddressSnapshot;
  items: OrderItemSnapshot[];
  subtotalInr: number;
  shippingFeeInr: number;
  discountInr: number;
  couponCode?: string;
  totalInr: number;
  currency: 'INR';
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  customerNote?: string;
  alterationNote?: string;
  stockRestored?: boolean;
  estimatedDeliveryText?: string;
  trackingCarrier?: string;
  trackingNumber?: string;
  adminNote?: string;
  rejectionReason?: string;
  cancelReason?: string;
  latestUtr?: string;
  hasDuplicateUtr?: boolean;
  hasAmountMismatch?: boolean;
  verifiedBy?: string;
  verifiedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTimelineEvent {
  id: string;
  orderId: string;
  oldStatus: string;
  newStatus: string;
  message: string;
  visibleToCustomer: boolean;
  changedBy: string;
  createdAt?: unknown;
}

export interface PaymentSubmissionRecord {
  id: string;
  orderId: string;
  publicOrderNumber: string;
  customerId: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  method: PaymentMethod;
  expectedAmountInr: number;
  submittedAmountInr: number;
  utrReference: string;
  payerName?: string;
  isDuplicateUtr?: boolean;
  amountMismatch?: boolean;
  verificationStatus: VerificationStatus;
  reviewedBy?: string;
  reviewedAt?: unknown;
  reviewNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreSettings {
  whatsappNumber: string;
  phoneDisplay?: string;
  upiId?: string;
  payeeName?: string;
  qrImageUrl?: string;
  qrStoragePath?: string;
  upiInstructions?: string;
  shippingFeeInr: number;
  freeShippingAboveInr?: number;
  deliveryPolicy?: string;
  returnPolicy?: string;
  privacyPolicy?: string;
  termsPolicy?: string;
  announcement?: string;
  maintenanceMode: boolean;
  hoursLabel?: string;
  address?: string;
  instagramUrl?: string;
  whatsappGroupUrl?: string;
  mapsUrl?: string;
  storageQuotaBytes: number;
  runwayEnabled?: boolean;
  activeRunwayMode?: 'default' | 'custom';
  activeRunwayId?: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface MediaAssetRecord {
  id: string;
  bucket: string;
  storagePath: string;
  publicUrl: string;
  ownerType: 'product' | 'qr' | 'category' | 'banner' | 'seed' | 'other';
  ownerId?: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  uploadedBy: string;
  createdAt?: unknown;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt?: unknown;
}

export interface CouponRecord {
  id: string;
  code: string;
  description?: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderInr: number;
  maxDiscountInr?: number | null;
  usageLimit?: number | null;
  perCustomerLimit?: number | null;
  usedCount: number;
  categorySlugs?: string[];
  expiresAt?: string | null;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  description: string;
  imageUrl?: string;
  linkUrl?: string;
  location: 'top_banner' | 'storefront';
  priority: number;
  startDate?: string | null;
  endDate?: string | null;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SupportTicketCategory =
  | 'order'
  | 'payment'
  | 'delivery'
  | 'product'
  | 'return'
  | 'website'
  | 'other';

export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface SupportTicketRecord {
  id: string;
  customerId?: string | null;
  customerName: string;
  email: string;
  phone: string;
  orderNumber?: string;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminReply?: string;
  internalNote?: string;
  repliedBy?: string;
  repliedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductReviewRecord {
  id: string;
  productId: string;
  productSlug: string;
  productName: string;
  orderId?: string;
  customerId: string;
  customerName: string;
  rating: number;
  title?: string;
  comment: string;
  verifiedPurchase: boolean;
  status: 'visible' | 'hidden' | 'flagged';
  adminNote?: string;
  adminReply?: string;
  adminRepliedBy?: string;
  adminRepliedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RunwayModelItem {
  pinNumber: number;
  productId?: string;
  productSlug?: string;
  name: string;
  category: string;
  image: string;
  imageStoragePath?: string;
  imageBucket?: string;
  imageIsPrivateDraft?: boolean;
  description?: string;
  isNew?: boolean;
  outOfStock?: boolean;
  isPublished?: boolean;
}

export interface RunwayModelRecord {
  id: string;
  number: string;
  name: string;
  alt: string;
  modelImageUrl: string;
  modelImageStoragePath?: string;
  modelImageBucket?: string;
  modelImageIsPrivateDraft?: boolean;
  editorialNote?: string;
  sortOrder: number;
  items: RunwayModelItem[];
  showDetails?: boolean;
  isPublished: boolean;
  isArchived: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomRunwayPin {
  pinNumber: number;
  productId?: string;
  productSlug?: string;
  name: string;
  category: string;
  image: string;
  imageStoragePath?: string;
  imageBucket?: string;
  imageIsPrivateDraft?: boolean;
  description?: string;
  xPercent: number;
  yPercent: number;
  isPublished?: boolean;
}

export interface CustomRunwaySection {
  id: string;
  title: string;
  description?: string;
  enabled: boolean;
  sortOrder: number;
}

export interface CustomRunwayModel {
  id: string;
  sectionId?: string;
  enabled?: boolean;
  number: string;
  name: string;
  alt: string;
  description?: string;
  modelImageUrl: string;
  modelImageStoragePath?: string;
  modelImageBucket?: string;
  modelImageIsPrivateDraft?: boolean;
  showDetails?: boolean;
  sortOrder: number;
  pins: CustomRunwayPin[];
}

export interface CustomRunwayConfig {
  id: string;
  name: string;
  description?: string;
  status: 'draft' | 'published';
  spacing: number;
  depth: number;
  autoplay: boolean;
  sections?: CustomRunwaySection[];
  models: CustomRunwayModel[];
  publishedFromId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface NavigationItemRecord {
  id: string;
  label: string;
  href: string;
  to: string;
  isRoute: boolean;
  sortOrder: number;
  isVisible: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type HomepageSectionKey =
  | 'announcement_bar'
  | 'header'
  | 'runway'
  | 'typographic_story'
  | 'featured_collections'
  | 'fashion_discovery'
  | 'collection_gallery'
  | 'new_arrivals'
  | 'editorial_showcase'
  | 'accessories'
  | 'about'
  | 'store_experience'
  | 'visit'
  | 'contact'
  | 'app_install'
  | 'footer';

export interface HomepageCmsItem {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  label?: string;
  category?: string;
  tag?: string;
  imageUrl?: string;
  imageStoragePath?: string;
  imageBucket?: string;
  imageIsPrivateDraft?: boolean;
  linkUrl?: string;
  productId?: string;
  productSlug?: string;
  isPublished: boolean;
  sortOrder: number;
  extra?: Record<string, string>;
}

export interface HomepageSectionContent {
  eyebrow?: string;
  heading?: string;
  subtitle?: string;
  body?: string;
  ctaLabel?: string;
  ctaHref?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  mediaUrl?: string;
  mediaStoragePath?: string;
  mediaBucket?: string;
  mediaIsPrivateDraft?: boolean;
  videoUrl?: string;
  extra?: Record<string, string>;
  items?: HomepageCmsItem[];
}

export interface HomepageDraftRecord {
  key: HomepageSectionKey;
  label: string;
  description: string;
  zone: 'chrome' | 'body';
  sortOrder: number;
  isEnabled: boolean;
  status: 'draft' | 'published';
  hasUnpublishedChanges: boolean;
  draft: HomepageSectionContent;
  publishedAt?: unknown;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface HomepagePublishedRecord {
  key: HomepageSectionKey;
  label: string;
  zone: 'chrome' | 'body';
  sortOrder: number;
  isEnabled: boolean;
  isPublished: boolean;
  content: HomepageSectionContent;
  publishedAt?: unknown;
  updatedAt?: unknown;
}

