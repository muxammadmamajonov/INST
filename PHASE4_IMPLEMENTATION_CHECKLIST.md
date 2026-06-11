# Phase 4: Load Testing & Capacity Planning — Implementation Checklist

**Status**: Sprint 1/4 Complete ✓ (Load test suite scaffolding)  
**Timeline**: 3–5 days  
**Goal**: Validate 10M user capacity, identify bottlenecks, chaos drill recovery

---

## Sprint 1: k6 Load Test Suite (Complete ✓)

### Deliverables

- [x] `load-tests/payment-create.js` — 500–2000 RPS, P99 target <500ms
  - Ramps: 500→1000→2000 RPS over 25 minutes
  - Validates: Payment creation, status correctness, no lost transactions
  - Metrics: latency percentiles, success rate, error count

- [x] `load-tests/webhook-payloads.js` — 1000–5000 RPS webhook ingestion
  - Simulates: Payme (HMAC-SHA256) + Click webhooks
  - Validates: Idempotency (duplicate requests return same result), zero double-credits
  - Metrics: webhook latency P99 <200ms, idempotency rate 100%

- [x] `load-tests/multi-tenant-queries.js` — 10k concurrent RLS queries
  - Validates: Isolation boundaries, zero cross-tenant leaks, RLS overhead <100ms P99
  - Tests: Payment list, balance summary, settings retrieval, isolation boundaries
  - Metrics: isolation_violations count (must be 0), query latency under multi-tenant contention

- [x] `load-tests/cron-simulation.js` — Cron job scheduler stress test
  - Simulates: 8 concurrent jobs (reminder delivery, payment state, subscription renewal)
  - Validates: Zero duplicate reminders, idempotent execution, <30s execution time
  - Metrics: cron latency P99, duplicate_reminders count (must be 0)

- [x] `load-tests/run-tests.sh` — Test runner script
  - Supports: `run-tests.sh all|payment|webhook|rls|cron`
  - Health checks API, runs selected tests, reports summary

- [x] `load-tests/docker-compose.yml` — Local test infrastructure
  - Services: PostgreSQL, Redis, InfluxDB, Grafana, k6
  - Profiles: `--profile test` for k6 runner

- [x] `load-tests/README.md` — Comprehensive test documentation
  - Quick start, scenario descriptions, baseline measurements, troubleshooting, analysis

- [x] `load-tests/scripts/analyze-results.py` — JSON result parser
  - Extracts latency percentiles, success rates, error counts
  - Checks against thresholds (P99 <500ms, success >99%)

- [x] `load-tests/scripts/capacity-model.py` — Capacity estimation for 10M users
  - Calculates: Peak RPS, app instances, DB connections, memory, CPU, cost
  - Outputs: Infrastructure needs + AWS cost estimate

- [x] `load-tests/chaos-engineering.sh` — Failure scenario tests
  - Scenarios: DB failover, Redis failure, gateway timeout, memory pressure, webhook retry
  - Validates: Graceful degradation, recovery, zero data loss

- [x] `load-tests/grafana/` — Monitoring dashboards + datasource config
  - Dashboard: Real-time VU count, RPS, latencies, error rates, isolation checks
  - InfluxDB integration for k6 metrics collection

- [x] `PHASE4_LOAD_TESTING_PLAN.md` — Strategic roadmap
  - Phases 4a–4d (baseline, profiling, chaos, capacity)
  - Success criteria, deployment strategy

---

## Sprint 2: Performance Profiling (Pending ⏳)

### Deliverables

- [ ] Baseline measurement (24-hour soak test @ 100 RPS)
  - Recording: Memory drift, CPU usage, slow queries, GC pauses
  - Output: Baseline report with growth curves

- [ ] Bottleneck identification
  - Python flamegraph profiling (py-spy) during load test
  - PostgreSQL EXPLAIN ANALYZE on slow queries (>100ms)
  - Connection pool contention analysis
  - Cache hit rate measurement (Redis)

- [ ] Performance tuning recommendations
  - Missing indexes (scan large tables)
  - N+1 query patterns (batch loads)
  - Cache warming strategies
  - RLS policy optimization (if overhead > 10%)

