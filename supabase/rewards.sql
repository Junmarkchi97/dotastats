-- Daily Rewards storage (src/lib/rewardsSupabase.ts). Safe to run more than once.
-- Only the server's secret key can use any of this: RLS is on with no policies, and
-- the functions are not executable by the public (anon/publishable) key.
create table if not exists public.rw_users (
  steam64 text primary key,
  name text not null,
  avatar text,
  points integer not null default 0 check (points >= 0),
  streak integer not null default 0,
  last_claim date,
  trade_url text,
  created bigint not null
);

create table if not exists public.rw_ledger (
  id bigint generated always as identity primary key,
  steam64 text not null references public.rw_users (steam64),
  t bigint not null,
  d integer not null,
  r text not null
);
create index if not exists rw_ledger_user_idx on public.rw_ledger (steam64, t desc, id desc);

create table if not exists public.rw_orders (
  id uuid primary key,
  steam64 text not null references public.rw_users (steam64),
  player text not null,
  reward_id text not null,
  reward_name text not null,
  cost integer not null check (cost >= 0),
  trade_url text not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'rejected')),
  created bigint not null,
  updated bigint,
  note text not null default ''
);
create index if not exists rw_orders_user_idx on public.rw_orders (steam64, created desc);
create index if not exists rw_orders_status_idx on public.rw_orders (status, created);

create table if not exists public.rw_nonces (
  nonce text primary key,
  created timestamptz not null default now()
);

alter table public.rw_users enable row level security;
alter table public.rw_ledger enable row level security;
alter table public.rw_orders enable row level security;
alter table public.rw_nonces enable row level security;
revoke all on public.rw_users, public.rw_ledger, public.rw_orders, public.rw_nonces from anon, authenticated;
grant select, insert, update, delete on public.rw_users, public.rw_ledger, public.rw_orders, public.rw_nonces to service_role;

-- True the first time a sign-in nonce is seen, false if it was already used.
create or replace function public.rw_consume_nonce(p_nonce text) returns boolean
language plpgsql set search_path = '' as $$
begin
  delete from public.rw_nonces where created < now() - interval '1 hour';
  insert into public.rw_nonces (nonce) values (p_nonce) on conflict do nothing;
  return found;
end $$;

-- Creates the account on first sign-in; a null name leaves the stored profile alone.
create or replace function public.rw_upsert_user(p_steam64 text, p_name text, p_avatar text, p_now bigint) returns void
language sql set search_path = '' as $$
  insert into public.rw_users as u (steam64, name, avatar, created)
  values (p_steam64, coalesce(p_name, p_steam64), p_avatar, p_now)
  on conflict (steam64) do update set
    name = coalesce(p_name, u.name),
    avatar = case when p_name is null then u.avatar else p_avatar end;
$$;

-- status: 1 claimed, 0 already claimed today, -1 no account.
create or replace function public.rw_claim(p_steam64 text, p_today date, p_now bigint, p_base int, p_step int, p_max_bonus_days int)
returns jsonb language plpgsql set search_path = '' as $$
declare
  u public.rw_users;
  v_streak int := 1;
  v_amount int;
begin
  select * into u from public.rw_users where steam64 = p_steam64 for update;
  if not found then
    return jsonb_build_object('status', -1, 'points', 0, 'streak', 0, 'amount', 0);
  end if;
  if u.last_claim = p_today then
    return jsonb_build_object('status', 0, 'points', u.points, 'streak', u.streak, 'amount', 0);
  end if;
  if u.last_claim = p_today - 1 then v_streak := u.streak + 1; end if;
  v_amount := p_base + least(v_streak - 1, p_max_bonus_days) * p_step;
  update public.rw_users set points = points + v_amount, streak = v_streak, last_claim = p_today where steam64 = p_steam64;
  insert into public.rw_ledger (steam64, t, d, r) values (p_steam64, p_now, v_amount, 'Daily login, day ' || v_streak);
  return jsonb_build_object('status', 1, 'points', u.points + v_amount, 'streak', v_streak, 'amount', v_amount);
end $$;

