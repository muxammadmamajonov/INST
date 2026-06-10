# Muddato — Observability

How the Muddato BNPL backend is monitored: the metrics it exports, how Fly
scrapes them, the dashboard and alert artifacts in this repo, and the on-call
mapping from alert to first response.

- **App:** FastAPI on Fly.io (`muddato-api`, region `nrt`). Config:
  [`backend/fly.toml`](../backend/fly.toml).
- **Metrics endpoint:** `GET /metrics` (Prometheus exposition format), exposed by
  `prometheus-fastapi-instrumentator` on the **default registry** via
  `setup_metrics()` in `backend/app/core/observability.py`. Domain metrics are
  registered in `backend/app/core/metrics.py` and land on the same registry, so
  they are scraped from the same `/metrics`.
- **Errors:** captured to **Sentry** (`SENTRY_DSN`), initialised in
  `backend/app/core/observability.py`. Metrics tell you *something is wrong*;
  Sentry tells you *what threw*.
- **Artifacts in this repo:**
  - [`ops/grafana/muddato-overview.json`](../ops/grafana/muddato-overview.json) — importable Grafana dashboard.
  - [`ops/prometheus/muddato-alerts.yml`](../ops/prometheus/muddato-alerts.yml) — Prometheus alerting rules.

---

## (a) Metrics catalogue

All metrics live on the default Prometheus registry and are served at `/metrics`.
`status` is the **numeric HTTP code as a string** (e.g. `"200"`, `"404"`, `"500"`).

### HTTP RED (prometheus-fastapi-instrumentator)

| Metric | Type | Labels | Meaning | Why it matters |
|---|---|---|---|---|
| `http_requests_total` | counter | `method`, `status`, `handler` | Count of HTTP requests by verb, numeric status code, and route template. | The **Rate** + **Errors** of RED. Drives request-rate-by-status-class and the 5xx error-ratio SLI. |
| `http_request_duration_seconds_bucket` | histogram | `handler`, `le` | Per-route request latency, **few** buckets. Has `_count` and `_sum` companions. | The **Duration** of RED, *per route*. Use for "which handler is slow" (coarse p95 per `handler`). |
| `http_request_duration_seconds_count` | counter | `handler` | Number of observations in the per-route latency histogram. | Per-route traffic without needing the `status` cardinality; powers "top routes by traffic". |
| `http_request_duration_seconds_sum` | counter | `handler` | Sum of per-route latencies (seconds). | Average latency per route (`sum / count`) when a quantile isn't needed. |
| `http_request_duration_highr_seconds_bucket` | histogram | `le` (**no** `handler`) | Global request latency, **many** buckets, no per-route breakdown. Has `_count`/`_sum`. | Accurate **global** percentiles. This is the source for the p50/p95/p99 panel and the p95 latency alert — the high bucket count makes `histogram_quantile` precise. |
| `http_request_size_bytes` | summary | (quantiles) | Request body size distribution. | Spot abnormally large uploads / payload-size regressions. |
| `http_response_size_bytes` | summary | (quantiles) | Response body size distribution. | Spot response bloat (e.g. an endpoint that started returning unbounded lists). |

> The instrumentator also emits `http_requests_inprogress` (gauge) and the
> standard `_created` timestamps; they are not used by the dashboard/alerts but
> are visible at `/metrics`.

### Domain metrics (this app — `backend/app/core/metrics.py`)

