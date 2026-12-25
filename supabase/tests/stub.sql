-- Stands in for the parts of Supabase the migrations rely on, so tests can run on plain PostgreSQL.
do $$ begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; create role authenticated nologin; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
-- Supabase gives the API roles broad rights on new tables and functions. The migrations have to take them back.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
