// dry-copy: sveltekit/screen-report/browser — every copy of this region must match; `dev repo copies` checks it (DES-65431)
/**
 * The browser half of the screen report. The root layout registers it once, during component init,
 * with the view id its server load handed over (`screenViewId` in `server.ts`):
 *
 *     registerScreenReport({ view: data.screenView });
 *
 * It holds the browser's current view: the hard load's, adopted from the page data on hydration,
 * then each soft navigation's, minted in `beforeNavigate`. Every data request and form action the
 * document sends through `fetch` names it in the `x-screen-view-id` header (`view.ts`): marked as a
 * navigation from `beforeNavigate` until `afterNavigate`, so the server half of that navigation's
 * data request carries the same id, and unmarked otherwise, so a refresh's data request
 * (`invalidate`, the reload after a form action) is booked to the view the page shows. The header is
 * the document's own, so two windows of an app each book to their own view. A universal load or a
 * component call in the browser finds its view here (`ctx`, `viewCtx`).
 *
 * A data request that names neither (a preload: `data-sveltekit-preload-data` on a tap or a hover, a
 * `preloadData`) names an id of its own, minted here and marked as a navigation, and the browser
 * keeps the last one with the page it loads. SvelteKit reuses a preload as the load of the navigation
 * to its page and sends no data request of its own, so that navigation adopts the preload's id
 * instead of minting one: its server half is the preload's. A preload never followed is a server
 * half alone, as one the server minted for itself would be. ISS-175574
 *
 * A navigation another `beforeNavigate` handler cancels (an unsaved-changes guard) never enters
 * its view: the view it would have left stays current, as if it had not started.
 *
 * SvelteKit runs no `beforeNavigate` callback while another navigation is in flight, so a link
 * followed (or a history step taken) while one is still loading starts unseen and overtakes it. The
 * view it enters is timed from that act, the last trusted ask for a page after the overtaken
 * navigation began (a link click, a row-link row click, a GET form submit or a `popstate`), never
 * from the overtaken one's start: that wait is the navigation the person gave up on, not the screen
 * they reached. FAM-59 FAM-66
 *
 * A universal load that runs after its view is entered is a refresh of that view (`invalidate`, a
 * poll, the reload after a form action), never a second first load: each such load run is one tick
 * of the view's `refresh` poll and its calls are part `poll:refresh`, as the server half books a
 * refresh's data request (`asRefresh` in `server.ts`).
 *
 * The half carries every call the browser made in the view and its timing, and is sent ONCE by
 * `sendBeacon` to `/_telemetry` when the view ends: taken in `beforeNavigate` and sent once the
 * navigation goes ahead for a view a soft navigation leaves, and at the first `visibilitychange`
 * to hidden or `pagehide` for the document's last view. Interaction after that send (INP) is lost, which the report accepts. Telemetry never
 * breaks a page: every browser API here is guarded, and a failed send is dropped.
 *
 * A view of a page no route matched (a 404 or error page) sends no half: it names no screen a budget
 * holds, and the server half skips its request the same way. ISS-170833
 *
 * A soft navigation's half carries its phases (`softPhases`) as a hard load's carries its own: the
 * wrapper keeps when its data request (or the preload it adopted) went out and when its response
 * began, and the request's resource entry, where the browser kept one, supplies the marks on the wire
 * and the last byte. A navigation that sent no data request (a route with no server load) carries
 * none. SMRT-692
 */
import { browser } from '$app/env';
import { afterNavigate, beforeNavigate } from '$app/navigation';
import { page } from '$app/state';
import { setViewLookup } from './context';
import { VIEW_HEADER, ViewRecorder, type CallContext, type CallNote } from './recorder';
import { REFRESH_POLL, halfOf, type ReportTiming } from './report';
import {
  VisibleStopwatch,
  documentStart,
  hardLoadShowMs,
  hiddenSpansAtRegistration,
  interactionToNextPaint,
  loadPhases,
  serverTimings,
  softNavigationShowMs,
  softPhases,
  type DataRequestMarks,
  type HiddenSpans,
  type InteractionEntry,
  type ServerTimings,
  type SoftPhases,
  type VisibilityStateEntry
} from './timing';
import { TELEMETRY_PATH, isViewId, mintViewId, viewMark } from './view';

