// @vitest-environment happy-dom

/**
 * Two org pages whose markup offered something the action could not deliver: an upload Format select
 * that rendered blank because its default matched no option, and subscription toggles shown to a
 * non-member, which the toggle refuses with a 403 page. A toggle re-runs the subscriptions load
 * alone, never the org layout's. ISS-78824
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import Upload from './upload/+page.svelte';
import Subscriptions from './subscriptions/+page.svelte';
import { SUBSCRIPTIONS_DEPENDENCY } from './subscriptions/dependency.ts';
import { submitFor } from '#lib/test-support/app-forms.ts';
import { invalidated } from '#lib/test-support/app-navigation.ts';

let target: HTMLElement;
let component: Record<string, unknown> | undefined;

function render(page: typeof Upload | typeof Subscriptions, props: Record<string, unknown>): void {
  component = mount(page as never, { target, props: props as never });
  flushSync();
}

const org = { key: 'acme', name: 'Acme' };

describe('org pages', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    invalidated.length = 0;
    target = document.createElement('div');
    document.body.append(target);
  });

  afterEach(async () => {
    if (component) await unmount(component);
    component = undefined;
  });

  it('follows a working upload instead of offering the form again', () => {
    render(Upload, { data: { org, isMember: true, upload: { pending: true, errors: [], loadError: null } }, form: null });

    expect(target.querySelector('input[type="file"]')).toBeNull();
    expect(target.querySelector('[role="status"]')?.textContent).toContain('Uploading');
  });

  it('shows why an upload failed, with the form to try again', () => {
    const upload = { pending: false, errors: [{ message: 'Missing field[name]' }], loadError: null };
    render(Upload, { data: { org, isMember: true, upload }, form: null });

    expect(target.textContent).toContain('Missing field[name]');
    expect(target.querySelector('input[type="file"]')).not.toBeNull();
  });

  it('offers a non-member no subscription toggle', () => {
    render(Subscriptions, { data: { org, isMember: false, isAdmin: false, subscriptions: [], loadError: null }, form: null });

    expect(target.querySelectorAll('form[action="?/toggle"]')).toHaveLength(0);
  });

  it('offers a member a toggle per publication', () => {
    render(Subscriptions, { data: { org, isMember: true, isAdmin: false, subscriptions: [], loadError: null }, form: null });

    expect(target.querySelectorAll('form[action="?/toggle"]').length).toBeGreaterThan(0);
  });

  it('re-runs only the subscriptions load after a toggle', async () => {
    render(Subscriptions, { data: { org, isMember: true, isAdmin: false, subscriptions: [], loadError: null }, form: null });

    const settled = await submitFor(target.querySelector<HTMLFormElement>('form[action="?/toggle"]')!)();
    const updates: unknown[] = [];
    await settled({ update: async (opts) => void updates.push(opts), result: { type: 'success' } });

    expect(updates).toEqual([{ refreshAll: false }]);
    expect(invalidated).toEqual([SUBSCRIPTIONS_DEPENDENCY]);
  });
});
