import { emailSetup, looksLikeEmail, sendEmail } from './email';
import type { EmailBlast } from './types';

export type CoHostNotice = {
  recipient: string;
  /** where the co-host's reply should go: the host who added them */
  replyTo?: string;
  subject: string;
  /** the first line, stored as the blast body */
  intro: string;
  text: string;
};

export type CoHostOutcome = Pick<EmailBlast, 'status' | 'detail'>;

/** The body of the note: the same lines on the first send and on a retry. */
export function coHostNoticeText(input: {
  intro: string;
  origin: string;
  invitationId: string;
  email: string;
}): string {
  return [
    input.intro,
    '',
    'You can open the guest list, replies and messages here:',
    `${input.origin}/app/i/${input.invitationId}`,
    '',
    `Sign in with this address (${input.email}) to get in. If you were not expecting this, ignore this message.`,
  ].join('\n');
}

export function coHostNotice(input: {
  origin: string;
  invitationId: string;
  email: string;
  hostName: string;
  hostEmail: string;
  title: string;
}): CoHostNotice {
  const intro = `${input.hostName} added you as a co-host of ${input.title} on Gatherly.`;
  return {
    recipient: input.email,
    replyTo: looksLikeEmail(input.hostEmail) ? input.hostEmail : undefined,
    subject: `You are co-hosting ${input.title}`,
    intro,
    text: coHostNoticeText({
      intro,
      origin: input.origin,
      invitationId: input.invitationId,
      email: input.email,
    }),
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
      ...(notice.replyTo ? { replyTo: notice.replyTo } : {}),
    });
    return { status: 'sent' };
  } catch (error) {
    return {
      status: 'failed',
      detail: error instanceof Error ? error.message.slice(0, 200) : 'Unknown error',
    };
  }
}
