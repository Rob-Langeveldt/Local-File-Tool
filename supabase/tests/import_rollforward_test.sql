-- Test van import, bevriezen en roll-forward. Draai na auth_stub.sql, alle
-- migraties (inclusief chart_images) en foundation_test.sql (gebruikt dezelfde testgebruikers).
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
delete from public.dossier_locks;
set role authenticated;

-- Bart (bewerker) vergrendelt het dossier van 2025
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c','aal2');
select public.acquire_dossier_lock('20000000-0000-0000-0000-000000000001');

-- 1. Import vastleggen en toepassen
insert into public.imports (id, dossier_id, file_name, file_sha256, file_size, parsed, report, charts)
values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','input.xlsx',
        repeat('a',64), 1000,
        '{"schemaVersion":1,"transactions":[{"key":"t1","name":"Services"}]}', '{"warnings":[]}',
        '[{"kind":"legal","mime":"image/png","base64":"AAAA","width":10,"height":5}]');
select public.apply_import('30000000-0000-0000-0000-000000000001');
select pg_temp.check((select data->'transactions'->0->>'name' from public.dossier_data where dossier_id='20000000-0000-0000-0000-000000000001')='Services', 'import toegepast');
select pg_temp.check((select status from public.imports where id='30000000-0000-0000-0000-000000000001')='applied', 'import gemarkeerd als toegepast');
select pg_temp.check((select charts->0->>'kind' from public.dossier_data where dossier_id='20000000-0000-0000-0000-000000000001')='legal', 'Charts-afbeeldingen bij import overgenomen');

do $$ begin
  begin
    perform public.apply_import('30000000-0000-0000-0000-000000000001');
    raise exception 'TEST FAILED: dubbel toepassen toegestaan';
  exception when check_violation then raise notice 'ok: import niet tweemaal toe te passen';
  end;
end $$;

-- 2. Direct schrijven in dossier_data mag niet
do $$ begin
  begin
    update public.dossier_data set data = '{}' where dossier_id='20000000-0000-0000-0000-000000000001';
    raise exception 'TEST FAILED: direct schrijven toegestaan';
  exception when insufficient_privilege then raise notice 'ok: gegevens alleen via import';
  end;
end $$;

-- 3. Tekst en General-beoordeling vastleggen
insert into public.dossier_texts (dossier_id, section_key, content)
values ('20000000-0000-0000-0000-000000000001','h4.functional_analysis','{"text":"FA 2025"}');
update public.dossier_texts set status='beoordeeld' where section_key='h4.functional_analysis';
insert into public.general_reviews (dossier_id, question_no, answer_hash) values ('20000000-0000-0000-0000-000000000001',1,'x');
select pg_temp.check((select version from public.dossier_texts where section_key='h4.functional_analysis')=2, 'tekstversie loopt op');

-- 4. Anna zonder vergrendeling kan niets schrijven
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b','aal2');
update public.dossier_texts set content='{"text":"stiekem"}' where section_key='h4.functional_analysis';
select pg_temp.check((select content->>'text' from public.dossier_texts where section_key='h4.functional_analysis')='FA 2025', 'tekst zonder vergrendeling niet te wijzigen');
do $$ begin
  begin
    insert into public.imports (dossier_id, file_name, file_sha256, file_size, parsed, report)
    values ('20000000-0000-0000-0000-000000000001','x.xlsx',repeat('b',64),1,'{"schemaVersion":1}','{}');
    raise exception 'TEST FAILED: import zonder vergrendeling';
  exception when insufficient_privilege then raise notice 'ok: import zonder vergrendeling geweigerd';
  end;
end $$;

-- 5. Definitief maken bevriest het dossier
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c','aal2');
update public.dossiers set status='definitief' where id='20000000-0000-0000-0000-000000000001';
do $$ begin
  begin
    update public.dossier_texts set content='{"text":"te laat"}' where section_key='h4.functional_analysis';
    -- RLS filtert de rij weg; controleer dat er niets veranderde
    if (select content->>'text' from public.dossier_texts where section_key='h4.functional_analysis') <> 'FA 2025' then
      raise exception 'TEST FAILED: definitief dossier gewijzigd';
    end if;
    raise notice 'ok: definitief dossier niet te wijzigen';
  end;
end $$;
do $$ begin
  begin
    update public.dossiers set status='concept' where id='20000000-0000-0000-0000-000000000001';
    raise exception 'TEST FAILED: bewerker heropende definitief dossier';
  exception when insufficient_privilege then raise notice 'ok: alleen superuser heropent';
  end;
