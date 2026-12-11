-- TV pamti povezivanje i nakon ponovne instalacije aplikacije.
--
-- TV je u bazi anonimni korisnik čija se prijava čuva samo u memoriji aplikacije. Kad se
-- aplikacija obriše i ponovo instalira (ili joj se obrišu podaci), prijava nestane, TV postane
-- novi korisnik i dobije novi kod za povezivanje. Zato TV sada šalje i ID uređaja (Android ID,
-- isti za istu aplikaciju na istom uređaju i nakon ponovne instalacije). Ako ekran s tim
-- uređajem već postoji, preuzima se postojeći ekran (s džematom, nazivom i postavkama).
--
-- U bazi se čuva samo SHA-256 sažetak ID-a, pa ni admin koji vidi red ekrana ne može
-- preuzeti tuđi ekran.
--
-- Pokrenuti jednom u Supabase → SQL Editor (poslije 0001_init.sql).

alter table public.screens add column if not exists device_hash text unique;

-- stara verzija s dva parametra bi se miješala s novom (PostgREST ne bi znao koju da pozove)
drop function if exists public.screen_sync(jsonb, text);

create or replace function public.screen_sync(
  p_local_config jsonb,
  p_app_version text,
  p_device_id text default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_hash text;
  s screens;
  c dzemat_config;
  v_name text;
begin
  if v_uid is null or not public.is_anon() then
    raise exception 'Samo za ekrane' using errcode = '42501';
  end if;
  if p_device_id is not null and char_length(p_device_id) between 8 and 128 then
    v_hash := encode(extensions.digest('tvv-device:' || p_device_id, 'sha256'), 'hex');
  end if;

  select * into s from screens where user_id = v_uid for update;
  if not found and v_hash is not null then
    -- isti uređaj, nova prijava (aplikacija ponovo instalirana): preuzmi postojeći ekran
    select * into s from screens where device_hash = v_hash for update;
    if found then
      update screens set user_id = v_uid where id = s.id returning * into s;
    end if;
  end if;

  if s.id is null then
    insert into screens (user_id, device_hash, local_config, app_version, pair_code, last_seen_at)
    values (v_uid, v_hash, p_local_config, p_app_version, public.new_pair_code(), now())
    returning * into s;
  else
    update screens set
      last_seen_at = now(),
      app_version = coalesce(p_app_version, app_version),
      -- stari ekrani dobiju ID uređaja pri prvoj sinhronizaciji (ako ga nema neki drugi ekran)
      device_hash = case
        when device_hash is null and not exists (select 1 from screens x where x.device_hash = v_hash)
        then v_hash else device_hash end,
      local_config = case when dzemat_id is null then coalesce(p_local_config, local_config) else local_config end,
      pair_code = case when dzemat_id is null and pair_code is null then public.new_pair_code() else pair_code end
    where id = s.id
    returning * into s;
  end if;

  if s.dzemat_id is not null then
    select * into c from dzemat_config where dzemat_id = s.dzemat_id;
    select name into v_name from dzemati where id = s.dzemat_id;
  end if;

  return jsonb_build_object(
    'screen_id', s.id,
    'name', s.name,
    'pair_code', s.pair_code,
    'dzemat_id', s.dzemat_id,
    'dzemat_name', v_name,
    'overrides', s.overrides,
    'config', c.config,
    'updated_at', c.updated_at
  );
end $$;

revoke execute on function public.screen_sync(jsonb, text, text) from public, anon;
grant execute on function public.screen_sync(jsonb, text, text) to authenticated;

-- da PostgREST odmah vidi novu funkciju
notify pgrst, 'reload schema';
