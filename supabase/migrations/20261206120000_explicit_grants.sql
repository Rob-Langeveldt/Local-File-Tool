-- Expliciete rechten. Nieuwe Supabase-projecten geven tabellen in het
-- public-schema niet meer automatisch vrij aan de Data API; zonder deze
-- regels kan de app na het inloggen het eigen profiel niet lezen.
-- Row Level Security blijft bepalen welke rijen iemand ziet.

grant usage on schema public to authenticated, service_role;

grant select on public.profiles, public.clients, public.dossiers,
  public.dossier_locks, public.audit_log to authenticated;
grant insert, update on public.clients, public.dossiers to authenticated;

grant execute on function public.has_mfa()                 to authenticated;
grant execute on function public.current_role_if_active()  to authenticated;
grant execute on function public.is_active_user()          to authenticated;
grant execute on function public.can_edit()                to authenticated;
grant execute on function public.is_superuser()            to authenticated;
grant execute on function public.lock_timeout()            to authenticated;

-- De server (geheime sleutel) gebruikt service_role voor gebruikersbeheer.
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