- [ ] Optimization verification
  - Before/after latency comparison
  - Throughput improvement measurement
  - Resource consumption delta

---

## Sprint 3: Chaos Engineering & Disaster Recovery (Pending ⏳)

### Failure Scenarios

- [ ] **Database Failover (RTO/RPO validation)**
  - Test: Kill postgres, verify graceful 503 response
  - Measure: Time to recovery, data consistency check
  - Expected RTO: <5 minutes, RPO: 0 (all writes must be durable)

- [ ] **Redis Unavailable (fallback behavior)**
  - Test: Kill redis, verify requests still work (sync mode)
  - Measure: Latency increase (<50% slower is acceptable)
  - Expected: No payment failures, queueing works

- [ ] **Payment Gateway Timeout (circuit breaker)**
  - Test: Inject 5s latency to payment processor
  - Measure: Exponential backoff kicks in, requests queued to DLQ
  - Expected: <5% request loss, auto-recovery after gateway comes back

- [ ] **Network Latency Injection (using tc/netem)**
  - Test: Add 500ms latency to all outbound traffic
  - Measure: Timeout behavior, circuit breaker activation
  - Expected: Requests fail gracefully, no hangs

- [ ] **Disk Space Exhaustion**
  - Test: Fill disk to 95%, attempt to write payment
  - Measure: Graceful error handling, disk pressure alerts
  - Expected: Clear error message, no data corruption

### Recovery Validation

- [ ] **Ledger Consistency Check**
  - Verify: No orphaned transactions, balance = sum(transactions)
  - Method: SQL query: `SELECT id, SUM(amount) FROM transactions GROUP BY tenant_id`

- [ ] **Webhook Idempotency**
  - Verify: Duplicate webhooks don't create duplicate payments
  - Method: Replay webhook 3x, confirm only 1 payment created

- [ ] **Cron Job Deduplication**
  - Verify: No duplicate reminders sent on job retry
  - Method: Run reminder job 2x concurrently, verify count == expected

- [ ] **RLS Isolation (no cross-tenant data leak)**
  - Verify: Query results contain only requesting tenant's data
  - Method: Cross-tenant query test returns 403 or empty

---

## Sprint 4: Capacity Planning & Report (Pending ⏳)

### Capacity Model

- [ ] Run capacity-model.py to estimate for 10M users
  - App instances: ~100
  - DB connections: ~5000 (with pooler)
  - Redis memory: ~20GB
  - Monthly cost: ~$15K–25K (depends on optimization)

- [ ] Bottleneck prioritization
  - Critical (blocks 10M users): ?
  - Important (degradation): ?
  - Nice-to-have (optimization): ?

- [ ] Scaling recommendations
  - Horizontal: App instances, read replicas, Redis sharding
  - Vertical: RDS instance size, RAM allocation
  - Architectural: Connection pooling strategy, cache topology

### Documentation

- [ ] Produce "Phase 4 Completion Report"
  - Baseline measurements vs. target thresholds
  - Identified bottlenecks + root causes
  - Recommended fixes (priority + effort)
  - Cost model for 10M users
  - Post-launch monitoring strategy

- [ ] Update infrastructure as code
  - Fly.toml: Resource allocation for load capacity
  - GitHub Actions: CI gate on load test thresholds (P99 <500ms)
  - Prometheus alerts: Latency/error anomaly detection

- [ ] Runbook updates
  - Add: "Scaling checklist" (when to add app instances)
  - Add: "Performance degradation troubleshooting"
  - Add: "Capacity monitoring dashboard setup"

---

## Success Criteria (Completion)

✅ **All Tests Pass**
- Payment: P99 <500ms, success >99%, zero lost transactions
- Webhook: P99 <200ms, idempotency 100%, zero duplicates
- RLS: P99 <100ms, isolation_violations = 0
- Cron: P99 <30s, duplicate_reminders = 0

✅ **Chaos Drills Pass**
- DB failover: Recovers in <5 min, zero data loss
- Redis failure: Requests degrade gracefully, sync fallback works
- Payment timeout: Circuit breaker activates, DLQ queues requests
- Network latency: Requests timeout vs. hang (proper error handling)

