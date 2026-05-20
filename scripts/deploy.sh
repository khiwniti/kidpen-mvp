#!/bin/bash
# kidpen.space MVP Deployment Script
# Usage: ./scripts/deploy.sh [staging|production]

set -e

ENV=${1:-staging}
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"

echo "======================================"
echo "  kidpen.space MVP Deployment"
echo "  Environment: $ENV"
echo "======================================"
echo ""

# Check environment variables
echo "Checking environment variables..."
REQUIRED_VARS=(
    SUPABASE_URL
    SUPABASE_ANON_KEY
    SUPABASE_SERVICE_ROLE_KEY
    QWEN3_API_KEY
    GEMINI_API_KEY
    REDIS_URL
    SENTRY_DSN
)

MISSING_VARS=()
for var in "${REQUIRED_VARS[@]}"; do
    if [ -z "${!var}" ]; then
        MISSING_VARS+=("$var")
    fi
done

if [ ${#MISSING_VARS[@]} -gt 0 ]; then
    echo "❌ Missing required environment variables:"
    for var in "${MISSING_VARS[@]}"; do
        echo "   - $var"
    done
    echo ""
    echo "   Please set these in your .env file or environment."
    exit 1
fi

echo "✓ All required environment variables present"
echo ""

# Check Supabase CLI
if ! command -v supabase &> /dev/null; then
    echo "❌ Supabase CLI not found. Install with: npm install -g supabase"
    exit 1
fi

echo "✓ Supabase CLI installed: $(supabase --version)"
echo ""

# Link Supabase project (if not already linked)
if [ ! -f "$ROOT_DIR/supabase/.supabase/project-id" ]; then
    echo "Linking Supabase project..."
    # Requires interactive login or token
    supabase link --project-ref $(echo $SUPABASE_URL | grep -oP 'supabase\.co/\w+' | cut -d'/' -f2) || {
        echo "⚠️  Could not link project automatically."
        echo "   Please run: supabase login"
        echo "   Then: supabase link --project-ref <your-project-ref>"
        exit 1
    }
fi

echo "✓ Supabase project linked"
echo ""

# Run migrations
echo "Running database migrations..."
cd "$ROOT_DIR"
pnpm db:migrate || {
    echo "❌ Database migration failed"
    exit 1
}
echo "✓ Database migrations complete"
echo ""

# Seed data
echo "Seeding database..."
pnpm db:seed || {
    echo "❌ Database seeding failed"
    exit 1
}
echo "✓ Database seeded"
echo ""

# Verify API
echo "Verifying API..."
cd "$ROOT_DIR/apps/api"
python -c "
import sys
import os
sys.path.insert(0, '$ROOT_DIR')
os.environ['SUPABASE_URL'] = '$SUPABASE_URL'
os.environ['SUPABASE_SERVICE_KEY'] = '${SUPABASE_SERVICE_ROLE_KEY}'
os.environ['DATABASE_URL'] = '${SUPABASE_URL}'.replace('supabase.co', 'supabase.co')
os.environ['SENTRY_DSN'] = ''

from main import app
print(f'✓ API loaded: {app.title} v{app.version}')
print(f'✓ Routes registered: {len(app.routes)}')
" || {
    echo "❌ API verification failed"
    exit 1
}
echo ""

echo "======================================"
echo "  ✅ Deployment to $ENV complete!"
echo "======================================"
echo ""
echo "Next steps:"
echo "1. Deploy API server (e.g., uvicorn main:app --host 0.0.0.0 --port 8000)"
echo "2. Run smoke tests (see LAUNCH.md)"
echo "3. Monitor Grafana dashboards"
echo ""
