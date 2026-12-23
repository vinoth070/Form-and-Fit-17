import {
  getAdminFirestore,
  getSupabaseStoragePublicUrl,
  isConfigError,
  verifyOwnerOrAdminRequest,
} from '../../server/firebaseAdmin.js';
import { getSupabaseAdminClient } from '../../server/supabaseAdmin.js';

const BUCKET = 'form-fit-media';
const PRIVATE_DRAFT_BUCKET = 'form-fit-private-drafts';
const ALLOWED_BUCKETS = new Set([BUCKET, PRIVATE_DRAFT_BUCKET]);
const SAFE_STORAGE_PATH_RE = /^(products|payment-qr|banners|categories|other)\/[a-zA-Z0-9._-]+$/;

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

function normalizeStoragePath(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input.trim().replace(/^\/+/, '');
}

async function findActiveReferences(storagePath: string, candidateUrls: Set<string>): Promise<string[]> {
  const db = getAdminFirestore();
  const [productsSnap, categoriesSnap, announcementsSnap, settingsSnap] = await Promise.all([
    db.collection('products').get(),
    db.collection('categories').get(),
    db.collection('announcements').get(),
    db.collection('settings').doc('store').get(),
  ]);

  const refs: string[] = [];

  for (const docSnap of productsSnap.docs) {
    const p = docSnap.data() as {
      name?: string;
      primaryImageUrl?: string;
      images?: Array<{ url?: string; storagePath?: string }>;
    };
    const matched =
      (p.primaryImageUrl && (candidateUrls.has(p.primaryImageUrl) || p.primaryImageUrl.includes(storagePath))) ||
      (Array.isArray(p.images) &&
        p.images.some(
          (img) =>
            img?.storagePath === storagePath ||
            (img?.url ? candidateUrls.has(img.url) || img.url.includes(storagePath) : false)
        ));
    if (matched) refs.push(`Product: ${p.name || docSnap.id}`);
  }

  for (const docSnap of categoriesSnap.docs) {
    const c = docSnap.data() as { name?: string; imageUrl?: string };
    if (c.imageUrl && (candidateUrls.has(c.imageUrl) || c.imageUrl.includes(storagePath))) {
      refs.push(`Category: ${c.name || docSnap.id}`);
    }
  }

  for (const docSnap of announcementsSnap.docs) {
    const a = docSnap.data() as { title?: string; imageUrl?: string };
    if (a.imageUrl && (candidateUrls.has(a.imageUrl) || a.imageUrl.includes(storagePath))) {
      refs.push(`Banner/Announcement: ${a.title || docSnap.id}`);
    }
  }

  if (settingsSnap.exists) {
    const s = settingsSnap.data() as { qrStoragePath?: string; qrImageUrl?: string };
    if (
      s.qrStoragePath === storagePath ||
      (s.qrImageUrl && (candidateUrls.has(s.qrImageUrl) || s.qrImageUrl.includes(storagePath)))
    ) {
      refs.push('Store Payment QR');
    }
  }

  return refs;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST' && req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const authResult = await verifyOwnerOrAdminRequest(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json({
      error: authResult.error,
      ...(authResult.code ? { code: authResult.code } : {}),
      ...(authResult.retryable !== undefined ? { retryable: authResult.retryable } : {}),
    });
  }

  const body = parseJsonBody(req.body);
  const storagePath = normalizeStoragePath(body?.path || req.query?.path);
  const publicUrlInput = typeof body?.publicUrl === 'string' ? body.publicUrl.trim() : '';
  const targetBucket =
    typeof body?.bucket === 'string' && body.bucket.trim() ? body.bucket.trim() : BUCKET;

  if (!ALLOWED_BUCKETS.has(targetBucket)) {
    return res.status(400).json({ error: 'Invalid storage bucket specified.' });
  }

  if (!SAFE_STORAGE_PATH_RE.test(storagePath) || storagePath.includes('..')) {
    return res.status(400).json({
      error: `Invalid storage path. Expected "<folder>/<filename>" inside ${targetBucket}.`,
    });
  }

  try {
    const supabaseAdmin = getSupabaseAdminClient();
    const candidateUrls = new Set<string>();
    if (publicUrlInput) candidateUrls.add(publicUrlInput);
    if (targetBucket === BUCKET) {
      const { data: pubData } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(storagePath);
      if (pubData?.publicUrl) candidateUrls.add(pubData.publicUrl);
      const fallbackUrl = getSupabaseStoragePublicUrl(BUCKET, storagePath);
      if (fallbackUrl) candidateUrls.add(fallbackUrl);
    }

    // Server-side reference check ALWAYS runs to prevent deleting actively used storefront assets.
    const activeRefs = await findActiveReferences(storagePath, candidateUrls);
    if (activeRefs.length > 0) {
      return res.status(409).json({
        error: `Cannot delete image because it is still used by: ${activeRefs.join(', ')}. Unlink or replace it first.`,
        references: activeRefs,
      });
    }

    const { error } = await supabaseAdmin.storage.from(targetBucket).remove([storagePath]);
    if (error) {
      console.error('Supabase storage delete failed:', error.message);
      return res.status(502).json({
        error: 'Unable to delete image from Supabase Storage.',
      });
    }

    return res.status(200).json({
      deleted: true,
      bucket: targetBucket,
      path: storagePath,
    });
  } catch (err) {
    if (isConfigError(err)) {
      return res.status(503).json({ error: err.message });
    }
    const msg = err instanceof Error ? err.message : 'Unable to delete image.';
    const isEnvError = msg.includes('configuration invalid or missing') || msg.includes('missing');
    console.error('Storage delete route failed:', msg);
    return res.status(isEnvError ? 503 : 500).json({
      error: isEnvError ? msg : 'Unable to delete image from storage.',
    });
  }
}