| Metric | Type | Labels | Meaning | Why it matters |
|---|---|---|---|---|
| `muddato_payments_total` | counter | `method` = `payme`\|`click`, `status` = `approved`\|`refunded` | Finalised payments by provider and outcome. | Business throughput + the **refund-spike** fraud signal (refunded vs approved). |
| `muddato_webhook_requests_total` | counter | `provider` = `payme`\|`click`\|`subscription`, `result` = `ok`\|`auth_failed`\|`error` | Payment-provider webhook RPC outcomes. | Payme/Click return **HTTP 200 even on auth failure** (verdict is in the JSON-RPC body), so HTTP metrics can't see forged calls. `result="auth_failed"` is the **attack signal** (credential-stuffing / signature forgery). |
| `muddato_cron_runs_total` | counter | `job`, `result` = `ok`\|`error` | Scheduled-job executions. `job` ∈ {`mark_overdue_installments`, `apply_late_fees`, `publish_risk_signals`, `send_reminders`, `daily_owner_briefing`, `enforce_trials`, `billing_cycle`, `billing_dunning`}. | Cron runs in the **worker** process with no HTTP surface — invisible to RED. This is how a failing late-fee/billing/reminder job is caught. |
| `muddato_cron_last_success_timestamp_seconds` | gauge | `job` | Unix seconds of the **last OK** run of each job. | Backs the **staleness** alerts. `billing_cycle` runs **monthly** (1st of the month); every other job runs **daily** — the alert windows differ accordingly. |
| `muddato_breaker_state` | gauge | `breaker` = `archive_upload`\|`eskiz_sms`\|`telegram_send` | Circuit-breaker state per outbound dependency (#255): `0`=closed, `1`=half_open, `2`=open. | Backs `OutboundBreakerOpen`. `2` ⇒ that dependency is in a sustained outage and calls fail fast to shed load (no piled-up retries/timeouts exhausting the worker + pool). |
| `muddato_breaker_trips_total` | counter | `breaker` | Times a breaker tripped to OPEN. | `rate()` shows how flaky a provider is; repeated trips ⇒ chronic instability worth escalating to the provider. |
| `muddato_ratelimit_degraded_total` | counter | `bucket`, `decision` = `deny`\|`allow` | Rate-limit checks that hit the **Redis-down** path (#258). `deny` = a fail-closed bucket (auth/signup) refused; `allow` = a fail-open bucket passed unthrottled. | Makes a limiter-backend outage **observable instead of silent**. Backs the `RateLimiterDegraded` page — see the fail-open/closed policy below. |

#### Rate-limit fail-open vs fail-closed policy (#258)
When Redis (the limiter backend) is unreachable, each bucket decides per its risk:
- **Fail-closed** (`auth`, `signup`) → refuse with **503 + Retry-After**. Silently dropping brute-force / account-creation-abuse protection is the more dangerous failure for a fintech; a brief, *alerted* auth-unavailability is the safer trade. Auth login is briefly blocked during a Redis outage — that's deliberate.
- **Fail-open** (`pay_init`, `public_form`, `webhook`) → allow. Availability of money flow and provider settlements must not depend on Redis.
Either way the degraded path increments `muddato_ratelimit_degraded_total` + logs a warning, so it is never silent. (A future hardening could add a Postgres-backed fallback counter to preserve limiting *and* availability for the fail-closed buckets.)

### Process (prometheus_client default collectors)

| Metric | Type | Labels | Meaning | Why it matters |
|---|---|---|---|---|
| `process_resident_memory_bytes` | gauge | (`instance`) | Resident set size (RSS) of the process. | Memory-pressure / OOM early warning. WeasyPrint PDF rendering is the hog; a 512 MiB VM was OOM-killed before the bump to 1024 MiB. |
| `process_cpu_seconds_total` | counter | (`instance`) | Total CPU seconds consumed. | `rate()` ⇒ cores in use; CPU saturation vs the `shared-cpu-2x` allotment. |
| `process_open_fds` | gauge | (`instance`) | Open file descriptors. | Leaked sockets/files ⇒ eventual "too many open files". Watch vs `process_max_fds`. |
| `process_max_fds` | gauge | (`instance`) | File-descriptor ceiling (rlimit). | The line `process_open_fds` must stay under. |

---

## (b) How Fly scrapes `/metrics` and importing the dashboard

### Fly managed Prometheus + Grafana

Fly.io runs a **managed Prometheus** that scrapes each app machine, and a
**managed Grafana** at <https://fly-metrics.io> (also reachable from the app's
**Metrics** tab in the Fly dashboard). Fly's scraper is wired by the `[metrics]`
block already in `backend/fly.toml`:

```toml
[metrics]
  port = 8000
  path = "/metrics"
```

> **Port matches the app's HTTP `internal_port` (8000).** The `app` machines
> serve `/metrics` via uvicorn on 8000; the `worker` machine (which runs the
> scheduler) exposes the **same port** for its cron-health metrics via
> `start_worker_metrics_server` (`app/worker.py`, `METRICS_PORT`, default 8000),
> so Fly scrapes cron series too — they'd otherwise be invisible since the web
> app never runs the cron jobs. If you change the listener port, change both this
> block and `METRICS_PORT` together.

Fly's scraper reaches the metrics port over the app's private **6PN** network
(unauthenticated) — this is central to the security note in §(d).

Once scraped, every series is labelled with Fly metadata (e.g. `app`,
`instance`, `region`) and queryable in Fly's Grafana under the
**`prometheus on <org>`** datasource.

### Importing `ops/grafana/muddato-overview.json`

The dashboard uses a templated datasource variable `${DS_PROMETHEUS}` (an
`__input` named `DS_PROMETHEUS`, type `datasource`, query `prometheus`), so it is
portable across any Prometheus datasource — Fly managed Grafana, Grafana Cloud,
or self-hosted.

1. Grafana → **Dashboards → New → Import**.
2. **Upload** `ops/grafana/muddato-overview.json` (or paste its contents).
3. When prompted for **Prometheus**, pick your datasource:
   - Fly managed Grafana → the **`prometheus on <org>`** datasource.
   - Self-hosted → your Muddato Prometheus datasource.
4. **Import**. The dashboard `uid` is `muddato-overview`.

CLI / provisioning alternative (self-hosted Grafana):

```bash
# Provisioning: drop the JSON into a dashboards provider path, e.g.
#   /etc/grafana/provisioning/dashboards/muddato/muddato-overview.json
# with a provider YAML pointing at that folder. Set the datasource via the
# DS_PROMETHEUS variable default or a provisioned datasource named accordingly.
```

**Panels:** request rate by status class; 5xx error ratio; global p50/p95/p99
(from `http_request_duration_highr_seconds`); top routes by traffic and by p95
(by `handler`); payments by method+status; webhook outcomes by provider+result
(+ a dedicated `auth_failed` highlight); cron runs ok/error; hours-since-last
cron-success per job; and process RSS / CPU / open-fds.

---

## (c) Deploying alerts + Sentry rules

### Prometheus rules — `ops/prometheus/muddato-alerts.yml`

**Validate first** (always, before any reload):

```bash
promtool check rules ops/prometheus/muddato-alerts.yml
```

**Self-hosted Prometheus + Alertmanager:**

1. Make the file readable by Prometheus and reference it in `prometheus.yml`:
   ```yaml
   rule_files:
     - /etc/prometheus/rules/muddato-alerts.yml
   ```
2. Reload: `kill -HUP <prometheus_pid>` or `POST /-/reload` (if
   `--web.enable-lifecycle`).
3. Route the `severity` labels in Alertmanager — e.g. `severity="page"` →
   PagerDuty/Opsgenie/phone, `severity="ticket"` → Slack/email. Example matcher:
   ```yaml
   route:
     routes:
       - matchers: [ 'severity="page"' ]
         receiver: pagerduty-oncall
       - matchers: [ 'severity="ticket"' ]
         receiver: slack-eng
   ```

**Fly managed Prometheus:** the managed Prometheus is queried through Fly's
managed Grafana, so author these as **Grafana-managed alert rules** (the rule
*expressions* in the file are the source of truth — copy each `expr`, `for`,
and threshold into a Grafana alert rule, or use the file with a self-hosted
Prometheus that federates/queries the Fly endpoint). Grafana alerting then
delivers via its own contact points (PagerDuty, Slack, email, etc.). Keep the
thresholds and `for` durations identical to the file so behaviour matches what's
documented here.

### Sentry alert rules (errors already flow to Sentry)

Exceptions are already captured (`SENTRY_DSN`). Add **issue alerts** in the
Sentry UI so error conditions page without waiting for a metrics symptom:

- Sentry → **Alerts → Create Alert → Issues**.
- **New-issue alert:** "A new issue is created" → notify the eng channel. Catches
  regressions the moment a never-seen exception appears.
- **Issue-spike alert:** "The issue is seen more than **N** times in **1h**" (or
  "affects more than N users in 1h") → page. Catches a known error suddenly
  surging.
- Recommended: scope a **separate, higher-severity** rule to the payments/webhook
  code paths (filter by `transaction`/tag) so a payment exception pages
  immediately.
- Route Sentry notifications to the same on-call destinations as the Prometheus
  `page`/`ticket` severities to keep one coherent on-call surface.

Prometheus answers "is the system healthy?" (rates, latency, saturation); Sentry
answers "what is the exception and where?". Use both: a `HighHTTP5xxRate` page is
your cue to open Sentry for the dominant stack trace.

---

## (d) Security note — `/metrics` exposure

**Current state:** `/metrics` is **publicly reachable** (returns HTTP 200) and is
served by the same uvicorn app as the API. It is excluded from the OpenAPI schema
(`include_in_schema=False`) but is **not** access-controlled.

**What's in it — and what is not:** the endpoint contains **no secrets and no
PII**. It exposes only:
- route **templates** (e.g. `/api/v1/customers/{id}`), HTTP methods, numeric
  status codes;
- aggregate **counts** and **latency histograms**;
- domain counters (payment/webhook/cron tallies) — counts only, no amounts, no
  customer identifiers;
- process resource gauges.

There are no query strings, request bodies, tokens, emails, or amounts. The
disclosure risk is low (it reveals which routes exist and rough traffic shape).

**Recommended hardening — scope to the private network, do NOT token-gate:**
Fly's **managed Prometheus scraper hits `/metrics` unauthenticated over the
private 6PN network**. Putting a bearer token / Basic-auth in front of `/metrics`
would **break the managed scraper** (it has nowhere to present credentials). The
correct hardening is therefore **network scoping**, not auth:

- Bind/expose the metrics port on the Fly **private 6PN** (`.internal`) network
  only, so public callers can't reach it while the in-org scraper still can; or
- front the app with a Fly proxy / edge rule that blocks `/metrics` from the
  public listener while leaving it reachable on the internal port the
  `[metrics]` block scrapes.

Either way the managed scraper keeps working because it connects from inside the
org network. **Do not add a token** — it adds no real protection (no PII to
protect) and guarantees a broken scrape.

---

## (e) On-call — alert → likely cause → first response

`page` = immediate response; `ticket` = within a business day. Deep procedures
live in [`docs/RUNBOOK.md`](./RUNBOOK.md) (referenced as **RUNBOOK §n**).

| Alert | Sev | Likely cause | First response |
|---|---|---|---|
| **HighHTTP5xxRate** | page | Bad deploy, DB/Redis unreachable, unhandled exception path. | Open **Sentry** for the dominant exception. Check `fly status -a muddato-api` and a recent deploy. If deploy-correlated, **roll back** (RUNBOOK §4). Check DB connection budget (RUNBOOK §6) and `GET /health` (RUNBOOK §7). |
| **HighRequestLatencyP95** | ticket | DB pool saturation, a slow/new endpoint, PDF-render load, CPU-bound machines. | Use the **Top routes by p95** panel to find the handler. Check DB pool/connection count (RUNBOOK §6) and CPU on the **Process** panels. Scale up/out if CPU- or pool-bound (`fly scale`). |
| **WebhookAuthFailureSpike** | page | Rotated/forgotten provider secret, **or** credential-stuffing / signature-forgery attack on payment callbacks. | Confirm the Payme/Click shared secret / Basic-auth creds are current (compare Fly secrets to provider dashboard). Inspect source IPs in logs (`fly logs -a muddato-api`) — block/notify if attack. Verify legitimate webhooks still return `ok`. RUNBOOK §7 (look for `bad_auth`/`bad_sign`). |
| **PaymentRefundSpike** | page | Fraud, a runaway/buggy refund job, or a provider-side incident issuing reversals. | Check the **payments** panel (which `method`). Review recent refund-triggering deploys/jobs. Reconcile a sample of `payments` against Payme/Click statements (RUNBOOK §3.1 step 5). Freeze the refund path if a bug loop is suspected. |
| **CronJobErrors** | ticket | A scheduled job is throwing (DB error, bad data, provider/SMS outage). | Identify `{{ $labels.job }}`. Read worker logs (`fly logs -a muddato-api`) and **Sentry** for the traceback. For money jobs (`apply_late_fees`, `billing_cycle`, `billing_dunning`) verify no partial/double application before re-running. |
| **CronJobStale** (daily) | page | Worker process down, scheduler stopped firing, or the job fails before recording success. | Check the **worker** machine: `fly status -a muddato-api` (is the `worker` process running?) and `fly logs`. Restart the worker if down. Confirm the Postgres lease lock isn't stuck. Once healthy, confirm the job catches up. RUNBOOK §7. |
| **CronJobStaleBillingCycle** (monthly) | page | The monthly `billing_cycle` run on the 1st was missed (worker down at month boundary, or it errored). | Same worker triage as above. **Then** verify whether a month's invoicing was skipped and **re-run the billing cycle** for the missed period. Reconcile invoiced vs expected before declaring resolved. |
| **HighMemory** | ticket | Concurrent WeasyPrint PDF/contract renders, or a leak; RSS nearing the VM ceiling. | Check the **RSS** panel per instance. Scale out (`fly scale count`) to spread render load, or up (`fly scale vm`) — see `backend/fly.toml [[vm]]`. **Re-tune the alert threshold if the VM size changed.** Investigate a steady climb as a leak. |
| **TargetDown** | page | Machine down, `/metrics` unreachable, or a rolling deploy / `auto_stop_machines` suspend. | Confirm it's not a benign deploy/suspend. `fly status -a muddato-api`; `GET /health`. If hard-down, check Fly platform status and restart/scale the machine. RUNBOOK §7. |

**General triage entry point:** RUNBOOK §7 — check `GET /health`, `fly status`,
`/metrics`, and Sentry; capture a timeline; file a follow-up under the `audit`
label.
