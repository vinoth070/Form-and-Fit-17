-- FORM & FIT MEN'S WEAR
-- Non-destructive RLS & Storage Policies Migration (002_rls_and_storage_policies.sql)
-- Preserves all existing tables, rows, and buckets from 001_initial_schema.sql.
-- Compatible with Supabase new Publishable Key (RLS-scoped) and Secret Key (server-only).

-- ---------------------------------------------------------------------------
-- Helper Functions (SECURITY DEFINER with locked search_path)
-- ---------------------------------------------------------------------------
create or replace function public.current_auth_uid()
returns text
language sql
stable
as $$
  select coalesce(auth.uid()::text, nullif(current_setting('request.jwt.claim.sub', true), ''));
$$;

create or replace function public.has_active_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.auth_uid = public.current_auth_uid()
      and p.is_active = true
      and p.role = any(allowed_roles)
  );
$$;

-- ---------------------------------------------------------------------------
-- Enable Row Level Security on ALL application tables (default deny)
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.admin_invitations enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_variants enable row level security;
alter table public.size_guides enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.wishlists enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.customer_addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payment_submissions enable row level security;
alter table public.store_payment_settings enable row level security;
alter table public.order_status_events enable row level security;
alter table public.store_settings enable row level security;
alter table public.storage_asset_registry enable row level security;
alter table public.admin_audit_logs enable row level security;

-- ---------------------------------------------------------------------------
-- Public Catalogue Read Policies (Publishable Key safe)
-- ---------------------------------------------------------------------------
drop policy if exists "categories_public_read" on public.categories;
create policy "categories_public_read" on public.categories
  for select using (is_active = true or public.has_active_role(array['owner','admin','catalogue_manager']));

drop policy if exists "categories_admin_write" on public.categories;
create policy "categories_admin_write" on public.categories
  for all using (public.has_active_role(array['owner','admin','catalogue_manager']))
  with check (public.has_active_role(array['owner','admin','catalogue_manager']));

drop policy if exists "products_public_read" on public.products;
create policy "products_public_read" on public.products
  for select using (
    (is_published = true and deleted_at is null)
    or public.has_active_role(array['owner','admin','catalogue_manager','order_manager'])
  );

drop policy if exists "products_admin_write" on public.products;
create policy "products_admin_write" on public.products
  for all using (public.has_active_role(array['owner','admin','catalogue_manager']))
  with check (public.has_active_role(array['owner','admin','catalogue_manager']));

drop policy if exists "product_images_public_read" on public.product_images;
create policy "product_images_public_read" on public.product_images
  for select using (
    exists (
      select 1 from public.products p
      where p.id = product_images.product_id
        and p.is_published = true
        and p.deleted_at is null
    )
    or public.has_active_role(array['owner','admin','catalogue_manager','order_manager'])
  );

drop policy if exists "product_images_admin_write" on public.product_images;
create policy "product_images_admin_write" on public.product_images
  for all using (public.has_active_role(array['owner','admin','catalogue_manager']))
  with check (public.has_active_role(array['owner','admin','catalogue_manager']));

drop policy if exists "product_variants_public_read" on public.product_variants;
create policy "product_variants_public_read" on public.product_variants
  for select using (
    exists (
      select 1 from public.products p
      where p.id = product_variants.product_id
        and p.is_published = true
        and p.deleted_at is null
    )
    or public.has_active_role(array['owner','admin','catalogue_manager','order_manager'])
  );

drop policy if exists "product_variants_admin_write" on public.product_variants;
create policy "product_variants_admin_write" on public.product_variants
  for all using (public.has_active_role(array['owner','admin','catalogue_manager']))
  with check (public.has_active_role(array['owner','admin','catalogue_manager']));

drop policy if exists "size_guides_public_read" on public.size_guides;
create policy "size_guides_public_read" on public.size_guides
  for select using (true);

drop policy if exists "size_guides_admin_write" on public.size_guides;
create policy "size_guides_admin_write" on public.size_guides
  for all using (public.has_active_role(array['owner','admin','catalogue_manager']))
  with check (public.has_active_role(array['owner','admin','catalogue_manager']));

drop policy if exists "store_settings_public_read" on public.store_settings;
create policy "store_settings_public_read" on public.store_settings
  for select using (true);

drop policy if exists "store_settings_admin_write" on public.store_settings;
create policy "store_settings_admin_write" on public.store_settings
  for all using (public.has_active_role(array['owner','admin']))
  with check (public.has_active_role(array['owner','admin']));

