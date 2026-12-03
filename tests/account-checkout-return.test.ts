import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkoutConfigured } from '@/lib/billing';
import { accountCheckoutStatus } from '@/lib/polar-checkout';
import AccountPage from '@/app/app/account/page';
import { confirmCheckoutReturn } from '@/lib/checkout-return';
import { requireUser } from '@/lib/auth';

const user = { id: 'host', name: 'Host', email: 'host@example.invalid', plan: 'note' as const, createdAt: '', emailVerified: true, sessionVersion: '1' };
vi.mock('@/lib/auth', () => ({ requireUser: vi.fn(), getUserById: vi.fn(), forgetUser: vi.fn() }));
vi.mock('@/lib/checkout-return', () => ({ confirmCheckoutReturn: vi.fn() }));
vi.mock('@/lib/my-invitations', () => ({ cachedMyInvitations: vi.fn(async () => []) }));
vi.mock('@/lib/billing', () => ({ checkoutConfigured: vi.fn(), polarConfig: () => null }));
vi.mock('@/lib/polar-checkout', () => ({ accountCheckoutStatus: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));

const checkoutId = '62f974cf-c84d-4182-8409-34f80515c355';
const renderAccount = async (query: { paid?: string; cancelled?: string; checkout_id?: string }) =>
  renderToStaticMarkup(await AccountPage({ searchParams: Promise.resolve(query) }));

describe('returning to the account from Polar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(checkoutConfigured).mockReturnValue(false);
    vi.mocked(accountCheckoutStatus).mockResolvedValue(null);
    vi.mocked(requireUser).mockResolvedValue(user);
    vi.mocked(confirmCheckoutReturn).mockResolvedValue(null);
  });

  it('keeps the validated checkout return URL through required sign-in', async () => {
    const html = await renderAccount({ paid: '1', checkout_id: checkoutId });
    expect(requireUser).toHaveBeenCalledWith(`/app/account?paid=1&checkout_id=${checkoutId}`);
    expect(confirmCheckoutReturn).toHaveBeenCalledWith(checkoutId, user.id);
    expect(html).toContain('Payment not yet confirmed');
    expect(html).not.toContain('Payment received');
  });

  it('does not forward a malformed checkout ID through login or try to confirm it', async () => {
    await renderAccount({ paid: '1', checkout_id: 'bad&next=/app' });
    expect(requireUser).toHaveBeenCalledWith('/app/account');
    expect(confirmCheckoutReturn).not.toHaveBeenCalled();
  });

  it('does not assert charge status based on a URL flag', async () => {
    const html = await renderAccount({ cancelled: '1' });
    expect(html).not.toContain('Nothing was charged');
  });

  it('shows an unresolved checkout without claiming a charge', async () => {
    vi.mocked(checkoutConfigured).mockReturnValue(true);
    vi.mocked(accountCheckoutStatus).mockResolvedValue({ plan: 'letter', resumable: false });
    const html = await renderAccount({});
    expect(html).toContain('Letter checkout in progress');
    expect(html).not.toContain('Payment received');
    expect(html).not.toContain('Resume checkout');
  });
});
