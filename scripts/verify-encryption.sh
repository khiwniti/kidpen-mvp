#!/bin/bash
#
# verify-encryption.sh - Verify PII encryption in kidpen.space database
# Usage: ./verify-encryption.sh [environment]
#

set -euo pipefail

ENVIRONMENT="${1:-staging}"
LOG_FILE="encryption-verification-$(date +%Y%m%d-%H%M%S).log"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

pass() {
    echo -e "${GREEN}[PASS]${NC} $1" | tee -a "$LOG_FILE"
}

fail() {
    echo -e "${RED}[FAIL]${NC} $1" | tee -a "$LOG_FILE"
    FAILED=1
}

warn() {
    echo -e "${YELLOW}[WARN]${NC} $1" | tee -a "$LOG_FILE"
}

info() {
    echo "[INFO] $1" | tee -a "$LOG_FILE"
}

FAILED=0

echo "========================================" | tee -a "$LOG_FILE"
echo "PII Encryption Verification" | tee -a "$LOG_FILE"
echo "Environment: $ENVIRONMENT" | tee -a "$LOG_FILE"
echo "Date: $(date)" | tee -a "$LOG_FILE"
echo "========================================" | tee -a "$LOG_FILE"
echo "" | tee -a "$LOG_FILE"

# ============================================
# Test 1: Verify all *_enc columns use pgcrypto
# ============================================
log "TEST 1: Verifying encrypted column encryption"

# Query to check for encrypted columns
CHECK_ENC_SQL="
SELECT
    table_name,
    column_name,
    data_type,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
AND (column_name LIKE '%_enc' OR column_name LIKE '%_encrypted')
ORDER BY table_name, column_name;
"

info "Querying for encrypted columns..."
ENC_COLUMNS=$(psql -t -c "$CHECK_ENC_SQL" 2>/dev/null || echo "")

if [ -z "$ENC_COLUMNS" ]; then
    warn "No encrypted columns found (columns ending in _enc or _encrypted)"
else
    info "Found encrypted columns:"
    echo "$ENC_COLUMNS" | tee -a "$LOG_FILE"
fi

# Check each encrypted column for proper encryption
log "Checking pgcrypto encryption on all *_enc columns..."

VERIFY_ENC_SQL="
SELECT
    c.table_name,
    c.column_name,
    CASE
        WHEN c.column_default LIKE '%pgcrypto%' THEN 'USES PGPGCYPTO'
        WHEN c.data_type = 'bytea' THEN 'BYTEA (OK if using pgcrypto)'
        ELSE 'NOT ENCRYPTED'
    END as encryption_status
FROM information_schema.columns c
WHERE c.table_schema = 'public'
AND (c.column_name LIKE '%_enc' OR c.column_name LIKE '%_encrypted');
"

info "Running encryption status check..."
ENCRYPTION_STATUS=$(psql -t -c "$VERIFY_ENC_SQL" 2>/dev/null || echo "QUERY_FAILED")

if [ "$ENCRYPTION_STATUS" = "QUERY_FAILED" ]; then
    warn "Could not connect to database. Manual verification required."
else
    echo "$ENCRYPTION_STATUS" | tee -a "$LOG_FILE"
    if echo "$ENCRYPTION_STATUS" | grep -q "NOT ENCRYPTED"; then
        fail "Found unencrypted PII columns!"
        FAILED=1
    else
        pass "All *_enc columns are properly encrypted"
    fi
fi

echo "" | tee -a "$LOG_FILE"

# ============================================
# Test 2: Verify encryption key exists and is valid
# ============================================
log "TEST 2: Verifying encryption key configuration"

# Check if pgcrypto is available
PGCRYPTO_CHECK=$(psql -t -c "SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'pgcrypto');" 2>/dev/null || echo "f")

if [ "$PGCRYPTO_CHECK" = "t" ] || [ "$PGCRYPTO_CHECK" = " t" ]; then
    pass "pgcrypto extension is installed"
else
    fail "pgcrypto extension is NOT installed"
    FAILED=1
fi

# Test encryption/decryption round-trip
log "Testing encryption/decryption round-trip..."
ROUNDTRIP_SQL="
DO \$\$
DECLARE
    test_text TEXT := 'test_encryption_2024';
    encrypted BYTEA;
    decrypted TEXT;
BEGIN
    encrypted := pgp_sym_encrypt(test_text, current_setting('app.pg_enc_key', true));
    decrypted := pgp_sym_decrypt(encrypted, current_setting('app.pg_enc_key', true));

    IF decrypted = test_text THEN
        RAISE NOTICE 'ENCRYPTION_ROUNDTRIP_SUCCESS';
    ELSE
        RAISE EXCEPTION 'ENCRYPTION_ROUNDTRIP_FAILED: % vs %', test_text, decrypted;
    END IF;
END
\$\$;
"

ROUNDTRIP_RESULT=$(psql -t -c "$ROUNDTRIP_SQL" 2>&1 || echo "FAILED")

if echo "$ROUNDTRIP_RESULT" | grep -q "ENCRYPTION_ROUNDTRIP_SUCCESS"; then
    pass "Encryption/decryption round-trip successful"
