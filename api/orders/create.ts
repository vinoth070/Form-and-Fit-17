import { createHash, randomBytes } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import {
  getAdminFirestore,
  isConfigError,
  verifySignedInRequest,
} from '../../server/firebaseAdmin.js';

const ALLOWED_ALTERATIONS = new Set([
  'Sleeve adjustment',
  'Side fitting',
  'Length adjustment',
  'Hem adjustment',
  'Other',
]);

function parseJsonBody(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === 'object') return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return null;
}

function sanitizeStr(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function generatePublicOrderNumber(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(8);
  const p1 = Array.from(bytes.subarray(0, 4))
    .map((b) => chars[b % chars.length])
    .join('');
  const p2 = Array.from(bytes.subarray(4, 8))
    .map((b) => chars[b % chars.length])
    .join('');
  return `FF-${p1}-${p2}`;
}

function computeStockStatus(total: number): 'in_stock' | 'low_stock' | 'out_of_stock' {
  if (total <= 0) return 'out_of_stock';
  if (total <= 5) return 'low_stock';
  return 'in_stock';
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return /^[6-9]\d{9}$/.test(digits);
  if (digits.length === 12 && digits.startsWith('91')) return /^[6-9]\d{9}$/.test(digits.slice(2));
  return false;
}

function isValidPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const authResult = await verifySignedInRequest(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json({
      error: authResult.error,
      ...(authResult.code ? { code: authResult.code } : {}),
    });
  }

  const body = parseJsonBody(req.body);
  if (!body) {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  const idempotencyKey = sanitizeStr(body.idempotencyKey, 128);
  const customerName = sanitizeStr(body.customerName, 120);
  const customerEmailRaw = sanitizeStr(body.customerEmail, 160).toLowerCase();
  const customerEmail = customerEmailRaw || authResult.user.email || '';
  const customerPhone = sanitizeStr(body.customerPhone, 20);
  const paymentMethod = body.paymentMethod === 'whatsapp' ? 'whatsapp' : body.paymentMethod === 'upi_qr' ? 'upi_qr' : '';
  const customerNote = sanitizeStr(body.customerNote, 500);
  const alterationNote = sanitizeStr(body.alterationNote, 600);
  const couponCodeRaw = sanitizeStr(body.couponCode, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const preserveCart = body.preserveCart === true;

  if (idempotencyKey.length < 8) {
    return res.status(400).json({ error: 'Valid idempotency key is required.' });
  }
  if (customerName.length < 2) {
    return res.status(400).json({ error: 'Please enter the recipient full name.' });
  }
  if (!isValidEmail(customerEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (!isValidPhone(customerPhone)) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
  }
  if (!paymentMethod) {
    return res.status(400).json({ error: 'Invalid payment method. Choose Store UPI QR or WhatsApp.' });
  }

  const rawAddr = body.shippingAddress && typeof body.shippingAddress === 'object'
    ? (body.shippingAddress as Record<string, unknown>)
    : null;
  if (!rawAddr) {
    return res.status(400).json({ error: 'Shipping address is required.' });
  }

  const shippingAddress = {
    recipientName: sanitizeStr(rawAddr.recipientName || customerName, 120),
    phone: sanitizeStr(rawAddr.phone || customerPhone, 16),
    addressLine1: sanitizeStr(rawAddr.addressLine1, 200),
    addressLine2: sanitizeStr(rawAddr.addressLine2, 200),
    landmark: sanitizeStr(rawAddr.landmark, 120),
    city: sanitizeStr(rawAddr.city, 80),
    district: sanitizeStr(rawAddr.district, 80),
    state: sanitizeStr(rawAddr.state, 80),
    postalCode: sanitizeStr(rawAddr.postalCode, 10).replace(/\D/g, ''),
    deliveryInstructions: sanitizeStr(rawAddr.deliveryInstructions, 300),
  };

  if (shippingAddress.addressLine1.length < 3 || shippingAddress.city.length < 2 || shippingAddress.district.length < 2 || shippingAddress.state.length < 2) {
    return res.status(400).json({ error: 'Please complete all required delivery address fields.' });
  }
  if (!isValidPin(shippingAddress.postalCode)) {
    return res.status(400).json({ error: 'Please enter a valid 6-digit PIN code.' });
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0 || rawItems.length > 30) {
    return res.status(400).json({ error: 'Your bag must contain between 1 and 30 items.' });
  }

  const items = rawItems.map((it: any) => {
    const rawQty = Math.floor(Number(it?.quantity));
    const altTypes = Array.isArray(it?.alterationTypes)
      ? Array.from(new Set(it.alterationTypes.filter((t: unknown) => typeof t === 'string' && ALLOWED_ALTERATIONS.has(t)))).slice(0, 6)
      : [];
    return {
      productId: sanitizeStr(it?.productId, 128),
      size: sanitizeStr(it?.size || 'Standard', 24) || 'Standard',
      color: sanitizeStr(it?.color, 40),
      quantity: Number.isFinite(rawQty) ? Math.max(1, Math.min(20, rawQty)) : 0,
      alterationTypes: altTypes as string[],
      alterationNote: sanitizeStr(it?.alterationNote, 400),
    };
  });

  if (items.some((i) => !i.productId || !/^[a-zA-Z0-9_-]+$/.test(i.productId) || i.quantity < 1)) {
    return res.status(400).json({ error: 'Invalid bag item payload.' });
  }

  const uid = authResult.user.uid;
  const db = getAdminFirestore();

  try {
    const idemHash = createHash('sha256').update(`${uid}:${idempotencyKey}`).digest('hex');
    const idemRef = db.collection('orderIdempotency').doc(idemHash);

    const orderResult = await db.runTransaction(async (tx) => {
      // Deterministic sentinel doc guard: serializes concurrent duplicate submissions
      const idemSnap = await tx.get(idemRef);
      if (idemSnap.exists) {
        const existingOrderId = String(idemSnap.data()?.orderId || '');
        if (existingOrderId) {
          const existingSnap = await tx.get(db.collection('orders').doc(existingOrderId));
          if (existingSnap.exists) {
            return { id: existingSnap.id, ...(existingSnap.data() as Record<string, unknown>), deduplicated: true };
          }
        }
      }

      // Read settings & unique products inside transaction
      const settingsRef = db.collection('settings').doc('store');
      const settingsSnap = await tx.get(settingsRef);
      const settingsData = settingsSnap.exists ? (settingsSnap.data() as Record<string, unknown>) : {};
      const defaultShippingFee = Math.max(0, Number(settingsData.shippingFeeInr) || 0);
      const freeShippingAbove = Math.max(0, Number(settingsData.freeShippingAboveInr) || 0);

      const uniqueProductIds = Array.from(new Set(items.map((i) => i.productId)));
      const productSnaps = await Promise.all(
        uniqueProductIds.map((pid) => tx.get(db.collection('products').doc(pid)))
      );
      const productMap = new Map<string, Record<string, any>>();
      for (const snap of productSnaps) {
        if (!snap.exists) continue;
        productMap.set(snap.id, { id: snap.id, ...(snap.data() as Record<string, any>) });
      }

      // Read coupon & per-customer redemption doc inside transaction if provided
      let couponRef: FirebaseFirestore.DocumentReference | null = null;
      let couponData: Record<string, any> | null = null;
      let redemptionRef: FirebaseFirestore.DocumentReference | null = null;
      let customerRedemptionCount = 0;

      if (couponCodeRaw) {
        couponRef = db.collection('coupons').doc(couponCodeRaw);
        const couponSnap = await tx.get(couponRef);
        if (!couponSnap.exists) {
          throw new Error('Coupon code not found.');
        }
        couponData = couponSnap.data() as Record<string, any>;
        redemptionRef = couponRef.collection('redemptions').doc(uid);
        const redemptionSnap = await tx.get(redemptionRef);
        customerRedemptionCount = redemptionSnap.exists
          ? Math.max(0, Number(redemptionSnap.data()?.count) || 0)
          : 0;
      }

      // Validate stock & calculate authoritative line totals
      let subtotalInr = 0;
      const workingVariants = new Map<string, Array<Record<string, any>>>();
      const workingStock = new Map<string, number>();
      const orderItems: Array<Record<string, any>> = [];
      const orderCategorySlugs = new Set<string>();

      for (const item of items) {
        const product = productMap.get(item.productId);
        if (!product || product.isPublished !== true || product.isArchived === true) {
          throw new Error('One or more items in your bag are no longer available.');
        }
        const unitPrice = Number(product.priceInr) || 0;
        if (unitPrice <= 0) {
          throw new Error(`Price is not confirmed for "${product.name}". Contact us on WhatsApp.`);
        }

        const currentVariants =
          workingVariants.get(product.id) ??
          (Array.isArray(product.variants) ? product.variants.map((v: any) => ({ ...v })) : []);
        const currentTotal =
          workingStock.get(product.id) ?? (Number(product.stockQuantity) || 0);

        if (currentVariants.length > 0) {
          const idx = currentVariants.findIndex((v) => String(v.size) === item.size);
          if (idx === -1) {
            throw new Error(`Size "${item.size}" is not available for "${product.name}".`);
          }
          const vStock = Number(currentVariants[idx].stock) || 0;
          if (!currentVariants[idx].available || vStock < item.quantity) {
            throw new Error(`Only ${vStock} left in size ${item.size} for "${product.name}".`);
          }
          currentVariants[idx] = { ...currentVariants[idx], stock: vStock - item.quantity };
          workingVariants.set(product.id, currentVariants);
          workingStock.set(
            product.id,
            currentVariants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
          );
        } else {
          if (currentTotal < item.quantity) {
            throw new Error(`Only ${currentTotal} left in stock for "${product.name}".`);
          }
          workingStock.set(product.id, currentTotal - item.quantity);
        }

        const lineTotalInr = unitPrice * item.quantity;
        subtotalInr += lineTotalInr;
        if (typeof product.categorySlug === 'string' && product.categorySlug) {
          orderCategorySlugs.add(product.categorySlug);
        }

        orderItems.push({
          productId: product.id,
          name: String(product.name || ''),
          slug: String(product.slug || ''),
          imageUrl: String(product.primaryImageUrl || product.images?.[0]?.url || ''),
          size: item.size,
          ...(item.color ? { color: item.color } : {}),
          unitPriceInr: unitPrice,
          quantity: item.quantity,
          lineTotalInr,
          ...(item.alterationTypes.length > 0 ? { alterationTypes: item.alterationTypes } : {}),
          ...(item.alterationNote ? { alterationNote: item.alterationNote } : {}),
        });
      }

      // Authoritative coupon validation & discount calculation
      let discountInr = 0;
      let appliedCouponCode = '';
      if (couponData && couponRef && redemptionRef) {
        if (couponData.isActive !== true) {
          throw new Error('This coupon code is inactive.');
        }
        if (couponData.expiresAt && Date.parse(String(couponData.expiresAt)) < Date.now()) {
          throw new Error('This coupon code has expired.');
        }
        const minOrder = Number(couponData.minOrderInr) || 0;
        if (subtotalInr < minOrder) {
          throw new Error(`Minimum order amount for this coupon is ₹${minOrder}.`);
        }
        const usageLimit =
          couponData.usageLimit !== null && couponData.usageLimit !== undefined
            ? Number(couponData.usageLimit)
            : null;
        const usedCount = Number(couponData.usedCount) || 0;
        if (usageLimit !== null && usageLimit > 0 && usedCount >= usageLimit) {
          throw new Error('This coupon code has reached its usage limit.');
        }
        const perCustomerLimit =
          couponData.perCustomerLimit !== null && couponData.perCustomerLimit !== undefined
            ? Number(couponData.perCustomerLimit)
            : null;
        if (perCustomerLimit !== null && perCustomerLimit > 0 && customerRedemptionCount >= perCustomerLimit) {
          throw new Error('You have already used this coupon the maximum number of times.');
        }
        const restrictedCats = Array.isArray(couponData.categorySlugs)
          ? couponData.categorySlugs.filter((c: unknown) => typeof c === 'string' && c.trim())
          : [];
        if (restrictedCats.length > 0) {
          const matchesAny = restrictedCats.some((slug: string) => orderCategorySlugs.has(slug));
          if (!matchesAny) {
            throw new Error('This coupon does not apply to the items in your bag.');
          }
        }
        const restrictedProds = Array.isArray(couponData.productIds)
          ? couponData.productIds.filter((id: unknown) => typeof id === 'string' && id.trim())
          : [];
        if (restrictedProds.length > 0) {
          const matchesProd = uniqueProductIds.some((pid) => restrictedProds.includes(pid));
          if (!matchesProd) {
            throw new Error('This coupon does not apply to the selected products.');
          }
        }

        const discountVal = Math.max(0, Number(couponData.discountValue) || 0);
        if (couponData.discountType === 'percentage') {
          discountInr = Math.round((subtotalInr * discountVal) / 100);
          const maxDisc =
            couponData.maxDiscountInr !== null && couponData.maxDiscountInr !== undefined
              ? Number(couponData.maxDiscountInr)
              : null;
          if (maxDisc !== null && maxDisc > 0) {
            discountInr = Math.min(discountInr, maxDisc);
          }
        } else {
          discountInr = Math.round(discountVal);
        }
        discountInr = Math.min(subtotalInr, Math.max(0, discountInr));
        appliedCouponCode = String(couponData.code || couponCodeRaw);

        tx.update(couponRef, {
          usedCount: usedCount + 1,
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.set(
          redemptionRef,
          {
            uid,
            count: customerRedemptionCount + 1,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      }

      const qualifiesFree = freeShippingAbove > 0 && subtotalInr >= freeShippingAbove;
      const shippingFeeInr = qualifiesFree ? 0 : defaultShippingFee;
      const totalInr = Math.max(0, subtotalInr + shippingFeeInr - discountInr);

      // Atomically decrement product inventory
      for (const pid of uniqueProductIds) {
        const nextTotal = workingStock.get(pid);
        if (nextTotal === undefined) continue;
        const nextVariants = workingVariants.get(pid);
        const prodRef = db.collection('products').doc(pid);
        const updatePayload: Record<string, any> = {
          stockQuantity: nextTotal,
          stockStatus: computeStockStatus(nextTotal),
          updatedAt: FieldValue.serverTimestamp(),
        };
        if (nextVariants) {
          updatePayload.variants = nextVariants;
        }
        tx.update(prodRef, updatePayload);
      }

      const publicOrderNumber = generatePublicOrderNumber();
      const orderRef = db.collection('orders').doc(publicOrderNumber);
      const orderDoc: Record<string, any> = {
        publicOrderNumber,
        idempotencyKey,
        customerId: uid,
        customerName,
        customerEmail,
        customerPhone,
        shippingAddress,
        items: orderItems,
        subtotalInr,
        shippingFeeInr,
        discountInr,
        ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {}),
        totalInr,
        currency: 'INR',
        paymentMethod,
        paymentStatus: paymentMethod === 'upi_qr' ? 'instructions_shown' : 'not_started',
        orderStatus: 'placed',
        ...(customerNote ? { customerNote } : {}),
        ...(alterationNote ? { alterationNote } : {}),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      tx.set(orderRef, orderDoc);
      tx.set(idemRef, {
        orderId: publicOrderNumber,
        uid,
        createdAt: FieldValue.serverTimestamp(),
      });

      const timelineRef = orderRef.collection('timeline').doc(`ev_${randomBytes(6).toString('hex')}`);
      tx.set(timelineRef, {
        orderId: publicOrderNumber,
        oldStatus: 'new',
        newStatus: 'placed',
        message:
          paymentMethod === 'upi_qr'
            ? 'Order placed. Awaiting manual UPI payment and UTR submission.'
            : 'Order placed via WhatsApp confirmation flow. Awaiting store confirmation.',
        visibleToCustomer: true,
        changedBy: customerEmail || uid,
        createdAt: FieldValue.serverTimestamp(),
      });

      return { id: publicOrderNumber, ...orderDoc, deduplicated: false };
    });

    // Clear customer's server cart after transaction succeeds unless WhatsApp preserves it
    if (!preserveCart && !orderResult.deduplicated) {
      try {
        const cartSnap = await db.collection('users').doc(uid).collection('cart').limit(50).get();
        const batch = db.batch();
        cartSnap.docs.forEach((d) => batch.delete(d.ref));
        if (!cartSnap.empty) await batch.commit();
      } catch {
        // Non-fatal: client also clears cart state
      }
    }

    return res.status(200).json({ order: orderResult });
  } catch (err) {
    if (isConfigError(err)) {
      return res.status(503).json({
        error: 'Order service is not yet configured on the server. Please contact the store on WhatsApp.',
      });
    }
    const msg = err instanceof Error ? err.message : 'Unable to place order right now.';
    const isClientValidation =
      msg.includes('not available') ||
      msg.includes('Only ') ||
      msg.includes('Coupon') ||
      msg.includes('coupon') ||
      msg.includes('Minimum order') ||
      msg.includes('Price is not confirmed');
    return res.status(isClientValidation ? 409 : 500).json({ error: msg });
  }
}
