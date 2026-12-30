-- Backward-compatible migration for Sri Shivani Silks Unified Product Management
-- Run ONCE in Supabase SQL Editor after supabase/001.sql.
-- Safe to re-run (uses IF NOT EXISTS / CREATE OR REPLACE).

begin;

-- 1. Extend products table
alter table public.products
  add column if not exists status text default 'published',
  add column if not exists name_ta text default '',
  add column if not exists short_description text default '',
  add column if not exists pattern text default '',
  add column if not exists occasion text default '',
  add column if not exists brand text default 'Sri Shivani Silks',
  add column if not exists origin_country text default 'India',
  add column if not exists weight text default '',
  add column if not exists product_code text default '',
  add column if not exists attributes jsonb default '{}'::jsonb,
  add column if not exists video_url text default '',
  add column if not exists featured_sections text[] default '{}',
  add column if not exists track_inventory boolean default true,
  add column if not exists allow_backorders boolean default false,
  add column if not exists low_stock_threshold int default 5,
  add column if not exists tax_info text default '',
  add column if not exists barcode text default '';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'products_status_check'
  ) then
    alter table public.products
      add constraint products_status_check check (status in ('draft', 'published', 'archived'));
  end if;
end$$;

-- 2. Private product cost table (never readable by anon or regular customers)
create table if not exists public.product_costs (
  product_id int primary key references public.products(id) on delete cascade,
  cost_price int not null default 0 check (cost_price >= 0),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.product_costs enable row level security;
revoke all on public.product_costs from anon, authenticated;
grant all on public.product_costs to service_role;
grant select, insert, update, delete on public.product_costs to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'product_costs' and policyname = 'management'
  ) then
    create policy management on public.product_costs
      to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (
    select 1 from pg_trigger where tgname = 'touch_product_costs'
  ) then
    create trigger touch_product_costs before update on public.product_costs
      for each row execute function public.stamp();
  end if;
end$$;

-- 3. Extend product_images table
alter table public.product_images
  add column if not exists sort_order int default 0,
  add column if not exists is_primary boolean default false,
  add column if not exists alt_text text default '',
  add column if not exists colour text default '';

-- 4. Extend product_variants table
alter table public.product_variants
  add column if not exists colour text default '',
  add column if not exists material text default '',
  add column if not exists attributes jsonb default '{}'::jsonb,
  add column if not exists image_url text default '',
  add column if not exists active boolean default true;

-- 5. Update public browsing policy on products so only published + active items are public
drop policy if exists browsing on public.products;
create policy browsing on public.products
  for select using (
    (active = true and coalesce(status, 'published') = 'published')
    or public.is_admin()
  );

-- 6. Update reserve() to respect published status and active variants
create or replace function public.reserve(
  u uuid,
  r uuid,
  a jsonb,
  items jsonb,
  c text,
  cash boolean,
  quote boolean,
  expected int default null
) returns public.orders language plpgsql as $$
declare
  o public.orders;
  s public.shipping_settings;
  v record;
  sumprice int = 0;
  pct int = 0;
begin
  perform pg_advisory_xact_lock(hashtext(r::text));
  select * into o from public.orders where id = r and owner = u;
  if found then return o; end if;

  select * into strict s from public.shipping_settings where id = 1;
  if coalesce(a->>'pin', '') !~ '^[1-9][0-9]{5}$'
     or (cardinality(s.pins) > 0 and not (a->>'pin' = any(s.pins)))
     or (cash and not s.cod)
     or (select count(*) from jsonb_object_keys(items)) not between 1 and 50 then
    raise exception 'invalid';
  end if;

  if c <> '' then
    select percent into strict pct from public.coupons where code = c and expires > now();
  end if;

  if not quote then
    perform pg_advisory_xact_lock(hashtext(u::text));
    if (select count(*) from public.orders where owner = u and status = 'pending') >= 3 then
      raise exception 'too many pending orders';
    end if;
    insert into public.orders(id, owner, address, total) values(r, u, a, 0);
  end if;

  for v in select * from jsonb_each_text(items) order by key loop
    if v.value !~ '^[1-9][0-9]?$' then raise exception 'qty'; end if;
    select p.name, b.price into strict o.tracking, o.total
    from public.product_variants b
    join public.products p on p.id = b.product_id
    join public.inventory i using(sku)
    where b.sku = v.key
      and p.active
      and coalesce(p.status, 'published') = 'published'
      and coalesce(b.active, true)
      and i.stock >= v.value::int
    for update of i, b, p;

    sumprice = sumprice + o.total * v.value::int;
    if not quote then
      update public.inventory set stock = stock - v.value::int where sku = v.key;
      insert into public.order_items(order_id, sku, qty, price, name)
      values(r, v.key, v.value::int, o.total, o.tracking);
    end if;
  end loop;

  o.discount = floor(sumprice * pct / 100.0);
  o.shipping = case when sumprice >= s.threshold then 0 else s.fee end;
  o.total = sumprice - o.discount + o.shipping;
  o.tracking = null;

  if quote then return o; end if;
  if expected is not null and o.total <> expected then raise exception 'price changed'; end if;
  if pct > 0 then insert into public.coupon_usage(order_id, code) values(r, c); end if;

  update public.orders
  set total = o.total,
      discount = o.discount,
      shipping = o.shipping,
      payment = case when cash then 'cod' else 'pending' end,
      status = case when cash then 'confirmed' else 'pending' end
  where id = r
  returning * into o;

  return o;
end$$;

revoke execute on function public.reserve(uuid, uuid, jsonb, jsonb, text, boolean, boolean, int) from public, anon, authenticated;
grant execute on function public.reserve(uuid, uuid, jsonb, jsonb, text, boolean, boolean, int) to service_role;

commit;
