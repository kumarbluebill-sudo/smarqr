-- MK Smart QR – Supabase schema (free tier friendly)
-- Run once in Supabase → SQL editor. Safe to re-run (uses IF NOT EXISTS / OR REPLACE).

-- On Supabase, pgcrypto lives in the "extensions" schema.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ============ Tables ============
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  profile jsonb not null default '{}'::jsonb,  -- tagline, about, address, phone, category, logo (small data URL), offer, hours
  theme jsonb not null default '{}'::jsonb,    -- primary, accent, style, font
  links jsonb not null default '[]'::jsonb,    -- [{id,type,value,label,on}]
  stamp jsonb not null default '{}'::jsonb,    -- enabled,total,reward,cooldown_hours,has_pin (never the PIN)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_size check (pg_column_size(profile) < 400000),
  constraint links_size check (pg_column_size(links) < 60000)
);

create table if not exists public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  code text not null unique check (code ~ '^[a-z0-9]{5,12}$'),
  label text not null default 'Main QR' check (char_length(label) <= 60),
  design jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists qr_codes_business_idx on public.qr_codes(business_id);

create table if not exists public.events (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  qr_id uuid references public.qr_codes(id) on delete set null,
  kind text not null check (kind in ('scan','click')),
  target text check (char_length(target) <= 40),
  visitor_id text check (char_length(visitor_id) <= 40),
  created_at timestamptz not null default now()
);
create index if not exists events_business_time_idx on public.events(business_id, created_at desc);
create index if not exists events_dedupe_idx on public.events(business_id, visitor_id, kind, created_at desc);

create table if not exists public.stamp_cards (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  visitor_id text not null check (char_length(visitor_id) <= 40),
  name text check (char_length(name) <= 60),
  phone text check (char_length(phone) <= 20),
  stamps int not null default 0,
  visits int not null default 0,
  rewards int not null default 0,
  first_visit timestamptz not null default now(),
  last_visit timestamptz,
  last_stamp_at timestamptz,
  unique (business_id, visitor_id)
);

-- Staff PIN hash lives in its own table: RLS on and no policies, so no browser can read it.
create table if not exists public.stamp_secrets (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  pin_hash text not null
);

create table if not exists public.pin_fails (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists pin_fails_idx on public.pin_fails(business_id, created_at desc);

-- ============ Row level security ============
alter table public.businesses enable row level security;
alter table public.qr_codes enable row level security;
alter table public.events enable row level security;
alter table public.stamp_cards enable row level security;
alter table public.pin_fails enable row level security;
alter table public.stamp_secrets enable row level security;

drop policy if exists biz_owner on public.businesses;
create policy biz_owner on public.businesses for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists qr_owner on public.qr_codes;
create policy qr_owner on public.qr_codes for all to authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()))
  with check (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()));

drop policy if exists ev_owner_read on public.events;
create policy ev_owner_read on public.events for select to authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()));

drop policy if exists card_owner_read on public.stamp_cards;
create policy card_owner_read on public.stamp_cards for select to authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()));

drop policy if exists card_owner_delete on public.stamp_cards;
create policy card_owner_delete on public.stamp_cards for delete to authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()));

revoke all on public.stamp_secrets from anon, authenticated;
revoke all on public.pin_fails from anon, authenticated;

create or replace function public.touch_updated() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists biz_touch on public.businesses;
create trigger biz_touch before update on public.businesses for each row execute function public.touch_updated();

-- ============ Public functions (customers, no login) ============

-- Public page data for a QR code. Never returns the PIN hash.
create or replace function public.get_public_page(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'business', jsonb_build_object('id', b.id, 'name', b.name, 'profile', b.profile, 'theme', b.theme,
                                   'links', b.links, 'stamp', b.stamp - 'has_pin'),
    'qr', jsonb_build_object('id', q.id, 'label', q.label))
  from public.qr_codes q join public.businesses b on b.id = q.business_id
  where q.code = lower(p_code);
$$;

-- Record a scan or a button tap. Ignores repeats from the same phone within 30 seconds.
create or replace function public.log_event(p_code text, p_kind text, p_target text, p_visitor text)
returns void language plpgsql security definer set search_path = public as $$
declare v_q public.qr_codes%rowtype;
begin
  if p_kind not in ('scan','click') then return; end if;
  select * into v_q from public.qr_codes where code = lower(p_code);
  if not found then return; end if;
  if exists (select 1 from public.events e where e.business_id = v_q.business_id and e.visitor_id = left(p_visitor, 40)
             and e.kind = p_kind and coalesce(e.target,'') = coalesce(left(p_target,40),'')
             and e.created_at > now() - interval '30 seconds') then return; end if;
  insert into public.events(business_id, qr_id, kind, target, visitor_id)
  values (v_q.business_id, v_q.id, p_kind, left(p_target, 40), left(p_visitor, 40));
end $$;

create or replace function public.get_card(p_code text, p_visitor text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('stamps', c.stamps, 'visits', c.visits, 'rewards', c.rewards,
                                             'name', c.name, 'last_stamp_at', c.last_stamp_at)
                   from public.stamp_cards c join public.qr_codes q on q.business_id = c.business_id
                   where q.code = lower(p_code) and c.visitor_id = p_visitor), '{}'::jsonb);
$$;

-- Shared PIN check with lock-out: 10 wrong PINs in 15 minutes locks stamping for that business.
create or replace function public._check_pin(p_business uuid, p_pin text)
returns text language plpgsql security definer set search_path = public as $$
declare v_hash text;
begin
  if (select count(*) from public.pin_fails where business_id = p_business and created_at > now() - interval '15 minutes') >= 10 then
    return 'locked';
  end if;
  select pin_hash into v_hash from public.stamp_secrets where business_id = p_business;
  if v_hash is null then return 'no_pin'; end if;
  if extensions.crypt(coalesce(p_pin,''), v_hash) <> v_hash then
    insert into public.pin_fails(business_id) values (p_business);
    return 'bad_pin';
  end if;
  return 'ok';