/** The slowest an interaction can be and still go unrecorded: the `event` entries' own floor. */
const EVENT_THRESHOLD_MS = 40;
/** Interactions kept per view; past it INP reads the ones kept. */
const MAX_INTERACTIONS = 500;

/**
 * The browser's recorder of one view. A `load` context it first sees after the view is entered is a
 * load re-run: one tick of the `refresh` poll, its calls booked as `poll:refresh`. A load context
 * first seen before entry (the navigation's own load, a hard load's hydration replay) stays `load`.
 */
export class BrowserViewRecorder extends ViewRecorder {
  /** The view's own clock reading at `afterNavigate`; a hard load's browser `load` calls before it are hydration replays. */
  enteredAt: number | null = null;
  /** Each load context's booking, decided the first time it is seen: its refresh context, or null to keep it `load`. */
  private readonly bookings = new WeakMap<object, CallContext | null>();

  private bookedAs(context: CallContext): CallContext {
    if (context.part !== 'load') return context;
    try {
      let booked = this.bookings.get(context);
      if (booked === undefined) {
        booked = this.enteredAt === null ? null : { ...context, part: `poll:${REFRESH_POLL}` };
        if (booked !== null) this.pollTick(REFRESH_POLL);
        this.bookings.set(context, booked);
      }
      return booked ?? context;
    } catch {
      return context;
    }
  }

  override call<T>(context: CallContext, operation: string, run: (note: CallNote) => Promise<T>): Promise<T> {
    return super.call(this.bookedAs(context), operation, run);
  }

  override parentAwaited(context: object): void {
    super.parentAwaited(this.bookedAs(context as CallContext));
  }
}

/** A data request the wrapper sent: its absolute URL, when `fetch` was called and when its response began. */
interface DataRequest {
  url: string;
  sentAt: number;
  respondedAt: number | null;
}

/** One screen view as the browser holds it. */
interface ViewState {
  recorder: BrowserViewRecorder;
  navigation: 'hard' | 'soft';
  /** The page the view shows (`pageOf`), which a refresh's data request reloads; null where the navigation named none. */
  page: string | null;
  /** Whether a soft navigation has sent its own data request for the page it is entering: it sends one. */
  loadSent: boolean;
  /** A soft navigation's own data request, or the preload's it adopted; null where it sent none. */
  request: DataRequest | null;
  /** The `performance.now()` reading at `afterNavigate`; null before it. */
  shownAt: number | null;
  showMs: number | null;
  finishedMs: number | null;
  interactions: InteractionEntry[];
  /** The browser's `interactionCount` when the view began; null where it keeps none. */
  interactionCountAt: number | null;
  sent: boolean;
}

export interface ScreenReportOptions {
  /** The view id the root layout's server load handed over; a page with none mints its own. */
  view: string | null | undefined;
  endpoint?: string;
}

/** What SvelteKit appends to a page's path for its data request. */
const DATA_SUFFIX = '/__data.json';

let current: ViewState | null = null;
/**
 * The last preload: the page its data request loaded and the view id it named. SvelteKit keeps one
 * preload and drops it once a navigation commits or an invalidation runs, so this is taken by the
 * navigation to its page, and dropped when a navigation enters its view or a refresh goes out.
 */
let preloaded: { page: string; view: string; request: DataRequest } | null = null;
/** The view a soft navigation is leaving, and its half as of `beforeNavigate`; null once the navigation commits or is cancelled. */
let leaving: { view: ViewState; half: ReturnType<typeof browserHalfOf> } | null = null;
let softNav = new VisibleStopwatch();
/**
 * The visible time since the person last asked for a page (`noteAsked`), and when that was: what
 * times a navigation SvelteKit started without `beforeNavigate` (`enteredView`). Null before any ask.
 */
let asked: { at: number; watch: VisibleStopwatch } | null = null;
let documentHidden: HiddenSpans | null = null;
let lcpAt: number | null = null;
/** The latest resource entries of the document's data requests, newest last; an observer keeps them past a full timing buffer. */
const dataEntries: PerformanceResourceTiming[] = [];
/** Data request entries kept: enough for the views not yet sent. */
const MAX_DATA_ENTRIES = 50;
/** How far a resource entry's start may sit from the `fetch` call it answers and still be that request's. */
const ENTRY_SLACK_MS = 50;

