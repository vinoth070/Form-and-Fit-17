import {
  getAdminFirestore,
  isConfigError,
  verifyOwnerOrAdminRequest,
} from '../../server/firebaseAdmin.js';
import { RESERVATIONS_COLLECTION } from '../../server/storageLimits.js';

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

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const authResult = await verifyOwnerOrAdminRequest(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json({
      error: authResult.error,
      ...(authResult.code ? { code: authResult.code } : {}),
    });
  }

  const body = parseJsonBody(req.body);
  const reservationId = typeof body?.reservationId === 'string' ? body.reservationId.trim() : '';
  if (!reservationId || !/^[a-zA-Z0-9._:-]{4,180}$/.test(reservationId)) {
    return res.status(400).json({ error: 'Valid reservationId is required.' });
  }

  try {
    const db = getAdminFirestore();
    await db.collection(RESERVATIONS_COLLECTION).doc(reservationId).delete();
    return res.status(200).json({ released: true, reservationId });
  } catch (err) {
    if (isConfigError(err)) {
      return res.status(503).json({ error: err.message });
    }
    return res.status(500).json({ error: 'Unable to release storage quota reservation.' });
  }
}
