-- FORM & FIT MEN'S WEAR
-- Non-destructive CMS Extensions Migration (003_cms_features.sql)
-- Adds coupons, announcements, support_tickets, and product_reviews tables with RLS.

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  description text,
  discount_type text not null check (discount_type in ('percentage','fixed')),
  discount_value numeric(12,2) not null check (discount_value > 0),
  min_order_inr numeric(12,2) not null default 0 check (min_order_inr >= 0),
  max_discount_inr numeric(12,2) check (max_discount_inr is null or max_discount_inr >= 0),
  usage_limit integer check (usage_limit is null or usage_limit >= 1),
  per_customer_limit integer check (per_customer_limit is null or per_customer_limit >= 1),
  used_count integer not null default 0 check (used_count >= 0),
  category_slugs text[] not null default '{}',
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  image_url text,
  link_url text,
  location text not null default 'top_banner' check (location in ('top_banner','storefront')),
  priority integer not null default 1,
  start_date timestamptz,
  end_date timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.profiles(id) on delete set null,
  customer_name text not null,
  email text not null,
  phone text not null,
  order_number text,
  category text not null check (category in ('order','payment','delivery','product','return','website','other')),
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  admin_reply text,
  internal_note text,
  replied_by text,
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  customer_name text not null,
  rating integer not null check (rating between 1 and 5),
  title text,
  comment text not null,
  verified_purchase boolean not null default false,
  status text not null default 'visible' check (status in ('visible','hidden','flagged')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(product_id, customer_id)
);

alter table public.coupons enable row level security;
alter table public.announcements enable row level security;
alter table public.support_tickets enable row level security;
alter table public.product_reviews enable row level security;

create policy "coupons_admin_all" on public.coupons
  for all using (public.has_active_role(array['owner','admin']))
  with check (public.has_active_role(array['owner','admin']));

create policy "announcements_public_read" on public.announcements
  for select using (is_active = true or public.has_active_role(array['owner','admin','catalogue_manager']));

create policy "announcements_admin_write" on public.announcements
  for all using (public.has_active_role(array['owner','admin','catalogue_manager']))
  with check (public.has_active_role(array['owner','admin','catalogue_manager']));

create policy "support_tickets_public_insert" on public.support_tickets
  for insert with check (status = 'open' and coalesce(admin_reply, '') = '');

create policy "support_tickets_owner_or_staff_read" on public.support_tickets
  for select using (
    exists (select 1 from public.profiles p where p.id = support_tickets.customer_id and p.auth_uid = public.current_auth_uid())
    or public.has_active_role(array['owner','admin','order_manager','support'])
  );

create policy "support_tickets_staff_update" on public.support_tickets
  for update using (public.has_active_role(array['owner','admin','order_manager','support']))
  with check (public.has_active_role(array['owner','admin','order_manager','support']));

create policy "product_reviews_public_read" on public.product_reviews
  for select using (status = 'visible' or public.has_active_role(array['owner','admin','catalogue_manager']));

create policy "product_reviews_customer_insert" on public.product_reviews
  for insert with check (
    status = 'visible'
    and exists (select 1 from public.profiles p where p.id = product_reviews.customer_id and p.auth_uid = public.current_auth_uid())
  );

create policy "product_reviews_staff_moderate" on public.product_reviews
  for update using (public.has_active_role(array['owner','admin','catalogue_manager']))
  with check (public.has_active_role(array['owner','admin','catalogue_manager']));
