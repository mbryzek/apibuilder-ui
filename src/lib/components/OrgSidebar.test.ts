// @vitest-environment happy-dom

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import OrgSidebar from './OrgSidebar.svelte';
import { page } from '#lib/test-support/app-state.svelte.ts';

let target: HTMLElement;
let component: Record<string, unknown> | undefined;

function render(isMember: boolean, isAdmin: boolean): void {
  component = mount(OrgSidebar, { target, props: { orgKey: 'acme', isMember, isAdmin } });
  flushSync();
}

describe('OrgSidebar', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    target = document.createElement('div');
    document.body.append(target);
    page.url = new URL('http://localhost/acme/members');
    page.data = {};
  });

  afterEach(async () => {
    if (component) await unmount(component);
    component = undefined;
  });

  it('labels both its mobile and desktop navigation', () => {
    render(true, true);
    const navs = [...target.querySelectorAll('nav')];
    expect(navs).toHaveLength(2);
    for (const nav of navs) expect(nav.getAttribute('aria-label')).toBe('Organization navigation');
  });

  it('opens the mobile menu from a toggle that says whether it is expanded, and closes it on a choice', () => {
    render(true, true);
    const mobile = target.querySelectorAll('nav')[0]!;
    const toggle = mobile.querySelector('button')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(mobile.querySelector('a')).toBeNull();

    toggle.click();
    flushSync();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const members = mobile.querySelector<HTMLAnchorElement>('a[href="/acme/members"]')!;
    expect(members.className).toContain('font-semibold');

    members.addEventListener('click', (e) => e.preventDefault());
    members.click();
    flushSync();
    expect(mobile.querySelector('a')).toBeNull();
  });

  it('renders no mobile menu for a viewer with no org links', () => {
    render(false, false);
    expect(target.querySelectorAll('nav')).toHaveLength(1);
    expect(target.querySelector('nav')?.textContent).toContain('acme');
  });
});
