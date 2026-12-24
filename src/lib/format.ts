import type { OrderRecord, OrderStatus, PaymentStatus } from '../types/commerce';

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function generateOrderNumber(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const part1 = Array.from(bytes.slice(0, 4))
    .map((b) => chars[b % chars.length])
    .join('');
  const part2 = Array.from(bytes.slice(4, 8))
    .map((b) => chars[b % chars.length])
    .join('');
  return `FF-${part1}-${part2}`;
}

export function generateId(prefix = 'id'): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${hex}`;
}

export function safeTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const t = Date.parse(value);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof value === 'object' && value !== null) {
    if ('toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
      return (value as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in value && typeof (value as { seconds: number }).seconds === 'number') {
      return (value as { seconds: number }).seconds * 1000;
    }
  }
  return 0;
}

export function formatDateTime(value: unknown): string {
  const ms = safeTimestampMs(value);
  if (!ms) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function sanitizeDigits(input: string): string {
  return input.replace(/\D/g, '');
}

export function isValidIndianPhone(phone: string): boolean {
  const digits = sanitizeDigits(phone);
  if (digits.length === 10) return /^[6-9]\d{9}$/.test(digits);
  if (digits.length === 12 && digits.startsWith('91')) return /^[6-9]\d{9}$/.test(digits.slice(2));
  return false;
}

export function isValidIndianPin(pin: string): boolean {
  return /^\d{6}$/.test(pin.trim());
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function buildWhatsAppLink(whatsappDigits: string, message: string): string {
  const cleanDigits = sanitizeDigits(whatsappDigits) || '917358802188';
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;
}

export function buildOrderWhatsAppMessage(order: OrderRecord, baseOrigin?: string): string {
  const origin = (
    baseOrigin !== undefined
      ? baseOrigin
      : typeof window !== 'undefined'
      ? window.location.origin
      : ''
  ).replace(/\/+$/, '');

  const lines = order.items.map((item) => {
    const variantParts = [`Size: ${item.size}`];
    if (item.color) variantParts.push(`Variant: ${item.color}`);
    const baseLine = `• ${item.name} (${variantParts.join(', ')}) — Qty ${item.quantity} × ${formatInr(item.unitPriceInr)} = ${formatInr(item.lineTotalInr)}`;
    const altParts: string[] = [];
    if (Array.isArray(item.alterationTypes) && item.alterationTypes.length > 0) {
      altParts.push(item.alterationTypes.join(', '));
    }
    if (item.alterationNote?.trim()) {
      altParts.push(item.alterationNote.trim());
    }
    const altLine = altParts.length > 0 ? `\n  Alteration: ${altParts.join(' — ')}` : '';
    const safeSlug = (item.slug || '').trim();
    const linkLine =
      origin && safeSlug && /^[a-z0-9-]+$/i.test(safeSlug)
        ? `\n  Link: ${origin}/product/${safeSlug}`
        : '';
    return `${baseLine}${altLine}${linkLine}`;
  });

  const summaryLines = [
    `Subtotal: ${formatInr(order.subtotalInr)}`,
  ];
  if (order.discountInr > 0) {
    summaryLines.push(
      `Discount${order.couponCode ? ` (${order.couponCode})` : ''}: -${formatInr(order.discountInr)}`
    );
  }
  summaryLines.push(
    `Delivery Charges: ${order.shippingFeeInr > 0 ? formatInr(order.shippingFeeInr) : 'Free'}`
  );
  summaryLines.push(`Final Total: ${formatInr(order.totalInr)} (INR)`);

  const contactLines = [`Customer: ${order.customerName}`];
  if (order.customerPhone) contactLines.push(`Phone: ${order.customerPhone}`);
  if (order.customerEmail) contactLines.push(`Email: ${order.customerEmail}`);
  contactLines.push(`City: ${order.shippingAddress.city}, ${order.shippingAddress.state} - ${order.shippingAddress.postalCode}`);

  return [
    `FORM & FIT MEN'S WEAR`,
    `Order Reference: ${order.publicOrderNumber}`,
    ``,
    ...contactLines,
    ``,
    `Items:`,
    ...lines,
    ``,
    ...summaryLines,
    ...(order.alterationNote?.trim() ? [`Order Alteration Request: ${order.alterationNote.trim()}`] : []),
    `Payment Status: ${PAYMENT_STATUS_LABEL[order.paymentStatus]}`,
    ``,
    `Please confirm availability and share UPI payment details.`,
  ].join('\n');
}

