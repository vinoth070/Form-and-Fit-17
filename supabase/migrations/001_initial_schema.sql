-- FORM & FIT MEN'S WEAR
-- Reference PostgreSQL Migration (001_initial_schema.sql)
-- Note: Live AI Studio preview runs on Firebase Auth + Cloud Firestore.
-- Retain this version-controlled SQL schema if migrating externally to Supabase Postgres.

create extension if not exists "pgcrypto";

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  auth_uid text unique not null,
  full_name text not null,
  email text unique not null,
  phone text,
  role text not null default 'customer' check (role in ('customer','owner','admin','catalogue_manager','order_manager','support')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists admin_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  role text not null check (role in ('admin','catalogue_manager','order_manager','support')),
  token_hash text not null,
  invited_by text not null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  description text,
  image_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  short_description text,
  full_description text,
  category_id uuid references categories(id) on delete set null,
  product_type text not null,
  style_tags text[] not null default '{}',
  fabric text,
  fit text,
  color text,
  price_inr numeric(12,2) not null check (price_inr >= 0),
  compare_at_price_inr numeric(12,2) check (compare_at_price_inr is null or compare_at_price_inr >= 0),
  sku text,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  stock_status text not null default 'in_stock' check (stock_status in ('in_stock','low_stock','out_of_stock')),
  is_published boolean not null default false,
  is_featured boolean not null default false,
  is_new_arrival boolean not null default false,
  is_trending boolean not null default false,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  storage_path text not null,
  public_url text not null,
  alt_text text,
  sort_order integer not null default 0,
  is_primary boolean not null default false,
  file_size_bytes bigint not null default 0 check (file_size_bytes >= 0),
  mime_type text not null,
  created_at timestamptz not null default now()
);

create table if not exists product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  size_label text not null,
  color text,
  sku text,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  is_available boolean not null default true
);

create table if not exists size_guides (
  id uuid primary key default gen_random_uuid(),
  product_type text not null,
  size_label text not null,
  chest numeric(6,2),
  shoulder numeric(6,2),
  length numeric(6,2),
  waist numeric(6,2),
  hip numeric(6,2),
  inseam numeric(6,2),
  measurement_unit text not null default 'in' check (measurement_unit in ('in','cm')),
  notes text,
  sort_order integer not null default 0
);

create table if not exists carts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references profiles(id) on delete cascade,
  guest_cart_token_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references carts(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  variant_id uuid references product_variants(id) on delete set null,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists wishlists (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid unique not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists wishlist_items (
  id uuid primary key default gen_random_uuid(),
  wishlist_id uuid not null references wishlists(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(wishlist_id, product_id)
);

create table if not exists customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references profiles(id) on delete cascade,
  recipient_name text not null,
  phone text not null,
  address_line_1 text not null,
  address_line_2 text,
  landmark text,
  city text not null,
  district text not null,
  state text not null,
  postal_code text not null,
  delivery_instructions text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  public_order_number text unique not null,
  idempotency_key text unique not null,
  customer_id uuid references profiles(id) on delete set null,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  shipping_address_snapshot jsonb not null,
  subtotal_inr numeric(12,2) not null check (subtotal_inr >= 0),
  shipping_fee_inr numeric(12,2) not null default 0 check (shipping_fee_inr >= 0),
  discount_inr numeric(12,2) not null default 0 check (discount_inr >= 0),
  total_inr numeric(12,2) not null check (total_inr >= 0),
  currency text not null default 'INR',
  payment_method text not null check (payment_method in ('whatsapp','upi_qr')),
  payment_status text not null default 'not_started',
  order_status text not null default 'placed',
  customer_note text,
  estimated_delivery_text text,
  estimated_delivery_date date,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  product_name_snapshot text not null,
  product_slug_snapshot text not null,
  product_image_snapshot text,
  variant_snapshot jsonb,
  size_snapshot text not null,
  unit_price_inr numeric(12,2) not null check (unit_price_inr >= 0),
  quantity integer not null check (quantity > 0),
  line_total_inr numeric(12,2) not null check (line_total_inr >= 0)
);

create table if not exists payment_submissions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  method text not null,
  expected_amount_inr numeric(12,2) not null check (expected_amount_inr >= 0),
  submitted_amount_inr numeric(12,2) not null check (submitted_amount_inr >= 0),
  utr_reference text not null,
  payer_name text,
  submitted_at timestamptz not null default now(),
  verification_status text not null default 'submitted' check (verification_status in ('submitted','under_review','verified','rejected')),
  reviewed_by text,
  reviewed_at timestamptz,
  review_note text
);

create table if not exists store_payment_settings (
  id uuid primary key default gen_random_uuid(),
  upi_id text,
  payee_name text,
  qr_storage_path text,
  qr_public_url text,
  instructions text,
  is_active boolean not null default true,
  updated_by text,
  updated_at timestamptz not null default now()
);

create table if not exists order_status_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  old_status text not null,
  new_status text not null,
  message text not null,
  visible_to_customer boolean not null default true,
  changed_by text not null,
  created_at timestamptz not null default now()
);

create table if not exists store_settings (
  key text primary key,
  value jsonb not null,
  updated_by text,
  updated_at timestamptz not null default now()
);

create table if not exists storage_asset_registry (
  id uuid primary key default gen_random_uuid(),
  bucket text not null,
  storage_path text not null,
  owner_type text not null,
  owner_id text,
  file_size_bytes bigint not null default 0 check (file_size_bytes >= 0),
  mime_type text not null,
  created_at timestamptz not null default now()
);

create table if not exists admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_uid text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  safe_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_products_category on products(category_id);
create index if not exists idx_products_published on products(is_published) where deleted_at is null;
create index if not exists idx_orders_customer on orders(customer_id);
create index if not exists idx_orders_status on orders(order_status, payment_status);
create index if not exists idx_payment_submissions_utr on payment_submissions(utr_reference);
