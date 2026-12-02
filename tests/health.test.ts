import { readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { connect, query, release } = vi.hoisted(() => ({
  connect: vi.fn(), query: vi.fn(), release: vi.fn(),
}));
vi.mock('@/lib/db', () => ({ getPool: () => ({ connect }) }));

import { GET } from '@/app/api/health/route';

const migrations = readdirSync(new URL('../db/migrations/', import.meta.url))
  .filter((entry) => entry.endsWith('.sql')).sort();

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubEnv('DATABASE_URL', 'postgresql://build-test.invalid/db');
  connect.mockResolvedValue({ query, release });
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('database and schema readiness', () => {
  it('requires every shipped migration by exact filename and tolerates newer applied versions', async () => {
    query.mockResolvedValue({ rows: [...migrations, 'future.sql'].map((version) => ({ version })) });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ status: 'ok', database: 'up', schema: 'current' });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toMatch(/select version from schema_migrations/i);
    expect(release).toHaveBeenCalledTimes(1);
    for (const missing of migrations) {
      query.mockResolvedValue({ rows: migrations.filter((version) => version !== missing).map((version) => ({ version })) });
      const degraded = await GET();
      expect(degraded.status, missing).toBe(503);
      expect(await degraded.json()).toEqual({ status: 'degraded', database: 'up', schema: 'pending', reason: 'schema' });
    }
  });

  it('reports a missing migration ledger as schema pending', async () => {
    query.mockRejectedValue(Object.assign(new Error('private connection data'), { code: '42P01' }));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: 'degraded', database: 'up', schema: 'pending', reason: 'schema' });
  });

  it('redacts failure details both on the wire and in logs', async () => {
    const log = console.error as ReturnType<typeof vi.fn>;
    connect.mockRejectedValue(Object.assign(new Error('private connection data'), { code: '28P01' }));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: 'degraded', database: 'down', reason: 'auth' });
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain('private connection data');
  });

  it('returns on deadline even when the SQL never answers and discards that connection', async () => {
    vi.useFakeTimers();
    query.mockReturnValue(new Promise(() => {}));
    const pending = GET();
    await vi.advanceTimersByTimeAsync(4000);
    const response = await Promise.race([pending, Promise.resolve('still blocked')]);
    expect(response).not.toBe('still blocked');
    if (typeof response === 'string') return;
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ database: 'down', reason: 'timeout' });
    expect(release).toHaveBeenCalledWith(true);
  });
});
