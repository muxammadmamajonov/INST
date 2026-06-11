#!/bin/bash

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
API_BASE="${API_BASE:-http://localhost:8000}"
WEBHOOK_SECRET="${WEBHOOK_SECRET:-test-webhook-secret}"
CRON_SECRET="${CRON_SECRET:-test-cron-secret}"
TEST_SUITE="${1:-all}"
K6_OUTPUT="${K6_OUTPUT:-summary.json}"

echo -e "${BLUE}=== Muddato Load Testing Suite ===${NC}"
echo "API Base: $API_BASE"
echo "Test Suite: $TEST_SUITE"
echo ""

# Health check
echo -e "${YELLOW}Checking API health...${NC}"
if ! curl -sf "$API_BASE/health" > /dev/null; then
  echo -e "${RED}ERROR: API is not healthy at $API_BASE${NC}"
  exit 1
fi
echo -e "${GREEN}✓ API is healthy${NC}"
echo ""

# Function to run a test
run_test() {
  local test_name=$1
  local test_file=$2
  local vus=$3
  
  echo -e "${BLUE}Running: $test_name${NC}"
  echo "  VUs: $vus"
  
  k6 run \
    --vus=$vus \
    --out json="$test_name-result.json" \
    -e API_BASE="$API_BASE" \
    -e WEBHOOK_SECRET="$WEBHOOK_SECRET" \
    -e CRON_SECRET="$CRON_SECRET" \
    "$test_file"
  
  if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ $test_name passed${NC}"
  else
    echo -e "${RED}✗ $test_name failed${NC}"
    return 1
  fi
  echo ""
}

# Run tests based on suite selection
case $TEST_SUITE in
  all)
    echo -e "${YELLOW}Running all tests...${NC}"
    run_test "Payment Baseline" "payment-create.js" 50
    run_test "Webhook Ingestion" "webhook-payloads.js" 50
    run_test "Multi-Tenant RLS" "multi-tenant-queries.js" 100
    run_test "Cron Jobs" "cron-simulation.js" 20
    ;;
  
  payment)
    run_test "Payment Baseline" "payment-create.js" 50
    ;;
  
  webhook)
    run_test "Webhook Ingestion" "webhook-payloads.js" 50
    ;;
  
  rls)
    run_test "Multi-Tenant RLS" "multi-tenant-queries.js" 100
    ;;
  
  cron)
    run_test "Cron Jobs" "cron-simulation.js" 20
    ;;
  
  *)
    echo -e "${RED}Unknown test suite: $TEST_SUITE${NC}"
    echo "Available suites: all, payment, webhook, rls, cron"
    exit 1
    ;;
esac

echo -e "${GREEN}=== All tests completed ===${NC}"
