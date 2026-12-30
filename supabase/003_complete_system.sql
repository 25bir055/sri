-- Backward-compatible migration 003: Customers, Fulfillment, QR-OTP Delivery, Notifications & RBAC
-- Run ONCE in Supabase SQL Editor after 001.sql and 002_admin_product_redesign.sql.
-- Safe to re-run (uses IF NOT EXISTS / CREATE OR REPLACE).

begin;

-- 1. Role-Based Access Control (super_admin, store_admin, admin, delivery_staff)
alter table public.user_roles drop constraint if exists user_roles_role_check;
alter table public.user_roles
  add constraint user_roles_role_check
  check (role in ('admin', 'super_admin', 'store_admin', 'delivery_staff'));

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.user_roles
    where id = auth.uid() and role in ('admin', 'super_admin', 'store_admin')
  )
$$;

create or replace function public.is_delivery_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.user_roles
    where id = auth.uid() and role in ('delivery_staff', 'admin', 'super_admin', 'store_admin')
  )
$$;

-- 2. Customer Profiles & Sequence Reference ID (SSS-CUS-00001)
create sequence if not exists public.customer_ref_seq start 1;

alter table public.profiles
  add column if not exists customer_ref text unique,
  add column if not exists email text default '',
  add column if not exists phone text default '',
  add column if not exists whatsapp text default '',
  add column if not exists whatsapp_opt_in boolean default false,
  add column if not exists avatar_url text default '',
  add column if not exists email_verified boolean default false,
  add column if not exists last_login_at timestamptz,
  add column if not exists status text default 'active';

update public.profiles
set customer_ref = 'SSS-CUS-' || lpad(nextval('public.customer_ref_seq')::text, 5, '0')
where customer_ref is null;

create or replace function public.assign_customer_ref()
returns trigger language plpgsql as $$
begin
  if new.customer_ref is null or new.customer_ref = '' then
    new.customer_ref = 'SSS-CUS-' || lpad(nextval('public.customer_ref_seq')::text, 5, '0');
  end if;
  return new;
end$$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'trg_assign_customer_ref') then
    create trigger trg_assign_customer_ref
      before insert on public.profiles
      for each row execute function public.assign_customer_ref();
  end if;
end$$;

-- 3. Extend orders status workflow & shipment metadata
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders
  add constraint orders_status_check
  check (status in ('pending', 'confirmed', 'packing', 'ready_to_ship', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'));

alter table public.orders
  add column if not exists courier text default '',
  add column if not exists expected_delivery date,
  add column if not exists payment_method text default '',
  add column if not exists failure_reason text default '';

create table if not exists public.order_status_history (
  id serial primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  note text default '',
  actor_id uuid references auth.users(id),
  created_at timestamptz default now()
);

-- 4. Shipments, QR Tokens, Delivery OTP Verifications & Attempts
create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  shipment_ref text unique not null,
  courier text not null default 'Own Delivery Staff',
  tracking_number text default '',
  tracking_url text default '',
  mode text not null default 'own_staff' check (mode in ('own_staff', 'external_courier')),
  delivery_staff_id uuid references auth.users(id),
  package_weight text default '',
  package_count int default 1 check (package_count >= 1),
  shipping_date date default current_date,
  estimated_delivery date,
  instructions text default '',
  status text not null default 'ready_to_ship' check (status in ('ready_to_ship', 'shipped', 'out_for_delivery', 'delivered', 'failed', 'cancelled')),
  verification_method text default 'pending' check (verification_method in ('pending', 'merchant_otp', 'courier_confirmed', 'manual_override')),
  delivered_at timestamptz,
  failure_reason text default '',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.delivery_tokens (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  token_hash text unique not null,
  active boolean default true,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists public.delivery_verifications (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  otp_hash text not null,
  expires_at timestamptz not null,
  attempts int default 0,
  max_attempts int default 5,
  last_sent_at timestamptz default now(),
  verified_at timestamptz,
  verified_by uuid references auth.users(id),
  used boolean default false,
  created_at timestamptz default now()
);

create table if not exists public.delivery_attempts (
  id serial primary key,
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  staff_id uuid references auth.users(id),
  status text not null,
  reason text default '',
  notes text default '',
  created_at timestamptz default now()
);

-- 5. Notifications, Outbox, Preferences & Admin Audit Logs
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid references auth.users(id) on delete cascade,
  audience text not null default 'admin' check (audience in ('admin', 'customer')),
  event_type text not null,
  title text not null,
  body text not null,
  order_id uuid references public.orders(id) on delete set null,
  link text default '',
  dedupe_key text unique,
  read boolean default false,
  created_at timestamptz default now()
);

create table if not exists public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('email', 'whatsapp', 'sms')),
  recipient text not null,
  event_type text not null,
  order_id uuid references public.orders(id) on delete set null,
  subject text default '',
  payload jsonb default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'sent', 'delivered', 'failed')),
  attempts int default 0,
  last_error text default '',
  idempotency_key text unique,
  sent_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.notification_preferences (
  id int primary key check (id = 1),
  new_paid_order boolean default true,
  shipping_updates boolean default true,
  delivery_updates boolean default true,
  low_stock_alerts boolean default true,
  return_alerts boolean default true,
  refund_alerts boolean default true,
  email_enabled boolean default true,
  whatsapp_enabled boolean default false,
  sound_enabled boolean default true,
  updated_at timestamptz default now()
);

