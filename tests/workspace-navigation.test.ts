import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppLayout from '@/app/app/layout';
import TabsWhenHidden from '@/components/app/TabsWhenHidden';

const { pathname } = vi.hoisted(() => ({ pathname: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: pathname, useSearchParams: () => new URLSearchParams() }));
const shell = () => renderToStaticMarkup(AppLayout({ children: createElement('main', null, 'Page content') }));

describe('workspace navigation', () => {
  beforeEach(() => pathname.mockReset());

  it('offers the same canonical links in desktop and mobile navigation', () => {
    pathname.mockReturnValue('/app/designs');
    const html = shell();
    expect(html).toMatch(/<nav class="m-sidebar-nav"[^>]*>[\s\S]*<\/nav>[\s\S]*<main>Page content<\/main>[\s\S]*<nav class="m-tabs"/);
    const navs = [...html.matchAll(/<nav[^>]*>(.*?)<\/nav>/g)].map(([, content]) => content);
    expect(navs).toHaveLength(2);
    for (const content of navs) {
      expect([...content.matchAll(/href="([^"]+)"/g)].map(([, href]) => href)).toEqual(['/app', '/app/designs', '/app/create', '/app/account']);
      expect(content.match(/aria-current="page"/g)).toHaveLength(1);
      expect(content).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/app\/designs"/);
    }
  });

  it('links the desktop Gatherly logo to the public homepage', () => {
    pathname.mockReturnValue('/app');
    expect(shell()).toMatch(/<a[^>]*aria-label="Gatherly home"[^>]*href="\/"/);
  });

  it.each(['', '/edit', '/guests', '/manage', '/seating', '/guest'])('keeps invitation%s focused without section navigation', (suffix) => {
    pathname.mockReturnValue(`/app/i/invitation${suffix}`);
    expect(shell()).not.toContain('aria-label="App sections"');
  });

  it('offers a single recovery navigation on errors in focused routes', () => {
    pathname.mockReturnValue('/app/i/missing');
    expect(renderToStaticMarkup(createElement(TabsWhenHidden)).match(/<nav/g)).toHaveLength(1);
    pathname.mockReturnValue('/app/unknown');
    expect(renderToStaticMarkup(createElement(TabsWhenHidden))).toBe('');
  });
});