/**
 * The document's interaction count so far (`performance.interactionCount`, Chromium); null where the
 * browser keeps none.
 */
function interactionCount(): number | null {
  try {
    const count = (performance as Performance & { interactionCount?: unknown }).interactionCount;
    return typeof count === 'number' && Number.isFinite(count) && count >= 0 ? count : null;
  } catch {
    return null;
  }
}

/** Interactions in `view` so far, by the browser's count; null where it keeps none. */
function interactionsSince(view: ViewState): number | null {
  const now = interactionCount();
  return now === null || view.interactionCountAt === null ? null : Math.max(0, now - view.interactionCountAt);
}

function newView(id: string, route: string | null, url: URL | null, navigation: 'hard' | 'soft', startedAt: number): ViewState {
  const count = interactionCount();
  const page = url === null ? null : pageOf(url.pathname, url.search);
  const adopted = navigation === 'soft' && page !== null && preloaded?.page === page ? preloaded : null;
  if (adopted !== null) preloaded = null;
  return {
    recorder: new BrowserViewRecorder(adopted?.view ?? id, route, { side: 'browser', startedAt, origin: location.origin }),
    navigation,
    page,
    // A view that adopted a preload's id has its load: the preload SvelteKit reuses.
    loadSent: adopted !== null,
    request: adopted?.request ?? null,
    shownAt: null,
    showMs: null,
    finishedMs: null,
    interactions: [],
    // A hard load's view is the document's from its start: every interaction the browser counted is its.
    interactionCountAt: count === null ? null : navigation === 'hard' ? 0 : count,
    sent: false
  };
}

function navigationEntry(): PerformanceNavigationTiming | undefined {
  return performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
}

function visibilityTimeline(): VisibilityStateEntry[] | null {
  if (typeof PerformanceObserver === 'undefined') return null;
  if (!(PerformanceObserver.supportedEntryTypes ?? []).includes('visibility-state')) return null;
  return performance.getEntriesByType('visibility-state');
}

function observe(type: string, onEntries: (entries: PerformanceEntry[]) => void, options: Record<string, unknown> = {}): void {
  try {
    new PerformanceObserver((list) => onEntries(list.getEntries())).observe({ type, buffered: true, ...options });
  } catch {
    // A browser that refuses the observer reports less.
  }
}

/** The view's timing as of now. */
export function timingOf(view: ViewState, now: number): ReportTiming {
  const nav = view.navigation === 'hard' ? navigationEntry() : undefined;
  const show = nav === undefined ? view.showMs : hardLoadShowMs(lcpAt, nav, documentHidden, now);
  return {
    navigation: view.navigation,
    show_ms: show,
    inp_ms: interactionToNextPaint(view.interactions, interactionsSince(view)),
    finished_ms: view.finishedMs,
    ...(nav === undefined ? softPhasesOf(view, now) : { phases: loadPhases(nav, lcpAt, documentHidden, now) }),
    ...serverOf(nav)
  };
}

/** A mark the browser recorded, or null for the zero it reads where it recorded none. */
function recorded(mark: number | undefined): number | null {
  return mark !== undefined && mark > 0 ? mark : null;
}

/** The resource entry of `request`: the one of its URL whose start sits nearest the `fetch` call, within `ENTRY_SLACK_MS`. */
function entryOf(request: DataRequest): PerformanceResourceTiming | undefined {
  let best: PerformanceResourceTiming | undefined;
  for (const entry of dataEntries) {
    const off = Math.abs(entry.startTime - request.sentAt);
    if (entry.name === request.url && off <= ENTRY_SLACK_MS && (best === undefined || off < Math.abs(best.startTime - request.sentAt))) {
      best = entry;
    }
  }
  return best;
}

/** The marks of a data request: its resource entry's where the browser kept one, else the wrapper's own. */
export function marksOf(request: DataRequest, entry: PerformanceResourceTiming | undefined): DataRequestMarks {
  return {
    sentAt: recorded(entry?.requestStart) ?? entry?.startTime ?? request.sentAt,
    responseStart: recorded(entry?.responseStart) ?? request.respondedAt,
    responseEnd: recorded(entry?.responseEnd)
  };
}

