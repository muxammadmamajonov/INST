import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import crypto from 'k6/crypto';
import encoding from 'k6/encoding';

// Custom metrics
const webhookLatency = new Trend('webhook_latency');
const webhookRate = new Rate('webhook_success');
const webhookErrors = new Counter('webhook_errors');
const idempotencyRate = new Rate('idempotency_check');

export const options = {
  stages: [
    { duration: '30s', target: 1000 },    // Ramp up to 1000 RPS
    { duration: '2m', target: 1000 },     // Hold 1000 RPS
    { duration: '1m', target: 2000 },     // Ramp to 2000 RPS
    { duration: '3m', target: 2000 },     // Hold 2000 RPS
    { duration: '1m', target: 5000 },     // Ramp to 5000 RPS
    { duration: '3m', target: 5000 },     // Hold 5000 RPS
    { duration: '1m', target: 0 },        // Ramp down
  ],

  thresholds: {
    'webhook_latency': ['p(99) < 200', 'p(95) < 150'],
    'webhook_success': ['rate > 0.99'],
  },
};

const BASE_URL = __ENV.API_BASE || 'http://localhost:8000';
const WEBHOOK_SECRET = __ENV.WEBHOOK_SECRET || 'test-webhook-secret';

// Payme signature generation (HMAC-SHA256 in base64)
function generatePaymeSignature(amount, paymentId, secret) {
  const message = `${amount};${paymentId}`;
  const hmac = crypto.hmac('sha256', message, secret, 'hex');
  return encoding.b64encode(hmac);
}

// Simulate Payme webhook
function paymeWebhook() {
  const paymentId = `pay-${Math.floor(Math.random() * 1000000)}`;
  const amount = 50.00 + Math.random() * 200;
  const signature = generatePaymeSignature(amount, paymentId, WEBHOOK_SECRET);

  const payload = JSON.stringify({
    id: `${Date.now()}-${Math.random()}`,
    method: 'receipts.create',
    params: {
      account: {
        phone: `998${Math.floor(Math.random() * 100000000).toString().padStart(9, '0')}`,
      },
      amount: Math.floor(amount * 100), // in tiyn
      currency: 'UZS',
      merchant_trans_id: paymentId,
    },
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'X-Auth': signature,
    },
    timeout: '30s',
  };

  const startTime = new Date();
  const response = http.post(`${BASE_URL}/api/webhooks/payme`, payload, params);
  const duration = new Date() - startTime;

  webhookLatency.add(duration);

  const success = check(response, {
    'status is 200': (r) => r.status === 200,
    'result exists': (r) => r.json('result') !== undefined,
    'response time < 200ms': (r) => duration < 200,
  });

  if (success) {
    webhookRate.add(true);
  } else {
    webhookRate.add(false);
    webhookErrors.add(1);
    console.log(`Payme webhook failed: ${response.status}`);
  }

  return response;
}

// Simulate Click webhook
function clickWebhook() {
  const paymentId = `click-${Math.floor(Math.random() * 1000000)}`;
  const timestamp = Math.floor(Date.now() / 1000);

  const payload = JSON.stringify({
    click_trans_id: Math.floor(Math.random() * 10000000),
    service_id: 42,
    click_paydoc_id: Math.floor(Math.random() * 100000000),
    merchant_trans_id: paymentId,
    amount: '50.00',
    action: 1,
    error: 0,
    status: 2,
    sign_time: timestamp,
    sign_string: `42;${paymentId};${timestamp};test-secret`,
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
    timeout: '30s',
  };

  const startTime = new Date();
  const response = http.post(`${BASE_URL}/api/webhooks/click`, payload, params);
  const duration = new Date() - startTime;

  webhookLatency.add(duration);

  const success = check(response, {
    'status is 200': (r) => r.status === 200,
    'error code 0 (success)': (r) => r.json('error') === 0,
    'response time < 200ms': (r) => duration < 200,
  });

  if (success) {
    webhookRate.add(true);
  } else {
    webhookRate.add(false);
    webhookErrors.add(1);
    console.log(`Click webhook failed: ${response.status}`);
  }

  return response;
}

// Test idempotency with duplicate request
function testIdempotency() {
  const paymentId = `dup-${Math.floor(Math.random() * 1000000)}`;
  const amount = 100.00;
  const signature = generatePaymeSignature(amount, paymentId, WEBHOOK_SECRET);

  const payload = JSON.stringify({
    id: `${Date.now()}-duplicate`,
    method: 'receipts.create',
    params: {
      account: { phone: '998901234567' },
      amount: Math.floor(amount * 100),
      currency: 'UZS',
      merchant_trans_id: paymentId,
    },
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'X-Auth': signature,
    },
    timeout: '30s',
  };

  // Send same webhook twice
  const response1 = http.post(`${BASE_URL}/api/webhooks/payme`, payload, params);
  sleep(0.1);
  const response2 = http.post(`${BASE_URL}/api/webhooks/payme`, payload, params);

  const bothSuccess = response1.status === 200 && response2.status === 200;
  const sameResult = response1.json('result.id') === response2.json('result.id');

  if (bothSuccess && sameResult) {
    idempotencyRate.add(true);
  } else {
    idempotencyRate.add(false);
    console.log(`Idempotency check failed: ${response1.status} vs ${response2.status}`);
  }
}

export default function () {
  group('webhook_simulation', () => {
    const webookType = Math.random() > 0.5 ? 'payme' : 'click';

    if (webookType === 'payme') {
      paymeWebhook();
    } else {
      clickWebhook();
    }

    // Periodically test idempotency
    if (Math.random() < 0.1) {
      testIdempotency();
    }
  });

  sleep(0.05);
}
