-- packages/db/tests/setup.sql
-- pgTAP harness helpers for RLS tests.
--
-- Goal: provide a consistent local test substrate for RLS policy specs.
-- This file is sourced by pg_prove specs via: \i ./setup.sql

BEGIN;

-- Ensure pgTAP is available
CREATE EXTENSION IF NOT EXISTS pgtap;

-- Supabase-like roles (minimal) for local tests.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
END$$;

-- Supabase-like auth schema (minimal) for local tests.
CREATE SCHEMA IF NOT EXISTS auth;

-- Supabase helper: auth.uid() reads request.jwt.claim.sub
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'auth' AND c.relname = 'users'
  ) THEN
    CREATE TABLE auth.users (
      id uuid PRIMARY KEY,
      email text,
      raw_user_meta_data jsonb DEFAULT '{}'::jsonb,
      raw_app_meta_data jsonb DEFAULT '{}'::jsonb,
      created_at timestamptz DEFAULT now()
    );
  END IF;
END$$;

-- -------------------------------------------------------------------
-- JWT claim emulation helpers
-- -------------------------------------------------------------------
-- Supabase PostgREST uses these GUCs for auth context.
-- We use them in tests to impersonate roles/users deterministically.

CREATE OR REPLACE FUNCTION test.set_auth(uid uuid, role text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', uid::text, true);
  PERFORM set_config('request.jwt.claim.role', role, true);
  PERFORM set_config('role', role, true);
END;
$$;

CREATE OR REPLACE FUNCTION test.clear_auth()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END;
$$;

-- -------------------------------------------------------------------
-- Synthetic user fixtures
-- -------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS test;

CREATE TABLE IF NOT EXISTS test.fixture_users (
  label text PRIMARY KEY,
  user_id uuid NOT NULL,
  role text NOT NULL
);

-- Deterministic UUIDs for stable tests
INSERT INTO test.fixture_users(label, user_id, role)
VALUES
  ('student_a', '00000000-0000-0000-0000-000000000001', 'authenticated'),
  ('student_b', '00000000-0000-0000-0000-000000000002', 'authenticated'),
  ('teacher_a', '00000000-0000-0000-0000-000000000003', 'authenticated'),
  ('admin_a',   '00000000-0000-0000-0000-000000000004', 'service_role')
ON CONFLICT (label) DO NOTHING;

-- Mirror fixtures into auth.users
INSERT INTO auth.users(id, email)
SELECT user_id, label || '@example.com'
FROM test.fixture_users
ON CONFLICT (id) DO NOTHING;

-- -------------------------------------------------------------------
-- Grants to mimic Supabase defaults (tables readable by authenticated unless RLS blocks)
-- -------------------------------------------------------------------
DO $$
BEGIN
  -- Ensure schemas are usable
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

  -- Best-effort grants: if tables don't exist yet, skip.
  -- We grant broad privileges so RLS is what actually constrains access.
  PERFORM 1;
EXCEPTION WHEN others THEN
  -- ignore
  NULL;
END$$;

-- Grant table privileges if tables exist.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN (
    SELECT schemaname, tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  ) LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I.%I TO authenticated', r.schemaname, r.tablename);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I.%I TO service_role', r.schemaname, r.tablename);
    EXECUTE format('GRANT SELECT ON TABLE %I.%I TO anon', r.schemaname, r.tablename);
  END LOOP;
END$$;

COMMIT;
