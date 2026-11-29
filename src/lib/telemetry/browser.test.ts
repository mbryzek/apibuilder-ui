// @vitest-environment jsdom
// dry-copy: sveltekit/screen-report/browser-test — every copy of this region must match; `dev repo copies` checks it (DES-65431)
/**
 * The browser half: which view the browser holds, when its half is sent, and what it carries.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as BrowserModule from './browser';
import type * as ContextModule from './context';

interface Navigation {
  type: string;
  shallow?: boolean;
  willUnload?: boolean;
  to?: { route: { id: string | null }; url: URL } | null;
  complete?: Promise<void>;
}

let before: ((navigation: Required<Navigation>) => void) | null = null;
type Entered = { type: string; to?: { route?: { id: string | null }; url: URL } };
let after: ((navigation: Entered) => void) | null = null;
let clock = 0;
const page = { route: { id: '/issues/[id]' as string | null }, data: {} as Record<string, unknown> };

vi.mock('$app/env', () => ({ browser: true }));
vi.mock('$app/env/public', () => ({ PUBLIC_VERSION: '0.3.97' }));
vi.mock('$app/state', () => ({ page }));
vi.mock('$app/navigation', () => ({
  beforeNavigate: (fn: (navigation: Required<Navigation>) => void) => {
    before = fn;
  },
  afterNavigate: (fn: (navigation: Entered) => void) => {
    after = fn;
  }
}));

class FakeObserver {
  static supportedEntryTypes = ['largest-contentful-paint', 'event'];
  static byType = new Map<string, FakeObserver>();
  constructor(private readonly callback: (list: { getEntries: () => unknown[] }) => void) {}
  observe(options: { type: string }): void {
    FakeObserver.byType.set(options.type, this);
  }
  deliver(entries: unknown[]): void {
    this.callback({ getEntries: () => entries });
  }
}

const VIEW = 'sv_0123456789abcdef0123456789abcdef';
let beacons: Blob[] = [];
let hidden = false;
let requests: { url: string; headers: Headers }[] = [];

/** Start a navigation; the answer settles its `complete` the way SvelteKit does. */
function navigate(navigation: Navigation): { reject: (message: string) => Promise<void> } {
  let reject: (error: Error) => void = () => {};
  const complete = new Promise<void>((_resolve, fail) => (reject = fail));
  complete.catch(() => undefined);
  before?.({
    shallow: false,
    willUnload: false,
    to: { route: { id: '/other' }, url: new URL('/other', location.href) },
    complete,
    ...navigation
  } as Required<Navigation>);
  return {
    reject: async (message) => {
      reject(new Error(message));
      await Promise.resolve();
    }
  };
}

/** A header value naming a view a navigation is entering, or a preload's own: `<id>.nav`. */
const MARKED = /^(sv_[0-9a-f]{32})\.nav$/;

/** The view id a marked header value names; undefined for any other value. */
function markedId(header: string | null): string | undefined {
  return MARKED.exec(header ?? '')?.[1];
}

/** The view header the document's next request to `url` carries. */
async function headerOf(url: string, init?: RequestInit): Promise<string | null> {
  await window.fetch(url, init);
  return requests.at(-1)?.headers.get('x-screen-view-id') ?? null;
}

function hide(): void {
  hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
}

async function sent(): Promise<Record<string, unknown>[]> {
  return Promise.all(beacons.map(async (blob) => JSON.parse(await blob.text()) as Record<string, unknown>));
}

async function load(): Promise<{ browser: typeof BrowserModule; context: typeof ContextModule }> {
  vi.resetModules();
  return { browser: await import('./browser'), context: await import('./context') };
}

function call(context: ContextModule.CallContext, operation: string): Promise<number> {
  return context.recorder.call(context, operation, async (note) => {
    note.headers('/api/x');
    note.response(new Response('{}'));
    return 1;
  });
}

// The first import transforms the whole telemetry graph cold; paying it here keeps that cost out of
// the first test's timeout. Each test's `load()` then re-evaluates from the transform cache. Importing
// has no side effect: listeners attach only in `registerScreenReport`. ISS-189015
beforeAll(async () => {
  await import('./browser');
  await import('./context');
}, 60_000);

