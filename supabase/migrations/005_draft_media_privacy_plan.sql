-- FORM & FIT MEN'S WEAR
-- Reference Migration Plan (005_draft_media_privacy_plan.sql)
-- STATUS: REFERENCE SQL ONLY — NOT executed automatically against Supabase.
--
-- IMPORTANT SAFETY NOTE:
--   Do NOT flip the live `form-fit-media` bucket from `public = true` to `public = false`
--   until every published product image URL and payment QR URL has been verified or moved
--   to a separate public/signed delivery flow, otherwise live storefront images will break.
--
-- What this safe, non-destructive migration prepares:
--   1. Adds `visibility` and `is_published` tracking columns to `public.storage_assets`.
--   2. Updates `form-fit-media` `allowed_mime_types` to include `image/avif` (matching API),
--      while preserving its current `public` setting untouched.
--   3. Creates an OPTIONAL private bucket `form-fit-private-drafts` (`public = false`)
--      with admin-only RLS policies for future draft/unpublished asset isolation.

-- ---------------------------------------------------------------------------
-- 1. Track draft vs published visibility metadata on `public.storage_assets`
-- ---------------------------------------------------------------------------
alter table public.storage_assets
  add column if not exists visibility text not null default 'draft'
  check (visibility in ('draft', 'published'));

alter table public.storage_assets
  add column if not exists is_published boolean not null default false;

create index if not exists idx_storage_assets_visibility
  on public.storage_assets(visibility) where status = 'active';

-- Ensure `storage_assets.mime_type` check constraint also allows `image/avif`
alter table public.storage_assets
  drop constraint if exists storage_assets_mime_type_check;

alter table public.storage_assets
  add constraint storage_assets_mime_type_check
  check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/avif'));

-- ---------------------------------------------------------------------------
-- 2. Keep `form-fit-media` public flag UNCHANGED; ensure `image/avif` allowed
-- ---------------------------------------------------------------------------
update storage.buckets
set
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
  file_size_limit = 10485760
where id = 'form-fit-media';

-- ---------------------------------------------------------------------------
-- 3. Optional private bucket for future unpublished draft assets
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'form-fit-private-drafts',
  'form-fit-private-drafts',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Admin-only access to private draft objects (never public read)
drop policy if exists "form_fit_private_drafts_admin_select" on storage.objects;
create policy "form_fit_private_drafts_admin_select" on storage.objects
  for select using (
    bucket_id = 'form-fit-private-drafts'
    and public.has_active_role(array['owner', 'admin', 'catalogue_manager'])
  );

drop policy if exists "form_fit_private_drafts_admin_insert" on storage.objects;
create policy "form_fit_private_drafts_admin_insert" on storage.objects
  for insert with check (
    bucket_id = 'form-fit-private-drafts'
    and split_part(name, '/', 1) in ('products', 'payment-qr', 'banners', 'categories', 'other')
    and public.has_active_role(array['owner', 'admin', 'catalogue_manager'])
  );

drop policy if exists "form_fit_private_drafts_admin_update" on storage.objects;
create policy "form_fit_private_drafts_admin_update" on storage.objects
  for update using (
    bucket_id = 'form-fit-private-drafts'
    and public.has_active_role(array['owner', 'admin', 'catalogue_manager'])
  );

drop policy if exists "form_fit_private_drafts_admin_delete" on storage.objects;
create policy "form_fit_private_drafts_admin_delete" on storage.objects
  for delete using (
    bucket_id = 'form-fit-private-drafts'
    and public.has_active_role(array['owner', 'admin', 'catalogue_manager'])
  );

-- ---------------------------------------------------------------------------
-- 4. Safe Future Rollout Procedure (Manual — DO NOT auto-run)
-- ---------------------------------------------------------------------------
-- Step A: Audit existing objects in `form-fit-media/products/`.
-- Step B: Confirm which paths belong ONLY to unpublished Draft products in Firestore.
-- Step C: Copy Draft-only objects into `form-fit-private-drafts` and serve admin previews
--         using server-side `createSignedUrl(path, 3600)` (already supported in /api/storage/usage
--         when `bucketPublic === false`).
-- Step D: On product Publish, promote the image to `form-fit-media/products/` and update
--         Firestore `primaryImageUrl` / `images[]`. On Unpublish, optionally revoke/move back.
-- Step E: Only remove the old public draft URL after verifying the signed preview works.
