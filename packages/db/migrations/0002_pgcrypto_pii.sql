-- packages/db/migrations/0002_pgcrypto_pii.sql
-- Enable pgcrypto and add encrypted PII columns + helpers.
-- Key management: reads symmetric key from a GUC (to be wired to Supabase Vault in prod).

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -------------------------------------------------------------------
-- Key access helper
-- -------------------------------------------------------------------
-- In production, wire `kidpen.pii_key` from Supabase Vault/Secrets into the DB.
-- For local dev/tests you can:
--   ALTER DATABASE postgres SET kidpen.pii_key = 'dev-insecure-key';
-- or set it per-session.
CREATE OR REPLACE FUNCTION public.kidpen_pii_key()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(current_setting('kidpen.pii_key', true), 'dev-insecure-key');
$$;

CREATE OR REPLACE FUNCTION public.pii_encrypt(plain text)
RETURNS bytea
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN plain IS NULL THEN NULL
    ELSE pgp_sym_encrypt(plain, public.kidpen_pii_key())
  END;
$$;

CREATE OR REPLACE FUNCTION public.pii_decrypt(cipher bytea)
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN cipher IS NULL THEN NULL
    ELSE pgp_sym_decrypt(cipher, public.kidpen_pii_key())
  END;
$$;

-- -------------------------------------------------------------------
-- Add *_enc columns
-- -------------------------------------------------------------------
ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS display_name_enc bytea,
  ADD COLUMN IF NOT EXISTS parent_email_enc bytea;

ALTER TABLE consent_records
  ADD COLUMN IF NOT EXISTS actor_email_enc bytea;

ALTER TABLE data_subject_requests
  ADD COLUMN IF NOT EXISTS requested_by_email_enc bytea;

COMMIT;