-- status: 1 ordered, -1 not enough points, -2 out of stock, -3 no trade link, -4 no account.
create or replace function public.rw_redeem(p_steam64 text, p_order_id uuid, p_reward_id text, p_reward_name text, p_cost int, p_stock int, p_now bigint)
returns jsonb language plpgsql set search_path = '' as $$
declare u public.rw_users;
begin
  if p_cost < 0 then raise exception 'cost must not be negative'; end if;
  select * into u from public.rw_users where steam64 = p_steam64 for update;
  if not found then return jsonb_build_object('status', -4, 'points', 0); end if;
  if coalesce(u.trade_url, '') = '' then return jsonb_build_object('status', -3, 'points', 0); end if;
  if u.points < p_cost then return jsonb_build_object('status', -1, 'points', u.points); end if;
  -- One redemption per reward at a time, so two people can't both take the last one.
  perform pg_advisory_xact_lock(hashtext('rw_stock:' || p_reward_id));
  if (select count(*) from public.rw_orders where reward_id = p_reward_id and status <> 'rejected') >= p_stock then
    return jsonb_build_object('status', -2, 'points', u.points);
  end if;
  update public.rw_users set points = points - p_cost where steam64 = p_steam64;
  insert into public.rw_orders (id, steam64, player, reward_id, reward_name, cost, trade_url, created)
  values (p_order_id, p_steam64, u.name, p_reward_id, p_reward_name, p_cost, u.trade_url, p_now);
  insert into public.rw_ledger (steam64, t, d, r) values (p_steam64, p_now, -p_cost, 'Redeemed ' || p_reward_name);
  return jsonb_build_object('status', 1, 'points', u.points - p_cost);
end $$;

-- Marks a pending order sent, or rejects it and refunds the points. False if already handled.
create or replace function public.rw_resolve(p_id uuid, p_status text, p_note text, p_now bigint) returns boolean
language plpgsql set search_path = '' as $$
declare o public.rw_orders;
begin
  if p_status not in ('sent', 'rejected') then raise exception 'bad status'; end if;
  update public.rw_orders set status = p_status, updated = p_now, note = p_note
  where id = p_id and status = 'pending' returning * into o;
  if not found then return false; end if;
  if p_status = 'rejected' then
    update public.rw_users set points = points + o.cost where steam64 = o.steam64;
    insert into public.rw_ledger (steam64, t, d, r) values (o.steam64, p_now, o.cost, 'Refund: ' || o.reward_name);
  end if;
  return true;
end $$;

-- How many of each reward are taken (rejected orders give theirs back).
create or replace function public.rw_stock_used() returns table (reward_id text, used bigint)
language sql stable set search_path = '' as $$
  select o.reward_id, count(*) from public.rw_orders o where o.status <> 'rejected' group by o.reward_id;
$$;

-- One-time import from Redis (scripts/migrate-rewards.mjs). All or nothing. Works before or
-- after rewards go live here: old points are added to what people have earned since, and
-- a streak carries on if no day was missed. rw_import_log lets it run only once, so
-- points can't be added twice.
create table if not exists public.rw_import_log (
  id integer primary key check (id = 1),
  imported timestamptz not null default now()
);
alter table public.rw_import_log enable row level security;
revoke all on public.rw_import_log from anon, authenticated;
grant select, insert on public.rw_import_log to service_role;

create or replace function public.rw_import(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_points bigint;
  v_orders bigint;
  v_ledger bigint;
begin
  insert into public.rw_import_log (id) values (1) on conflict do nothing;
  if not found then raise exception 'the old rewards were already imported'; end if;
  lock table public.rw_users, public.rw_orders, public.rw_ledger in share row exclusive mode;
  select coalesce(sum(points), 0) into v_points from public.rw_users;
  select count(*) into v_orders from public.rw_orders;
  select count(*) into v_ledger from public.rw_ledger;

  insert into public.rw_users as u (steam64, name, avatar, points, streak, last_claim, trade_url, created)
    select steam64, name, avatar, points, streak, last_claim, trade_url, created
    from jsonb_populate_recordset(null::public.rw_users, p -> 'users')
  on conflict (steam64) do update set
    points = u.points + excluded.points,
    streak = case
      when u.last_claim is null then excluded.streak
      when u.last_claim - u.streak = excluded.last_claim then u.streak + excluded.streak
      when u.last_claim - u.streak + 1 = excluded.last_claim then u.streak + excluded.streak - 1
      else u.streak end,
    last_claim = greatest(u.last_claim, excluded.last_claim),
    trade_url = coalesce(u.trade_url, excluded.trade_url),
    created = least(u.created, excluded.created);
  insert into public.rw_orders select * from jsonb_populate_recordset(null::public.rw_orders, p -> 'orders');
  insert into public.rw_ledger (steam64, t, d, r)
    select e ->> 'steam64', (e ->> 't')::bigint, (e ->> 'd')::int, e ->> 'r'
    from jsonb_array_elements(p -> 'ledger') with ordinality as x (e, n) order by n;

  -- What this import added, for the script to check against Redis.
  return jsonb_build_object(
    'users', jsonb_array_length(p -> 'users'),
    'points', (select coalesce(sum(points), 0) from public.rw_users) - v_points,
    'orders', (select count(*) from public.rw_orders) - v_orders,
    'ledger', (select count(*) from public.rw_ledger) - v_ledger);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname like 'rw\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