/** The `phases` field a soft navigation's timing carries: none where it sent no data request or showed nothing to time. */
function softPhasesOf(view: ViewState, now: number): { phases?: SoftPhases } {
  if (view.request === null || view.shownAt === null || view.showMs === null) return {};
  const marks = marksOf(view.request, entryOf(view.request));
  return { phases: softPhases(view.recorder.startedAt, marks, view.shownAt, documentHidden, now) };
}

/** The `server` field a hard load's timing carries: the allow-listed `Server-Timing` entries of its document, where it sent any. */
function serverOf(nav: PerformanceNavigationTiming | undefined): { server?: ServerTimings } {
  if (nav === undefined) return {};
  const server = serverTimings(nav.serverTiming);
  return server === null ? {} : { server: server };
}

/** `webdriver` when the browser says automation drives it (`navigator.webdriver`): the half is a scanner's or a test's, no person's. */
function webdriverOf(): { webdriver?: true } {
  try {
    return navigator.webdriver === true ? { webdriver: true } : {};
  } catch {
    return {};
  }
}

/** The half to send: a hard load's `load` calls before hydration finished are replays the server half already holds. */
export function browserHalfOf(view: ViewState, now: number): ReturnType<typeof halfOf> {
  const half = { ...halfOf(view.recorder, { timing: timingOf(view, now) }), ...webdriverOf() };
  const entered = view.recorder.enteredAt;
  if (view.navigation !== 'hard' || entered === null) return half;
  return { ...half, calls: half.calls.filter((call) => !(call.part === 'load' && call.start_ms <= entered)) };
}

/**
 * Whether `fetch(input, init)` is one of the document's own requests a view's server half answers:
 * a same-origin `__data.json` GET (a navigation or a refresh) or a form action (`use:enhance`).
 */
export function namesView(input: RequestInfo | URL, init: RequestInit | undefined): boolean {
  const request = typeof Request !== 'undefined' && input instanceof Request ? input : null;
  const url = new URL(request?.url ?? String(input), location.href);
  if (url.origin !== location.origin) return false;
  const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
  if (method === 'GET') return url.pathname.endsWith(DATA_SUFFIX);
  return new Headers(init?.headers ?? request?.headers).has('x-sveltekit-action');
}

/** SvelteKit's own query parameters on a data request (`x-sveltekit-invalidated`, `x-sveltekit-trailing-slash`), which name no page. */
const SVELTEKIT_PARAM = 'x-sveltekit-';

/**
 * The page `path` and `search` name: the path without a trailing slash, the root excepted, the way
 * SvelteKit names a page's data request, and the query without SvelteKit's own parameters, sorted.
 * The query is part of the page: a filter or pager link changes only it, and its preload loads a
 * different page of the same route. ISS-78682
 */
function pageOf(path: string, search: string): string {
  const params = [...new URLSearchParams(search)].filter(([name]) => !name.startsWith(SVELTEKIT_PARAM));
  params.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const query = new URLSearchParams(params).toString();
  const pathname = path.replace(/\/+$/, '') || '/';
  return query === '' ? pathname : `${pathname}?${query}`;
}

/** The page (`pageOf`) a `__data.json` request loads, or null for any other request. */
export function dataRequestPage(input: RequestInfo | URL): string | null {
  const request = typeof Request !== 'undefined' && input instanceof Request ? input : null;
  const url = new URL(request?.url ?? String(input), location.href);
  return url.pathname.endsWith(DATA_SUFFIX) ? pageOf(url.pathname.slice(0, -DATA_SUFFIX.length), url.search) : null;
}

/**
 * The header value naming the browser's current view for `fetch(input)`, marked while a soft
 * navigation is entering it. A data request for a page other than the one the view shows or a
 * navigation is entering, its query included, is a preload (`data-sveltekit-preload-data`, a
 * pointer passing over a link) or the leaving page's own refresh: it is neither this view's refresh
 * nor its navigation's load, so it names none of the browser's views and goes out with an id of its
 * own (`preloadMark`). A redirect is a navigation of its own, entering its own view. ISS-80682
 *
 * A navigation sends one data request for the page it enters. Another for the same page before it
 * enters is a preload SvelteKit starts while the navigation's own load is in flight (the pointer
 * still moving over the link it clicked, a tap, a second link to the page), since a navigation's
 * load is no preload a later one could reuse: it names none of the browser's views either. ISS-82768
 */
