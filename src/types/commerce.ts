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

export type PaymentStatus =
  | 'not_started'
  | 'instructions_shown'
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

export type VerificationStatus = 'submitted' | 'under_review' | 'verified' | 'rejected';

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
  totalInr: number;
  currency: 'INR';
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  customerNote?: string;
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
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface MediaAssetRecord {
  id: string;
  bucket: string;
  storagePath: string;
  publicUrl: string;
  ownerType: 'product' | 'qr' | 'category' | 'seed';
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
