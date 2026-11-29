import { describe, expect, it } from 'vitest';
import { coHostNotice, coHostNoticeText } from '@/lib/co-host-notice';

const notice = coHostNotice({
  origin: 'https://gatherly.test',
  invitationId: 'inv_1',
  email: 'sam@example.com',
  hostName: 'Ada',
  hostEmail: 'ada@example.com',
  title: 'Late-summer supper',
});

describe('co-host notice', () => {
  it('names the host and the invitation', () => {
    expect(notice.subject).toBe('You are co-hosting Late-summer supper');
    expect(notice.intro).toBe('Ada added you as a co-host of Late-summer supper on Gatherly.');
  });

  it('links the invitation and says which address signs in', () => {
    expect(notice.recipient).toBe('sam@example.com');
    expect(notice.replyTo).toBe('ada@example.com');
    expect(notice.text).toContain('https://gatherly.test/app/i/inv_1');
    expect(notice.text).toContain('sam@example.com');
  });

  it('rebuilds the same body from a stored intro, so a retry matches the first send', () => {
    expect(
      coHostNoticeText({
        intro: notice.intro,
        origin: 'https://gatherly.test',
        invitationId: 'inv_1',
        email: notice.recipient,
      }),
    ).toBe(notice.text);
  });
});