function currentMark(input: RequestInfo | URL): Marked | null {
  const view = current;
  if (view === null) return null;
  const navigating = view.navigation === 'soft' && view.recorder.enteredAt === null;
  const loads = dataRequestPage(input);
  if (view.page !== null && loads !== null && loads !== view.page) return null;
  if (navigating && loads !== null) {
    if (view.loadSent) return null;
    view.loadSent = true;
    view.request = dataRequest(input);
    return { mark: viewMark(view.recorder.view, true), request: view.request };
  }
  // A refresh drops SvelteKit's preload, so a navigation after it loads afresh.
  if (!navigating && loads !== null) preloaded = null;
  return { mark: viewMark(view.recorder.view, navigating), request: null };
}

/** The header value a request names, and the data request whose response the wrapper times; null where none is timed. */
interface Marked {
  mark: string;
  request: DataRequest | null;
}

/** A data request about to go out, sent now. */
function dataRequest(input: RequestInfo | URL): DataRequest {
  const request = typeof Request !== 'undefined' && input instanceof Request ? input : null;
  return { url: new URL(request?.url ?? String(input), location.href).href, sentAt: performance.now(), respondedAt: null };
}

/**
 * The header value for a data request that names no view of the browser's (`currentMark`): a view
 * id of its own, marked as a navigation, so its server half is read against the load budget of the
 * route it loads, kept as the last preload for a navigation to its page to adopt. Null before the
 * report is registered.
 */
function preloadMark(input: RequestInfo | URL): Marked | null {
  const loads = dataRequestPage(input);
  if (current === null || loads === null) return null;
  const view = mintViewId();
  preloaded = { page: loads, view, request: dataRequest(input) };
  return { mark: viewMark(view, true), request: preloaded.request };
}

/** `response`, noting on `request` when it began; the promise the caller gets is the one `fetch` returned. */
function timed(response: Promise<Response>, request: DataRequest | null): Promise<Response> {
  if (request !== null) {
    void response.then(
      () => {
        request.respondedAt ??= performance.now();
      },
      () => undefined
    );
  }
  return response;
}

/**
 * Route the document's own data requests and form actions through one that names its view.
 * SvelteKit issues both through `window.fetch` as it stands at the call, so the wrapper reaches
 * them; a request that already names a view keeps its own.
 */
function wrapFetch(): void {
  const native = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    try {
      const marked = namesView(input, init) ? (currentMark(input) ?? preloadMark(input)) : null;
      if (marked !== null) {
        const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
        if (!headers.has(VIEW_HEADER)) {
          headers.set(VIEW_HEADER, marked.mark);
          return timed(native(input, { ...init, headers }), marked.request);
        }
      }
    } catch {
      // Without the header the server half mints its own id, and the two halves do not join.
    }
    return native(input, init);
  };
}

function beacon(half: ReturnType<typeof browserHalfOf>, endpoint: string): void {
  if (half.route === null) return;
  try {
    navigator.sendBeacon(endpoint, new Blob([JSON.stringify(half)], { type: 'application/json' }));
  } catch {
    // A failed send is dropped.
  }
}

function send(view: ViewState | null, endpoint: string): void {
  if (view === null || view.sent) return;
  view.sent = true;
  try {
    beacon(browserHalfOf(view, performance.now()), endpoint);
  } catch {
    // A failed send is dropped.
  }
}

/** Send the half of the view a navigation is leaving, as it stood when the navigation began. */
function sendLeaving(endpoint: string): void {
  const left = leaving;
  leaving = null;
  if (left === null || left.view.sent) return;
  left.view.sent = true;
  beacon(left.half, endpoint);
}

/** The promises the page data streams in, one level deep: the parts that fill in after. */
function streamed(data: unknown): Promise<unknown>[] {
  if (typeof data !== 'object' || data === null) return [];
  return Object.values(data).flatMap((value: unknown) =>
    typeof (value as { then?: unknown } | null)?.then === 'function' ? [Promise.resolve(value)] : []
  );
}

