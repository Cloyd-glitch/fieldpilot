-- App role: not a superuser and not the table owner, so RLS applies to it.
CREATE ROLE fieldpilot_app LOGIN PASSWORD 'app_dev_pw'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO fieldpilot_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fieldpilot_app;
