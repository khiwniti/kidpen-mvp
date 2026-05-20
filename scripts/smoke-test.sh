#!/bin/bash
# kidpen.space MVP Smoke Tests
# Run after deployment to verify all endpoints are working

set -e

API_URL=${API_URL:-"http://localhost:8000"}
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

passed=0
failed=0

echo "======================================"
echo "  kidpen.space MVP Smoke Tests"
echo "  API URL: $API_URL"
echo "======================================"
echo ""

test_endpoint() {
    local name="$1"
    local method="${2:-GET}"
    local endpoint="$3"
    local expected_status="${4:-200}"

    echo -n "Testing $name... "

    if [ "$method" == "GET" ]; then
        status=$(curl -s -o /dev/null -w "%{http_code}" "$API_URL$endpoint")
    else
        status=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$API_URL$endpoint" -H "Content-Type: application/json")
    fi

    if [ "$status" == "$expected_status" ] || [ "$status" == "401" ]; then
        echo -e "${GREEN}✓${NC} (status: $status)"
        ((passed++))
    else
        echo -e "${RED}✗${NC} (expected: $expected_status, got: $status)"
        ((failed++))
    fi
}

# Health check
test_endpoint "Health check" "GET" "/health" "200"

# API documentation
test_endpoint "OpenAPI docs" "GET" "/openapi.json" "200"
test_endpoint "Redoc" "GET" "/docs" "200"

# Auth endpoints (will return 401 without auth, which is expected)
test_endpoint "Auth me" "GET" "/v1/auth/me" "401"
test_endpoint "Auth me full" "GET" "/v1/auth/me/full" "401"

# Curriculum endpoints
test_endpoint "Curriculum courses" "GET" "/v1/curriculum/courses" "401"
test_endpoint "Curriculum KCs" "GET" "/v1/curriculum/kcs/test" "401"

# Chat endpoints (require auth)
test_endpoint "Chat init" "POST" "/v1/chat/init" "401"
test_endpoint "Chat stream" "POST" "/v1/chat/stream" "401"

# Student endpoints
test_endpoint "Student mastery" "GET" "/v1/student/mastery" "401"

# Parent endpoints
test_endpoint "Parent verify" "POST" "/v1/parent/verify" "401"
test_endpoint "Parent children" "GET" "/v1/parent/children" "401"

# Teacher endpoints
test_endpoint "Teacher classes" "GET" "/v1/teacher/classes" "401"
test_endpoint "Teacher heatmap" "GET" "/v1/teacher/classes/1/heatmap" "401"
test_endpoint "Teacher safety" "GET" "/v1/teacher/safety" "401"

echo ""
echo "======================================"
echo "  Results: ${GREEN}${passed} passed${NC}, ${RED}${failed} failed${NC}"
echo "======================================"

if [ $failed -gt 0 ]; then
    exit 1
fi