/** Mark the view finished once every part that fills in after has settled and the next frame painted it. */
function watchFinished(view: ViewState): void {
  const parts = streamed(page.data).map((part) => part.catch(() => undefined));
  void Promise.all([...parts, view.recorder.settled()]).then(() => {
    requestAnimationFrame(() => {
      if (view.finishedMs === null) view.finishedMs = view.recorder.elapsed();
    });
  });
}

function registerDocument(endpoint: string): void {
  const nav = navigationEntry();
  documentHidden = hiddenSpansAtRegistration(performance.now(), document.hidden, visibilityTimeline(), nav?.responseStart ?? 0);
  observe('largest-contentful-paint', (entries) => {
    const last = entries.at(-1);
    if (last !== undefined) lcpAt = last.startTime;
  });
  observe('resource', (entries) => {
    try {
      for (const entry of entries as PerformanceResourceTiming[]) {
        if (dataRequestPage(entry.name) !== null) dataEntries.push(entry);
      }
      dataEntries.splice(0, Math.max(0, dataEntries.length - MAX_DATA_ENTRIES));
    } catch {
      // A soft navigation without its entry times itself from the wrapper's marks.
    }
  });
  observe(
    'event',
    (entries) => {
      const view = current;
      if (view === null) return;
      for (const entry of entries as PerformanceEventTiming[]) {
        if (entry.interactionId > 0 && entry.startTime >= view.recorder.startedAt && view.interactions.length < MAX_INTERACTIONS) {
          view.interactions.push({ interactionId: entry.interactionId, duration: entry.duration });
        }
      }
    },
    { durationThreshold: EVENT_THRESHOLD_MS }
  );
  document.addEventListener('click', noteAsked, true);
  // A row-link row navigates from its own click handler, after the capture phase: its click is
  // read once that handler has taken it over.
  document.addEventListener('click', noteAsked);
  document.addEventListener('submit', noteAsked, true);
  window.addEventListener('popstate', noteAsked, true);
  document.addEventListener('visibilitychange', () => {
    const now = performance.now();
    softNav.visibilityChanged(now, document.hidden);
    if (asked !== null && asked.watch !== softNav) asked.watch.visibilityChanged(now, document.hidden);
    documentHidden?.visibilityChanged(now, document.hidden);
    if (document.hidden) {
      sendLeaving(endpoint);
      send(current, endpoint);
    }
  });
  window.addEventListener('pagehide', () => {
    sendLeaving(endpoint);
    send(current, endpoint);
  });
}

/**
 * Whether a navigation's `complete` rejected because a `beforeNavigate` handler cancelled it.
 * SvelteKit rejects it as well when a later navigation overtakes it, and that one goes on to enter
 * the view this one minted, so only a cancellation restores the view it would have left.
 */
export function cancelled(error: unknown): boolean {
  return error instanceof Error && error.message === 'navigation cancelled';
}

/**
 * The view a navigation enters, made current. A soft navigation ending on another page than the one
 * its view was minted for is a navigation of its own that SvelteKit started without `beforeNavigate`:
 * a link followed while another navigation is in flight overtakes it, and a redirect in a load moves
 * it. Its data request went out for a page the view does not show, so it named no view and its server
 * half holds an id of its own (`preloadMark`), which the page on screen adopts as its new view; every
 * later refresh and form action names that one, never the view of a page that never showed. That
 * view is dropped unsent: it has no time to show. ISS-86736
 */
function enteredView(view: ViewState | null, to: { route?: { id: string | null } | null; url: URL } | null | undefined): ViewState | null {
  if (view === null || !to?.url) return view;
  const entered = pageOf(to.url.pathname, to.url.search);
  if (view.navigation === 'soft' && view.recorder.enteredAt === null && view.page !== null && entered !== view.page) {
    view.sent = true;
    // A redirect keeps the start of the click that led to it; a navigation that overtook this one
    // starts at the person's later ask.
    const overtook = asked !== null && asked.at > view.recorder.startedAt ? asked : null;
    if (overtook !== null) softNav = overtook.watch;
    current = newView(mintViewId(), to.route?.id ?? null, to.url, 'soft', overtook?.at ?? view.recorder.startedAt);
    return current;
  }
  view.page = entered;
  return view;
}