drop policy if exists "store_payment_settings_public_read" on public.store_payment_settings;
create policy "store_payment_settings_public_read" on public.store_payment_settings
  for select using (is_active = true or public.has_active_role(array['owner','admin']));

drop policy if exists "store_payment_settings_admin_write" on public.store_payment_settings;
create policy "store_payment_settings_admin_write" on public.store_payment_settings
  for all using (public.has_active_role(array['owner','admin']))
  with check (public.has_active_role(array['owner','admin']));

-- ---------------------------------------------------------------------------
-- Private Customer / Order / Staff Isolation (NEVER public)
-- ---------------------------------------------------------------------------
drop policy if exists "profiles_self_or_admin_read" on public.profiles;
create policy "profiles_self_or_admin_read" on public.profiles
  for select using (auth_uid = public.current_auth_uid() or public.has_active_role(array['owner','admin']));

-- Prevent privilege escalation: public signup can never assign admin/owner role.
drop policy if exists "profiles_self_insert_customer" on public.profiles;
create policy "profiles_self_insert_customer" on public.profiles
  for insert with check (auth_uid = public.current_auth_uid() and role = 'customer');

drop policy if exists "profiles_self_update_safe" on public.profiles;
create policy "profiles_self_update_safe" on public.profiles
  for update using (auth_uid = public.current_auth_uid() or public.has_active_role(array['owner']))
  with check (
    public.has_active_role(array['owner'])
    or (auth_uid = public.current_auth_uid() and role = (select role from public.profiles where auth_uid = public.current_auth_uid()))
  );

drop policy if exists "admin_invitations_owner_only" on public.admin_invitations;
create policy "admin_invitations_owner_only" on public.admin_invitations
  for all using (public.has_active_role(array['owner']))
  with check (public.has_active_role(array['owner']));

drop policy if exists "addresses_owner_or_admin" on public.customer_addresses;
create policy "addresses_owner_or_admin" on public.customer_addresses
  for all using (
    exists (select 1 from public.profiles p where p.id = customer_addresses.customer_id and p.auth_uid = public.current_auth_uid())
    or public.has_active_role(array['owner','admin'])
  )
  with check (
    exists (select 1 from public.profiles p where p.id = customer_addresses.customer_id and p.auth_uid = public.current_auth_uid())
  );

drop policy if exists "carts_owner_only" on public.carts;
create policy "carts_owner_only" on public.carts
  for all using (
    exists (select 1 from public.profiles p where p.id = carts.customer_id and p.auth_uid = public.current_auth_uid())
  )
  with check (
    exists (select 1 from public.profiles p where p.id = carts.customer_id and p.auth_uid = public.current_auth_uid())
  );

drop policy if exists "cart_items_owner_only" on public.cart_items;
create policy "cart_items_owner_only" on public.cart_items
  for all using (
    exists (
      select 1 from public.carts c
      join public.profiles p on p.id = c.customer_id
      where c.id = cart_items.cart_id and p.auth_uid = public.current_auth_uid()
    )
  )
  with check (
    exists (
      select 1 from public.carts c
      join public.profiles p on p.id = c.customer_id
      where c.id = cart_items.cart_id and p.auth_uid = public.current_auth_uid()
    )
  );

drop policy if exists "wishlists_owner_only" on public.wishlists;
create policy "wishlists_owner_only" on public.wishlists
  for all using (
    exists (select 1 from public.profiles p where p.id = wishlists.customer_id and p.auth_uid = public.current_auth_uid())
  )
  with check (
    exists (select 1 from public.profiles p where p.id = wishlists.customer_id and p.auth_uid = public.current_auth_uid())
  );

drop policy if exists "wishlist_items_owner_only" on public.wishlist_items;
create policy "wishlist_items_owner_only" on public.wishlist_items
  for all using (
    exists (
      select 1 from public.wishlists w
      join public.profiles p on p.id = w.customer_id
      where w.id = wishlist_items.wishlist_id and p.auth_uid = public.current_auth_uid()
    )
  )
  with check (
    exists (
      select 1 from public.wishlists w
      join public.profiles p on p.id = w.customer_id
      where w.id = wishlist_items.wishlist_id and p.auth_uid = public.current_auth_uid()
    )
  );

