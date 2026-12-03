import { emailSetup, looksLikeEmail, sendEmail } from './email';
import { escapeEmailHtml } from './email-templates';
import type { ResendTemplate } from './email';
import type { EmailBlast } from './types';

export type CoHostNotice = {
  recipient: string;
  /** where the co-host's reply should go: the host who added them */
  replyTo?: string;
  subject: string;
  /** the first line, stored as the blast body */
  intro: string;
  text: string;
  template?: ResendTemplate;
};

export type CoHostOutcome = Pick<EmailBlast, 'status' | 'detail'>;

/** The body sent on first delivery and retry. The shared history only stores the intro. */
export function coHostNoticeText(input: { intro: string; link: string; email: string }): string {
  return [
    input.intro,
    '',
    'Open this link to review and accept your co-host invitation:',
    input.link,
    '',
    `Sign in with ${input.email}. The link expires in seven days. If you were not expecting this, ignore this message.`,
  ].join('\n');
}

export function coHostNotice(input: {
  link: string;
  email: string;
  hostName: string;
  hostEmail: string;
  title: string;
}): CoHostNotice {
  const intro = `${input.hostName} invited you to co-host ${input.title} on Gatherly.`;
  return {
    recipient: input.email,
    replyTo: looksLikeEmail(input.hostEmail) ? input.hostEmail : undefined,
    subject: `You're invited to co-host ${input.title}`,
    intro,
    text: coHostNoticeText({ intro, link: input.link, email: input.email }),
    template: {
      env: 'RESEND_TEMPLATE_CO_HOST',
      variables: {
        ACCEPT_URL: input.link,
        HOST_NAME: escapeEmailHtml(input.hostName),
        INVITATION_TITLE: escapeEmailHtml(input.title),
        INVITED_EMAIL: escapeEmailHtml(input.email),
      },
    },
  };
}

/**
 * Sends the note and reports the outcome the way every other send does: a
 * provider refusal becomes the blast detail, never a thrown request.
 */
export async function sendCoHostNotice(notice: CoHostNotice): Promise<CoHostOutcome> {
  const setup = emailSetup();
  if (!setup.provider) {
    return { status: 'not-configured', detail: 'Email is not switched on for this account yet.' };
  }

  try {
    await sendEmail(setup, {
      to: notice.recipient,
      subject: notice.subject,
      text: notice.text,
      template: notice.template,
      ...(notice.replyTo ? { replyTo: notice.replyTo } : {}),
    }, { timeoutMs: 5_000 });
    return { status: 'sent' };
  } catch {
    // A provider's error body may contain the acceptance link. Never store it.
    return { status: 'failed', detail: 'The email provider did not accept the co-host invitation.' };
  }
}
