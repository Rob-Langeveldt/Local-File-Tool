-- Test van de tekstbibliotheek. Draai na import_rollforward_test.sql.
\set QUIET on
create or replace function pg_temp.as_user(p_id uuid, p_aal text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'aal', p_aal)::text, false);
$$;
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'TEST FAILED: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;

reset role;
update public.profiles set is_active = true;
set role authenticated;

-- Bewerker mag niet schrijven
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b','aal2');
do $$ begin
  begin
    insert into public.text_templates (key, content) values ('std.ch1.objectives', '{"doc":{}}');
    raise exception 'TEST FAILED: bewerker kan bibliotheek wijzigen';
  exception when insufficient_privilege then raise notice 'ok: bewerker kan bibliotheek niet wijzigen';
  end;
end $$;

-- Superuser wel, versie loopt op, audit wordt geschreven
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a','aal2');
insert into public.text_templates (key, content) values ('std.ch1.objectives', '{"doc":{"type":"doc","content":[]}}');
update public.text_templates set content = '{"doc":{"type":"doc","content":[{"type":"paragraph"}]}}' where key = 'std.ch1.objectives';
select pg_temp.check((select version from public.text_templates where key='std.ch1.objectives') = 2, 'versie bibliotheektekst loopt op');
select pg_temp.check(exists (select 1 from public.audit_log where action='template_update'), 'wijziging bibliotheek in audit');

-- Superuser zonder MFA niet
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a','aal1');
update public.text_templates set content = '{}' where key = 'std.ch1.objectives';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a','aal2');
select pg_temp.check((select version from public.text_templates where key='std.ch1.objectives') = 2, 'zonder MFA geen wijziging');

-- Lezer leest wel
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d','aal2');
select pg_temp.check((select count(*) from public.text_templates) = 1, 'lezer ziet bibliotheek');

-- Ongeldige sleutel
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a','aal2');
do $$ begin
  begin
    insert into public.text_templates (key, content) values ('h.ch2.background', '{}');
    raise exception 'TEST FAILED: ongeldige sleutel toegestaan';
  exception when check_violation then raise notice 'ok: alleen std./rule.-sleutels';
  end;
end $$;
delete from public.text_templates where key='std.ch1.objectives';
select pg_temp.check((select count(*) from public.text_templates) = 0, 'superuser kan terugzetten naar ingebouwde tekst');
reset role;
select 'GESLAAGD text_templates';
