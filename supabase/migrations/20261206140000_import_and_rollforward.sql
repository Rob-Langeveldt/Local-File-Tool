-- Onderdeel 1: import van de client data sheet, jaardossiers en roll-forward.
--
-- Uitgangspunten
-- * Een dossier is klant + boekjaar. Een nieuw jaar kan worden aangemaakt vanuit
--   het vorige jaar (roll-forward): alle gegevens en alle teksten worden
--   overgenomen. Teksten krijgen de status 'overgenomen' (alleen een indicator,
--   blokkeert niets) tot iemand ze voor het nieuwe jaar beoordeelt.
-- * Een dossier met status 'definitief' is bevroren: gegevens, teksten,
--   beoordelingen en imports kunnen niet meer wijzigen. Alleen de superuser kan
--   een definitief dossier heropenen.
-- * Het geuploade Excelbestand zelf wordt niet bewaard (dataminimalisatie);
--   alleen bestandsnaam, hash, de uitgelezen gegevens en het importverslag.
-- * Nieuwe Supabase-projecten geven geen automatische tabelrechten: alle
--   GRANTs staan onderaan expliciet.

-- ---------------------------------------------------------------------------
-- Dossiers: koppeling aan vorig jaar en bevriezen
-- ---------------------------------------------------------------------------
alter table public.dossiers
  add column previous_dossier_id uuid references public.dossiers (id) on delete set null;

create or replace function public.dossier_is_frozen(p_dossier_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select d.status = 'definitief' from public.dossiers d where d.id = p_dossier_id), false);
$$;

