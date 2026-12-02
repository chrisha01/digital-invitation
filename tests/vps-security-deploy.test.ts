import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const nginx = readFileSync(new URL('../deploy/nginx/withgatherly.conf', import.meta.url), 'utf8');
const runbook = readFileSync(new URL('../deploy/README.md', import.meta.url), 'utf8');

it('lets the deployed app own the security headers without appending a weaker edge policy', () => {
  expect(nginx).toMatch(/proxy_pass http:\/\/gatherly_app;/);
  expect(nginx).not.toMatch(/(?:add_header|proxy_hide_header)\s+(?:Referrer-Policy|X-Frame-Options|Strict-Transport-Security|Content-Security-Policy)\b/i);
});

it('uses a URL-free access log on all three virtual hosts and suppresses request-bearing error logs', () => {
  const format = nginx.match(/log_format gatherly_safe '([^']+)';/)?.[1];
  expect(format).toBeDefined();
  expect(format?.match(/\$[a-z0-9_]+/g)).toEqual([
    '$time_iso8601', '$request_method', '$status', '$body_bytes_sent', '$request_time', '$upstream_status',
  ]);
  expect(nginx.match(/access_log \/var\/log\/nginx\/gatherly-access\.log gatherly_safe;/g)).toHaveLength(3);
  expect(nginx.match(/error_log \/dev\/null;/g)).toHaveLength(3);
});

it('blocks incoming traffic and stops old writers before migrating, then checks readiness before reopening', () => {
  const updates = runbook.split(/^## Updating$/m)[1]?.split(/^## If something is wrong$/m)[0] ?? '';
  const gates = [
    'touch /etc/nginx/gatherly-maintenance', 'systemctl stop gatherly-scheduler gatherly-app',
    'npm run db:migrate', 'systemctl start gatherly-app', 'body.schema !== "current"',
    'systemctl start gatherly-scheduler', 'rm /etc/nginx/gatherly-maintenance',
  ];
  let previous = -1;
  for (const gate of gates) {
    const index = updates.indexOf(gate);
    expect(index, gate).toBeGreaterThan(previous);
    previous = index;
  }
  expect(nginx).toMatch(/if \(-f \/etc\/nginx\/gatherly-maintenance\) \{\s*return 503;\s*\}/);
});