/**
 * Note a person's ask for a page: a trusted primary click on a link in this document, a trusted
 * primary click a row-link row (`data-row-link`, the `rowLink` action) took over to navigate, a
 * trusted submit of a GET form into this document, or a history step. Whether SvelteKit follows it
 * is not known here; `enteredView` reads it only for a navigation that entered a page no
 * `beforeNavigate` saw.
 */
export function noteAsked(event: Event): void {
  try {
    if (!event.isTrusted) return;
    if (event.type === 'click' && !askedByClick(event as MouseEvent)) return;
    if (event.type === 'submit' && !askedBySubmit(event as SubmitEvent)) return;
    const now = performance.now();
    const watch = new VisibleStopwatch();
    watch.start(now, document.hidden);
    asked = { at: now, watch };
  } catch {
    // An ask not noted times an overtaking navigation from the one it overtook.
  }
}

/**
 * Whether a click asks for a page in this document. A link's click is read before any handler
 * prevents it (SvelteKit's own does, to route it); a row-link row's only once its handler has
 * prevented it, which it does exactly when it navigates, never for a click on a control inside it.
 */
function askedByClick(click: MouseEvent): boolean {
  if (click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false;
  const target = click.target instanceof Element ? click.target : null;
  const link = target?.closest('a[href]') ?? null;
  if (link !== null) {
    return !click.defaultPrevented && !link.hasAttribute('download') && (link.getAttribute('target') ?? '_self') === '_self';
  }
  return click.defaultPrevented && target?.closest('[data-row-link]') != null;
}

/** Whether a form submit asks for a page in this document: a GET form, as its submitter sends it, into this browsing context. */
function askedBySubmit(submit: SubmitEvent): boolean {
  const form = submit.target instanceof HTMLFormElement ? submit.target : null;
  if (form === null) return false;
  const submitter = submit.submitter ?? null;
  const method = submitter?.getAttribute('formmethod') ?? form.getAttribute('method') ?? 'get';
  const target = submitter?.getAttribute('formtarget') ?? form.getAttribute('target') ?? '_self';
  return method.toLowerCase() === 'get' && (target === '' || target === '_self');
}

/** Start the browser half. Must run during component init: call it from the root layout. */
export function registerScreenReport(options: ScreenReportOptions): void {
  const endpoint = options.endpoint ?? TELEMETRY_PATH;
  if (browser) {
    const nav = navigationEntry();
    const id = isViewId(options.view) ? options.view : mintViewId();
    current = newView(id, page.route.id, new URL(location.href), 'hard', nav === undefined ? 0 : documentStart(nav));
    setViewLookup(() => current?.recorder);
    registerDocument(endpoint);
    wrapFetch();
  }

  beforeNavigate(({ shallow, type, willUnload, to, complete }) => {
    // A shallow `goto` writes history state and loads nothing; a navigation that unloads the
    // document ends this view through `pagehide`.
    if ((shallow && type === 'goto') || willUnload) return;
    const previous = current;
    const now = performance.now();
    if (previous !== null && leaving === null) leaving = { view: previous, half: browserHalfOf(previous, now) };
    const next = newView(mintViewId(), to?.route.id ?? null, to?.url ?? null, 'soft', now);
    current = next;
    softNav.start(now, document.hidden);
    complete.catch((error: unknown) => {
      if (cancelled(error) && current === next && next.recorder.enteredAt === null) {
        current = leaving?.view ?? previous;
        leaving = null;
      }
    });
  });

  afterNavigate(({ type, to }) => {
    const view = enteredView(current, to);
    // SvelteKit drops its preload once a navigation commits: a later one loads afresh.
    preloaded = null;
    if (view === null) return;
    sendLeaving(endpoint);
    view.recorder.enteredAt = view.recorder.elapsed();
    view.shownAt = performance.now();
    if (type !== 'enter') view.showMs = softNavigationShowMs(softNav.elapsed(view.shownAt));
    watchFinished(view);
  });
}
// dry-copy-end
