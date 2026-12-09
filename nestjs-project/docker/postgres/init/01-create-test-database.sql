-- Creates the isolated database used by integration and e2e tests.
-- Runs only when the Postgres data volume is first initialized.
SELECT 'CREATE DATABASE streamtube_test OWNER streamtube'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'streamtube_test')\gexec
