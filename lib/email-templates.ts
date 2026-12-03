import type { OutgoingEmail } from './email';

export function escapeEmailHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function guestUpdateEmail(input: {
  to: string; subject: string; body: string; link?: string; replyTo?: string;
}): OutgoingEmail {
  const link = input.link;
  const button = link
    ? `<a href="${escapeEmailHtml(link)}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#211d18;color:#faf7f2;text-decoration:none">View your invitation</a>`
    : '';
  return {
    to: input.to,
    subject: input.subject,
    text: input.link ? `${input.body}\n\nYour invitation: ${input.link}` : input.body,
    replyTo: input.replyTo,
    template: {
      env: 'RESEND_TEMPLATE_GUEST_UPDATE',
      variables: {
        UPDATE_SUBJECT: escapeEmailHtml(input.subject),
        UPDATE_MESSAGE: escapeEmailHtml(input.body),
        INVITATION_BUTTON_HTML: button,
      },
    },
  };
}