beforeEach(() => {
  clock = 0;
  hidden = false;
  beacons = [];
  before = null;
  after = null;
  FakeObserver.byType.clear();
  vi.stubGlobal('PerformanceObserver', FakeObserver);
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => setTimeout(fn, 0));
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(performance, 'getEntriesByType').mockImplementation((type: string) =>
    type === 'navigation'
      ? ([
          { startTime: 0, fetchStart: 0, domainLookupStart: 0, connectEnd: 0, requestStart: 10, responseStart: 50 }
        ] as unknown as PerformanceEntryList)
      : []
  );
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  Object.defineProperty(navigator, 'sendBeacon', {
    configurable: true,
    value: (_url: string, blob: Blob) => {
      beacons.push(blob);
      return true;
    }
  });
  history.replaceState(null, '', '/issues/1');
  requests = [];
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(input), headers: new Headers(init?.headers) });
    return Promise.resolve(new Response('{}'));
  });
});

afterEach(() => {
  // Every module instance a test loaded keeps its listeners on the one document; ending each one's
  // view here keeps it out of the next test's beacons.
  window.dispatchEvent(new Event('pagehide'));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a hard load', () => {
  it("adopts the server's view id and sends its half once, at the first hidden moment", async () => {
    const { browser, context } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    FakeObserver.byType.get('largest-contentful-paint')?.deliver([{ startTime: 420 }]);
    clock = 1000;
    await call(context.viewCtx('browser'), 'markRead');
    hide();
    hide();
    window.dispatchEvent(new Event('pagehide'));
    const halves = await sent();
    expect(halves).toHaveLength(1);
    expect(halves[0]).toMatchObject({
      half: 'browser',
      view: VIEW,
      route: '/issues/[id]',
      timing: { navigation: 'hard', show_ms: 420, inp_ms: null, phases: { wait_ms: 0, connect_ms: null, ttfb_ms: 40, render_ms: 370 } },
      release: '0.3.97'
    });
    expect(halves[0]?.['calls']).toMatchObject([{ operation: 'markRead', part: 'browser', queries_counted: true }]);
  });

  it('sends no half for a page no route matched, and sends the next view it navigates to', async () => {
    page.route.id = null;
    try {
      const { browser } = await load();
      browser.registerScreenReport({ view: VIEW });
      after?.({ type: 'enter' });
      navigate({ type: 'link' });
      after?.({ type: 'link', to: { route: { id: '/other' }, url: new URL('/other', location.href) } });
      hide();
      const halves = await sent();
      expect(halves.map((half) => half['route'])).toEqual(['/other']);
    } finally {
      page.route.id = '/issues/[id]';
    }
  });

  it("leaves out the load's hydration replays, which the server half already holds", async () => {
    const { browser, context } = await load();
    browser.registerScreenReport({ view: VIEW });
    await call(context.ctx({ route: { id: '/issues/[id]' } }), 'getIssue');
    clock = 10;
    after?.({ type: 'enter' });
    hide();
    expect((await sent())[0]?.['calls']).toEqual([]);
  });

  it("books each load re-run after entry as one tick of the refresh poll, never as the view's load", async () => {
    const { browser, context } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    clock = 1000;
    // Two invalidates: each re-runs the universal load with a fresh event.
    const first = context.ctx({ route: { id: '/issues/[id]' } });
    await call(first, 'getIssue');
    await call(first, 'listComments');
    clock = 2000;
    await call(context.ctx({ route: { id: '/issues/[id]' } }), 'getIssue');
    hide();
    const half = (await sent())[0];
    expect(half?.['calls']).toMatchObject([
      { operation: 'getIssue', part: 'poll:refresh', start_ms: 1000 },
      { operation: 'listComments', part: 'poll:refresh', waited: true },
      { operation: 'getIssue', part: 'poll:refresh', start_ms: 2000 }
    ]);
    expect(half).toMatchObject({ polls: { refresh: 2 }, poll_peaks: { refresh: 2 } });
  });

  it('names its view, unmarked, on its own data requests and form actions, so a refresh is booked to it', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    expect(await headerOf('/issues/1/__data.json?x-sveltekit-invalidated=01')).toBe(VIEW);
    expect(await headerOf('/issues/1?/comment', { method: 'POST', headers: { 'x-sveltekit-action': 'true' } })).toBe(VIEW);
  });

  it("names a view of its own on a preload of another page's data, so its first load is not booked as a refresh", async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    const root = markedId(await headerOf('/__data.json?x-sveltekit-invalidated=01'));
    const other = markedId(await headerOf('/issues/2/__data.json'));
    expect(root).toBeDefined();
    expect(other).toBeDefined();
    expect(new Set([root, other, VIEW]).size).toBe(3);
    expect(await headerOf('/issues/1/__data.json?x-sveltekit-trailing-slash=1')).toBe(VIEW);
    navigate({ type: 'link' });
    after?.({ type: 'link' });
    expect(markedId(await headerOf('/issues/1/__data.json'))).toBeDefined();
    expect(await headerOf('/other/__data.json')).toMatch(/^sv_[0-9a-f]{32}$/);
  });

  it("names a view of its own on a preload of the same route's page under another query, a filter or pager link", async () => {
    history.replaceState(null, '', '/issues?stage=open&page=2');
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    expect(markedId(await headerOf('/issues/__data.json?stage=closed'))).toBeDefined();
    expect(markedId(await headerOf('/issues/__data.json?stage=open&page=3'))).toBeDefined();
    expect(markedId(await headerOf('/issues/__data.json'))).toBeDefined();
    expect(await headerOf('/issues/__data.json?page=2&stage=open&x-sveltekit-invalidated=01')).toBe(VIEW);
    navigate({ type: 'link', to: { route: { id: '/issues' }, url: new URL('/issues?stage=closed', location.href) } });
    after?.({ type: 'link', to: { url: new URL('/issues?stage=closed', location.href) } });
    expect(await headerOf('/issues/__data.json?stage=closed&x-sveltekit-invalidated=01')).toMatch(/^sv_[0-9a-f]{32}$/);
    expect(markedId(await headerOf('/issues/__data.json?stage=open&page=2'))).toBeDefined();
  });

  it('leaves alone a request that is not a data request or form action of its own origin', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    expect(await headerOf('/api/issues')).toBeNull();
    expect(await headerOf('https://elsewhere.test/x/__data.json')).toBeNull();
    expect(await headerOf('/issues', { method: 'POST' })).toBeNull();
    const other = 'sv_fedcba9876543210fedcba9876543210';
    expect(await headerOf('/issues/__data.json', { headers: { 'x-screen-view-id': other } })).toBe(other);
  });

  it('reads INP from the interactions of the view', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    FakeObserver.byType.get('event')?.deliver([
      { interactionId: 1, duration: 48, startTime: 100 },
      { interactionId: 1, duration: 96, startTime: 100 },
      { interactionId: 2, duration: 64, startTime: 200 }
    ]);
    hide();
    expect((await sent())[0]?.['timing']).toMatchObject({ inp_ms: 96 });
  });
});