drop policy if exists "orders_owner_or_staff_read" on public.orders;
create policy "orders_owner_or_staff_read" on public.orders
  for select using (
    exists (select 1 from public.profiles p where p.id = orders.customer_id and p.auth_uid = public.current_auth_uid())
    or public.has_active_role(array['owner','admin','order_manager'])
  );

drop policy if exists "orders_staff_update" on public.orders;
create policy "orders_staff_update" on public.orders
  for update using (public.has_active_role(array['owner','admin','order_manager']))
  with check (public.has_active_role(array['owner','admin','order_manager']));

drop policy if exists "order_items_owner_or_staff_read" on public.order_items;
create policy "order_items_owner_or_staff_read" on public.order_items
  for select using (
    exists (
      select 1 from public.orders o
      left join public.profiles p on p.id = o.customer_id
      where o.id = order_items.order_id
        and (p.auth_uid = public.current_auth_uid() or public.has_active_role(array['owner','admin','order_manager']))
    )
  );

drop policy if exists "payment_submissions_owner_or_staff" on public.payment_submissions;
create policy "payment_submissions_owner_or_staff" on public.payment_submissions
  for select using (
    exists (
      select 1 from public.orders o
      join public.profiles p on p.id = o.customer_id
      where o.id = payment_submissions.order_id and p.auth_uid = public.current_auth_uid()
    )
    or public.has_active_role(array['owner','admin','order_manager'])
  );

drop policy if exists "payment_submissions_staff_update" on public.payment_submissions;
create policy "payment_submissions_staff_update" on public.payment_submissions
  for update using (public.has_active_role(array['owner','admin','order_manager']))
  with check (public.has_active_role(array['owner','admin','order_manager']));

drop policy if exists "order_status_events_read" on public.order_status_events;
create policy "order_status_events_read" on public.order_status_events
  for select using (
    public.has_active_role(array['owner','admin','order_manager'])
    or (
      visible_to_customer = true
      and exists (
        select 1 from public.orders o
        join public.profiles p on p.id = o.customer_id
        where o.id = order_status_events.order_id and p.auth_uid = public.current_auth_uid()
      )
    )
  );

drop policy if exists "storage_asset_registry_staff_read" on public.storage_asset_registry;
create policy "storage_asset_registry_staff_read" on public.storage_asset_registry
  for select using (public.has_active_role(array['owner','admin','catalogue_manager','order_manager']));

drop policy if exists "storage_asset_registry_admin_write" on public.storage_asset_registry;
create policy "storage_asset_registry_admin_write" on public.storage_asset_registry
  for all using (public.has_active_role(array['owner','admin','catalogue_manager']))
  with check (public.has_active_role(array['owner','admin','catalogue_manager']));

drop policy if exists "admin_audit_logs_admin_read" on public.admin_audit_logs;
create policy "admin_audit_logs_admin_read" on public.admin_audit_logs
  for select using (public.has_active_role(array['owner','admin']));

-- ---------------------------------------------------------------------------
-- Supabase Storage Buckets & RLS (Public Product Images, Admin-Only Mutations)
-- Non-destructive: inserts only if buckets do not already exist.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-media', 'product-media', true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('store-public-assets', 'store-public-assets', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Public read access for unauthenticated visitors across all devices
drop policy if exists "public_read_product_and_store_assets" on storage.objects;
create policy "public_read_product_and_store_assets" on storage.objects
  for select using (bucket_id in ('product-media', 'store-public-assets'));

-- Admin-only upload / update / delete (never public, never requires frontend secret key)
drop policy if exists "admin_upload_product_and_store_assets" on storage.objects;
create policy "admin_upload_product_and_store_assets" on storage.objects
  for insert with check (
    bucket_id in ('product-media', 'store-public-assets')
    and public.has_active_role(array['owner','admin','catalogue_manager'])
  );

drop policy if exists "admin_update_product_and_store_assets" on storage.objects;
create policy "admin_update_product_and_store_assets" on storage.objects
  for update using (
    bucket_id in ('product-media', 'store-public-assets')
    and public.has_active_role(array['owner','admin','catalogue_manager'])
  );

drop policy if exists "admin_delete_product_and_store_assets" on storage.objects;
create policy "admin_delete_product_and_store_assets" on storage.objects
  for delete using (
    bucket_id in ('product-media', 'store-public-assets')
    and public.has_active_role(array['owner','admin','catalogue_manager'])
  );
