-- FORM & FIT MEN'S WEAR
-- Idempotent Reference Migration (004_form_fit_media_bucket.sql)
-- NOTE: Reference SQL ONLY — NOT executed and NOT wired to runtime yet.
-- No existing Firebase or Supabase data is modified or migrated by this file.
--
-- Purpose:
--   1. Create the public-read, admin-write Supabase Storage bucket `form-fit-media`
--      with folder prefixes: products/, payment-qr/, banners/, categories/, other/.
--   2. Create `storage_assets` tracking table (coexists cleanly with legacy
--      `storage_asset_registry` from 001_initial_schema.sql without dropping anything).
--   3. Apply least-privilege RLS & storage.objects policies.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Storage Asset Tracking Table (`public.storage_assets`)
-- ---------------------------------------------------------------------------
create table if not exists public.storage_assets (
  id uuid primary key default gen_random_uuid(),
  bucket text not null default 'form-fit-media',
  storage_path text not null unique,
  public_url text,
  file_name text not null,
  category text not null check (category in ('products', 'payment-qr', 'banners', 'categories', 'other')),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes bigint not null check (file_size_bytes > 0 and file_size_bytes <= 10485760),
  uploaded_by text not null,
  related_entity_type text check (related_entity_type is null or related_entity_type in ('product', 'payment_qr', 'banner', 'category', 'other')),
  related_entity_id text,
  status text not null default 'active' check (status in ('active', 'deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_storage_assets_category on public.storage_assets(category) where status = 'active';
create index if not exists idx_storage_assets_status on public.storage_assets(status);
create index if not exists idx_storage_assets_related on public.storage_assets(related_entity_type, related_entity_id) where status = 'active';
create index if not exists idx_storage_assets_created on public.storage_assets(created_at desc);

alter table public.storage_assets enable row level security;

-- Only active staff/admins may read/manage asset tracking metadata via Supabase Auth.
-- Server routes verifying Firebase ID tokens use SUPABASE_SECRET_KEY (server-only).
drop policy if exists "storage_assets_staff_select" on public.storage_assets;
create policy "storage_assets_staff_select" on public.storage_assets
  for select using (
    exists (
      select 1 from public.profiles p
      where p.auth_uid = public.current_auth_uid()
        and p.is_active = true
        and p.role in ('owner', 'admin', 'catalogue_manager', 'order_manager')
    )
  );

drop policy if exists "storage_assets_admin_insert" on public.storage_assets;
create policy "storage_assets_admin_insert" on public.storage_assets
  for insert with check (
    exists (
      select 1 from public.profiles p
      where p.auth_uid = public.current_auth_uid()
        and p.is_active = true
        and p.role in ('owner', 'admin', 'catalogue_manager')
    )
  );

drop policy if exists "storage_assets_admin_update" on public.storage_assets;
create policy "storage_assets_admin_update" on public.storage_assets
  for update using (
    exists (
      select 1 from public.profiles p
      where p.auth_uid = public.current_auth_uid()
        and p.is_active = true
        and p.role in ('owner', 'admin', 'catalogue_manager')
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.auth_uid = public.current_auth_uid()
        and p.is_active = true
        and p.role in ('owner', 'admin', 'catalogue_manager')
    )
  );

drop policy if exists "storage_assets_admin_delete" on public.storage_assets;
create policy "storage_assets_admin_delete" on public.storage_assets
  for delete using (
    exists (
      select 1 from public.profiles p
      where p.auth_uid = public.current_auth_uid()
        and p.is_active = true
        and p.role in ('owner', 'admin', 'catalogue_manager')
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Storage Bucket (`form-fit-media`) — Public Read, Admin-Only Mutations
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'form-fit-media',
  'form-fit-media',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set allowed_mime_types = excluded.allowed_mime_types,
      file_size_limit = excluded.file_size_limit;

-- Public read across all devices/browsers for published catalogue & payment QR images
drop policy if exists "form_fit_media_public_read" on storage.objects;
create policy "form_fit_media_public_read" on storage.objects
  for select using (
    bucket_id = 'form-fit-media'
    and split_part(name, '/', 1) in ('products', 'payment-qr', 'banners', 'categories', 'other')
  );

-- Admin-only insert/update/delete restricted to allowed folder prefixes
drop policy if exists "form_fit_media_admin_insert" on storage.objects;
create policy "form_fit_media_admin_insert" on storage.objects
  for insert with check (
    bucket_id = 'form-fit-media'
    and split_part(name, '/', 1) in ('products', 'payment-qr', 'banners', 'categories', 'other')
    and public.has_active_role(array['owner', 'admin', 'catalogue_manager'])
  );

drop policy if exists "form_fit_media_admin_update" on storage.objects;
create policy "form_fit_media_admin_update" on storage.objects
  for update using (
    bucket_id = 'form-fit-media'
    and public.has_active_role(array['owner', 'admin', 'catalogue_manager'])
  );

drop policy if exists "form_fit_media_admin_delete" on storage.objects;
create policy "form_fit_media_admin_delete" on storage.objects
  for delete using (
    bucket_id = 'form-fit-media'
    and public.has_active_role(array['owner', 'admin', 'catalogue_manager'])
  );
