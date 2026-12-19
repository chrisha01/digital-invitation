// Run periodically from the hosting provider's cron to retry queued phone alerts.
const base = process.env.APP_URL?.trim().replace(/\/+$/, '');
const secret = process.env.CRON_SECRET?.trim();
if (!base || !secret) {
  console.error('APP_URL and CRON_SECRET are required.');
  process.exit(1);
}
try {
  const response = await fetch(`${base}/api/jobs/host-push`, {
    method: 'POST', headers: { authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    console.error(`Phone alert dispatch failed (HTTP ${response.status}).`);
    process.exitCode = 1;
  } else {
    const result = await response.json();
    console.log(`Phone alert jobs processed: ${result.processed}`);
  }
} catch {
  console.error('Phone alert dispatch could not reach Gatherly.');
  process.exitCode = 1;
}
