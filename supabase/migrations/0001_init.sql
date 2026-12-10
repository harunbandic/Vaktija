-- TV Vaktija: džemati, admini, postavke i ekrani (TV-ovi).
-- Pokreće se jednom: Supabase → SQL Editor → zalijepi cijeli fajl → Run.
--
-- Ko šta smije (RLS):
--   * admin (prijavljen emailom) vidi i mijenja samo džemate u kojima je admin i njihove ekrane
--   * TV je anonimni korisnik: vidi samo svoj red u "screens" i postavke svog džemata
--   * sve ostalo (pravljenje džemata, povezivanje TV-a, spremanje s TV-a) ide kroz funkcije ispod,
--     koje same provjeravaju pristup

-- ---------- Tabele ----------

create table public.dzemati (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.dzemat_admins (
  dzemat_id uuid not null references public.dzemati (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (dzemat_id, user_id)
);
create index dzemat_admins_user_idx on public.dzemat_admins (user_id);

create table public.dzemat_config (
  dzemat_id uuid primary key references public.dzemati (id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table public.screens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade, -- anonimni korisnik TV-a
  dzemat_id uuid references public.dzemati (id) on delete set null,
  name text not null default 'TV' check (char_length(name) <= 80),
  pair_code text unique, -- kod za povezivanje dok TV nije povezan
  overrides jsonb not null default '{}'::jsonb, -- postavke samo ovog ekrana (orijentacija, rotacija)
  local_config jsonb, -- postavke s TV-a prije povezivanja (za "Preuzmi postavke s ovog TV-a")
  app_version text,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);
create index screens_dzemat_idx on public.screens (dzemat_id);

-- Postavke koje pripadaju ekranu, a ne džematu
create or replace function public.device_keys() returns text[]
language sql immutable as $$ select array['orientation', 'rotate'] $$;

-- updated_at / updated_by se postavljaju sami
create or replace function public.touch_dzemat_config() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

create trigger dzemat_config_touch before update on public.dzemat_config
for each row execute function public.touch_dzemat_config();

-- ---------- Pomoćne funkcije ----------

create or replace function public.is_anon() returns boolean
language sql stable as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

create or replace function public.is_dzemat_admin(p_dzemat uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from dzemat_admins where dzemat_id = p_dzemat and user_id = auth.uid())
$$;

create or replace function public.my_screen_dzemat() returns uuid
language sql stable security definer set search_path = public as $$
  select dzemat_id from screens where user_id = auth.uid()
$$;

-- Kod od 6 znakova bez sličnih znakova (0/O, 1/I)
create or replace function public.new_pair_code() returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  code text;
begin
  loop
    bytes := extensions.gen_random_bytes(6);
    code := '';
    for i in 0..5 loop
      code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from screens where pair_code = code);
  end loop;
  return code;
end $$;

-- ---------- RLS ----------

alter table public.dzemati enable row level security;
alter table public.dzemat_admins enable row level security;
alter table public.dzemat_config enable row level security;
alter table public.screens enable row level security;

create policy "dzemati: admin ili ekran tog dzemata cita" on public.dzemati
  for select to authenticated
  using (public.is_dzemat_admin(id) or id = public.my_screen_dzemat());
create policy "dzemati: admin mijenja naziv" on public.dzemati
  for update to authenticated
  using (public.is_dzemat_admin(id)) with check (public.is_dzemat_admin(id));

create policy "dzemat_admins: vidi svoje clanstvo i admine svog dzemata" on public.dzemat_admins
  for select to authenticated
  using (user_id = auth.uid() or public.is_dzemat_admin(dzemat_id));

create policy "dzemat_config: admin ili ekran tog dzemata cita" on public.dzemat_config
  for select to authenticated
  using (public.is_dzemat_admin(dzemat_id) or dzemat_id = public.my_screen_dzemat());
create policy "dzemat_config: admin mijenja" on public.dzemat_config
  for update to authenticated
  using (public.is_dzemat_admin(dzemat_id)) with check (public.is_dzemat_admin(dzemat_id));

create policy "screens: TV vidi sebe, admin vidi ekrane svog dzemata" on public.screens
  for select to authenticated
  using (user_id = auth.uid() or (dzemat_id is not null and public.is_dzemat_admin(dzemat_id)));
create policy "screens: admin mijenja naziv i postavke ekrana" on public.screens
  for update to authenticated
  using (dzemat_id is not null and public.is_dzemat_admin(dzemat_id))
  with check (dzemat_id is not null and public.is_dzemat_admin(dzemat_id));

-- Prava na kolone: direktno se smije mijenjati samo ono što panel stvarno mijenja
revoke all on public.dzemati, public.dzemat_admins, public.dzemat_config, public.screens from anon, authenticated;
grant select on public.dzemati, public.dzemat_admins, public.dzemat_config, public.screens to authenticated;
grant update (name) on public.dzemati to authenticated;
grant update (config) on public.dzemat_config to authenticated;
grant update (name, overrides) on public.screens to authenticated;

-- ---------- Funkcije za panel ----------

-- Novi džemat; onaj ko ga pravi postaje admin. TV (anonimni korisnik) ne može.
create or replace function public.create_dzemat(p_name text, p_config jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or public.is_anon() then
    raise exception 'Za ovo je potrebna prijava' using errcode = '42501';
  end if;
  if (select count(*) from dzemat_admins where user_id = v_uid) >= 10 then
    raise exception 'Najviše 10 džemata po nalogu';
  end if;
  insert into dzemati (name, created_by) values (trim(p_name), v_uid) returning id into v_id;
  insert into dzemat_admins (dzemat_id, user_id) values (v_id, v_uid);
  insert into dzemat_config (dzemat_id, config, updated_by)
  values (v_id, coalesce(p_config, '{}'::jsonb) - public.device_keys(), v_uid);
  return v_id;
end $$;

-- Povezivanje TV-a s džematom pomoću koda s ekrana
create or replace function public.claim_screen(p_code text, p_dzemat uuid, p_name text, p_take_config boolean)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  s screens;
begin
  if public.is_anon() or not public.is_dzemat_admin(p_dzemat) then
    raise exception 'Nemate pristup ovom džematu' using errcode = '42501';
  end if;
  select * into s from screens where pair_code = v_code and dzemat_id is null for update;
  if not found then
    raise exception 'Pogrešan kod ili je ekran već povezan';
  end if;
  update screens set
    dzemat_id = p_dzemat,
    pair_code = null,
    name = coalesce(nullif(trim(p_name), ''), name),
    -- ekran zadrži svoju orijentaciju i rotaciju
    overrides = jsonb_strip_nulls(jsonb_build_object(
      'orientation', s.local_config -> 'orientation',
      'rotate', s.local_config -> 'rotate'))
  where id = s.id;
  if p_take_config and s.local_config is not null then
    update dzemat_config set config = s.local_config - public.device_keys() where dzemat_id = p_dzemat;
  end if;
  return s.id;
end $$;

-- Odspajanje ekrana: može admin džemata ili sam TV. TV dobija novi kod.
create or replace function public.unpair_screen(p_screen uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  s screens;
begin
  select * into s from screens where id = p_screen for update;
  if not found or not (s.user_id = auth.uid() or (s.dzemat_id is not null and public.is_dzemat_admin(s.dzemat_id))) then
    raise exception 'Nemate pristup ovom ekranu' using errcode = '42501';
  end if;
  update screens set dzemat_id = null, pair_code = public.new_pair_code() where id = s.id;
end $$;

-- ---------- Funkcije za TV ----------

-- TV se javi: prvi put se registruje i dobije kod; inače dobije svoje stanje i postavke džemata.
-- p_local_config se pamti samo dok TV nije povezan.
create or replace function public.screen_sync(p_local_config jsonb, p_app_version text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  s screens;
  c dzemat_config;
  v_name text;
begin
  if v_uid is null or not public.is_anon() then
    raise exception 'Samo za ekrane' using errcode = '42501';
  end if;
  select * into s from screens where user_id = v_uid for update;
  if not found then
    insert into screens (user_id, local_config, app_version, pair_code, last_seen_at)
    values (v_uid, p_local_config, p_app_version, public.new_pair_code(), now())
    returning * into s;
  else
    update screens set
      last_seen_at = now(),
      app_version = coalesce(p_app_version, app_version),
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

-- Spremanje postavki s TV-a. Ako je u međuvremenu neko sačuvao iz panela
-- (p_expected se ne poklapa), ništa se ne mijenja i vraća se verzija s servera.
create or replace function public.screen_save_config(p_config jsonb, p_expected timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s screens;
  c dzemat_config;
begin
  select * into s from screens where user_id = auth.uid();
  if not found or s.dzemat_id is null then
    raise exception 'Ekran nije povezan' using errcode = '42501';
  end if;
  select * into c from dzemat_config where dzemat_id = s.dzemat_id for update;
  if p_expected is not null and c.updated_at <> p_expected then
    return jsonb_build_object('ok', false, 'config', c.config, 'updated_at', c.updated_at);
  end if;
  update dzemat_config set config = p_config - public.device_keys()
  where dzemat_id = s.dzemat_id
  returning * into c;
  return jsonb_build_object('ok', true, 'config', c.config, 'updated_at', c.updated_at);
end $$;

create or replace function public.screen_save_overrides(p_overrides jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  update screens set overrides = coalesce(p_overrides, '{}'::jsonb) where user_id = auth.uid();
end $$;

-- Funkcije smiju pozivati samo prijavljeni (admini i TV-ovi kao anonimni korisnici)
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.create_dzemat(text, jsonb),
  public.claim_screen(text, uuid, text, boolean),
  public.unpair_screen(uuid),
  public.screen_sync(jsonb, text),
  public.screen_save_config(jsonb, timestamptz),
  public.screen_save_overrides(jsonb),
  public.is_dzemat_admin(uuid),
  public.my_screen_dzemat(),
  public.is_anon(),
  public.device_keys()
to authenticated;

-- ---------- Realtime (promjene uživo) ----------
alter publication supabase_realtime add table public.dzemat_config, public.screens;
