// @vitest-environment happy-dom

/**
 * The home page, for the two audiences it has. A signed-out visitor reads the public organizations
 * once, with no credential; a failure shows the banner, and an empty list renders no section. A
 * signed-in member's memberships read keeps reporting its failure.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import Page from './+page.svelte';
import { membership, organization as orgFixture, session } from '#lib/test-support/fixtures.ts';
import { MembershipRole, Visibility, parameterBounds } from '#generated/com-bryzek-apibuilder.ts';
import type { Organization } from '#generated/com-bryzek-apibuilder.ts';
import { mockApiClients } from '#lib/test-support/mocks.ts';

const client = vi.hoisted(() => ({
  getOrganizations: vi.fn(),
  getMemberships: vi.fn()
}));

vi.mock('#lib/api/clients.ts', (importOriginal) => mockApiClients(client, importOriginal));

const { load } = await import('./+page.server');
const { load: layoutLoad } = await import('./+layout.server');
const { apiBuilderClient } = await import('#lib/api/clients.ts');

/** The home page lists public organizations to a signed-out visitor. */
function organization(key: string): Organization {
  return orgFixture(key, { visibility: Visibility.Public });
}

function unauthorized(): never {
  throw Object.assign(new Error('User is not logged in'), { response: { status: 401 } });
}

function invokeLoad(locals: Partial<App.Locals>): ReturnType<typeof load> {
  // The page awaits what the root layout streams, as SvelteKit's parent() hands it over.
  const parent = async () => layoutLoad({ locals, cookies: { get: () => undefined, delete: () => {} } } as never);
  return load({ locals, parent } as never);
}

describe('home page load', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client.getOrganizations.mockImplementation(unauthorized);
    client.getMemberships.mockImplementation(unauthorized);
  });

  it('reads the public organizations once with no session and no credential', async () => {
    const orgs = [organization('acme')];
    client.getOrganizations.mockResolvedValue(orgs);

    const data = await invokeLoad({});

    expect(client.getOrganizations).toHaveBeenCalledTimes(1);
    expect(client.getOrganizations).toHaveBeenCalledWith({ limit: 25, offset: 0 });
    expect(apiBuilderClient).toHaveBeenCalledWith();
    expect(client.getMemberships).not.toHaveBeenCalled();
    expect(data).toMatchObject({ myOrgs: [], publicOrgs: orgs, loadError: null });
  });

  it('reports a failed public organizations read with no session', async () => {
    const data = await invokeLoad({});

    expect(client.getOrganizations).toHaveBeenCalledTimes(1);
    expect(data).toMatchObject({ publicOrgs: [], loadError: { status: 401 } });
  });

  it('reads the memberships of a signed-in member and reports a failure', async () => {
    const data = await invokeLoad({ session: session() });

    expect(client.getMemberships).toHaveBeenCalledWith({
      userId: 'user-1',
      limit: parameterBounds.getMemberships.limit.maximum,
      offset: 0
    });
    expect(data).toMatchObject({ myOrgs: [], loadError: { status: 401 } });
  });

  it('sends a member of no organization to create one', async () => {
    client.getMemberships.mockResolvedValue([]);

    await expect(invokeLoad({ session: session() })).rejects.toMatchObject({ status: 303, location: '/org/create' });
  });

  it('lists the one organization of a member of one, rather than redirecting into it', async () => {
    client.getMemberships.mockResolvedValue([membership('acme')]);

    const data = await invokeLoad({ session: session() });

    expect(data).toMatchObject({ myOrgs: [{ key: 'acme' }], loadError: null });
  });

  it('lists an organization once when the member holds two roles in it', async () => {
    client.getMemberships.mockResolvedValue([
      membership('acme'),
      membership('acme', { id: 'm-acme-admin', role: MembershipRole.Admin }),
      membership('globex')
    ]);

    const data = await invokeLoad({ session: session() });

    expect((data as { myOrgs: { key: string }[] }).myOrgs.map((o) => o.key)).toEqual(['acme', 'globex']);
  });
});

describe('home page', () => {
  let target: HTMLElement;
  let component: Record<string, unknown> | undefined;

  function render(data: Record<string, unknown>): void {
    component = mount(Page, { target, props: { data } as never });
    flushSync();
  }

  beforeEach(() => {
    document.body.innerHTML = '';
    target = document.createElement('div');
    document.body.append(target);
  });

  afterEach(async () => {
    if (component) await unmount(component);
    component = undefined;
  });

  it('shows a signed-out visitor no public organizations section when there are none', () => {
    render({ myOrgs: [], publicOrgs: [], loadError: null });

    expect(target.querySelector('h1')?.textContent).toBe('API Builder');
    expect(target.querySelector('[role="alert"]')).toBeNull();
    expect(target.textContent).not.toMatch(/public organizations/i);
  });

  it('lists the public organizations for a signed-out visitor, each linked to its page', () => {
    render({ myOrgs: [], publicOrgs: [organization('acme'), organization('globex')], loadError: null });

    expect(target.querySelector('h2:not(.text-center)')?.textContent).toBe('Public Organizations');
    const links = [...target.querySelectorAll('a[href="/acme"], a[href="/globex"]')];
    expect(links.map((a) => a.querySelector('h3')?.textContent)).toEqual(['acme name', 'globex name']);
    expect(target.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows a signed-out visitor the banner and no section when the read failed', () => {
    render({ myOrgs: [], publicOrgs: [], loadError: { status: 500, message: 'The server had a problem.' } });

    expect(target.querySelector('[role="alert"]')?.textContent).toContain('The server had a problem.');
    expect(target.textContent).not.toMatch(/public organizations/i);
  });

  it('shows a signed-in member the banner when the memberships read failed', () => {
    render({
      session: { user: { id: 'user-1' } },
      myOrgs: [],
      loadError: { status: 500, message: 'The server had a problem.' }
    });

    expect(target.querySelector('[role="alert"]')?.textContent).toContain('The server had a problem.');
    expect(target.querySelector('h1')?.textContent).toBe('My Organizations');
  });

  it('shows a member of one organization the list and Create Organization', () => {
    render({ session: { user: { id: 'user-1' } }, myOrgs: [organization('acme')], loadError: null });

    expect(target.querySelector('h1')?.textContent).toBe('My Organizations');
    expect(target.querySelector('a[href="/acme"] h3')?.textContent).toBe('acme name');
    expect(target.querySelector('a[href="/org/create"]')?.textContent?.trim()).toBe('Create Organization');
  });
});
