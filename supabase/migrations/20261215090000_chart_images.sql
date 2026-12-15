-- Afbeeldingen uit tabblad Charts bewaren (voor Word). Het Excelbestand zelf wordt niet bewaard.
alter table public.imports add column charts jsonb not null default '[]'::jsonb check (jsonb_typeof(charts) = 'array');
alter table public.dossier_data add column charts jsonb not null default '[]'::jsonb check (jsonb_typeof(charts) = 'array');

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
  insert into public.dossier_data as d (dossier_id, schema_version, data, charts, source_import_id, carried_from, updated_by, updated_at)
  values (v_imp.dossier_id, (v_imp.parsed ->> 'schemaVersion')::int, v_imp.parsed, v_imp.charts, v_imp.id, null, auth.uid(), now())
  on conflict (dossier_id) do update
    set schema_version   = excluded.schema_version,
        data             = excluded.data,
        charts           = excluded.charts,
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
  insert into public.dossier_data (dossier_id, schema_version, data, charts, source_import_id, carried_from, updated_by)
  select v_new, d.schema_version, d.data, d.charts, null, v_src.id, auth.uid()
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

revoke execute on function public.apply_import(uuid)                 from public, anon;
revoke execute on function public.roll_forward_dossier(uuid, integer) from public, anon;
grant execute on function public.apply_import(uuid)                  to authenticated, service_role;
grant execute on function public.roll_forward_dossier(uuid, integer) to authenticated, service_role;