-- Mag de huidige gebruiker nu in dit dossier schrijven?
create or replace function public.can_write_dossier(p_dossier_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_edit()
     and not public.dossier_is_frozen(p_dossier_id)
     and exists (
       select 1 from public.dossier_locks l
       where l.dossier_id = p_dossier_id
         and l.user_id = auth.uid()
         and l.heartbeat_at >= now() - public.lock_timeout()
     );
$$;

create or replace function public.guard_dossier_reopen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'definitief' and new.status <> 'definitief' and not public.is_superuser() then
    raise exception 'Een definitief dossier kan alleen door de superuser worden heropend'
      using errcode = 'insufficient_privilege';
  end if;
  if new.previous_dossier_id is distinct from old.previous_dossier_id then
    raise exception 'De koppeling aan het vorige jaar kan niet worden gewijzigd'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

create trigger guard_dossier_reopen
  before update on public.dossiers
  for each row execute function public.guard_dossier_reopen();

-- Algemene bewaking voor alle tabellen die bij een dossier horen.
create or replace function public.guard_frozen_dossier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.dossier_is_frozen(coalesce(new.dossier_id, old.dossier_id)) then
    raise exception 'Dit dossier is definitief en kan niet meer worden gewijzigd'
      using errcode = 'insufficient_privilege';
  end if;
  return coalesce(new, old);
end;
$$;

-- ---------------------------------------------------------------------------
-- Imports
-- ---------------------------------------------------------------------------
create type public.import_status as enum ('pending', 'applied', 'discarded');

create table public.imports (
  id           uuid primary key default gen_random_uuid(),
  dossier_id   uuid not null references public.dossiers (id) on delete cascade,
  file_name    text not null check (length(file_name) <= 255),
  file_sha256  text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  file_size    integer not null check (file_size > 0),
  parsed       jsonb not null,
  report       jsonb not null,
  status       public.import_status not null default 'pending',
  created_by   uuid not null default auth.uid() references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  applied_by   uuid references public.profiles (id) on delete set null,
  applied_at   timestamptz
);
create index imports_dossier_idx on public.imports (dossier_id, created_at desc);

create trigger guard_frozen_imports
  before insert or update or delete on public.imports
  for each row execute function public.guard_frozen_dossier();

-- ---------------------------------------------------------------------------
-- Dossiergegevens (uitgelezen client data sheet, gevalideerd door de app)
-- ---------------------------------------------------------------------------
create table public.dossier_data (
  dossier_id          uuid primary key references public.dossiers (id) on delete cascade,
  schema_version      integer not null,
  data                jsonb not null,
  source_import_id    uuid references public.imports (id) on delete set null,
  carried_from        uuid references public.dossiers (id) on delete set null,
  updated_by          uuid references public.profiles (id) on delete set null,
  updated_at          timestamptz not null default now()
);

create trigger guard_frozen_dossier_data
  before insert or update or delete on public.dossier_data
  for each row execute function public.guard_frozen_dossier();

-- ---------------------------------------------------------------------------
-- Teksten van de local file (per sectie, in de webapp bewerkt)
-- ---------------------------------------------------------------------------
create type public.text_status as enum ('concept', 'overgenomen', 'beoordeeld');

create table public.dossier_texts (
  dossier_id    uuid not null references public.dossiers (id) on delete cascade,
  section_key   text not null check (section_key ~ '^[a-z0-9][a-z0-9_.:-]{0,199}$'),
  content       jsonb not null,
  status        public.text_status not null default 'concept',
  carried_from  uuid references public.dossiers (id) on delete set null,
  version       integer not null default 1,
  updated_by    uuid references public.profiles (id) on delete set null,
  updated_at    timestamptz not null default now(),
  primary key (dossier_id, section_key)
);

create or replace function public.touch_dossier_text()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  if tg_op = 'UPDATE' then
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;

create trigger guard_frozen_dossier_texts
  before insert or update or delete on public.dossier_texts
  for each row execute function public.guard_frozen_dossier();
create trigger touch_dossier_text
  before insert or update on public.dossier_texts
  for each row execute function public.touch_dossier_text();

-- ---------------------------------------------------------------------------
-- Beoordeling van de antwoorden op tabblad General
-- (answer_hash: zodra het antwoord bij een nieuwe import wijzigt, vervalt de
--  beoordeling vanzelf, omdat de app de hash vergelijkt)
-- ---------------------------------------------------------------------------
create table public.general_reviews (
  dossier_id   uuid not null references public.dossiers (id) on delete cascade,
  question_no  integer not null check (question_no between 1 and 999),
  answer_hash  text not null,
  reviewed_by  uuid not null default auth.uid() references public.profiles (id) on delete set null,
  reviewed_at  timestamptz not null default now(),
  primary key (dossier_id, question_no)
);

create trigger guard_frozen_general_reviews
  before insert or update or delete on public.general_reviews
  for each row execute function public.guard_frozen_dossier();

-- ---------------------------------------------------------------------------
-- Import toepassen (atomair)
-- ---------------------------------------------------------------------------
create or replace function public.apply_import(p_import_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_imp public.imports%rowtype;
begin
  select * into v_imp from public.imports where id = p_import_id for update;
  if not found then
    raise exception 'Import niet gevonden' using errcode = 'no_data_found';
  end if;
  if not public.can_write_dossier(v_imp.dossier_id) then
    raise exception 'U heeft dit dossier niet (meer) vergrendeld, of het is definitief'
      using errcode = 'insufficient_privilege';
  end if;
  if v_imp.status <> 'pending' then
    raise exception 'Deze import is al verwerkt of verworpen' using errcode = 'check_violation';
  end if;
  if (v_imp.parsed ->> 'schemaVersion') is null then
    raise exception 'Import mist schemaVersion' using errcode = 'check_violation';
  end if;

  insert into public.dossier_data as d (dossier_id, schema_version, data, source_import_id, carried_from, updated_by, updated_at)
  values (v_imp.dossier_id, (v_imp.parsed ->> 'schemaVersion')::int, v_imp.parsed, v_imp.id, null, auth.uid(), now())
  on conflict (dossier_id) do update
    set schema_version   = excluded.schema_version,
        data             = excluded.data,
        source_import_id = excluded.source_import_id,
        carried_from     = null,
        updated_by       = excluded.updated_by,
        updated_at       = excluded.updated_at;

  update public.imports
     set status = 'applied', applied_by = auth.uid(), applied_at = now()
   where id = v_imp.id;
  update public.imports
     set status = 'discarded'
   where dossier_id = v_imp.dossier_id and status = 'pending' and id <> v_imp.id;

  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (auth.uid(), 'import_applied', 'dossiers', v_imp.dossier_id,
          jsonb_build_object('import_id', v_imp.id, 'file_name', v_imp.file_name, 'file_sha256', v_imp.file_sha256));
end;
$$;

-- ---------------------------------------------------------------------------
-- Roll-forward: nieuw jaar aanmaken vanuit een bestaand dossier
-- ---------------------------------------------------------------------------
create or replace function public.roll_forward_dossier(p_from uuid, p_fiscal_year integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_src public.dossiers%rowtype;
  v_new uuid;
begin
  if not public.can_edit() then
    raise exception 'Geen bewerkrechten' using errcode = 'insufficient_privilege';
  end if;
  select * into v_src from public.dossiers where id = p_from;
  if not found then
    raise exception 'Brondossier niet gevonden' using errcode = 'no_data_found';
  end if;
  if p_fiscal_year <= v_src.fiscal_year then
    raise exception 'Het nieuwe boekjaar moet na % liggen', v_src.fiscal_year using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.dossiers where client_id = v_src.client_id and fiscal_year = p_fiscal_year) then
    raise exception 'Voor deze klant bestaat al een dossier voor %', p_fiscal_year using errcode = 'unique_violation';
  end if;

  insert into public.dossiers (client_id, fiscal_year, status, created_by, previous_dossier_id)
  values (v_src.client_id, p_fiscal_year, 'concept', auth.uid(), v_src.id)
  returning id into v_new;

  insert into public.dossier_data (dossier_id, schema_version, data, source_import_id, carried_from, updated_by)
  select v_new, d.schema_version, d.data, null, v_src.id, auth.uid()
  from public.dossier_data d where d.dossier_id = v_src.id;

  insert into public.dossier_texts (dossier_id, section_key, content, status, carried_from)
  select v_new, t.section_key, t.content, 'overgenomen', v_src.id
  from public.dossier_texts t where t.dossier_id = v_src.id;

  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (auth.uid(), 'roll_forward', 'dossiers', v_new,
          jsonb_build_object('from_dossier', v_src.id, 'from_year', v_src.fiscal_year, 'to_year', p_fiscal_year));
  return v_new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.imports         enable row level security;
alter table public.dossier_data    enable row level security;
alter table public.dossier_texts   enable row level security;
alter table public.general_reviews enable row level security;

create policy imports_select on public.imports
  for select to authenticated using (public.is_active_user());
create policy imports_insert on public.imports
  for insert to authenticated
  with check (public.can_write_dossier(dossier_id) and created_by = auth.uid() and status = 'pending');
create policy imports_update on public.imports
  for update to authenticated
  using (public.can_write_dossier(dossier_id) and status = 'pending')
  with check (public.can_write_dossier(dossier_id) and status = 'discarded');

create policy dossier_data_select on public.dossier_data
  for select to authenticated using (public.is_active_user());

create policy dossier_texts_select on public.dossier_texts
  for select to authenticated using (public.is_active_user());
create policy dossier_texts_insert on public.dossier_texts
  for insert to authenticated with check (public.can_write_dossier(dossier_id));
create policy dossier_texts_update on public.dossier_texts
  for update to authenticated
  using (public.can_write_dossier(dossier_id))
  with check (public.can_write_dossier(dossier_id));

create policy general_reviews_select on public.general_reviews
  for select to authenticated using (public.is_active_user());
create policy general_reviews_insert on public.general_reviews
  for insert to authenticated
  with check (public.can_write_dossier(dossier_id) and reviewed_by = auth.uid());
create policy general_reviews_update on public.general_reviews
  for update to authenticated
  using (public.can_write_dossier(dossier_id))
  with check (public.can_write_dossier(dossier_id) and reviewed_by = auth.uid());
create policy general_reviews_delete on public.general_reviews
  for delete to authenticated using (public.can_write_dossier(dossier_id));

-- Audit van tekstwijzigingen (zonder volledige inhoud, om het log klein te houden)
create or replace function public.audit_text_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (auth.uid(), 'text_' || lower(tg_op), 'dossiers', coalesce(new.dossier_id, old.dossier_id),
          jsonb_build_object('section', coalesce(new.section_key, old.section_key),
                             'status', case when tg_op = 'DELETE' then old.status else new.status end));
  return coalesce(new, old);
end;
$$;
create trigger audit_dossier_texts after insert or update or delete on public.dossier_texts
  for each row execute function public.audit_text_change();

-- ---------------------------------------------------------------------------
-- Rechten (expliciet)
-- ---------------------------------------------------------------------------
revoke all on public.imports, public.dossier_data, public.dossier_texts, public.general_reviews from anon;
grant select, insert, update on public.imports to authenticated;
grant select on public.dossier_data to authenticated;
grant select, insert, update on public.dossier_texts to authenticated;
grant select, insert, update, delete on public.general_reviews to authenticated;
grant all on public.imports, public.dossier_data, public.dossier_texts, public.general_reviews to service_role;

revoke execute on function public.dossier_is_frozen(uuid)            from public, anon;
revoke execute on function public.can_write_dossier(uuid)            from public, anon;
revoke execute on function public.apply_import(uuid)                 from public, anon;
revoke execute on function public.roll_forward_dossier(uuid, integer) from public, anon;
revoke execute on function public.audit_text_change()                from public, anon;
grant execute on function public.dossier_is_frozen(uuid)             to authenticated, service_role;
grant execute on function public.can_write_dossier(uuid)             to authenticated, service_role;
grant execute on function public.apply_import(uuid)                  to authenticated, service_role;
grant execute on function public.roll_forward_dossier(uuid, integer) to authenticated, service_role;
