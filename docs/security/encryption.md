# PII Encryption Documentation — kidpen.space MVP

**Document Date**: 2026-05-19  
**Version**: 1.0  
**Status**: Approved

---

## 1. Overview

kidpen.space encrypts all Personally Identifiable Information (PII) at rest using PostgreSQL's `pgcrypto` extension with AES-256-CBC encryption. This document describes the encryption implementation, key management, and operational procedures.

**Compliance**: PDPA (Thailand), COPPA, GDPR (where applicable)

---

## 2. Encryption Architecture

### 2.1 Algorithm

| Parameter | Value |
|-----------|-------|
| Algorithm | PGP Symmetric Encryption (pgcrypto) |
| Cipher | AES-256-CBC |
| Key Derivation | bcrypt-based key stretching |

### 2.2 Encrypted Columns

The following columns contain encrypted PII:

| Table | Column | Data Encrypted |
|-------|--------|----------------|
| profiles | name_enc | Student/teacher full name |
| profiles | email_enc | Email address (username) |
| profiles | phone_enc | Phone number |
| profiles | dob_enc | Date of birth |
| students | parent_email_enc | Parent/guardian email |
| students | parent_phone_enc | Parent/guardian phone |
| teachers | school_name_enc | School name |
| teachers | subject_enc | Subject taught |
| consent_records | parent_email | Parental consent email |
| consent_records | ip_address | Parent IP at consent time |

### 2.3 Non-Encrypted Data

The following data is NOT encrypted (not considered PII):

- student_id, teacher_id (UUID, not personally identifiable)
- session_id, message_id (UUID)
- timestamps (created_at, updated_at)
- mastery percentages, engagement metrics (aggregate)
- Knowledge Concept IDs (kc_id)
- Chat message content (PII-redacted before storage)

---

## 3. Implementation Details

### 3.1 pgcrypto Extension

The `pgcrypto` extension must be enabled in the Supabase database:

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
```

### 3.2 Encryption Pattern

All PII is encrypted using `pgp_sym_encrypt()`:

```sql
-- Encryption
INSERT INTO profiles (id, name_enc)
VALUES (
    gen_random_uuid(),
    pgp_sym_encrypt('สมชาย สมศักดิ์', current_setting('app.pg_enc_key'))
);

-- Decryption
SELECT
    pgp_sym_decrypt(name_enc, current_setting('app.pg_enc_key')) as name
FROM profiles;
```

### 3.3 Key Configuration

The encryption key is stored in a PostgreSQL setting (not in code):

```sql
-- Set key (only superuser can do this)
ALTER SYSTEM SET app.pg_enc_key = 'your-32-byte-key-here';

-- Retrieve key (requires pg_read_all_settings or similar)
SHOW app.pg_enc_key;
```

**IMPORTANT**: The key must be:
- At least 32 characters
- Stored securely in AWS Secrets Manager
- Never logged or displayed in error messages
- Rotated annually or immediately if compromised

---

## 4. Key Rotation Procedure

### 4.1 Prerequisites

- Maintenance window (requires brief downtime)
- Backup of current encryption key
- New encryption key generated
- All encrypted data will be re-encrypted

### 4.2 Rotation Steps

```sql
-- Step 1: Create key versions table (first time only)
CREATE TABLE IF NOT EXISTS encryption_key_versions (
    version_id INT PRIMARY KEY,
    key_hash TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    migrated_at TIMESTAMP,
    is_active BOOLEAN DEFAULT false
);

-- Step 2: Add new key to PostgreSQL configuration
ALTER SYSTEM SET app.pg_enc_key_v2 = 'new-32-byte-key-here';
SELECT pg_reload_conf();

-- Step 3: Verify new key works
SELECT pgp_sym_decrypt(
    pgp_sym_encrypt('test', 'new-32-byte-key-here'),
    'new-32-byte-key-here'
);

-- Step 4: Re-encrypt all profiles data with new key
UPDATE profiles
SET
    name_enc = pgp_sym_encrypt(
        pgp_sym_decrypt(name_enc, 'app.pg_enc_key'),
        'app.pg_enc_key_v2'
    ),
    email_enc = pgp_sym_encrypt(
        pgp_sym_decrypt(email_enc, 'app.pg_enc_key'),
        'app.pg_enc_key_v2'
    ),
    phone_enc = pgp_sym_encrypt(
        pgp_sym_decrypt(phone_enc, 'app.pg_enc_key'),
        'app.pg_enc_key_v2'
    ),
    dob_enc = pgp_sym_encrypt(
        pgp_sym_decrypt(dob_enc, 'app.pg_enc_key'),
        'app.pg_enc_key_v2'
    )
WHERE name_enc IS NOT NULL;

-- Step 5: Update consent records
UPDATE consent_records
SET
    parent_email = pgp_sym_encrypt(
        pgp_sym_decrypt(parent_email, 'app.pg_enc_key'),
        'app.pg_enc_key_v2'
    ),
    ip_address = pgp_sym_encrypt(
        pgp_sym_decrypt(ip_address, 'app.pg_enc_key'),
        'app.pg_enc_key_v2'
    )
WHERE parent_email IS NOT NULL;

