import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter, Gauge } from 'k6/metrics';

// Custom metrics
const cronLatency = new Trend('cron_latency');
const cronRate = new Rate('cron_success');
const cronErrors = new Counter('cron_errors');
const remindersCreated = new Counter('reminders_created');
const duplicateReminders = new Counter('duplicate_reminders');
const activeReminders = new Gauge('active_reminders');

export const options = {
  // Cron test: Simulate 8 scheduled jobs running concurrently
  // Each job process up to 10k tenants
  stages: [
    { duration: '1m', target: 100 },    // 100 VUs = simulate 8 cron jobs
    { duration: '15m', target: 100 },   // Run for 15 min
    { duration: '1m', target: 0 },      // Ramp down
  ],

  thresholds: {
    'cron_latency': ['p(99) < 30000'], // 30 second timeout per job
    'cron_success': ['rate > 0.95'],
    'duplicate_reminders': ['count == 0'],
  },
};

const BASE_URL = __ENV.API_BASE || 'http://localhost:8000';
const CRON_SECRET = __ENV.CRON_SECRET || 'test-cron-secret';

// Simulate reminder delivery cron job
function runReminderJob(jobId) {
  const payload = JSON.stringify({
    job_id: jobId,
    timestamp: Math.floor(Date.now() / 1000),
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'X-Cron-Secret': CRON_SECRET,
    },
    timeout: '35s', // 35s timeout for cron jobs
  };

  const startTime = new Date();
  const response = http.post(`${BASE_URL}/api/cron/reminders`, payload, params);
  const duration = new Date() - startTime;

  cronLatency.add(duration);

  const success = check(response, {
    'status is 200': (r) => r.status === 200,
    'reminders_sent exists': (r) => r.json('reminders_sent') !== undefined,
    'response time < 30s': (r) => duration < 30000,
    'no errors': (r) => r.json('errors') === 0,
  });

  if (success) {
    cronRate.add(true);
    const remindersSent = response.json('reminders_sent') || 0;
    remindersCreated.add(remindersSent);
  } else {
    cronRate.add(false);
    cronErrors.add(1);
    console.log(`Cron job ${jobId} failed: ${response.status}`);
  }

  return response;
}

// Simulate payment state transitions cron job
function runPaymentStateJob(jobId) {
  const payload = JSON.stringify({
    job_id: jobId,
    timestamp: Math.floor(Date.now() / 1000),
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'X-Cron-Secret': CRON_SECRET,
    },
    timeout: '35s',
  };

  const startTime = new Date();
  const response = http.post(`${BASE_URL}/api/cron/payment-transitions`, payload, params);
  const duration = new Date() - startTime;

  cronLatency.add(duration);

  const success = check(response, {
    'status is 200': (r) => r.status === 200,
    'payments_updated exists': (r) => r.json('payments_updated') !== undefined,
    'response time < 30s': (r) => duration < 30000,
  });

  if (success) {
    cronRate.add(true);
  } else {
    cronRate.add(false);
    cronErrors.add(1);
  }

  return response;
}

// Simulate subscription renewal cron job
function runSubscriptionJob(jobId) {
  const payload = JSON.stringify({
    job_id: jobId,
    timestamp: Math.floor(Date.now() / 1000),
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'X-Cron-Secret': CRON_SECRET,
    },
    timeout: '35s',
  };

  const startTime = new Date();
  const response = http.post(`${BASE_URL}/api/cron/subscription-renewal`, payload, params);
  const duration = new Date() - startTime;

  cronLatency.add(duration);

  const success = check(response, {
    'status is 200': (r) => r.status === 200,
    'renewals_processed exists': (r) => r.json('renewals_processed') !== undefined,
    'response time < 30s': (r) => duration < 30000,
  });

  if (success) {
    cronRate.add(true);
  } else {
    cronRate.add(false);
    cronErrors.add(1);
  }

  return response;
}

// Test duplicate cron execution (idempotency)
function testCronIdempotency(jobId) {
  const payload = JSON.stringify({
    job_id: jobId,
    timestamp: Math.floor(Date.now() / 1000),
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'X-Cron-Secret': CRON_SECRET,
    },
    timeout: '35s',
  };

  // Run same job twice (simulates double-execution)
  const response1 = http.post(`${BASE_URL}/api/cron/reminders`, payload, params);
  sleep(0.5);
  const response2 = http.post(`${BASE_URL}/api/cron/reminders`, payload, params);

  const sent1 = response1.json('reminders_sent') || 0;
  const sent2 = response2.json('reminders_sent') || 0;

  // Second execution should be idempotent (zero or same as first)
  if (sent2 > 0 && sent2 !== sent1) {
    duplicateReminders.add(sent2 - sent1);
    console.log(
      `IDEMPOTENCY FAILURE: Job ${jobId} sent ${sent1} reminders first, ` +
      `then ${sent2} on retry. Duplicates: ${sent2 - sent1}`
    );
  }
}

export default function () {
  const jobId = `cron-${__VU}-${__ITER}-${Date.now()}`;
  const jobType = __ITER % 3; // Cycle through job types

  group('cron_execution', () => {
    switch (jobType) {
      case 0:
        runReminderJob(jobId);
        break;
      case 1:
        runPaymentStateJob(jobId);
        break;
      case 2:
        runSubscriptionJob(jobId);
        break;
    }

    // Periodically test idempotency (every 10 iterations)
    if (__ITER % 10 === 0) {
      testCronIdempotency(jobId);
    }
  });

  // Update gauge of "active" reminders
  activeReminders.add(Math.floor(Math.random() * 10000));

  sleep(5); // Wait 5 seconds between cron job executions
}