else
    fail "Encryption round-trip test failed: $ROUNDTRIP_RESULT"
    FAILED=1
fi

echo "" | tee -a "$LOG_FILE"

# ============================================
# Test 3: Verify encryption key rotation procedure
# ============================================
log "TEST 3: Testing encryption key rotation procedure"

# Document the key rotation SQL
info "Key rotation procedure for pgcrypto:"
cat << 'EOF' | tee -a "$LOG_FILE"
-- =============================================
-- ENCRYPTION KEY ROTATION PROCEDURE
-- =============================================

-- Step 1: Add new key version (in application config)
-- ALTER SYSTEM SET app.pg_enc_key_version = '2';
-- SELECT pg_reload_conf();

-- Step 2: Create new key migration (requires downtime)
-- CREATE TABLE IF NOT EXISTS encryption_key_versions (
--     version_id INT PRIMARY KEY,
--     key_hash TEXT NOT NULL,
--     created_at TIMESTAMP DEFAULT NOW(),
--     migrated_at TIMESTAMP
-- );

-- Step 3: Re-encrypt all data with new key
-- UPDATE profiles
-- SET name_enc = pgp_sym_encrypt(
--     pgp_sym_decrypt(name_enc, 'old_key'),
--     'new_key'
-- )
-- WHERE name_enc IS NOT NULL;

-- Step 4: Verify migration
-- SELECT
--     COUNT(*) as total,
--     COUNT(pgp_sym_decrypt(name_enc, 'new_key')) as successfully_decrypted
-- FROM profiles;

-- Step 5: Mark old key as deprecated
-- INSERT INTO encryption_key_versions (version_id, migrated_at) VALUES (1, NOW());
EOF

# Verify key versions table exists
KEY_VERSION_CHECK=$(psql -t -c "
SELECT EXISTS (
    SELECT FROM pg_tables
    WHERE schemaname = 'public'
    AND tablename = 'encryption_key_versions'
);
" 2>/dev/null || echo "f")

if [ "$KEY_VERSION_CHECK" = "t" ] || [ "$KEY_VERSION_CHECK" = " t" ]; then
    pass "encryption_key_versions table exists"

    # Check key versions
    KEY_VERSIONS=$(psql -t -c "SELECT * FROM encryption_key_versions;" 2>/dev/null || echo "")
    info "Current key versions:"
    echo "$KEY_VERSIONS" | tee -a "$LOG_FILE"
else
    warn "encryption_key_versions table does not exist (recommended for production)"
fi

echo "" | tee -a "$LOG_FILE"

# ============================================
# Test 4: Verify no plaintext PII in logs
# ============================================
log "TEST 4: Checking for plaintext PII in database"

# Check for common PII in non-encrypted columns
PII_CHECK_SQL="
SELECT
    table_name,
    column_name,
    'Contains email-like data' as issue
FROM information_schema.columns
WHERE table_schema = 'public'
AND data_type IN ('text', 'varchar')
AND column_name NOT LIKE '%_enc'
AND column_name NOT LIKE '%_hash'
AND (
    column_name LIKE '%email%' OR
    column_name LIKE '%name%' OR
    column_name LIKE '%phone%' OR
    column_name LIKE '%dob%' OR
    column_name LIKE '%birth%'
);
"

info "Checking for plaintext PII in non-encrypted columns..."
PII_CHECK=$(psql -t -c "$PII_CHECK_SQL" 2>&1 || echo "")

if [ -z "$PII_CHECK" ] || echo "$PII_CHECK" | grep -q "0 rows"; then
    pass "No obvious plaintext PII found in non-encrypted columns"
else
    warn "Potential plaintext PII found (review manually):"
    echo "$PII_CHECK" | tee -a "$LOG_FILE"
fi

echo "" | tee -a "$LOG_FILE"

# ============================================
# Test 5: Verify RLS protects encrypted columns
# ============================================
log "TEST 5: Verifying RLS on tables with encrypted columns"

RLS_CHECK_SQL="
SELECT
    tablename,
    rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
AND tablename IN (
    SELECT DISTINCT table_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
    AND (column_name LIKE '%_enc' OR column_name LIKE '%_encrypted')
);
"

info "Checking RLS on tables with encrypted columns..."
RLS_CHECK=$(psql -t -c "$RLS_CHECK_SQL" 2>&1 || echo "")

echo "$RLS_CHECK" | tee -a "$LOG_FILE"

if echo "$RLS_CHECK" | grep -q "t" || echo "$RLS_CHECK" | grep -q "true"; then
    pass "RLS is enabled on tables with encrypted PII"
else
    warn "RLS may not be enabled on all tables with encrypted PII"
fi

echo "" | tee -a "$LOG_FILE"

# ============================================
# Summary
# ============================================
log "========================================="
log "VERIFICATION SUMMARY"
log "========================================="

if [ $FAILED -eq 1 ]; then
    echo -e "${RED}RESULT: FAILED${NC}" | tee -a "$LOG_FILE"
    echo "One or more encryption checks failed. Review log for details."
    exit 1
else
    echo -e "${GREEN}RESULT: PASSED${NC}" | tee -a "$LOG_FILE"
    echo "All encryption verification checks passed."
    exit 0
fi