✅ **Capacity Report Complete**
- Infrastructure needs for 10M users quantified
- Top 3 bottlenecks identified + fix recommendations
- Cost model delivered (AWS pricing estimate)
- Scaling strategy documented

✅ **Code Quality**
- All k6 scripts pass linter (k6 lint)
- All Python analysis scripts pass mypy
- Chaos tests are reproducible + documented

---

## Timeline (Autonomous)

| Sprint | Duration | Status |
|--------|----------|--------|
| 1: Suite Setup | 1 day | ✓ Complete |
| 2: Profiling | 1 day | ⏳ Pending |
| 3: Chaos Drills | 1.5 days | ⏳ Pending |
| 4: Capacity Report | 1.5 days | ⏳ Pending |
| **Total** | **~5 days** | **In Progress** |

---

## Next Steps (After Phase 4)

1. **Sprint 2 Execution**
   - Run 24-hour soak test → identify memory leaks, query bottlenecks
   - Profile with py-spy → flamegraph analysis
   - Implement top 3 fixes → re-test

2. **Sprint 3 Execution**
   - Run chaos scenarios → validate recovery
   - Update runbooks based on findings
   - Schedule monthly chaos drills

3. **Sprint 4 Execution**
   - Generate capacity model → architecture scaling decisions
   - Write completion report → stakeholder sign-off
   - Plan Phase 5 (Cost Optimization)

4. **Post-Phase 4**
   - Deploy load-tested version to production
   - Set up continuous load simulation (baseline drift detection)
   - Enable slow query logging in production DB
   - Monitor against Phase 4 thresholds

---

## Files Created

```
load-tests/
├── payment-create.js              # Payment pipeline load test
├── webhook-payloads.js            # Webhook ingestion + idempotency
├── multi-tenant-queries.js        # RLS isolation under load
├── cron-simulation.js             # Cron scheduler stress test
├── run-tests.sh                   # Test runner
├── chaos-engineering.sh           # Failure scenario tests
├── docker-compose.yml             # Local infrastructure
├── README.md                      # Complete documentation
├── scripts/
│   ├── analyze-results.py         # Result parser + analyzer
│   ├── capacity-model.py          # Capacity estimation
│   └── ...
└── grafana/
    ├── datasources/influxdb.yml   # InfluxDB connection
    └── dashboards/                # Grafana dashboards
```

---

## Metrics to Track

### Performance Metrics
- **Payment latency**: P50, P95, P99 (target: <500ms P99)
- **Webhook latency**: P50, P95, P99 (target: <200ms P99)
- **RLS query latency**: P50, P95, P99 (target: <100ms P99)
- **Cron job duration**: min, max, P99 (target: <30s P99)

### Reliability Metrics
- **Success rate**: % successful responses (target: >99%)
- **Error rate**: % failed responses
- **Idempotency rate**: % duplicate requests handled correctly (target: 100%)
- **Isolation violations**: Cross-tenant leaks (target: 0)

### Resource Metrics
- **CPU usage**: % per app instance
- **Memory usage**: MB per app instance, memory growth over time
- **DB connections**: Active/idle, queue depth
- **Redis memory**: Usage % of allocated

---

## Known Constraints

1. **Local testing only** (Docker Compose stack has limits)
   - Max RPS: ~5000 (before bottlenecking on Docker)
   - Use Grafana k6 Cloud for higher loads if needed

2. **RLS performance may degrade** with >1000 tenants
   - Benchmark: Need to verify RLS overhead at 10k+ tenants
   - Action: May need to optimize RLS policies or partition strategy

3. **Webhook simulator** doesn't include real payment processor delays
   - Reality: Payme/Click have variable latency (100–500ms)
   - Mitigation: Add configurable delay to webhook test

---

## Phase 4 = Production Launch Readiness

By the end of Phase 4, the system is validated for:
- ✅ 10M active users
- ✅ Sub-second payment latency
- ✅ Robust disaster recovery
- ✅ Capacity planning for scaling

**Ready for production launch once Phase 4 complete + stakeholder sign-off.**
