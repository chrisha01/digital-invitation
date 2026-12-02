import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lookupAdminAccountAction } from '@/app/admin/actions';

const { adminAccess, lookupAdminAccount } = vi.hoisted(() => ({
  adminAccess: vi.fn(),
  lookupAdminAccount: vi.fn(),
}));
vi.mock('@/lib/admin-access', () => ({ adminAccess }));
vi.mock('@/lib/admin-data', () => ({ lookupAdminAccount }));

const form = (query: string) => {
  const data = new FormData();
  data.set('query', query);
  return data;
};

describe('admin lookup POST action', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    adminAccess.mockResolvedValue({ status: 'authorized', user: { id: 'operator' } });
    lookupAdminAccount.mockResolvedValue({ status: 'not-found' });
  });

  it.each(['disabled', 'signed-out', 'forbidden', 'mfa-required'])('returns only a generic denial for %s without calling lookup', async (status) => {
    adminAccess.mockResolvedValue({ status });
    expect(await lookupAdminAccountAction({ status: 'idle' }, form('private@example.invalid'))).toEqual({ status: 'forbidden' });
    expect(lookupAdminAccount).not.toHaveBeenCalled();
  });

  it('rechecks access on every submission and uses the session actor with the exact input', async () => {
    const data = form('Person+case@Example.invalid');
    data.set('actorId', 'untrusted');
    expect(await lookupAdminAccountAction({ status: 'idle' }, data)).toEqual({ status: 'not-found' });
    expect(lookupAdminAccount).toHaveBeenCalledWith('operator', 'Person+case@Example.invalid');
    adminAccess.mockResolvedValue({ status: 'mfa-required' });
    expect(await lookupAdminAccountAction({ status: 'not-found' }, data)).toEqual({ status: 'forbidden' });
    expect(adminAccess).toHaveBeenCalledTimes(2);
    expect(lookupAdminAccount).toHaveBeenCalledTimes(1);
  });

  it('rejects missing form input without calling lookup', async () => {
    expect(await lookupAdminAccountAction({ status: 'idle' }, new FormData())).toEqual({ status: 'invalid' });
    expect(lookupAdminAccount).not.toHaveBeenCalled();
  });

  it('does not expose backend failure details', async () => {
    lookupAdminAccount.mockRejectedValue(new Error('sensitive query failure'));
    expect(await lookupAdminAccountAction({ status: 'idle' }, form('private@example.invalid'))).toEqual({ status: 'unavailable' });
  });

  it('fails closed if the fresh access check throws', async () => {
    adminAccess.mockRejectedValue(new Error('sensitive access failure'));
    expect(await lookupAdminAccountAction({ status: 'idle' }, form('private@example.invalid'))).toEqual({ status: 'forbidden' });
    expect(lookupAdminAccount).not.toHaveBeenCalled();
  });
});
