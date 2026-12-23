#!/usr/bin/env node
// Dependency-free HTTP load generator for vertical-scaling benchmarks.
//
// Usage:
//   node scripts/loadtest.js --path /api/health --concurrency 20 --duration 30
//   node scripts/loadtest.js --url https://restaurent.aotms.com --path /api/menu \
//     --concurrency 50 --duration 60 --json
//
// Options:
//   --url <base>          Base URL (default http://localhost:5000)
//   --path <path>         Request path (default /)
//   --method <verb>       HTTP method (default GET)
//   --header "K: V"       Extra header, repeatable
//   --concurrency <n>     Parallel workers (default 10)
//   --duration <seconds>  Measurement window (default 10)
//   --warmup <seconds>    Unmeasured warm-up before the window (default 0)
//   --timeout <ms>        Per-request timeout (default 15000)
//   --json                Print the raw JSON report after the summary
//
// Reports throughput, error rate, status histogram and p50/p95/p99 latency.
// Use GET endpoints for read-path capacity; POST endpoints are rate limited on
// purpose, so a 429 there is the limiter working, not the server failing.

const args = process.argv.slice(2);

function option(name, fallback) {
  const index = args.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = args[index + 1];
  return value === undefined || value.startsWith('--') ? true : value;
}

const baseUrl = String(option('url', 'http://localhost:5000')).replace(/\/+$/, '');
const path = String(option('path', '/'));
const method = String(option('method', 'GET')).toUpperCase();
const concurrency = Math.max(1, Number(option('concurrency', 10)) || 10);
const durationSec = Math.max(1, Number(option('duration', 10)) || 10);
const warmupSec = Math.max(0, Number(option('warmup', 0)) || 0);
const timeoutMs = Math.max(100, Number(option('timeout', 15000)) || 15000);
const printJson = Boolean(option('json', false));

const headers = {};
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--header' && args[i + 1]) {
    const raw = String(args[i + 1]);
    const colon = raw.indexOf(':');
    if (colon > 0) headers[raw.slice(0, colon).trim()] = raw.slice(colon + 1).trim();
  }
}

const target = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function oneRequest() {
  const startedAt = performance.now();
  try {
    const res = await fetch(target, {
      method,
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    // Drain the body so the socket is reusable and the timing is honest.
    await res.arrayBuffer();
    return { ok: true, status: res.status, ms: performance.now() - startedAt };
  } catch (err) {
    return { ok: false, status: 0, ms: performance.now() - startedAt, error: err?.name || 'Error' };
  }
}

async function runWindow(windowSec, record) {
  const deadline = performance.now() + windowSec * 1000;
  const workers = Array.from({ length: concurrency }, async () => {
    while (performance.now() < deadline) {
      // eslint-disable-next-line no-await-in-loop
      const result = await oneRequest();
      if (record) record(result);
    }
  });
  await Promise.all(workers);
}

function percentile(sorted, q) {
  if (!sorted.length) return 0;
  const index = Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)));
  return sorted[index];
}

async function main() {
  console.log(`[loadtest] ${method} ${target}`);
  console.log(`[loadtest] concurrency=${concurrency} duration=${durationSec}s warmup=${warmupSec}s timeout=${timeoutMs}ms`);

  if (warmupSec > 0) {
    await runWindow(warmupSec, null);
  }

  const latencies = [];
  const statuses = {};
  let networkErrors = 0;
  const startedAt = performance.now();

  await runWindow(durationSec, (result) => {
    latencies.push(result.ms);
    if (!result.ok) {
      networkErrors += 1;
      statuses.error = (statuses.error || 0) + 1;
      return;
    }
    statuses[result.status] = (statuses[result.status] || 0) + 1;
  });

  const elapsedSec = (performance.now() - startedAt) / 1000;
  latencies.sort((a, b) => a - b);

  const total = latencies.length;
  const sum = latencies.reduce((acc, value) => acc + value, 0);
  const non2xx = Object.entries(statuses)
    .filter(([status]) => status !== 'error' && (Number(status) < 200 || Number(status) >= 300))
    .reduce((acc, [, count]) => acc + count, 0);
  const errorRate = total ? ((networkErrors + non2xx) / total) * 100 : 0;

  const report = {
    target,
    method,
    concurrency,
    duration_s: Math.round(elapsedSec * 100) / 100,
    requests: total,
    rps: Math.round((total / elapsedSec) * 100) / 100,
    errors: networkErrors,
    error_rate_pct: Math.round(errorRate * 100) / 100,
    latency_ms: {
      avg: Math.round((sum / (total || 1)) * 10) / 10,
      p50: Math.round(percentile(latencies, 0.5) * 10) / 10,
      p95: Math.round(percentile(latencies, 0.95) * 10) / 10,
      p99: Math.round(percentile(latencies, 0.99) * 10) / 10,
      max: Math.round((latencies[latencies.length - 1] || 0) * 10) / 10,
    },
    statuses,
  };

  console.log('');
  console.log(`[loadtest] requests   : ${report.requests} in ${report.duration_s}s (${report.rps} req/s)`);
  console.log(`[loadtest] errors     : ${report.errors} network, ${report.error_rate_pct}% non-2xx overall`);
  console.log(`[loadtest] latency ms : avg=${report.latency_ms.avg} p50=${report.latency_ms.p50} p95=${report.latency_ms.p95} p99=${report.latency_ms.p99} max=${report.latency_ms.max}`);
  console.log(`[loadtest] statuses   : ${Object.entries(statuses).map(([k, v]) => `${k}=${v}`).join(' ') || 'none'}`);
  if (printJson) console.log(JSON.stringify(report, null, 2));

  if (total === 0) {
    console.error('[loadtest] no requests completed — check the URL and that the server is running');
    process.exitCode = 1;
  }

  // Helpful hint for a cold local run where fetch keep-alive sits idle.
  await sleep(0);
}

main().catch((err) => {
  console.error('[loadtest] failed:', err.message);
  process.exitCode = 1;
});