end $$;
revoke all on function public._check_pin(uuid, text) from public, anon, authenticated;

create or replace function public.add_stamp(p_code text, p_visitor text, p_pin text, p_name text default null, p_phone text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_b public.businesses%rowtype; v_c public.stamp_cards%rowtype; v_chk text; v_total int; v_cool int;
begin
  select b.* into v_b from public.businesses b join public.qr_codes q on q.business_id = b.id where q.code = lower(p_code);
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if coalesce((v_b.stamp->>'enabled')::boolean, false) = false then return jsonb_build_object('ok', false, 'error', 'off'); end if;
  if p_visitor is null or char_length(p_visitor) < 6 then return jsonb_build_object('ok', false, 'error', 'bad_visitor'); end if;
  v_chk := public._check_pin(v_b.id, p_pin);
  if v_chk <> 'ok' then return jsonb_build_object('ok', false, 'error', v_chk); end if;
  v_total := greatest(3, least(20, coalesce((v_b.stamp->>'total')::int, 8)));
  v_cool := greatest(0, least(72, coalesce((v_b.stamp->>'cooldown_hours')::int, 4)));

  insert into public.stamp_cards(business_id, visitor_id, name, phone)
  values (v_b.id, left(p_visitor, 40), nullif(left(p_name, 60), ''), nullif(left(p_phone, 20), ''))
  on conflict (business_id, visitor_id) do update
    set name = coalesce(nullif(left(excluded.name, 60), ''), stamp_cards.name),
        phone = coalesce(nullif(left(excluded.phone, 20), ''), stamp_cards.phone)
  returning * into v_c;

  if v_c.last_stamp_at is not null and v_c.last_stamp_at > now() - make_interval(hours => v_cool) then
    return jsonb_build_object('ok', false, 'error', 'cooldown', 'next_at', v_c.last_stamp_at + make_interval(hours => v_cool));
  end if;
  if v_c.stamps >= v_total then return jsonb_build_object('ok', false, 'error', 'full'); end if;

  update public.stamp_cards set stamps = stamps + 1, visits = visits + 1, last_visit = now(), last_stamp_at = now()
  where id = v_c.id returning * into v_c;
  return jsonb_build_object('ok', true, 'stamps', v_c.stamps, 'visits', v_c.visits, 'rewards', v_c.rewards, 'full', v_c.stamps >= v_total);
end $$;

create or replace function public.redeem_reward(p_code text, p_visitor text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_b public.businesses%rowtype; v_c public.stamp_cards%rowtype; v_chk text; v_total int;
begin
  select b.* into v_b from public.businesses b join public.qr_codes q on q.business_id = b.id where q.code = lower(p_code);
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  v_chk := public._check_pin(v_b.id, p_pin);
  if v_chk <> 'ok' then return jsonb_build_object('ok', false, 'error', v_chk); end if;
  v_total := greatest(3, least(20, coalesce((v_b.stamp->>'total')::int, 8)));
  select * into v_c from public.stamp_cards where business_id = v_b.id and visitor_id = p_visitor;
  if not found or v_c.stamps < v_total then return jsonb_build_object('ok', false, 'error', 'not_full'); end if;
  update public.stamp_cards set stamps = 0, rewards = rewards + 1 where id = v_c.id returning * into v_c;
  return jsonb_build_object('ok', true, 'stamps', 0, 'visits', v_c.visits, 'rewards', v_c.rewards);
end $$;

-- ============ Owner-only functions ============
create or replace function public.set_stamp_pin(p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_pin !~ '^[0-9]{4,6}$' then return jsonb_build_object('ok', false, 'error', 'PIN must be 4 to 6 digits'); end if;
  select id into v_id from public.businesses where owner_id = auth.uid();
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'no_business'); end if;
  insert into public.stamp_secrets(business_id, pin_hash) values (v_id, extensions.crypt(p_pin, extensions.gen_salt('bf')))
  on conflict (business_id) do update set pin_hash = excluded.pin_hash;
  update public.businesses set stamp = jsonb_set(stamp, '{has_pin}', 'true'::jsonb) where id = v_id;
  delete from public.pin_fails where business_id = v_id;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.get_public_page(text) to anon, authenticated;
grant execute on function public.log_event(text, text, text, text) to anon, authenticated;
grant execute on function public.get_card(text, text) to anon, authenticated;
grant execute on function public.add_stamp(text, text, text, text, text) to anon, authenticated;
grant execute on function public.redeem_reward(text, text, text) to anon, authenticated;
revoke execute on function public.set_stamp_pin(text) from public, anon;
grant execute on function public.set_stamp_pin(text) to authenticated;

-- Optional housekeeping (run monthly, or schedule with pg_cron): keep 13 months of events.
-- delete from public.events where created_at < now() - interval '13 months';
-- delete from public.pin_fails where created_at < now() - interval '1 day';

-- ============ Admin (MK Solutions owners) ============
-- Admins are listed by auth user id, never by email, so signing up with an admin email gives nothing.
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security; -- no policies: browsers cannot read or change it

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- admin_overview(): totals, every business with scans and setup, and accounts without a business.
-- Raises not_admin for anyone not in public.admins. Full body is in the migration "smart_qr_admin".
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
-- Add an admin (run in the SQL editor): insert into public.admins (user_id) select id from auth.users where email = '...';
