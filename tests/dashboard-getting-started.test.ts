import { PassThrough } from 'node:stream';
import { renderToPipeableStream, renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import AppHomePage from '@/app/app/page';
import AppCreatePage from '@/app/app/create/page';

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'host', email: 'host@example.invalid' }) }));
vi.mock('@/lib/my-invitations', () => ({ cachedMyInvitations: async () => [] }));

it('offers one first-invitation action that opens the design or blank-card choice', async () => {
  const page = await AppHomePage();
  const html = await new Promise<string>((resolve, reject) => {
    const output = new PassThrough();
    output.setEncoding('utf8');
    let markup = '';
    output.on('data', (chunk: string) => { markup += chunk; });
    output.on('end', () => resolve(markup));
    const stream = renderToPipeableStream(page, {
      onAllReady: () => stream.pipe(output),
      onError: reject,
    });
  });
  expect(html).toContain('Your invitations');
  expect(html.match(/href="\/app\/create">Create your first invitation<\/a>/g)).toHaveLength(1);
  expect(html).not.toContain('Start an invitation');

  const choice = renderToStaticMarkup(await AppCreatePage());
  expect(choice).toContain('href="/app/designs">Browse designs');
  expect(choice).toContain('>Start blank</button>');
});
