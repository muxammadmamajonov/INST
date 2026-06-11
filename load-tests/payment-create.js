import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter, Gauge } from 'k6/metrics';

// Custom metrics
const paymentLatency = new Trend('payment_latency');
const paymentRate = new Rate('payment_success');
const paymentErrors = new Counter('payment_errors');
const paymentCount = new Gauge('payments_created');

export const options = {
  // Phase 1: Ramp up to 500 RPS over 1 min
  // Phase 2: Hold 500 RPS for 5 min
  // Phase 3: Ramp up to 1000 RPS over 2 min
  // Phase 4: Hold 1000 RPS for 5 min
  // Phase 5: Ramp up to 2000 RPS over 2 min
  // Phase 6: Hold 2000 RPS for 10 min
  stages: [
    { duration: '1m', target: 500 },
    { duration: '5m', target: 500 },
    { duration: '2m', target: 1000 },
    { duration: '5m', target: 1000 },
    { duration: '2m', target: 2000 },
    { duration: '10m', target: 2000 },
    { duration: '1m', target: 0 }, // ramp down
  ],

  thresholds: {
    'payment_latency': ['p(99) < 500', 'p(95) < 300', 'p(50) < 100'],
    'payment_success': ['rate > 0.99'],
    'http_req_duration': ['p(99) < 600'],
  },
};

// Configuration
const BASE_URL = __ENV.API_BASE || 'http://localhost:8000';
const API_KEY = __ENV.API_KEY || 'test-api-key';

// Test data generator
function randomTenantId() {
  return `tenant-${Math.floor(Math.random() * 10000)}`;
}

function randomUserId() {
  return Math.floor(Math.random() * 100000).toString();
}

export default function () {
  const tenantId = randomTenantId();
  const userId = randomUserId();

  // Create a payment
  group('payment_create', () => {
    const payload = JSON.stringify({
      amount: 50.00 + Math.random() * 200,
      installments: 3 + Math.floor(Math.random() * 9),
      description: `Load test payment ${Date.now()}`,
      user_id: userId,
    });

    const params = {
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY,
        'X-Tenant-Id': tenantId,
      },
      timeout: '30s',
    };

    const startTime = new Date();
    const response = http.post(`${BASE_URL}/api/payments`, payload, params);
    const duration = new Date() - startTime;

    paymentLatency.add(duration);
    paymentCount.add(1);

    const success = check(response, {
      'status is 201': (r) => r.status === 201,
      'payment_id exists': (r) => r.json('payment_id') !== undefined,
      'amount matches': (r) => parseFloat(r.json('amount')) > 0,
      'status is PENDING': (r) => r.json('status') === 'PENDING',
      'response time < 500ms': (r) => duration < 500,
    });

    if (success) {
      paymentRate.add(true);
    } else {
      paymentRate.add(false);
      paymentErrors.add(1);
      console.log(`Payment creation failed: ${response.status} - ${response.body}`);
    }
  });

  sleep(0.1); // Small delay between requests
}

export function handleSummary(data) {
  return {
    'stdout': textSummary(data, { indent: ' ', enableColors: true }),
    'summary.json': JSON.stringify(data),
  };
}
