-- MK Smart QR + MK Invoice Maker (same Supabase project): extra protection. Run once after schema.sql. Safe to re-run.

-- 1. Domain lock on the database. Browsers always send the real website address in the Origin header and a page cannot
--    change it, so a copy of the tool on another website cannot use this database. (A request with no Origin does not
--    come from a web page on another site; row level security still decides what it may see.)
create or replace function public.mk_check_origin() returns void
language plpgsql set search_path = '' as $$
declare o text := coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'origin', '');
begin
  if o = ''
     or o ~ '^https://([a-z0-9-]+\.)*mksolutionsind\.com$'
     or o ~ '^https://(mk-smart-qr|smarqr|freeinmak(-bytb)?)((-[a-z0-9-]+)?-mtb11)?\.vercel\.app$'
     or o ~ '^http://(localhost|127\.0\.0\.1)(:[0-9]+)?$' then return; end if;
  raise exception 'This tool works only on www.mksolutionsind.com' using errcode = '42501';
end $$;
grant execute on function public.mk_check_origin() to anon, authenticated, service_role;
alter role authenticator set pgrst.db_pre_request = 'public.mk_check_origin';
notify pgrst, 'reload config';

-- 2. Visitors without a login never touch tables directly, only the public functions. RLS already stops them; this is a second lock.
revoke all on public.businesses, public.qr_codes, public.events, public.stamp_cards from anon;
revoke truncate, references, trigger on public.businesses, public.qr_codes, public.events, public.stamp_cards from authenticated;
revoke all on public.admins from anon, authenticated;

-- 3. Staff PIN guessing. Before: 10 wrong PINs in 15 minutes per shop, so a 4-digit PIN could be found in about 10 days.
--    Now also 5 per visitor address in 15 minutes and 60 per shop in a day, with a lock so parallel tries are counted.
alter table public.pin_fails add column if not exists who text;
create or replace function public._check_pin(p_business uuid, p_pin text) returns text
language plpgsql security definer set search_path = public as $$
declare v_hash text; h json := nullif(current_setting('request.headers', true), '')::json; v_who text;
begin
  perform pg_advisory_xact_lock(hashtextextended('pin:' || p_business::text, 0));
  -- The address is stored only as a hash, and rows older than two days are removed.
  v_who := md5(p_business::text || coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), ''));
  delete from public.pin_fails where business_id = p_business and created_at < now() - interval '2 days';
  if (select count(*) from public.pin_fails where business_id = p_business and created_at > now() - interval '15 minutes') >= 10
     or (select count(*) from public.pin_fails where business_id = p_business and who = v_who and created_at > now() - interval '15 minutes') >= 5
     or (select count(*) from public.pin_fails where business_id = p_business and created_at > now() - interval '1 day') >= 60 then
    return 'locked';
  end if;
  select pin_hash into v_hash from public.stamp_secrets where business_id = p_business;
  if v_hash is null then return 'no_pin'; end if;
  if extensions.crypt(coalesce(p_pin, ''), v_hash) <> v_hash then
    insert into public.pin_fails(business_id, who) values (p_business, v_who);
    return 'bad_pin';
  end if;
  return 'ok';
end $$;
revoke all on function public._check_pin(uuid, text) from public, anon, authenticated;

-- 4. Fake scans: at most 120 a minute and 20,000 a day per shop, so nobody can fill the database with junk.
create or replace function public.log_event(p_code text, p_kind text, p_target text, p_visitor text) returns void
language plpgsql security definer set search_path = public as $$
declare v_q public.qr_codes%rowtype;
begin
  if p_kind not in ('scan','click') then return; end if;
  select * into v_q from public.qr_codes where code = lower(p_code);
  if not found then return; end if;
  if exists (select 1 from public.events e where e.business_id = v_q.business_id and e.visitor_id = left(p_visitor, 40)
             and e.kind = p_kind and coalesce(e.target,'') = coalesce(left(p_target,40),'')
             and e.created_at > now() - interval '30 seconds') then return; end if;
  if (select count(*) from (select 1 from public.events e where e.business_id = v_q.business_id and e.created_at > now() - interval '1 minute' limit 120) m) >= 120
     or (select count(*) from (select 1 from public.events e where e.business_id = v_q.business_id and e.created_at > now() - interval '1 day' limit 20000) d) >= 20000 then return; end if;
  insert into public.events(business_id, qr_id, kind, target, visitor_id)
  values (v_q.business_id, v_q.id, p_kind, left(p_target, 40), left(p_visitor, 40));
end $$;
