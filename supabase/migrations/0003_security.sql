-- Dodatna zaštita (pokrenuti jednom u Supabase → SQL Editor, poslije 0002_device_id.sql).
--
-- Publishable ključ i adresa baze se vide u pregledniku (Inspect → Network/Sources) i to je
-- normalno: šta ko smije određuju pravila u bazi (RLS iz 0001). Ova migracija zatvara ono što
-- je ostalo otvoreno za nekoga ko poziva bazu direktno iz konzole umjesto preko panela:
--   1. pogađanje koda za povezivanje (kod ima ~1 milijardu kombinacija, ali bez ograničenja
--      bi se moglo pokušavati beskonačno) – sada najviše 10 pogrešnih pokušaja u 15 minuta
--   2. ogromni JSON-i u postavkama (zatrpavanje baze) – ograničenje veličine
--   3. ekran (TV) je u svoje postavke mogao upisati bilo šta – sada samo orijentaciju i rotaciju
--   4. najviše 50 ekrana po džematu
--   5. pomoćne funkcije koje se ne pozivaju iz aplikacije više nisu dostupne izvana

-- ---------- 1. Ograničenje pokušaja povezivanja ----------

create table if not exists public.claim_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists claim_attempts_user_idx on public.claim_attempts (user_id, at);
alter table public.claim_attempts enable row level security; -- bez pravila: niko izvana ne čita ni ne piše
revoke all on public.claim_attempts from anon, authenticated;

-- Pogrešan kod sada vraća null umjesto greške: greška bi poništila i zapis o pokušaju,
-- pa se pokušaji ne bi mogli brojati. Panel null prikazuje kao "Pogrešan kod".
create or replace function public.claim_screen(p_code text, p_dzemat uuid, p_name text, p_take_config boolean)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  s screens;
begin
  if v_uid is null or public.is_anon() or not public.is_dzemat_admin(p_dzemat) then
    raise exception 'Nemate pristup ovom džematu' using errcode = '42501';
  end if;
  if (select count(*) from claim_attempts where user_id = v_uid and at > now() - interval '15 minutes') >= 10 then
    raise exception 'Previše pogrešnih kodova. Sačekajte 15 minuta pa pokušajte ponovo.' using errcode = '42501';
  end if;
  if (select count(*) from screens where dzemat_id = p_dzemat) >= 50 then
    raise exception 'Najviše 50 ekrana po džematu';
  end if;

  select * into s from screens where pair_code = v_code and dzemat_id is null for update;
  if not found then
    insert into claim_attempts (user_id) values (v_uid);
    delete from claim_attempts where at < now() - interval '1 day';
    return null;
  end if;

  update screens set
    dzemat_id = p_dzemat,
    pair_code = null,
    name = left(coalesce(nullif(trim(p_name), ''), name), 80),
    overrides = jsonb_strip_nulls(jsonb_build_object(
      'orientation', s.local_config -> 'orientation',
      'rotate', s.local_config -> 'rotate'))
  where id = s.id;
  if p_take_config and s.local_config is not null then
    update dzemat_config set config = s.local_config - public.device_keys() where dzemat_id = p_dzemat;
  end if;
  return s.id;
end $$;

-- ---------- 2. Veličina postavki ----------
-- Sve postavke jednog džemata (s obavještenjima) imaju nekoliko KB; 200 KB je i više nego dovoljno.

alter table public.dzemat_config drop constraint if exists dzemat_config_size;
alter table public.dzemat_config add constraint dzemat_config_size
  check (jsonb_typeof(config) = 'object' and octet_length(config::text) <= 200000);

alter table public.screens drop constraint if exists screens_json_size;
alter table public.screens add constraint screens_json_size check (
  jsonb_typeof(overrides) = 'object' and octet_length(overrides::text) <= 2000
  and (local_config is null or octet_length(local_config::text) <= 200000)
);

alter table public.screens drop constraint if exists screens_app_version_len;
alter table public.screens add constraint screens_app_version_len
  check (app_version is null or char_length(app_version) <= 40);

-- ---------- 3. Ekran mijenja samo orijentaciju i rotaciju ----------

create or replace function public.clean_overrides(p jsonb) returns jsonb
language sql immutable as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'orientation', case when p ->> 'orientation' in ('auto', 'horizontal', 'vertical') then p -> 'orientation' end,
    'rotate', case when p ->> 'rotate' in ('0', '90', '180', '270') then to_jsonb((p ->> 'rotate')::int) end
  ))
$$;

create or replace function public.screen_save_overrides(p_overrides jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_anon() then
    raise exception 'Samo za ekrane' using errcode = '42501';
  end if;
  update screens set overrides = public.clean_overrides(coalesce(p_overrides, '{}'::jsonb))
  where user_id = auth.uid();
end $$;

-- I panel (admin) može upisati samo te dvije postavke ekrana
create or replace function public.screens_clean_overrides() returns trigger
language plpgsql as $$
begin
  new.overrides := public.clean_overrides(coalesce(new.overrides, '{}'::jsonb));
  return new;
end $$;

drop trigger if exists screens_clean_overrides on public.screens;
create trigger screens_clean_overrides before insert or update of overrides on public.screens
for each row execute function public.screens_clean_overrides();

-- ---------- 4/5. Prava na funkcije ----------

revoke execute on function public.claim_screen(text, uuid, text, boolean) from public, anon;
grant execute on function public.claim_screen(text, uuid, text, boolean) to authenticated;
revoke execute on function public.screen_save_overrides(jsonb) from public, anon;
grant execute on function public.screen_save_overrides(jsonb) to authenticated;

-- Supabase po defaultu daje "authenticated" pravo na svaku novu funkciju; ove se ne pozivaju
-- iz aplikacije (koriste ih samo druge funkcije i okidači)
-- (okidači se pokreću i bez ovog prava; clean_overrides ostaje jer je okidač poziva kao korisnik)
revoke execute on function
  public.new_pair_code(),
  public.touch_dzemat_config(),
  public.screens_clean_overrides()
from public, anon, authenticated;
revoke execute on function public.clean_overrides(jsonb) from public, anon;

notify pgrst, 'reload schema';
