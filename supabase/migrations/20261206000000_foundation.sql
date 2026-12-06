-- Fundament: gebruikers, rollen, klanten, dossiers, vergrendeling en audit-log.
-- Alle tabellen staan achter Row Level Security. Toegang vereist een actief
-- profiel en een sessie met MFA (aal2).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Rollen en profielen
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('superuser', 'editor', 'viewer');

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null unique,
  full_name  text,
  role       public.app_role not null default 'editor',
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

comment on table public.profiles is 'Een rij per gebruiker; rol en blokkade worden door de superuser beheerd.';

-- Alleen e-mailadressen van Borgen Tax mogen een account hebben.
create or replace function public.enforce_borgen_domain()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.email is null or lower(new.email) !~ '^[^@]+@borgentax\.nl$' then
    raise exception 'Alleen e-mailadressen op @borgentax.nl zijn toegestaan'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger enforce_borgen_domain
  before insert or update of email on auth.users
  for each row execute function public.enforce_borgen_domain();

-- Maak automatisch een profiel aan voor elke nieuwe (uitgenodigde) gebruiker.
-- De rol komt uit app_metadata, die alleen de server (secret key) kan zetten.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.app_role;
begin
  v_role := coalesce(
    nullif(new.raw_app_meta_data ->> 'role', '')::public.app_role,
    'editor'
  );
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    lower(new.email),
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    v_role
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Toegangshulpen (gebruikt in RLS en functies)
-- ---------------------------------------------------------------------------
create or replace function public.has_mfa()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

create or replace function public.current_role_if_active()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.is_active
    and public.has_mfa();
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.current_role_if_active() is not null;
$$;

create or replace function public.can_edit()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(public.current_role_if_active() in ('superuser', 'editor'), false);
$$;

create or replace function public.is_superuser()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(public.current_role_if_active() = 'superuser', false);
$$;

-- ---------------------------------------------------------------------------
-- Klanten en dossiers
-- ---------------------------------------------------------------------------
create table public.clients (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  short_name text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (name)
);

create type public.dossier_status as enum ('concept', 'review', 'definitief');

create table public.dossiers (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients (id) on delete restrict,
  fiscal_year integer not null check (fiscal_year between 2000 and 2100),
  status      public.dossier_status not null default 'concept',
  version     integer not null default 1,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (client_id, fiscal_year)
);

comment on column public.dossiers.version is
  'Optimistische versiecontrole: elke wijziging verhoogt het nummer.';

create or replace function public.bump_dossier_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

create trigger bump_dossier_version
  before update on public.dossiers
  for each row execute function public.bump_dossier_version();

-- ---------------------------------------------------------------------------
-- Vergrendeling per dossier
-- ---------------------------------------------------------------------------
-- Een vergrendeling vervalt als de browser van de houder 2 minuten geen
-- hartslag stuurt (venster gesloten, of 20 minuten geen activiteit: dan stopt
-- de browser met hartslagen).
create table public.dossier_locks (
  dossier_id   uuid primary key references public.dossiers (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  acquired_at  timestamptz not null default now(),
  heartbeat_at timestamptz not null default now()
);

create or replace function public.lock_timeout()
returns interval
language sql
immutable
as $$ select interval '2 minutes' $$;

-- ---------------------------------------------------------------------------
-- Audit-log
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  user_id    uuid references public.profiles (id) on delete set null,
  action     text not null,
  entity     text,
  entity_id  uuid,
  details    jsonb not null default '{}'::jsonb
);

create index audit_log_at_idx on public.audit_log (at desc);

create or replace function public.log_event(
  p_action text, p_entity text, p_entity_id uuid, p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_active_user() then
    raise exception 'Geen toegang' using errcode = 'insufficient_privilege';
  end if;
  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb));
end;
$$;

-- Wijzigingen in klanten en dossiers komen automatisch in het log.
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(new.id, old.id),
    case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

create trigger audit_clients after insert or update or delete on public.clients
  for each row execute function public.audit_row_change();
