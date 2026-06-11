# Muddato Load Testing Suite

Comprehensive load testing and capacity planning for the Muddato BNPL platform, validating performance at 10M active users.

## Quick Start

### Prerequisites

- k6 v0.44+ (https://k6.io/docs/getting-started/installation)
- Docker & Docker Compose (for integrated test infrastructure)
- Python 3.9+ (for analysis scripts)

### Run Individual Tests

```bash
# Payment pipeline load test (500–2000 RPS)
k6 run payment-create.js

# Webhook ingestion (1000–5000 RPS, tests idempotency)
k6 run webhook-payloads.js

# Multi-tenant RLS queries (100k concurrent, isolation verification)
k6 run multi-tenant-queries.js

# Cron job scheduler (reminder delivery, state transitions)
k6 run cron-simulation.js
```

### Run All Tests with Infrastructure

```bash
# Start monitoring stack (InfluxDB + Grafana)
docker-compose up -d influxdb grafana redis postgres

# Run full test suite (saves results to InfluxDB)
k6 run \
  --out influxdb=http://localhost:8086/k6 \
  payment-create.js

# Access Grafana dashboard
# http://localhost:3000 (admin/admin)
```

## Test Scenarios

### 1. Payment Pipeline (payment-create.js)

**Load Profile**: 500 → 1000 → 2000 RPS  
**Duration**: 25 minutes  
**Success Criteria**:
- P99 latency < 500ms
- Success rate > 99%
- Zero lost transactions
- All payment statuses correctly set

**Metrics Collected**:
- `payment_latency`: Payment creation response time
- `payment_success`: Success rate per RPS phase
- `payment_errors`: Failed payment creations
- `payments_created`: Total count (gauge)

### 2. Webhook Ingestion (webhook-payloads.js)

**Load Profile**: 1000 → 2000 → 5000 RPS  
**Duration**: 12 minutes  
**Success Criteria**:
- P99 latency < 200ms
- Idempotency verified (duplicate requests return same result)
- All webhook signatures validated
- Zero credit duplicates

**Metrics Collected**:
- `webhook_latency`: Webhook processing time
- `webhook_success`: Success rate
- `webhook_errors`: Failed webhook deliveries
- `idempotency_check`: Duplicate request handling

**Payloads Simulated**:
- Payme API webhooks (UZS payments)
- Click API webhooks (alternative processor)
- HMAC-SHA256 signature generation

### 3. Multi-Tenant RLS Queries (multi-tenant-queries.js)

**Load Profile**: 1000 → 5000 → 10k concurrent queries  
**Duration**: 17 minutes  
**Success Criteria**:
- P99 latency < 100ms (no RLS overhead)
- 100% isolation verified (zero cross-tenant leaks)
- Connection pool handles 10k+ concurrent
- Query cache hit rate > 90%

**Metrics Collected**:
- `rls_query_latency`: Query response time with RLS
- `rls_query_success`: Query success rate
- `isolation_violations`: Cross-tenant access attempts (should be 0)

**Queries Tested**:
- Payment list + pagination (most common)
- Tenant balance summary (financial calculation)
- Tenant settings retrieval
- Cross-tenant isolation boundaries

### 4. Cron Scheduler (cron-simulation.js)

**Load Profile**: 100 concurrent VUs simulating 8 cron jobs  
**Duration**: 17 minutes  
**Success Criteria**:
- Job execution < 30s (P99)
- Zero duplicate reminders
- State transitions are atomic
- RTO < 5 minutes on failure

**Metrics Collected**:
- `cron_latency`: Job execution duration
- `cron_success`: Job success rate
- `cron_errors`: Failed executions
- `reminders_created`: Count of reminders sent
- `duplicate_reminders`: Idempotency violations

**Jobs Simulated**:
- Reminder delivery (10k+ tenants/job)
- Payment state transitions
- Subscription renewal processing

## Baseline Measurements

These are expected baseline results on a MacBook Pro 16" M1 with:
- 8GB allocated to Docker
- Postgres 16 with 100 connections
- Redis 7 with 1GB memory
- App deployed locally (uvicorn, 4 workers)

| Test | Metric | Baseline | Target |
|------|--------|----------|--------|
| Payment | P99 latency | 180ms | <500ms |
| Payment | Success rate | 99.8% | >99% |
| Webhook | P99 latency | 95ms | <200ms |
| Webhook | Idempotency | 100% | 100% |
| RLS | P99 latency | 35ms | <100ms |
| RLS | Isolation violations | 0 | 0 |
| Cron | Execution time (p99) | 8.2s | <30s |
| Cron | Duplicates | 0 | 0 |

## Performance Profiling

### Identify Query Bottlenecks

```bash
# Enable PostgreSQL slow query logging
psql -h localhost -U muddato muddato_test -c \
  "ALTER SYSTEM SET log_min_duration_statement = 100;"

# View slow queries
tail -f /var/log/postgresql/postgresql.log | grep duration
```

### Python Flamegraph Profiling

```bash
# Profile app during load test
py-spy record -o profile.svg -- python -m app.main

# Analyze profile
grep -E "models.py|db.py|payments|webhooks" profile.svg
```

### Database Index Analysis

```bash
# During load test, check missing indexes
psql -h localhost -U muddato muddato_test << 'SQL'
SELECT schemaname, tablename, indexname, idx_scan
FROM pg_stat_user_indexes
ORDER BY idx_scan DESC;
SQL
```

## Chaos Engineering Tests

### Scenario 1: Database Failover

```bash
# Simulate DB connection loss
docker-compose stop postgres

# Verify app gracefully handles errors
# Check for queued requests, exponential backoff
# Measure RTO when DB recovers
docker-compose start postgres
```

### Scenario 2: Redis Unavailable

```bash
# Kill Redis cache
docker-compose kill redis

# Verify fallback to sync mode works
# Monitor latency increase (should be <50% slower)
# Check for memory growth in app (cache-miss load)

# Restart Redis
docker-compose start redis
```

### Scenario 3: Payment Gateway Timeout

```bash
# Simulate timeout using network tc (traffic control)
tc qdisc add dev eth0 root netem delay 5000ms

# Monitor circuit breaker behavior
# Check exponential backoff in logs
# Verify DLQ queue fills appropriately

# Clean up
tc qdisc del dev eth0 root
```

## Analysis & Reporting

### Generate Summary Report

```bash
# After test run
python3 scripts/analyze-results.py payment-result.json

# Output: Latency percentiles, error rates, capacity estimates
```

### Capacity Model

Based on baseline measurements, estimate per-tenant resource consumption:

```python
# If payment test at 100 RPS uses:
# - 150MB memory (app)
# - 20% CPU (4-core machine)
# - 50 DB connections

# For 10M users:
# ~100k concurrent payment requests
# => 100,000 / 100 RPS = 1000 app instances
# => ~150GB total memory
# => 50,000 DB connections (need connection pooler)
```

## Common Issues & Troubleshooting

### High Latency Spikes

**Symptom**: P99 latency jumps to 2s during load test  
**Cause**: Database connection pool exhaustion  
**Fix**: Increase `pool_size` in FastAPI config or scale horizontally

### Payment Failures at 2000 RPS

**Symptom**: Error rate > 1% above 1500 RPS  
**Cause**: Database query bottleneck (likely N+1 query)  
**Fix**: Profile with `py-spy`, add missing index, implement batch loading

### Webhook Deduplication Failing

**Symptom**: Duplicate webhooks creating duplicate payments  
**Cause**: Idempotency key not correctly indexed  
**Fix**: Verify `webhook_idempotency_key` has unique index, check TTL

### RLS Isolation Violations

**Symptom**: Cross-tenant query returns other tenant's data  
**Cause**: RLS policy not applied or SET LOCAL ROLE failed  
**Fix**: Verify `rls_enabled=True`, check session context propagation

## Next Steps

After Phase 4 Load Testing:

1. **Phase 4a Results**: Document baseline, identify top 3 bottlenecks
2. **Phase 4b Optimization**: Implement fixes for bottlenecks
3. **Phase 4c Chaos**: Run failure scenarios, validate recovery
4. **Phase 4d Capacity**: Generate scaling model for 10M users

Then proceed to:
- **Phase 5**: Cost Optimization (reserved instances, caching, CDN)
- **Phase 6**: Advanced Security (DDoS protection, fraud detection)
- **Production Launch**: Full deployment to Fly.io with monitoring

## Files

- `payment-create.js` — Payment pipeline load test
- `webhook-payloads.js` — Webhook ingestion + idempotency test
- `multi-tenant-queries.js` — RLS isolation + query performance
- `cron-simulation.js` — Cron job scheduler stress test
- `run-tests.sh` — Test runner script
- `docker-compose.yml` — Monitoring stack setup
- `scripts/analyze-results.py` — Result analysis
- `scripts/capacity-model.py` — Capacity estimation

## References

- k6 Documentation: https://k6.io/docs
- Grafana k6 Cloud: https://cloud.k6.io
- FastAPI Performance: https://fastapi.tiangolo.com/deployment/concepts/#about-performance
- PostgreSQL Capacity: https://wiki.postgresql.org/wiki/Performance_Optimization
