import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';

it('renders a labeled, unindexed sample using the guest envelope', async () => {
  const { default: Sample, metadata } = await import('../app/sample/page');
  expect(metadata.robots).toMatchObject({ index: false, follow: true });
  const html = renderToStaticMarkup(Sample());
  expect(html.includes('Sample invitation')).toBe(true);
  expect(html.includes('Nothing is sent')).toBe(true);
  expect(html.includes('class="envelope-open"')).toBe(true);
});
