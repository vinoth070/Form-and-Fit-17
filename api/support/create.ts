import { createHash, randomBytes } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import {
  getAdminFirestore,
  isConfigError,
  verifySignedInRequest,
} from '../../server/firebaseAdmin.js';

const ALLOWED_CATEGORIES = new Set([
  'order',
  'payment',
  'delivery',
  'product',
  'return',
  'website',
  'other',
]);

const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_TICKETS_PER_WINDOW = 5;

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

function getClientIpHash(req: any): string {
  const fwd = req?.headers?.['x-forwarded-for'] || req?.headers?.get?.('x-forwarded-for') || '';
  const ip = typeof fwd === 'string' ? fwd.split(',')[0].trim() : '';
  const salt = process.env.FIREBASE_PROJECT_ID || 'formfit';
  return createHash('sha256').update(`${salt}:${ip || 'unknown'}`).digest('hex').slice(0, 24);
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const body = parseJsonBody(req.body);
  if (!body) {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  const customerName = sanitizeStr(body.customerName, 120);
  const email = sanitizeStr(body.email, 160).toLowerCase();
  const phone = sanitizeStr(body.phone, 20);
  const orderNumber = sanitizeStr(body.orderNumber, 40);
  const category = sanitizeStr(body.category, 24);
  const subject = sanitizeStr(body.subject, 160);
  const message = sanitizeStr(body.message, 2500);
  // Never trust a client-supplied customerId. Only attach UID from a verified Firebase ID token.
  let customerId: string | null = null;
  const rawAuthHeader =
    req?.headers?.authorization ||
    req?.headers?.Authorization ||
    req?.headers?.get?.('authorization') ||
    '';
  if (typeof rawAuthHeader === 'string' && rawAuthHeader.trim()) {
    const authRes = await verifySignedInRequest(req);
    if (!authRes.ok) {
      return res.status(authRes.status).json({ error: authRes.error });
    }
    customerId = authRes.user.uid;
  }

  if (customerName.length < 2) return res.status(400).json({ error: 'Please enter your full name.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 10) return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
  if (!ALLOWED_CATEGORIES.has(category)) return res.status(400).json({ error: 'Invalid support category.' });
  if (subject.length < 3) return res.status(400).json({ error: 'Please enter a short subject.' });
  if (message.length < 5) return res.status(400).json({ error: 'Please provide details about your query.' });

  try {
    const db = getAdminFirestore();
    const bucketKey = getClientIpHash(req);
    const emailHash = createHash('sha256').update(email).digest('hex').slice(0, 16);
    const contentSig = createHash('sha256').update(`${emailHash}:${subject}:${message}`).digest('hex').slice(0, 20);
    const rateRef = db.collection('supportRateLimits').doc(bucketKey);
    const now = Date.now();

    const ticketId = `tkt_${randomBytes(6).toString('hex')}`;
    await db.runTransaction(async (tx) => {
      const rateSnap = await tx.get(rateRef);
      const data = rateSnap.exists ? (rateSnap.data() as Record<string, any>) : {};
      const windowStart = Number(data.windowStart) || 0;
      const withinWindow = now - windowStart < RATE_WINDOW_MS;
      const count = withinWindow ? Number(data.count) || 0 : 0;
      const lastSig = withinWindow ? String(data.lastSig || '') : '';

      if (withinWindow && lastSig === contentSig) {
        throw new Error('DUPLICATE');
      }
      if (withinWindow && count >= MAX_TICKETS_PER_WINDOW) {
        throw new Error('RATE_LIMITED');
      }

      tx.set(rateRef, {
        windowStart: withinWindow ? windowStart : now,
        count: count + 1,
        lastSig: contentSig,
        updatedAt: FieldValue.serverTimestamp(),
      });

      const ticketRef = db.collection('supportTickets').doc(ticketId);
      tx.set(ticketRef, {
        customerId,
        customerName,
        email,
        phone,
        ...(orderNumber ? { orderNumber } : {}),
        category,
        subject,
        message,
        status: 'open',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return res.status(200).json({ ticketId });
  } catch (err) {
    if (isConfigError(err)) {
      return res.status(503).json({ error: 'Support service unavailable on server.', code: 'CONFIG_MISSING' });
    }
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'DUPLICATE') {
      return res.status(409).json({ error: 'This exact query was already received moments ago.' });
    }
    if (msg === 'RATE_LIMITED') {
      return res.status(429).json({ error: 'Too many support requests submitted recently. Please wait a few minutes or message us on WhatsApp.' });
    }
    return res.status(500).json({ error: 'Unable to submit your query right now. Please retry.' });
  }
}
