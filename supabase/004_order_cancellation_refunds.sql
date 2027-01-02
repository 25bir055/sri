-- Backward-compatible migration 004: Order Lifecycle, Cancellation Requests & Refund Tracking
-- Run ONCE in Supabase SQL Editor after 001.sql, 002_admin_product_redesign.sql, and 003_complete_system.sql.

begin;

-- 1. Extend orders.status to support 'processing' and 'cancellation_requested'
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders
  add constraint orders_status_check
  check (status in (
    'pending',
    'confirmed',
    'processing',
    'packing',
    'ready_to_ship',
    'shipped',
    'out_for_delivery',
    'delivered',
    'cancellation_requested',
    'cancelled'
  ));

-- 2. Extend cancellation_requests table
create table if not exists public.cancellation_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid unique not null references public.orders(id) on delete cascade,
  owner uuid not null default auth.uid() references auth.users(id),
  reason text not null,
  previous_status text not null default 'confirmed',
  status text not null default 'requested' check (status in ('requested', 'approved', 'rejected')),
  admin_note text default '',
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.cancellation_requests enable row level security;
revoke all on public.cancellation_requests from anon, authenticated;
grant all on public.cancellation_requests to service_role;
grant select, insert, update on public.cancellation_requests to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'cancellation_requests' and policyname = 'admin_manage'
  ) then
    create policy admin_manage on public.cancellation_requests
      to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'cancellation_requests' and policyname = 'customer_read_own'
  ) then
    create policy customer_read_own on public.cancellation_requests
      for select to authenticated using (owner = auth.uid());
  end if;
  if not exists (
    select 1 from pg_trigger where tgname = 'touch_cancellation_requests'
  ) then
    create trigger touch_cancellation_requests
      before update on public.cancellation_requests
      for each row execute function public.stamp();
  end if;
end$$;

-- 3. Update cancel_order() so it also cancels 'processing' and 'cancellation_requested' orders and restores stock once
create or replace function public.cancel_order(r uuid) returns void language plpgsql as $$
begin
  update public.orders
  set status = 'cancelled'
  where id = r
    and status in ('pending', 'confirmed', 'processing', 'packing', 'ready_to_ship', 'cancellation_requested')
    and payment in ('pending', 'failed', 'cod', 'paid', 'refunding', 'refunded');
  if found then
    update public.inventory i
    set stock = stock + b.qty
    from public.order_items b
    where b.order_id = r and b.sku = i.sku;
  end if;
end$$;

revoke execute on function public.cancel_order(uuid) from public, anon, authenticated;
grant execute on function public.cancel_order(uuid) to service_role;

create index if not exists idx_cancellation_requests_status on public.cancellation_requests(status, created_at desc);

commit;
