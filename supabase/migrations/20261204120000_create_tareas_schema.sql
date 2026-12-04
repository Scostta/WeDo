-- WeDo lives in its own schema. Tables, RLS and seed come in phase 1.
-- Only signed-in users (and the server) touch it: no grants for `anon`.
create schema if not exists tareas;

grant usage on schema tareas to authenticated, service_role;

alter default privileges in schema tareas
  grant all on tables to authenticated, service_role;
alter default privileges in schema tareas
  grant all on sequences to authenticated, service_role;
alter default privileges in schema tareas
  grant execute on functions to authenticated, service_role;
