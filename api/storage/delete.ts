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
const SAFE_STORAGE_PATH_RE = /^(products|payment-qr|banners|categories|other|trash)\/[a-zA-Z0-9._-]+$/;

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
  const [
    productsSnap,
    categoriesSnap,
    announcementsSnap,
    settingsSnap,
    runwaySnap,
    customRunwaysSnap,
    homeDraftsSnap,
    homePublishedSnap,
  ] = await Promise.all([
    db.collection('products').get(),
    db.collection('categories').get(),
    db.collection('announcements').get(),
    db.collection('settings').doc('store').get(),
    db.collection('runwayModels').get(),
    db.collection('customRunways').get(),
    db.collection('homepageDrafts').get(),
    db.collection('homepagePublished').get(),
  ]);

  const matchesValue = (val: unknown): boolean => {
    if (typeof val !== 'string' || !val) return false;
    return val === storagePath || candidateUrls.has(val) || val.includes(storagePath);
  };

  const refs: string[] = [];

  for (const docSnap of productsSnap.docs) {
    const p = docSnap.data() as {
      name?: string;
      primaryImageUrl?: string;
      images?: Array<{ url?: string; storagePath?: string }>;
    };
    const matched =
      matchesValue(p.primaryImageUrl) ||
      (Array.isArray(p.images) &&
        p.images.some((img) => img?.storagePath === storagePath || matchesValue(img?.url)));
    if (matched) refs.push(`Product: ${p.name || docSnap.id}`);
  }

  for (const docSnap of categoriesSnap.docs) {
    const c = docSnap.data() as { name?: string; imageUrl?: string };
    if (matchesValue(c.imageUrl)) {
      refs.push(`Category: ${c.name || docSnap.id}`);
    }
  }

  for (const docSnap of announcementsSnap.docs) {
    const a = docSnap.data() as { title?: string; imageUrl?: string };
    if (matchesValue(a.imageUrl)) {
      refs.push(`Banner/Announcement: ${a.title || docSnap.id}`);
    }
  }

  if (settingsSnap.exists) {
    const s = settingsSnap.data() as { qrStoragePath?: string; qrImageUrl?: string };
    if (s.qrStoragePath === storagePath || matchesValue(s.qrImageUrl)) {
      refs.push('Store Payment QR');
    }
  }

  for (const docSnap of runwaySnap.docs) {
    const r = docSnap.data() as {
      name?: string;
      modelImageUrl?: string;
      modelImageStoragePath?: string;
      items?: Array<{ image?: string; imageStoragePath?: string }>;
    };
    const matched =
      r.modelImageStoragePath === storagePath ||
      matchesValue(r.modelImageUrl) ||
      (Array.isArray(r.items) &&
        r.items.some((it) => it?.imageStoragePath === storagePath || matchesValue(it?.image)));
    if (matched) refs.push(`Runway Look: ${r.name || docSnap.id}`);
  }

  for (const docSnap of customRunwaysSnap.docs) {
    const cr = docSnap.data() as {
      name?: string;
      models?: Array<{
        modelImageUrl?: string;
        modelImageStoragePath?: string;
        pins?: Array<{ image?: string; imageStoragePath?: string }>;
      }>;
    };
    const matched =
      Array.isArray(cr.models) &&
      cr.models.some(
        (m) =>
          m?.modelImageStoragePath === storagePath ||
          matchesValue(m?.modelImageUrl) ||
          (Array.isArray(m?.pins) &&
            m.pins.some((p) => p?.imageStoragePath === storagePath || matchesValue(p?.image)))
      );
    if (matched) refs.push(`Custom Runway: ${cr.name || docSnap.id}`);
  }

  const checkHomepageSection = (label: string, content: Record<string, any> | undefined): boolean => {
    if (!content) return false;
    if (content.mediaStoragePath === storagePath || matchesValue(content.mediaUrl)) return true;
    if (Array.isArray(content.items)) {
      return content.items.some(
        (it: any) =>
          it?.imageStoragePath === storagePath ||
          matchesValue(it?.imageUrl) ||
          matchesValue(it?.extra?.secondImageUrl)
      );
    }
    return false;
  };

  for (const docSnap of homeDraftsSnap.docs) {
    const d = docSnap.data() as { label?: string; draft?: Record<string, any> };
    if (checkHomepageSection(d.label || docSnap.id, d.draft)) {
      refs.push(`Homepage Draft: ${d.label || docSnap.id}`);
    }
  }

  for (const docSnap of homePublishedSnap.docs) {
    const d = docSnap.data() as { label?: string; content?: Record<string, any> };
    if (checkHomepageSection(d.label || docSnap.id, d.content)) {
      refs.push(`Homepage Live: ${d.label || docSnap.id}`);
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

    const mode = typeof body?.mode === 'string' ? body.mode.trim().toLowerCase() : 'permanent';

    if (mode === 'restore') {
      if (!storagePath.startsWith('trash/')) {
        return res.status(400).json({ error: 'Only quarantined files inside trash/ can be restored.' });
      }
      const rawName = storagePath.slice('trash/'.length);
      const sepIdx = rawName.indexOf('__');
      const targetFolder = sepIdx > 0 ? rawName.slice(0, sepIdx) : 'other';
      const origFile = sepIdx > 0 ? rawName.slice(sepIdx + 2) : rawName;
      const safeFolder = /^(products|payment-qr|banners|categories|other)$/.test(targetFolder) ? targetFolder : 'other';
      const destPath = `${safeFolder}/${origFile}`;
      const { error: moveErr } = await supabaseAdmin.storage.from(targetBucket).move(storagePath, destPath);
      if (moveErr) {
        return res.status(502).json({ error: 'Unable to restore file from trash.' });
      }
      return res.status(200).json({ restored: true, bucket: targetBucket, fromPath: storagePath, path: destPath });
    }

    // Server-side reference check ALWAYS runs before trash or permanent delete.
    if (!storagePath.startsWith('trash/')) {
      const activeRefs = await findActiveReferences(storagePath, candidateUrls);
      if (activeRefs.length > 0) {
        return res.status(409).json({
          error: `Cannot delete image because it is still used by: ${activeRefs.join(', ')}. Unlink or replace it first.`,
          references: activeRefs,
        });
      }
    }

    if (mode === 'trash' && !storagePath.startsWith('trash/')) {
      const [srcFolder, ...rest] = storagePath.split('/');
      const destPath = `trash/${srcFolder}__${rest.join('_')}`.slice(0, 220);
      const { error: moveErr } = await supabaseAdmin.storage.from(targetBucket).move(storagePath, destPath);
      if (moveErr) {
        return res.status(502).json({ error: 'Unable to move image to recoverable trash.' });
      }
      return res.status(200).json({ trashed: true, bucket: targetBucket, fromPath: storagePath, path: destPath });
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