create trigger audit_dossiers after insert or update or delete on public.dossiers
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- Vergrendelfuncties
-- ---------------------------------------------------------------------------
-- Probeert de vergrendeling te nemen. Geeft altijd de huidige houder terug.
create or replace function public.acquire_dossier_lock(p_dossier_id uuid)
returns table (acquired boolean, holder_id uuid, holder_name text, holder_since timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_got uuid;
begin
  if not public.can_edit() then
    raise exception 'Geen bewerkrechten' using errcode = 'insufficient_privilege';
  end if;

  insert into public.dossier_locks as l (dossier_id, user_id, acquired_at, heartbeat_at)
  values (p_dossier_id, v_uid, now(), now())
  on conflict (dossier_id) do update
    set user_id      = excluded.user_id,
        acquired_at  = case when l.user_id = excluded.user_id then l.acquired_at else now() end,
        heartbeat_at = now()
    where l.user_id = excluded.user_id
       or l.heartbeat_at < now() - public.lock_timeout()
  returning l.dossier_id into v_got;

  if v_got is not null then
    insert into public.audit_log (user_id, action, entity, entity_id)
    values (v_uid, 'lock_acquired', 'dossiers', p_dossier_id);
  end if;

  return query
    select (l.user_id = v_uid), l.user_id, coalesce(p.full_name, p.email), l.acquired_at
    from public.dossier_locks l
    join public.profiles p on p.id = l.user_id
    where l.dossier_id = p_dossier_id;
end;
$$;

-- Houdt de vergrendeling vast. Geeft false als die inmiddels kwijt is.
create or replace function public.heartbeat_dossier_lock(p_dossier_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_edit() then
    return false;
  end if;
  update public.dossier_locks
     set heartbeat_at = now()
   where dossier_id = p_dossier_id
     and user_id = auth.uid()
     and heartbeat_at >= now() - public.lock_timeout();
  return found;
end;
$$;

create or replace function public.release_dossier_lock(p_dossier_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.dossier_locks
   where dossier_id = p_dossier_id and user_id = auth.uid();
  if found then
    insert into public.audit_log (user_id, action, entity, entity_id)
    values (auth.uid(), 'lock_released', 'dossiers', p_dossier_id);
  end if;
end;
$$;

create or replace function public.force_release_dossier_lock(p_dossier_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_holder uuid;
begin
  if not public.is_superuser() then
    raise exception 'Alleen de superuser kan een vergrendeling vrijgeven'
      using errcode = 'insufficient_privilege';
  end if;
  delete from public.dossier_locks where dossier_id = p_dossier_id
  returning user_id into v_holder;
  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (auth.uid(), 'lock_force_released', 'dossiers', p_dossier_id,
          jsonb_build_object('previous_holder', v_holder));
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles      enable row level security;
alter table public.clients       enable row level security;
alter table public.dossiers      enable row level security;
alter table public.dossier_locks enable row level security;
alter table public.audit_log     enable row level security;

create policy profiles_select on public.profiles
  for select to authenticated using (public.is_active_user() or id = auth.uid());

create policy clients_select on public.clients
  for select to authenticated using (public.is_active_user());
create policy clients_insert on public.clients
  for insert to authenticated with check (public.can_edit());
create policy clients_update on public.clients
  for update to authenticated using (public.can_edit()) with check (public.can_edit());

create policy dossiers_select on public.dossiers
  for select to authenticated using (public.is_active_user());
create policy dossiers_insert on public.dossiers
  for insert to authenticated with check (public.can_edit());
-- Wijzigen mag alleen wie de vergrendeling heeft.
create policy dossiers_update on public.dossiers
  for update to authenticated
  using (
    public.can_edit()
    and exists (
      select 1 from public.dossier_locks l
      where l.dossier_id = dossiers.id
        and l.user_id = auth.uid()
        and l.heartbeat_at >= now() - public.lock_timeout()
    )
  )
  with check (public.can_edit());

create policy locks_select on public.dossier_locks
  for select to authenticated using (public.is_active_user());

create policy audit_select on public.audit_log
  for select to authenticated using (public.is_superuser());

-- Profielwijzigingen, verwijderen en directe schrijfacties op locks en log
-- lopen uitsluitend via de server (secret key) of de functies hierboven.
revoke insert, update, delete on public.profiles      from anon, authenticated;
revoke insert, update, delete on public.dossier_locks from anon, authenticated;
revoke insert, update, delete on public.audit_log     from anon, authenticated;
revoke delete on public.clients, public.dossiers from anon, authenticated;
revoke all on public.profiles, public.clients, public.dossiers, public.dossier_locks, public.audit_log from anon;

revoke execute on function public.acquire_dossier_lock(uuid)       from public, anon;
revoke execute on function public.heartbeat_dossier_lock(uuid)     from public, anon;
revoke execute on function public.release_dossier_lock(uuid)       from public, anon;
revoke execute on function public.force_release_dossier_lock(uuid) from public, anon;
revoke execute on function public.log_event(text, text, uuid, jsonb) from public, anon;
grant execute on function public.acquire_dossier_lock(uuid)       to authenticated;
grant execute on function public.heartbeat_dossier_lock(uuid)     to authenticated;
grant execute on function public.release_dossier_lock(uuid)       to authenticated;
grant execute on function public.force_release_dossier_lock(uuid) to authenticated;
grant execute on function public.log_event(text, text, uuid, jsonb) to authenticated;
