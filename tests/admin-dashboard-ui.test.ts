import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminPage, { dynamic, metadata } from '@/app/admin/page';

const { adminAccess, getAdminOverview } = vi.hoisted(() => ({
  adminAccess: vi.fn(),
  getAdminOverview: vi.fn(),
}));
vi.mock('@/lib/admin-access', () => ({ adminAccess }));
vi.mock('@/lib/admin-data', () => ({
  getAdminOverview,
  listAdminAccounts: async () => ({ accounts: [], total: 0, page: 1, pageSize: 25 }),
}));
vi.mock('@/app/admin/actions', () => {
  // Vitest doesn't compile Next's server-action references. Give React the
  // form metadata it normally gets from the framework at build time.
  const formAction = () => ({ name: '$ACTION_REF_FIXTURE', action: '', method: 'POST', encType: 'multipart/form-data', data: new FormData() });
  const action = Object.assign(vi.fn(), {
    $$FORM_ACTION: formAction,
    bind: () => ({ $$FORM_ACTION: formAction }),
  });
  return { lookupAdminAccountAction: action };
});
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('not-found'); },
  redirect: (target: string) => { throw new Error(target); },
}));

const overview = {
  counts: { accounts: 1345, invitations: 22, rsvps: 19 },
  billing: { unresolved: 7, creationUncertain: 3 },
  health: { schema: 'pending', database: 'up', emailConfigured: true, polarConfigured: false, smsConfigured: true },
};

async function renderAdmin() {
  return renderToStaticMarkup(await AdminPage({}));
}

describe('admin dashboard', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    adminAccess.mockResolvedValue({ status: 'authorized', user: { id: 'operator' } });
    getAdminOverview.mockResolvedValue(overview);
  });

  it.each([
    ['disabled', 'not-found'], ['forbidden', 'not-found'],
    ['signed-out', '/signin?next=%2Fadmin'], ['mfa-required', '/admin/unlock'],
  ])('gates %s before reading any overview data', async (status, target) => {
    adminAccess.mockResolvedValue({ status });
    await expect(AdminPage({})).rejects.toThrow(target);
    expect(getAdminOverview).not.toHaveBeenCalled();
  });

  it('renders a private, dynamic dashboard using recorded counts and configuration only', async () => {
    const html = await renderAdmin();
    expect(dynamic).toBe('force-dynamic');
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
    for (const text of ['Overview', 'Needs attention', 'Accounts &amp; events', 'Billing', 'Health &amp; configuration', '1,345', '22', '19', '7', '3', 'Pending', 'Not configured', 'not delivery checks', 'not live Polar status']) {
      expect(html).toContain(text);
    }
    expect(html).toMatch(/<form [^>]*action="\/admin"[^>]*method="POST"/i);
    expect(html).toContain('Exact email or event ID');
    expect(html).toContain('Sign out');
    expect(html).not.toContain('operator');
  });

  it('does not present database-outage fallback zeroes as measured counts', async () => {
    getAdminOverview.mockResolvedValue({
      ...overview,
      counts: { accounts: 0, invitations: 0, rsvps: 0 },
      billing: { unresolved: 0, creationUncertain: 0 },
      health: { ...overview.health, database: 'down', schema: 'unknown' },
    });
    const html = await renderAdmin();
    expect(html).toContain('Unavailable');
    expect(html).toContain('Unreachable');
    expect(html).toContain('Unknown');
    expect(html).not.toContain('No issues flagged by these checks.');
  });

  it('does not turn unavailable totals into zero even when the database probe succeeds', async () => {
    getAdminOverview.mockResolvedValue({
      ...overview,
      counts: { accounts: 0, invitations: 0, rsvps: 0 },
      billing: { unresolved: 0, creationUncertain: 0 },
      health: { ...overview.health, schema: 'current' },
      totalsAvailable: false,
    });
    const html = await renderAdmin();
    expect(html).toContain('Reachable');
    expect(html).toContain('Totals and billing counts could not be read.');
    expect(html).not.toMatch(/<dd>0<\/dd>/);
    expect(html).not.toContain('No issues flagged by these checks.');
  });

  it('renders a generic overview error without exposing the backend exception', async () => {
    getAdminOverview.mockRejectedValue(new Error('sensitive database details'));
    const html = await renderAdmin();
    expect(html).toContain('Overview data is temporarily unavailable');
    expect(html).not.toContain('sensitive database details');
  });
});
