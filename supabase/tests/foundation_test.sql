-- Test van domeinbeperking, RLS met MFA en vergrendeling. Draai na auth_stub.sql
-- en de migratie: psql -v ON_ERROR_STOP=1 -f foundation_test.sql
\set QUIET on
create or replace function pg_temp.as_user(p_id uuid, p_aal text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'aal', p_aal)::text, false);
$$;
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'TEST FAILED: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;

-- 1. Domeinbeperking
do $$ begin
  begin
    insert into auth.users (email) values ('iemand@gmail.com');
    raise exception 'TEST FAILED: extern domein werd toegelaten';
  exception when check_violation then raise notice 'ok: extern e-mailadres geweigerd';
  end;
end $$;

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'Super@BorgenTax.nl', '{"role":"superuser"}', '{"full_name":"Test Superuser"}'),
 ('00000000-0000-0000-0000-00000000000b', 'anna@borgentax.nl', '{}', '{"full_name":"Anna Test"}'),
 ('00000000-0000-0000-0000-00000000000c', 'bart@borgentax.nl', '{}', '{"full_name":"Bart Test"}'),
 ('00000000-0000-0000-0000-00000000000d', 'lezer@borgentax.nl', '{"role":"viewer"}', '{}');
select pg_temp.check((select role from public.profiles where email='super@borgentax.nl')='superuser', 'profiel met rol aangemaakt bij uitnodiging');
select pg_temp.check((select role from public.profiles where email='anna@borgentax.nl')='editor', 'standaardrol is bewerker');

set role authenticated;

-- 2. Zonder MFA ziet niemand iets
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b','aal1');
do $$ begin
  begin
    insert into public.clients (name) values ('Mag niet');
    raise exception 'TEST FAILED: insert zonder MFA toegestaan';
  exception when insufficient_privilege then raise notice 'ok: zonder MFA geen schrijfrechten';
  end;
end $$;

-- 3. Met MFA: klant en dossier aanmaken
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b','aal2');
insert into public.clients (id, name, short_name) values ('10000000-0000-0000-0000-000000000001','Voorbeeldgroep BV','VGB');
insert into public.dossiers (id, client_id, fiscal_year) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',2025);
select pg_temp.check((select count(*) from public.dossiers)=1, 'bewerker met MFA maakt klant en dossier');

-- 4. Wijzigen zonder vergrendeling mag niet
update public.dossiers set status='review' where id='20000000-0000-0000-0000-000000000001';
select pg_temp.check((select status from public.dossiers)='concept', 'wijzigen zonder vergrendeling heeft geen effect');

-- 5. Anna neemt de vergrendeling
select pg_temp.check((select acquired from public.acquire_dossier_lock('20000000-0000-0000-0000-000000000001')), 'Anna krijgt de vergrendeling');
update public.dossiers set status='review' where id='20000000-0000-0000-0000-000000000001';
select pg_temp.check((select status from public.dossiers)='review' and (select version from public.dossiers)=2, 'Anna kan wijzigen, versie verhoogd');

-- 6. Bart probeert hetzelfde dossier
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c','aal2');
select pg_temp.check((select not acquired and holder_name='Anna Test' from public.acquire_dossier_lock('20000000-0000-0000-0000-000000000001')), 'Bart krijgt melding dat Anna erin werkt');
update public.dossiers set status='definitief' where id='20000000-0000-0000-0000-000000000001';
select pg_temp.check((select status from public.dossiers)='review', 'Bart kan niet wijzigen');
select pg_temp.check(not public.heartbeat_dossier_lock('20000000-0000-0000-0000-000000000001'), 'hartslag van Bart telt niet');

-- 7. Lezer kan niet vergrendelen
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d','aal2');
do $$ begin
  begin
    perform public.acquire_dossier_lock('20000000-0000-0000-0000-000000000001');
    raise exception 'TEST FAILED: lezer kreeg vergrendeling';
  exception when insufficient_privilege then raise notice 'ok: lezer kan niet vergrendelen';
  end;
end $$;

-- 8. Verlopen vergrendeling wordt overgenomen
reset role;
update public.dossier_locks set heartbeat_at = now() - interval '3 minutes';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c','aal2');
select pg_temp.check((select acquired from public.acquire_dossier_lock('20000000-0000-0000-0000-000000000001')), 'Bart neemt verlopen vergrendeling over');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b','aal2');
select pg_temp.check(not public.heartbeat_dossier_lock('20000000-0000-0000-0000-000000000001'), 'Anna merkt dat ze de vergrendeling kwijt is');

-- 9. Alleen superuser mag forceren
do $$ begin
  begin
    perform public.force_release_dossier_lock('20000000-0000-0000-0000-000000000001');
    raise exception 'TEST FAILED: bewerker kon forceren';
  exception when insufficient_privilege then raise notice 'ok: bewerker kan niet forceren';
  end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a','aal2');
select public.force_release_dossier_lock('20000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.dossier_locks)=0, 'superuser geeft vergrendeling vrij');

-- 10. Audit-log alleen voor superuser
select pg_temp.check((select count(*) from public.audit_log where action='lock_force_released')=1, 'superuser ziet audit-log');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b','aal2');
select pg_temp.check((select count(*) from public.audit_log)=0, 'bewerker ziet audit-log niet');

-- 11. Geblokkeerde gebruiker ziet niets meer
reset role;
update public.profiles set is_active=false where email='anna@borgentax.nl';
set role authenticated;
select pg_temp.check((select count(*) from public.dossiers)=0, 'geblokkeerde gebruiker ziet geen dossiers');

-- 12. Profielen niet zelf te wijzigen
do $$ begin
  begin
    update public.profiles set role='superuser' where id=auth.uid();
    raise exception 'TEST FAILED: gebruiker kon eigen rol wijzigen';
  exception when insufficient_privilege then raise notice 'ok: eigen rol wijzigen geweigerd';
  end;
end $$;
-- 13. Superuser met MFA leest eigen profiel (regressie: ontbrekende rechten)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a','aal2');
select pg_temp.check((select role from public.profiles where id = auth.uid())='superuser', 'superuser leest eigen profiel');

-- 14. Beheerserver (service_role) kan profielen en log bijwerken
reset role;
set role service_role;
update public.profiles set full_name = 'Gewijzigd' where email='bart@borgentax.nl';
insert into public.audit_log (action) values ('test');
select pg_temp.check((select full_name from public.profiles where email='bart@borgentax.nl')='Gewijzigd', 'service_role beheert profielen');
reset role;
\echo ALLE TESTS GESLAAGD
