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

export function wrapGalleryIndex(index: number, length: number): number {
  if (!Number.isFinite(length) || length <= 0) return 0;
  return ((Math.trunc(index) % length) + length) % length;
}

export function escapeHtml(input: unknown): string {
  const s = input === null || input === undefined ? '' : String(input);
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface ProductRatingSummary {
  average: number;
  count: number;
}

export function computeProductRatingMap(
  reviews: Array<{ productId?: string; rating?: number; status?: string }>
): Record<string, ProductRatingSummary> {
  const acc: Record<string, { sum: number; count: number }> = {};
  for (const r of reviews) {
    if (r.status && r.status !== 'visible') continue;
    const pid = typeof r.productId === 'string' ? r.productId.trim() : '';
    const rating = Number(r.rating);
    if (!pid || !Number.isFinite(rating) || rating < 1 || rating > 5) continue;
    if (!acc[pid]) acc[pid] = { sum: 0, count: 0 };
    acc[pid].sum += rating;
    acc[pid].count += 1;
  }
  const out: Record<string, ProductRatingSummary> = {};
  for (const [pid, v] of Object.entries(acc)) {
    out[pid] = { average: v.sum / v.count, count: v.count };
  }
  return out;
}

export function buildOrdersPrintableHtml(
  orders: OrderRecord[],
  heading = 'FORM & FIT — Orders Report'
): string {
  const generated = escapeHtml(
    new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date())
  );
  const totalRevenue = orders.reduce((s, o) => s + (Number(o.totalInr) || 0), 0);

  const cards = orders
    .map((o) => {
      const addr = o.shippingAddress;
      const addrText = [
        addr?.addressLine1,
        addr?.addressLine2,
        addr?.city,
        addr?.district,
        addr?.state,
        addr?.postalCode,
      ]
        .filter(Boolean)
        .join(', ');
      const itemsHtml = (o.items || [])
        .map((it) => {
          const alt = [...(it.alterationTypes || []), it.alterationNote || '']
            .filter(Boolean)
            .join(' · ');
          return `<tr>
            <td>${escapeHtml(it.name)}${alt ? `<div class="sub">Alteration: ${escapeHtml(alt)}</div>` : ''}</td>
            <td>${escapeHtml(it.size || 'Standard')}</td>
            <td class="num">${escapeHtml(it.quantity)}</td>
            <td class="num">${escapeHtml(formatInr(it.unitPriceInr))}</td>
            <td class="num">${escapeHtml(formatInr(it.lineTotalInr))}</td>
          </tr>`;
        })
        .join('');
      return `<section class="order-card">
        <div class="order-head">
          <div>
            <h2>${escapeHtml(o.publicOrderNumber)}</h2>
            <p class="muted">${escapeHtml(formatDateTime(o.createdAt))} · ${escapeHtml(o.paymentMethod.replace(/_/g, ' ').toUpperCase())}</p>
          </div>
          <div class="badges">
            <span class="badge">${escapeHtml(PAYMENT_STATUS_LABEL[o.paymentStatus] || o.paymentStatus)}</span>
            <span class="badge">${escapeHtml(ORDER_STATUS_LABEL[o.orderStatus] || o.orderStatus)}</span>
          </div>
        </div>
        <div class="meta-grid">
          <div>
            <div class="label">Customer</div>
            <div>${escapeHtml(o.customerName)} · ${escapeHtml(o.customerPhone)}</div>
            ${o.customerEmail ? `<div class="muted">${escapeHtml(o.customerEmail)}</div>` : ''}
          </div>
          <div>
            <div class="label">Delivery Address</div>
            <div>${escapeHtml(addrText || '—')}</div>
            ${o.estimatedDeliveryText ? `<div class="muted">Est: ${escapeHtml(o.estimatedDeliveryText)}</div>` : ''}
          </div>
        </div>
        <table>
          <thead><tr><th>Item</th><th>Size</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Total</th></tr></thead>
          <tbody>${itemsHtml}</tbody>
        </table>
        <div class="totals">
          ${o.latestUtr ? `<div>UTR: <strong>${escapeHtml(o.latestUtr)}</strong></div>` : '<div></div>'}
          <div class="num">
            ${(o.discountInr || 0) > 0 ? `<span class="muted">Discount: −${escapeHtml(formatInr(o.discountInr))} · </span>` : ''}
            <span class="muted">Shipping: ${escapeHtml(formatInr(o.shippingFeeInr || 0))} · </span>
            <strong>Total: ${escapeHtml(formatInr(o.totalInr))}</strong>
          </div>
        </div>
        ${o.alterationNote ? `<div class="note"><strong>Order Alteration Note:</strong> ${escapeHtml(o.alterationNote)}</div>` : ''}
      </section>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(heading)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #161618; margin: 0; font-size: 11px; line-height: 1.4; }
  .doc-head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #161618; padding-bottom: 8px; margin-bottom: 14px; }
  .brand { font-size: 18px; font-weight: 700; letter-spacing: 0.14em; }
  .doc-sub { font-size: 10px; color: #555; letter-spacing: 0.08em; text-transform: uppercase; }
  .summary { font-size: 11px; color: #333; margin-bottom: 12px; }
  .order-card { border: 1px solid #d4d4d8; padding: 10px 12px; margin-bottom: 12px; page-break-inside: avoid; break-inside: avoid; }
  .order-head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #e4e4e7; padding-bottom: 6px; margin-bottom: 6px; }
  h2 { margin: 0; font-size: 13px; }
  p { margin: 2px 0 0; }
  .muted { color: #52525b; font-size: 10px; }
  .label { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #52525b; margin-bottom: 2px; }
  .badges { display: flex; gap: 6px; }
  .badge { border: 1px solid #a1a1aa; padding: 2px 6px; font-size: 9px; text-transform: uppercase; letter-spacing: 0.06em; }
  .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  th, td { border-bottom: 1px solid #e4e4e7; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { background: #f4f4f5; font-size: 9px; text-transform: uppercase; letter-spacing: 0.08em; }
  .num { text-align: right; white-space: nowrap; }
  .sub { font-size: 9.5px; color: #713f12; margin-top: 2px; }
  .totals { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; font-size: 11px; }
  .note { margin-top: 6px; padding: 5px 8px; background: #fafafa; border-left: 2px solid #854d0e; font-size: 10px; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
  <header class="doc-head">
    <div>
      <div class="brand">FORM &amp; FIT</div>
      <div class="doc-sub">Men's Wear · ${escapeHtml(heading)}</div>
    </div>
    <div class="muted">Generated ${generated}</div>
  </header>
  <div class="summary">${escapeHtml(orders.length)} order(s) · Total Value: <strong>${escapeHtml(formatInr(totalRevenue))}</strong></div>
  ${cards || '<p>No orders included in this export.</p>'}
</body>
</html>`;
}

export function exportOrdersPdfReport(orders: OrderRecord[], heading?: string): boolean {
  if (typeof document === 'undefined') return false;
  const html = buildOrdersPrintableHtml(orders, heading);
  // Render inside a hidden sandbox-free same-origin iframe to avoid window.open popups blocked in iframes.
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!frameDoc || !iframe.contentWindow) {
    iframe.remove();
    return false;
  }
  frameDoc.open();
  frameDoc.write(html);
  frameDoc.close();
  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => iframe.remove(), 1500);
    }
  }, 120);
  return true;
}