export function buildUpiIntentUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  orderNumber: string;
}): string {
  const query = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: params.payeeName.trim() || 'FORM & FIT',
    am: params.amount.toFixed(2),
    cu: 'INR',
    tn: `Order ${params.orderNumber}`,
  });
  return `upi://pay?${query.toString()}`;
}

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  not_started: 'Awaiting Payment',
  instructions_shown: 'Payment Instructions Shown',
  pending_review: 'Pending Review',
  reference_submitted: 'Submitted — Awaiting Verification',
  under_review: 'Under Review',
  verified: 'Verified Paid',
  rejected: 'Rejected',
  refund_pending: 'Refund Pending',
  refunded: 'Refunded',
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  placed: 'Order Placed',
  accepted: 'Order Accepted',
  preparing: 'Preparing',
  shipped: 'Dispatched / Shipped',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export function paymentStatusColor(status: PaymentStatus): string {
  switch (status) {
    case 'verified':
      return 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300';
    case 'pending_review':
    case 'reference_submitted':
    case 'under_review':
      return 'border-amber-400/45 bg-amber-400/12 text-amber-200';
    case 'rejected':
      return 'border-rose-500/45 bg-rose-500/12 text-rose-300';
    case 'refund_pending':
    case 'refunded':
      return 'border-sky-400/40 bg-sky-400/12 text-sky-200';
    default:
      return 'border-[rgba(243,237,226,0.2)] bg-[#18181b] text-[#c7c0b3]';
  }
}

export function orderStatusColor(status: OrderStatus): string {
  switch (status) {
    case 'delivered':
      return 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300';
    case 'shipped':
    case 'out_for_delivery':
      return 'border-sky-400/45 bg-sky-400/12 text-sky-200';
    case 'accepted':
    case 'preparing':
      return 'border-[#d8c39a]/45 bg-[#d8c39a]/12 text-[#d8c39a]';
    case 'cancelled':
      return 'border-rose-500/45 bg-rose-500/12 text-rose-300';
    default:
      return 'border-[rgba(243,237,226,0.2)] bg-[#18181b] text-[#c7c0b3]';
  }
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): void {
  const escapeCell = (cell: unknown): string => {
    const str = cell === null || cell === undefined ? '' : String(cell);
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function compressImageFile(
  file: File,
  maxWidth = 1400,
  quality = 0.84
): Promise<{ blob: Blob; mimeType: string; width: number; height: number }> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
  if (!allowed.includes(file.type)) {
    throw new Error('Only JPEG, PNG, WEBP, and AVIF images are supported.');
  }
  // Preserve AVIF files as-is because browser canvas encoders frequently lack AVIF output support.
  if (file.type === 'image/avif') {
    return { blob: file, mimeType: 'image/avif', width: 0, height: 0 };
  }
  const bitmap = await createImageBitmap(file);
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const targetW = Math.max(1, Math.round(bitmap.width * scale));
  const targetH = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas image processing unavailable.');
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);
  bitmap.close();
  const outType = file.type === 'image/png' ? 'image/png' : 'image/webp';
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image compression failed.'))),
      outType,
      quality
    );
  });
  return { blob, mimeType: outType, width: targetW, height: targetH };
}

export function computeStockStatus(totalStock: number): 'in_stock' | 'low_stock' | 'out_of_stock' {
  if (totalStock <= 0) return 'out_of_stock';
  if (totalStock <= 5) return 'low_stock';
  return 'in_stock';
}