end $$;
-- Ook via de beheerserver blijft het bevroren
reset role;
set role service_role;
do $$ begin
  begin
    update public.dossier_texts set content='{"text":"x"}' where section_key='h4.functional_analysis';
    raise exception 'TEST FAILED: service_role wijzigde bevroren tekst';
  exception when insufficient_privilege then raise notice 'ok: bevriezing geldt ook voor de server';
  end;
end $$;
reset role;
set role authenticated;

-- 6. Roll-forward naar 2026
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b','aal2');
do $$ begin
  begin
    perform public.roll_forward_dossier('20000000-0000-0000-0000-000000000001', 2024);
    raise exception 'TEST FAILED: roll-forward naar eerder jaar';
  exception when check_violation then raise notice 'ok: roll-forward alleen naar later jaar';
  end;
end $$;
select set_config('test.new_id', public.roll_forward_dossier('20000000-0000-0000-0000-000000000001', 2026)::text, false);
select pg_temp.check((select previous_dossier_id from public.dossiers where id=current_setting('test.new_id')::uuid)='20000000-0000-0000-0000-000000000001', 'nieuw jaar gekoppeld aan vorig jaar');
select pg_temp.check((select data->'transactions'->0->>'key' from public.dossier_data where dossier_id=current_setting('test.new_id')::uuid)='t1', 'gegevens overgenomen met dezelfde transactiesleutel');
select pg_temp.check((select carried_from from public.dossier_data where dossier_id=current_setting('test.new_id')::uuid)='20000000-0000-0000-0000-000000000001', 'herkomst gegevens vastgelegd');
select pg_temp.check((select jsonb_array_length(charts) from public.dossier_data where dossier_id=current_setting('test.new_id')::uuid)=1, 'Charts-afbeeldingen meegenomen naar nieuw jaar');
select pg_temp.check((select content->>'text' from public.dossier_texts where dossier_id=current_setting('test.new_id')::uuid and section_key='h4.functional_analysis')='FA 2025', 'tekst overgenomen');
select pg_temp.check((select status from public.dossier_texts where dossier_id=current_setting('test.new_id')::uuid)='overgenomen', 'tekst gemarkeerd als overgenomen');
select pg_temp.check((select count(*) from public.general_reviews where dossier_id=current_setting('test.new_id')::uuid)=0, 'General-beoordelingen niet overgenomen');
do $$ begin
  begin
    perform public.roll_forward_dossier('20000000-0000-0000-0000-000000000001', 2026);
    raise exception 'TEST FAILED: dubbel jaar';
  exception when unique_violation then raise notice 'ok: geen tweede dossier voor hetzelfde jaar';
  end;
end $$;

-- 7. Nieuwe jaar is gewoon te bewerken, oude blijft ongewijzigd
select public.acquire_dossier_lock(current_setting('test.new_id')::uuid);
update public.dossier_texts set content='{"text":"FA 2026"}', status='beoordeeld' where dossier_id=current_setting('test.new_id')::uuid;
select pg_temp.check((select content->>'text' from public.dossier_texts where dossier_id='20000000-0000-0000-0000-000000000001')='FA 2025', 'vorig jaar blijft ongewijzigd');
select pg_temp.check((select content->>'text' from public.dossier_texts where dossier_id=current_setting('test.new_id')::uuid)='FA 2026', 'nieuw jaar aangepast');

-- 8. Lezer kan niet roll-forwarden
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d','aal2');
do $$ begin
  begin
    perform public.roll_forward_dossier('20000000-0000-0000-0000-000000000001', 2027);
    raise exception 'TEST FAILED: lezer deed roll-forward';
  exception when insufficient_privilege then raise notice 'ok: lezer kan geen nieuw jaar maken';
  end;
end $$;

-- 9. Superuser heropent
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a','aal2');
select public.force_release_dossier_lock('20000000-0000-0000-0000-000000000001');
select public.acquire_dossier_lock('20000000-0000-0000-0000-000000000001');
update public.dossiers set status='concept' where id='20000000-0000-0000-0000-000000000001';
select pg_temp.check((select status from public.dossiers where id='20000000-0000-0000-0000-000000000001')='concept', 'superuser heropent definitief dossier');
reset role;
\echo ALLE IMPORT/ROLL-FORWARD TESTS GESLAAGD
