# PHASE 4 SPRINT 2: Performance Profiling — Execution Status

**Date**: 2026-06-11  
**Status**: ✅ INFRASTRUCTURE READY  
**Next Step**: Baseline Measurement

---

## ✅ Completed: Infrastructure Setup (Steps 1-4)

### Step 1: py-spy Installation
- ✅ Verified: `py-spy 0.4.2` installed

### Step 2: Docker Compose Profiling Configuration
- ✅ PostgreSQL image updated to `postgres:16`
- ✅ Port mapping corrected: `5432:5432` (was `5432:6000`)
- ✅ Profiling flags applied via `command` directive:
  - `log_statement=all` — capture all SQL
  - `log_min_duration_statement=100` — log queries > 100ms
  - `log_connections/log_disconnections=on` — track connection lifecycle
  - `pg_stat_statements` enabled — query statistics
- ✅ Verified in running container:
  ```
  log_statement: all
  log_min_duration_statement: 100ms
  shared_preload_libraries: pg_stat_statements
  ```

### Step 3: Backend Profiling Configuration
- ✅ `backend/app/main.py` updated with SQLAlchemy logging
- ✅ When `PROFILING_MODE=true`:
  - SQLAlchemy engine logging → INFO
  - SQLAlchemy pool logging → DEBUG
- ✅ Configuration verified in code

### Step 4: Infrastructure Restart & Verification
- ✅ All containers restarted with new configuration
- ✅ Health checks passed:
  - muddato-postgres: healthy
  - muddato-test-redis: healthy
  - muddato-test-influxdb: up
  - muddato-test-grafana: up

### Changes Committed
```
Commit: 364a9c7
Message: feat(phase4-sprint2): setup profiling infrastructure for 24h load test
Files: 
  - backend/app/main.py (+7 lines)
  - load-tests/docker-compose.yml (+24 lines)
```

---

## 🚀 Next: Baseline Measurement (Step 5)

### What is Baseline Measurement?
Measure performance at ~100 RPS for 5 minutes **before** running the 24-hour soak test. These metrics become your comparison point.

### How to Run (3 Terminal Windows)

**TERMINAL 1: Start API Server**
```bash
cd /Users/muxammad/Projects/Muddato
export PROFILING_MODE=true
python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --workers 4
```
⏱️ Wait for: `Uvicorn running on http://0.0.0.0:8000`

**TERMINAL 2: Run Warm-up (5 min)**
```bash
cd /Users/muxammad/Projects/Muddato
k6 run load-tests/payment-create.js --vus 10 --duration 5m
```
⏱️ Expected time: ~5 minutes

**TERMINAL 2: Run Baseline Measurement (5 min)**
```bash
cd /Users/muxammad/Projects/Muddato
k6 run load-tests/payment-create.js \
  --vus 50 \
  --duration 5m \
  --out json=baseline.json
```
⏱️ Expected time: ~5 minutes

**TERMINAL 3 (Optional): Health Monitor**
```bash
while true; do curl -s http://localhost:8000/health | jq .; sleep 2; done
```

### After Baseline Completes (10 minutes)

**Analyze Results**:
```bash
cd /Users/muxammad/Projects/Muddato
python load-tests/scripts/analyze-results.py baseline.json
```

**Expected Output**:
```
✓ Requests: 30,000
✓ Success Rate: 99.2%
✓ P50 Latency: ~120ms
✓ P95 Latency: ~350ms
✓ P99 Latency: ~480ms
✓ Throughput: ~100 RPS
```

**⚠️ IMPORTANT**: Save these values. You'll compare them after the 24-hour soak test to identify regressions.

### Files Generated
- `baseline.json` — raw k6 results
- Analysis report in stdout

---

## 📋 Full Timeline

| Phase | Duration | Status |
|-------|----------|--------|
| ✅ Infrastructure Setup | ~30 min | **COMPLETE** |
| ⏳ Baseline Measurement | ~15 min | **NEXT** |
| ⏳ Soak Test (24h) | 24 hours | Pending |
| ⏳ CPU Profiling (py-spy) | 24 hours | Pending |
| ⏳ Query Analysis | 3-4 hours | Pending |
| ⏳ Bottleneck Report | 2-3 hours | Pending |

---

## 🔍 Monitoring During Load Test

### Grafana Dashboard
- URL: http://localhost:3000
- User: `admin` / Password: `admin`
- Monitor: Request latency, throughput, error rates

### PostgreSQL Slow Queries
```bash
docker logs muddato-postgres | grep "duration:"
```

### Python Profiling
```bash
py-spy record -o flamegraph.svg -p $(pgrep -f uvicorn) -d 3600
```

---

## 🛑 If Something Goes Wrong

**API Server Won't Start**:
```bash
# Check if port 8000 is in use
lsof -i :8000

# Check backend dependencies
cd backend && python -m pip install -r requirements.txt
```

**PostgreSQL Connection Failed**:
```bash
# Verify PostgreSQL is healthy
docker-compose ps

# Test connection
psql -h localhost -U muddato -d muddato_test -c "SELECT 1;"
```

**k6 Tests Won't Run**:
```bash
# Verify k6 installation
k6 version

# Test with simple script
k6 run --vus 1 --duration 10s https://test-api.k6.io/public/crocodiles
```

---

## 📞 Questions?

Refer to: `SPRINT2_COMPLETE_GUIDE.md` for detailed step-by-step instructions.