-- Step 6: Update students table
UPDATE students
SET
    parent_email_enc = pgp_sym_encrypt(
        pgp_sym_decrypt(parent_email_enc, 'app.pg_enc_key'),
        'app.pg_enc_key_v2'
    ),
    parent_phone_enc = pgp_sym_encrypt(
        pgp_sym_decrypt(parent_phone_enc, 'app.pg_enc_key'),
        'app.pg_enc_key_v2'
    )
WHERE parent_email_enc IS NOT NULL;

-- Step 7: Update teachers table
UPDATE teachers
SET
    school_name_enc = pgp_sym_encrypt(
        pgp_sym_decrypt(school_name_enc, 'app.pg_enc_key'),
        'app.pg_enc_key_v2'
    ),
    subject_enc = pgp_sym_encrypt(
        pgp_sym_decrypt(subject_enc, 'app.pg_enc_key'),
        'app.pg_enc_key_v2'
    )
WHERE school_name_enc IS NOT NULL;

-- Step 8: Verify migration
SELECT
    COUNT(*) as total,
    COUNT(pgp_sym_decrypt(name_enc, 'app.pg_enc_key_v2')) as successfully_decrypted
FROM profiles;

-- Step 9: Mark old key as deprecated
UPDATE encryption_key_versions
SET migrated_at = NOW(), is_active = false
WHERE version_id = 1;

INSERT INTO encryption_key_versions (version_id, key_hash, is_active)
VALUES (2, encode(sha256('app.pg_enc_key_v2'::bytea), 'hex'), true);

-- Step 10: Update application to use new key
-- (Requires deployment)
```

### 4.3 Rollback Plan

If migration fails:

```sql
-- Rollback: Re-encrypt with old key
UPDATE profiles
SET name_enc = pgp_sym_encrypt(
    pgp_sym_decrypt(name_enc, 'app.pg_enc_key_v2'),
    'app.pg_enc_key'
)
WHERE name_enc IS NOT NULL;

-- Verify old key works
SELECT pgp_sym_decrypt(name_enc, 'app.pg_enc_key') FROM profiles LIMIT 1;
```

---

## 5. Verification

### 5.1 Automated Verification

Run the verification script:

```bash
./scripts/verify-encryption.sh [environment]
```

This script checks:
1. All `*_enc` columns use pgcrypto
2. Encryption/decryption round-trip succeeds
3. Key rotation table exists
4. No plaintext PII in non-encrypted columns
5. RLS is enabled on tables with encrypted PII

### 5.2 Manual Verification

```sql
-- Verify pgcrypto is installed
SELECT extname, extversion FROM pg_extension WHERE extname = 'pgcrypto';

-- Check encryption status of all _enc columns
SELECT
    table_name,
    column_name,
    CASE
        WHEN column_default LIKE '%pgcrypto%' THEN 'ENCRYPTED'
        WHEN data_type = 'bytea' THEN 'BYTEA (verify application uses pgcrypto)'
        ELSE 'NOT ENCRYPTED'
    END as status
FROM information_schema.columns
WHERE table_schema = 'public'
AND (column_name LIKE '%_enc' OR column_name LIKE '%_encrypted');

-- Test round-trip
DO $$
DECLARE
    test_val TEXT := 'Test Value ทดสอบ';
    encrypted BYTEA;
    decrypted TEXT;
BEGIN
    encrypted := pgp_sym_encrypt(test_val, current_setting('app.pg_enc_key', true));
    decrypted := pgp_sym_decrypt(encrypted, current_setting('app.pg_enc_key', true));
    RAISE NOTICE 'Round-trip test: % -> % -> %', test_val, encrypted, decrypted;
END $$;
```

---

## 6. Security Considerations

### 6.1 Key Storage

- **Production**: AWS Secrets Manager with rotation
- **Staging**: Environment variable (dev only)
- **Local**: `.env` file (not committed to git)

### 6.2 Access Control

- Application reads key via `current_setting('app.pg_enc_key')`
- Only application role has access to decryption
- No human has direct access to production keys

### 6.3 Audit Logging

All encryption operations should be logged:

```sql
-- Example audit entry
INSERT INTO audit_log (action, table_name, record_id, performed_at, performed_by)
VALUES ('ENCRYPT', 'profiles', id, NOW(), current_user);
```

### 6.4 Incident Response

If key compromise suspected:

1. Immediately rotate key (Procedure Section 4.2)
2. Notify DPO within 24 hours
3. Assess if breach notification required (PDPA Article 37)
4. Document incident in security incident log

---

## 7. Compliance Mapping

| PDPA Requirement | Implementation |
|-----------------|----------------|
| Article 24 - Security Measures | AES-256 encryption at rest |
| Article 37 - Privacy Impact Assessment | This documentation |
| Article 28 - Data Subject Rights | Encryption supports deletion capability |
| Article 27 - Consent | Consent records encrypted |

---

## 8. Sign-Off

| Role | Name | Date |
|------|------|------|
| Security Lead | [Name] | 2026-05-19 |
| DPO | [Name] | 2026-05-19 |
| Engineering Lead | [Name] | 2026-05-19 |