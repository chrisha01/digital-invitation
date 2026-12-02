import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const deploy = require('../scripts/deploy.cjs');
let fixture: string;
const put = (base: string, name: string, value = name) => {
  const file = path.join(base, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, value);
};
const files = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/')).sort();

beforeEach(() => { fixture = mkdtempSync(path.join(tmpdir(), 'gatherly-package-test-')); });
afterEach(() => rmSync(fixture, { recursive: true, force: true }));

describe('portable cPanel staging', () => {
  it('copies only fresh deployment inputs, keeping local state and nested secrets out', () => {
    expect(typeof deploy.stageSnapshot).toBe('function');
    const src = path.join(fixture, 'checkout');
    const snapshot = path.join(fixture, 'snapshot');
    const wanted = [
      'app/page.tsx', 'components/new-untracked.tsx', 'lib/url.ts', 'public/logo.svg',
      'db/migrations/0001_init.sql', 'deploy/CPANEL-DEPLOY.md', 'scripts/db-migrate.mjs',
      'package.json', 'package-lock.json', 'next.config.mjs', 'tsconfig.json',
    ];
    for (const name of [...wanted, '.env.production', 'app/.env.local.ts',
      'public/signing.pem', 'lib/config.key', 'public/.git/unused.svg',
      'node_modules/next/index.js', 'app/node_modules/shadow.ts', 'db/dump.sql',
      '.next/standalone/server.js', '.data/events.json', 'tsconfig.tsbuildinfo', 'tests/something.test.ts']) put(src, name);
    deploy.stageSnapshot(src, snapshot);
    expect(files(snapshot)).toEqual(wanted.sort());
    expect(readFileSync(path.join(snapshot, 'app/page.tsx'), 'utf8')).toBe('app/page.tsx');
  });

  it('rejects a snapshot whose readiness list misses a packaged migration', () => {
    expect(typeof deploy.verifyReadinessManifest).toBe('function');
    const snapshot = path.join(fixture, 'snapshot');
    put(snapshot, 'app/api/health/required-migrations.json', '["0001_init.sql"]');
    put(snapshot, 'db/migrations/0001_init.sql');
    put(snapshot, 'db/migrations/0002_new.sql');
    expect(() => deploy.verifyReadinessManifest(snapshot)).toThrow(/0002_new\.sql/);
  });

  it('assembles only runtime files and uses the exact input manifest and lockfile', () => {
    expect(typeof deploy.assembleRuntime).toBe('function');
    const snapshot = path.join(fixture, 'snapshot');
    const runtime = path.join(fixture, 'runtime');
    const inputs = ['package.json', 'package-lock.json', 'public/logo.svg', 'deploy/CPANEL-DEPLOY.md',
      'scripts/db-migrate.mjs', 'db/migrations/0001_init.sql'];
    const next = ['server/entry.js', 'server/app/api/site.js', 'build-manifest.json', 'BUILD_ID'];
    const bad = ['server/entry.js.nft.json', 'server/platform.node', 'server/.env', 'cache/cache.db'];
    for (const name of inputs) put(snapshot, name);
    for (const name of [...next, ...bad]) put(snapshot, `.next/standalone/.next/${name}`);
    for (const name of ['server.js', 'package.json', 'node_modules/native/module.node', '.env.production']) {
      put(snapshot, `.next/standalone/${name}`, 'not the root input');
    }
    put(snapshot, '.next/static/chunks/main.js');
    deploy.assembleRuntime(snapshot, runtime);
    expect(files(runtime)).toEqual([
      ...inputs.filter((name) => !name.startsWith('deploy/')), 'CPANEL-DEPLOY.md', 'app.js', 'server.js',
      '.next/static/chunks/main.js', ...next.map((name) => `.next/${name}`),
    ].sort());
    expect(readFileSync(path.join(runtime, 'package-lock.json'), 'utf8')).toBe('package-lock.json');
    expect(readFileSync(path.join(runtime, 'package.json'), 'utf8')).toBe('package.json');
  });
});
