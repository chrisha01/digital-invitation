import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('does not give a third-party script same-origin access to the private admin panel', () => {
  const root = readFileSync(new URL('../app/layout.tsx', import.meta.url), 'utf8');
  expect(root).not.toMatch(/https:\/\/www\.ship-or-die\.com\/hackathon\/verify\.js/);
  expect(root).not.toMatch(/<(?:script|Script)[\s\S]*?src=["']https?:\/\//i);
});

it('uses the same no-referrer policy in admin verification metadata and headers', () => {
  const unlock = readFileSync(new URL('../app/admin/unlock/page.tsx', import.meta.url), 'utf8');
  expect(unlock).toMatch(/referrer: 'no-referrer'/);
});
