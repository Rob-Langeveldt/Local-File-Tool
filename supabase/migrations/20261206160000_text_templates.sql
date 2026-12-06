-- Onderdeel 2: tekstbibliotheek.
-- De ingebouwde standaard- en regelteksten staan in de code
-- (src/lib/texts/defaults.ts). Past de superuser er een aan in de app, dan komt
-- de nieuwe versie in deze tabel en gaat die voor. Bestaande dossiers
-- veranderen daardoor niet: die houden hun eigen kopie en krijgen een melding.

create table public.text_templates (
  key         text primary key check (key ~ '^(std|rule)\.[a-z0-9_.]{1,150}$'),
  content     jsonb not null,
  version     integer not null default 1,
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);

create or replace function public.touch_text_template()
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
create trigger touch_text_template
  before insert or update on public.text_templates
  for each row execute function public.touch_text_template();

create or replace function public.audit_text_template()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (auth.uid(), 'template_' || lower(tg_op), 'text_templates', null,
          jsonb_build_object('key', coalesce(new.key, old.key),
                             'version', case when tg_op = 'DELETE' then old.version else new.version end));
  return coalesce(new, old);
end;
$$;
create trigger audit_text_templates after insert or update or delete on public.text_templates
  for each row execute function public.audit_text_template();

alter table public.text_templates enable row level security;

create policy text_templates_select on public.text_templates
  for select to authenticated using (public.is_active_user());
create policy text_templates_insert on public.text_templates
  for insert to authenticated with check (public.is_superuser());
create policy text_templates_update on public.text_templates
  for update to authenticated using (public.is_superuser()) with check (public.is_superuser());
create policy text_templates_delete on public.text_templates
  for delete to authenticated using (public.is_superuser());

-- Rechten (expliciet: nieuwe Supabase-projecten geven die niet automatisch)
revoke all on public.text_templates from anon;
grant select, insert, update, delete on public.text_templates to authenticated;
grant all on public.text_templates to service_role;
revoke execute on function public.touch_text_template() from public, anon;
revoke execute on function public.audit_text_template() from public, anon;