describe('a soft navigation', () => {
  it('ends the view it leaves once it goes ahead, names its own id on its data request, and times itself to afterNavigate', async () => {
    const { browser, context } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    clock = 1000;
    navigate({ type: 'link' });
    const id = /^(sv_[0-9a-f]{32})\.nav$/.exec((await headerOf('/other/__data.json')) ?? '')?.[1];
    expect(id).toBeDefined();
    // The navigation's universal load runs in the browser, in the new view.
    await call(context.ctx({ route: { id: '/other' } }), 'getOther');
    clock = 1300;
    after?.({ type: 'link' });
    const first = await sent();
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ view: VIEW, calls: [] });
    expect(await headerOf('/other/__data.json')).toBe(id);
    navigate({ type: 'link' });
    after?.({ type: 'link' });
    const halves = await sent();
    expect(halves[1]).toMatchObject({ view: id, route: '/other', timing: { navigation: 'soft', show_ms: 300 } });
    expect(halves[1]?.['calls']).toMatchObject([{ operation: 'getOther', part: 'load' }]);
  });

  it("names a view of its own on another page's data request while it is entering, so a preload is not booked as its load", async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    navigate({ type: 'link' });
    const id = markedId(await headerOf('/other/__data.json'));
    expect(id).toBeDefined();
    // A pointer passing over a link to another page, or the leaving page's poll, before the navigation enters.
    const preload = markedId(await headerOf('/issues/2/__data.json'));
    const poll = markedId(await headerOf('/issues/1/__data.json?x-sveltekit-invalidated=01'));
    expect(new Set([id, preload, poll, VIEW]).size).toBe(4);
    expect(await headerOf('/other?/save', { method: 'POST', headers: { 'x-sveltekit-action': 'true' } })).toBe(`${id}.nav`);
  });

  it("reads SvelteKit's own query parameters as no part of the page a navigation enters", async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    navigate({ type: 'link' });
    expect(await headerOf('/other/__data.json?x-sveltekit-trailing-slash=1')).toMatch(/^sv_[0-9a-f]{32}\.nav$/);
  });

  it("marks only a navigation's own data request, so a preload of the page it is entering is not booked as a second load", async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    navigate({ type: 'link' });
    const id = /^(sv_[0-9a-f]{32})\.nav$/.exec((await headerOf('/other/__data.json')) ?? '')?.[1];
    expect(id).toBeDefined();
    // The pointer still moving over the link it clicked: SvelteKit preloads the same page again.
    const again = markedId(await headerOf('/other/__data.json'));
    expect(again).toBeDefined();
    expect(again).not.toBe(id);
    expect(await headerOf('/other?/save', { method: 'POST', headers: { 'x-sveltekit-action': 'true' } })).toBe(`${id}.nav`);
    after?.({ type: 'link' });
    // Once entered, a data request for the page is the view's refresh.
    expect(await headerOf('/other/__data.json?x-sveltekit-invalidated=01')).toBe(id);
    navigate({ type: 'link' });
    expect(await headerOf('/other/__data.json')).toMatch(/^sv_[0-9a-f]{32}\.nav$/);
  });

  it("adopts the id of its page's preload, which SvelteKit reuses as its load, so its two halves join", async () => {
    const { browser, context } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    // A tap on the link: SvelteKit preloads the page's data on pointerdown, before beforeNavigate.
    const preload = markedId(await headerOf('/other/__data.json'));
    expect(preload).toBeDefined();
    clock = 1000;
    navigate({ type: 'link' });
    await call(context.ctx({ route: { id: '/other' } }), 'getOther');
    // The navigation reuses the preload: a further data request for the page is no load of its.
    const later = markedId(await headerOf('/other/__data.json'));
    expect(later).toBeDefined();
    expect(later).not.toBe(preload);
    expect(await headerOf('/other?/save', { method: 'POST', headers: { 'x-sveltekit-action': 'true' } })).toBe(`${preload}.nav`);
    clock = 1250;
    after?.({ type: 'link' });
    expect(await headerOf('/other/__data.json?x-sveltekit-invalidated=01')).toBe(preload);
    hide();
    const halves = await sent();
    expect(halves.map((half) => half['view'])).toEqual([VIEW, preload]);
    expect(halves[1]).toMatchObject({ route: '/other', timing: { navigation: 'soft', show_ms: 250 } });
  });

  it('mints its own id when the last preload was of another page, or SvelteKit has dropped it', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    // A hover over one link, then another: SvelteKit keeps the last preload alone.
    const first = markedId(await headerOf('/other/__data.json'));
    const last = markedId(await headerOf('/issues/2/__data.json'));
    navigate({ type: 'link' });
    const own = markedId(await headerOf('/other/__data.json'));
    expect(new Set([first, last, own]).size).toBe(3);
    after?.({ type: 'link' });
    // A navigation's commit drops the preload: the next navigation to its page loads afresh.
    navigate({ type: 'link', to: { route: { id: '/issues/[id]' }, url: new URL('/issues/2', location.href) } });
    expect(markedId(await headerOf('/issues/2/__data.json'))).not.toBe(last);
    after?.({ type: 'link', to: { url: new URL('/issues/2', location.href) } });
    // A refresh drops it as well.
    const dropped = markedId(await headerOf('/other/__data.json'));
    expect(await headerOf('/issues/2/__data.json?x-sveltekit-invalidated=01')).toMatch(/^sv_[0-9a-f]{32}$/);
    navigate({ type: 'link' });
    expect(markedId(await headerOf('/other/__data.json'))).not.toBe(dropped);
  });

  it('reports no time to show for a navigation that entered its view within the tick it began', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    clock = 1000;
    navigate({ type: 'form' });
    after?.({ type: 'form' });
    hide();
    const halves = await sent();
    expect(halves[1]).toMatchObject({ timing: { navigation: 'soft' } });
    expect((halves[1]?.['timing'] as Record<string, unknown>)['show_ms']).toBeNull();
  });

  it("carries its phases from its data request's resource entry, where the browser kept one", async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    clock = 1000;
    navigate({ type: 'link' });
    clock = 1030;
    await headerOf('/other/__data.json');
    const url = new URL('/other/__data.json', location.href).href;
    FakeObserver.byType.get('resource')?.deliver([
      { name: new URL('/script.js', location.href).href, startTime: 1030, requestStart: 1031, responseStart: 1040, responseEnd: 1050 },
      { name: url, startTime: 1030, requestStart: 1031, responseStart: 1275, responseEnd: 2800 }
    ]);
    clock = 2955;
    after?.({ type: 'link' });
    hide();
    const halves = await sent();
    expect(halves[1]).toMatchObject({
      timing: { navigation: 'soft', show_ms: 1955, phases: { wait_ms: 31, ttfb_ms: 244, transfer_ms: 1525, render_ms: 155 } }
    });
  });

  it('times its data request from the fetch that sent it where the browser kept no entry', async () => {
    let respond: () => void = () => {};
    vi.stubGlobal('fetch', () => new Promise<Response>((resolve) => (respond = () => resolve(new Response('{}')))));
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    clock = 1000;
    navigate({ type: 'link' });
    clock = 1020;
    const pending = window.fetch('/other/__data.json');
    clock = 1300;
    respond();
    await pending;
    clock = 1400;
    after?.({ type: 'link' });
    hide();
    const halves = await sent();
    expect(halves[1]).toMatchObject({ timing: { phases: { wait_ms: 20, ttfb_ms: 280, transfer_ms: null, render_ms: 100 } } });
  });

  it('puts the whole of its time in render when the preload it adopted had already answered', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    clock = 400;
    const preload = markedId(await headerOf('/other/__data.json'));
    const url = new URL('/other/__data.json', location.href).href;
    FakeObserver.byType.get('resource')?.deliver([{ name: url, startTime: 400, requestStart: 401, responseStart: 520, responseEnd: 560 }]);
    clock = 1000;
    navigate({ type: 'link' });
    clock = 1090;
    after?.({ type: 'link' });
    hide();
    const halves = await sent();
    expect(halves[1]).toMatchObject({ view: preload, timing: { phases: { wait_ms: 0, ttfb_ms: 0, transfer_ms: 0, render_ms: 90 } } });
  });

  it('carries no phases where it sent no data request', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    clock = 1000;
    navigate({ type: 'link' });
    clock = 1200;
    after?.({ type: 'link' });
    hide();
    const halves = await sent();
    expect(halves[1]).toMatchObject({ timing: { navigation: 'soft', show_ms: 200 } });
    expect(halves[1]?.['timing']).not.toHaveProperty('phases');
  });

  it("keeps the navigation's own load as load, and books a re-run after entry as a refresh tick", async () => {
    const { browser, context } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    navigate({ type: 'link' });
    const navigationLoad = context.ctx({ route: { id: '/other' } });
    await call(navigationLoad, 'getOther');
    clock = 300;
    after?.({ type: 'link' });
    // A load context first seen before entry stays the navigation's, even for a call it makes later.
    await call(navigationLoad, 'getMore');
    clock = 900;
    await call(context.ctx({ route: { id: '/other' } }), 'getOther');
    navigate({ type: 'link' });
    after?.({ type: 'link' });
    const half = (await sent())[1];
    expect(half?.['calls']).toMatchObject([
      { operation: 'getOther', part: 'load' },
      { operation: 'getMore', part: 'load' },
      { operation: 'getOther', part: 'poll:refresh', start_ms: 900 }
    ]);
    expect(half?.['polls']).toEqual({ refresh: 1 });
  });

  it('keeps the view it would have left when another handler cancels it', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    await navigate({ type: 'link' }).reject('navigation cancelled');
    expect(beacons).toHaveLength(0);
    expect(await headerOf('/issues/1/__data.json')).toBe(VIEW);
    hide();
    const halves = await sent();
    expect(halves).toHaveLength(1);
    expect(halves[0]).toMatchObject({ view: VIEW, timing: { navigation: 'hard' } });
  });

  it('enters its view through the navigation that overtakes it', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    const overtaken = navigate({ type: 'link' });
    const id = (await headerOf('/other/__data.json'))?.replace('.nav', '');
    await overtaken.reject('navigation aborted');
    after?.({ type: 'link' });
    expect(await headerOf('/other/__data.json')).toBe(id);
    expect((await sent()).map((half) => half['view'])).toEqual([VIEW]);
  });

  it('enters a view of its own on the page a navigation it did not start ends on, a link overtaking it or a redirect', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    clock = 1000;
    navigate({ type: 'link' });
    const overtaken = (await headerOf('/other/__data.json'))?.replace('.nav', '');
    // A link followed while the navigation is in flight: SvelteKit starts it without beforeNavigate,
    // and its data request, for a page the view does not show, names an id of its own.
    const loaded = markedId(await headerOf('/notices/7/__data.json'));
    expect(loaded).toBeDefined();
    clock = 1400;
    after?.({ type: 'link', to: { route: { id: '/notices/[n]' }, url: new URL('/notices/7', location.href) } });
    // The page on screen adopts that id, so its two halves join.
    const shown = await headerOf('/notices/7?/acknowledge', { method: 'POST', headers: { 'x-sveltekit-action': 'true' } });
    expect(shown).toBe(loaded);
    expect(shown).not.toBe(overtaken);
    // The reload after the form action is the shown view's refresh; the page that never showed has none.
    expect(await headerOf('/notices/7/__data.json?x-sveltekit-invalidated=01')).toBe(shown);
    expect(markedId(await headerOf('/other/__data.json'))).not.toBe(overtaken);
    hide();
    const halves = await sent();
    expect(halves.map((half) => half['view'])).toEqual([VIEW, shown]);
    expect(halves[1]).toMatchObject({ route: '/notices/[n]', timing: { navigation: 'soft', show_ms: 400 } });
  });

  it('times a link followed while another navigation is in flight from its own click, not the one it overtook', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    const link = document.createElement('a');
    link.href = '/notices/7';
    document.body.append(link);
    const click = (extra: Record<string, unknown> = {}): Event =>
      ({ type: 'click', isTrusted: true, button: 0, target: link, ...extra }) as unknown as Event;
    clock = 1000;
    navigate({ type: 'link' });
    await headerOf('/other/__data.json');
    // A script's click, a modified click and a click off any link are no ask for a page.
    clock = 2000;
    link.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    browser.noteAsked(click({ metaKey: true }));
    browser.noteAsked(click({ target: document.body }));
    // The person gives up waiting and follows a link: SvelteKit starts it without beforeNavigate.
    clock = 9000;
    browser.noteAsked(click());
    clock = 9010;
    await headerOf('/notices/7/__data.json');
    clock = 9200;
    after?.({ type: 'link', to: { route: { id: '/notices/[n]' }, url: new URL('/notices/7', location.href) } });
    hide();
    const halves = await sent();
    expect(halves[1]).toMatchObject({ route: '/notices/[n]', timing: { navigation: 'soft', show_ms: 200 } });
    expect((halves[1]?.['timing'] as { phases: { wait_ms: number } }).phases.wait_ms).toBe(10);
    link.remove();
  });

  it('times a row-link row click taking over a pending navigation from that click, a click on a control in it being no ask', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    const row = document.createElement('tr');
    row.setAttribute('data-row-link', '');
    const cell = document.createElement('td');
    const control = document.createElement('button');
    row.append(cell, control);
    const click = (extra: Record<string, unknown> = {}): Event =>
      ({ type: 'click', isTrusted: true, button: 0, target: cell, defaultPrevented: true, ...extra }) as unknown as Event;
    clock = 1000;
    navigate({ type: 'link' });
    await headerOf('/other/__data.json');
    // A click the row did not take over (a control in it, a click before its handler) is no ask.
    clock = 2000;
    browser.noteAsked(click({ target: control, defaultPrevented: false }));
    browser.noteAsked(click({ defaultPrevented: false }));
    browser.noteAsked(click({ ctrlKey: true }));
    clock = 9000;
    browser.noteAsked(click());
    clock = 9250;
    after?.({ type: 'link', to: { route: { id: '/notices/[n]' }, url: new URL('/notices/7', location.href) } });
    hide();
    expect((await sent())[1]).toMatchObject({ timing: { navigation: 'soft', show_ms: 250 } });
  });

  it('times a GET form submitted while another navigation is in flight from the submit, a POST being no ask', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    const search = document.createElement('form');
    search.setAttribute('method', 'GET');
    const post = document.createElement('form');
    post.setAttribute('method', 'post');
    const elsewhere = document.createElement('form');
    elsewhere.setAttribute('target', '_blank');
    const submit = (form: HTMLFormElement): Event =>
      ({ type: 'submit', isTrusted: true, target: form, submitter: null }) as unknown as Event;
    clock = 1000;
    navigate({ type: 'link' });
    await headerOf('/other/__data.json');
    clock = 7000;
    browser.noteAsked(submit(search));
    // A form action, a submit into another window and a script's submit after it are no ask for a page.
    clock = 7100;
    browser.noteAsked(submit(post));
    browser.noteAsked(submit(elsewhere));
    browser.noteAsked({ type: 'submit', isTrusted: false, target: search, submitter: null } as unknown as Event);
    clock = 7300;
    after?.({ type: 'link', to: { route: { id: '/people' }, url: new URL('/people?q=ann', location.href) } });
    hide();
    expect((await sent())[1]).toMatchObject({ timing: { navigation: 'soft', show_ms: 300 } });
  });

  it('times a history step taken while another navigation is in flight from the step', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    clock = 1000;
    navigate({ type: 'link' });
    await headerOf('/other/__data.json');
    clock = 5000;
    window.dispatchEvent(new PopStateEvent('popstate'));
    browser.noteAsked({ type: 'popstate', isTrusted: true } as unknown as Event);
    clock = 5300;
    after?.({ type: 'popstate', to: { route: { id: '/notices/[n]' }, url: new URL('/notices/7', location.href) } });
    hide();
    expect((await sent())[1]).toMatchObject({ timing: { navigation: 'soft', show_ms: 300 } });
  });

  it('keeps the start of the click a redirect followed, an earlier ask being none of its own', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    clock = 900;
    browser.noteAsked({ type: 'popstate', isTrusted: true } as unknown as Event);
    clock = 1000;
    navigate({ type: 'link' });
    await headerOf('/other/__data.json');
    await headerOf('/notices/7/__data.json');
    clock = 1500;
    after?.({ type: 'link', to: { route: { id: '/notices/[n]' }, url: new URL('/notices/7', location.href) } });
    hide();
    expect((await sent())[1]).toMatchObject({ timing: { navigation: 'soft', show_ms: 500 } });
  });

  it('sends the view a navigation is leaving when the document goes away mid-navigation', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    navigate({ type: 'link' });
    hide();
    const halves = await sent();
    expect(halves.map((half) => half['view'])[0]).toBe(VIEW);
    expect(halves).toHaveLength(2);
  });

  it('is not started by a shallow goto or a navigation that unloads the document', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    after?.({ type: 'enter' });
    navigate({ type: 'goto', shallow: true });
    navigate({ type: 'leave', willUnload: true });
    expect(beacons).toHaveLength(0);
  });

  it('marks the view finished once its streamed parts settle and paint', async () => {
    const { browser } = await load();
    browser.registerScreenReport({ view: VIEW });
    let release: () => void = () => {};
    page.data = { comments: new Promise<void>((resolve) => (release = resolve)) };
    clock = 200;
    // The frame is a setTimeout (stubbed above): fake it, so the paint runs when the test says, not
    // when a loaded worker gets to it.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      after?.({ type: 'enter' });
      clock = 700;
      release();
      await vi.runAllTimersAsync();
    } finally {
      vi.useRealTimers();
    }
    hide();
    page.data = {};
    expect((await sent())[0]?.['timing']).toMatchObject({ finished_ms: 700 });
  });
});
// dry-copy-end
