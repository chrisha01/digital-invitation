import { describe, expect, it } from 'vitest';
import { coHostNotice, coHostNoticeText } from '@/lib/co-host-notice';

const notice = coHostNotice({
  link: 'https://gatherly.test/co-host/inv_1?token=test-token',
  email: 'sam@example.com',
  hostName: 'Ada',
  hostEmail: 'ada@example.com',
  title: 'Late-summer supper',
});

describe('co-host notice', () => {
  it('names the host and the invitation', () => {
    expect(notice.subject).toBe("You're invited to co-host Late-summer supper");
    expect(notice.intro).toBe('Ada invited you to co-host Late-summer supper on Gatherly.');
  });

  it('links the invitation and says which address signs in', () => {
    expect(notice.recipient).toBe('sam@example.com');
    expect(notice.replyTo).toBe('ada@example.com');
    expect(notice.text).toContain('https://gatherly.test/co-host/inv_1?token=test-token');
    expect(notice.text).toContain('sam@example.com');
    expect(notice.template).toEqual({ env: 'RESEND_TEMPLATE_CO_HOST', variables: {
      ACCEPT_URL: 'https://gatherly.test/co-host/inv_1?token=test-token',
      HOST_NAME: 'Ada', INVITATION_TITLE: 'Late-summer supper', INVITED_EMAIL: 'sam@example.com',
    } });
  });

  it('rebuilds the same body from a stored intro, so a retry matches the first send', () => {
    expect(
      coHostNoticeText({
        intro: notice.intro,
        link: 'https://gatherly.test/co-host/inv_1?token=test-token',
        email: notice.recipient,
      }),
    ).toBe(notice.text);
  });
});
