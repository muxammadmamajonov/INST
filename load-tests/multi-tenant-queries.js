import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// Custom metrics
const queryLatency = new Trend('rls_query_latency');
const queryRate = new Rate('rls_query_success');
const queryErrors = new Counter('rls_query_errors');
const isolationViolations = new Counter('isolation_violations');

export const options = {
  stages: [
    { duration: '1m', target: 1000 },   // Ramp to 1000 concurrent
    { duration: '5m', target: 1000 },   // Hold 1000
    { duration: '2m', target: 5000 },   // Ramp to 5000 concurrent
    { duration: '5m', target: 5000 },   // Hold 5000
    { duration: '1m', target: 10000 },  // Ramp to 10k concurrent
    { duration: '5m', target: 10000 },  // Hold 10k
    { duration: '1m', target: 0 },      // Ramp down
  ],

  thresholds: {
    'rls_query_latency': ['p(99) < 100', 'p(95) < 50'],
    'rls_query_success': ['rate > 0.99'],
    'isolation_violations': ['count == 0'],
  },
};

const BASE_URL = __ENV.API_BASE || 'http://localhost:8000';
const NUM_TENANTS = 100; // Simulate 100 tenants

// Get a random tenant ID (consistent per VU for realistic behavior)
function getTenantId(vuId) {
  return `tenant-${vuId % NUM_TENANTS}`;
}

// Query 1: Get tenant payments (most common)
function queryPayments(tenantId) {
  const params = {
    headers: {
      'X-Tenant-Id': tenantId,
      'Authorization': `Bearer test-token-${tenantId}`,
    },
    timeout: '30s',
  };

  const startTime = new Date();
  const response = http.get(`${BASE_URL}/api/payments?limit=50`, params);
  const duration = new Date() - startTime;

  queryLatency.add(duration);

  const success = check(response, {
    'status is 200': (r) => r.status === 200,
    'results are array': (r) => Array.isArray(r.json('results')),
    'response time < 100ms': (r) => duration < 100,
    'no cross-tenant data': (r) => {
      const results = r.json('results') || [];
      return results.every((p) => !p.tenant_id || p.tenant_id === tenantId);
    },
  });

  if (success) {
    queryRate.add(true);
  } else {
    queryRate.add(false);
    queryErrors.add(1);
  }

  return response;
}

// Query 2: Get tenant balance (financial query)
function queryBalance(tenantId) {
  const params = {
    headers: {
      'X-Tenant-Id': tenantId,
      'Authorization': `Bearer test-token-${tenantId}`,
    },
    timeout: '30s',
  };

  const startTime = new Date();
  const response = http.get(`${BASE_URL}/api/me/summary`, params);
  const duration = new Date() - startTime;

  queryLatency.add(duration);

  const success = check(response, {
    'status is 200': (r) => r.status === 200,
    'balance field exists': (r) => r.json('balance') !== undefined,
    'response time < 100ms': (r) => duration < 100,
  });

  if (success) {
    queryRate.add(true);
  } else {
    queryRate.add(false);
    queryErrors.add(1);
  }

  return response;
}

// Query 3: Get tenant settings
function querySettings(tenantId) {
  const params = {
    headers: {
      'X-Tenant-Id': tenantId,
      'Authorization': `Bearer test-token-${tenantId}`,
    },
    timeout: '30s',
  };

  const startTime = new Date();
  const response = http.get(`${BASE_URL}/api/settings`, params);
  const duration = new Date() - startTime;

  queryLatency.add(duration);

  const success = check(response, {
    'status is 200': (r) => r.status === 200 || r.status === 404,
    'response time < 100ms': (r) => duration < 100,
  });

  if (success) {
    queryRate.add(true);
  } else {
    queryRate.add(false);
    queryErrors.add(1);
  }

  return response;
}

// Test cross-tenant access (should fail with 403)
function testIsolationBoundary(myTenantId, otherTenantId) {
  const params = {
    headers: {
      'X-Tenant-Id': myTenantId,
      'Authorization': `Bearer test-token-${myTenantId}`,
    },
    timeout: '30s',
  };

  // Try to access other tenant's payments
  const response = http.get(
    `${BASE_URL}/api/payments?tenant=${otherTenantId}&limit=10`,
    params
  );

  // Should either return 403 or empty results
  const isolated = response.status === 403 || 
                   (response.status === 200 && 
                    response.json('results')?.length === 0);

  if (!isolated) {
    isolationViolations.add(1);
    console.log(
      `ISOLATION VIOLATION: ${myTenantId} accessed ${otherTenantId} - ` +
      `status ${response.status}`
    );
  }
}

export default function () {
  const tenantId = getTenantId(__VU);

  group('rls_queries', () => {
    // Main query load
    queryPayments(tenantId);
    sleep(0.05);

    queryBalance(tenantId);
    sleep(0.05);

    querySettings(tenantId);
    sleep(0.05);

    // Periodically test isolation boundaries (10% of requests)
    if (Math.random() < 0.1) {
      const otherTenantId = getTenantId(__VU + Math.floor(Math.random() * NUM_TENANTS));
      if (otherTenantId !== tenantId) {
        testIsolationBoundary(tenantId, otherTenantId);
      }
    }
  });

  sleep(0.1);
}