insert into public.notification_preferences(id) values (1) on conflict (id) do nothing;

create table if not exists public.admin_activity_logs (
  id serial primary key,
  actor_id uuid references auth.users(id),
  action text not null,
  entity text not null,
  entity_id text default '',
  details jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

-- 6. RLS & Grants for new tables (never expose OTP hashes or token hashes to browser)
do $$
declare
  t text;
begin
  foreach t in array string_to_array('order_status_history shipments delivery_tokens delivery_verifications delivery_attempts notifications notification_outbox notification_preferences admin_activity_logs', ' ')
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end$$;

grant usage, select on all sequences in schema public to authenticated, service_role;

-- Admin policies
do $$
declare
  t text;
begin
  foreach t in array string_to_array('order_status_history shipments delivery_attempts notifications notification_outbox notification_preferences admin_activity_logs', ' ')
  loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'admin_manage') then
      execute format('create policy admin_manage on public.%I to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    end if;
  end loop;
end$$;

-- Customer read-only access to their own order history, shipments, and notifications
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'order_status_history' and policyname = 'customer_read_history') then
    create policy customer_read_history on public.order_status_history
      for select to authenticated
      using (exists (select 1 from public.orders where id = order_id and owner = auth.uid()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'shipments' and policyname = 'customer_read_shipments') then
    create policy customer_read_shipments on public.shipments
      for select to authenticated
      using (exists (select 1 from public.orders where id = order_id and owner = auth.uid()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'shipments' and policyname = 'staff_read_assigned') then
    create policy staff_read_assigned on public.shipments
      for select to authenticated
      using (delivery_staff_id = auth.uid() and public.is_delivery_staff());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'notifications' and policyname = 'customer_read_notifications') then
    create policy customer_read_notifications on public.notifications
      for select to authenticated
      using (recipient_id = auth.uid());
  end if;
end$$;

-- Triggers for updated_at
do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'touch_shipments') then
    create trigger touch_shipments before update on public.shipments for each row execute function public.stamp();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'touch_notification_outbox') then
    create trigger touch_notification_outbox before update on public.notification_outbox for each row execute function public.stamp();
  end if;
end$$;

-- Indexes
create index if not exists idx_shipments_order on public.shipments(order_id);
create index if not exists idx_shipments_staff on public.shipments(delivery_staff_id);
create index if not exists idx_notifications_audience on public.notifications(audience, read, created_at desc);
create index if not exists idx_order_history_order on public.order_status_history(order_id, created_at);

commit;
