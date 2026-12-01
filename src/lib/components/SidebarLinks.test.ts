// @vitest-environment happy-dom

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import SidebarLinks, { type SidebarLink } from './SidebarLinks.svelte';
import { page } from '#lib/test-support/app-state.svelte.ts';

let target: HTMLElement;
let component: Record<string, unknown> | undefined;

function render(links: SidebarLink[], variant: 'mobile' | 'desktop', onchoose?: () => void): void {
  component = mount(SidebarLinks, { target, props: onchoose ? { links, variant, onchoose } : { links, variant } });
  flushSync();
}

const link = (href: string): HTMLAnchorElement => target.querySelector(`a[href="${href}"]`)!;

describe('SidebarLinks', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    target = document.createElement('div');
    document.body.append(target);
    page.url = new URL('http://localhost/acme/members');
  });

  afterEach(async () => {
    if (component) await unmount(component);
    component = undefined;
  });

  const links: SidebarLink[] = [
    { href: '/acme/members', label: 'Members' },
    { href: '/acme/api/1.0.0/ts', label: 'TypeScript', preloadOff: true }
  ];

  it('marks only the link for the current page as current, in either variant', () => {
    render(links, 'desktop');
    expect(link('/acme/members').className).toContain('bg-ab-blue');
    expect(link('/acme/members').getAttribute('aria-current')).toBe('page');
    expect(link('/acme/api/1.0.0/ts').className).not.toContain('bg-ab-blue');
    expect(link('/acme/api/1.0.0/ts').getAttribute('aria-current')).toBeNull();
  });

  it('styles the current link as text, not a filled row, on mobile', () => {
    render(links, 'mobile');
    expect(link('/acme/members').className).toContain('font-semibold');
    expect(link('/acme/members').className).not.toContain('bg-ab-blue');
  });

  it('turns preload off only on the links that ask for it', () => {
    render(links, 'desktop');
    expect(link('/acme/api/1.0.0/ts').getAttribute('data-sveltekit-preload-data')).toBe('false');
    expect(link('/acme/members').hasAttribute('data-sveltekit-preload-data')).toBe(false);
  });

  it('reports a chosen link, so a mobile menu can close', () => {
    const onchoose = vi.fn();
    render(links, 'mobile', onchoose);
    link('/acme/members').addEventListener('click', (e) => e.preventDefault());
    link('/acme/members').click();
    expect(onchoose).toHaveBeenCalledOnce();
  });
});
