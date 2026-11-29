// dry-copy: sveltekit/screen-report/timing — every copy of this region must match; `dev repo copies` checks it (DES-65431)
/**
 * The arithmetic of a screen view's timing, over browser-free shapes so it is testable without a
 * document. `browser.ts` holds the observers that feed it.
 *
 * - Time to show: LCP for a hard load, timed from the document's own request, less the time the
 *   document spent hidden or prerendering, and none where the browser recorded no network marks to time it from; for a soft navigation, which has no LCP, `beforeNavigate` to
 *   `afterNavigate` less the time the tab spent hidden. A soft navigation that loaded nothing has
 *   no time to show at all, never a zero.
 * - INP: the slowest interaction of the view, skipping one per fifty interactions, as the metric
 *   is defined. The fifty count every interaction of the view (the browser's `interactionCount`
 *   across it, where it keeps one), not only the slow ones an observer with a duration floor sees.
 * - The finished-loading mark: when every part that fills in after has rendered.
 *
 * THE HIDDEN-TIME ACCOUNTING came from the retired `pageTiming.ts` (`sveltekit/page-timing`) and
 * now lives only here. A backgrounded tab is throttled and its navigation suspended, so the wall
 * clock across it measures a wait no person sat through; a hard load's totals and a soft
 * navigation's both subtract it. A prerendered document (the address bar's or a speculation rule's)
 * loads before anybody asked for it and paints when it is shown, so a hard load's time before its
 * `activationStart` is subtracted the same way (`unseenMs`).
 */

/** A half-open [start, end) window on the `performance.now()` clock. */
export interface Span {
  start: number;
  end: number;
}

/** Elapsed time since `start`, excluding every stretch the document spent hidden. */
export class VisibleStopwatch {
  private startedAt = 0;
  private hiddenMs = 0;
  private hiddenSince: number | null = null;

  start(now: number, hidden: boolean): void {
    this.startedAt = now;
    this.hiddenMs = 0;
    this.hiddenSince = hidden ? now : null;
  }

  visibilityChanged(now: number, hidden: boolean): void {
    if (hidden) {
      this.hiddenSince ??= now;
    } else if (this.hiddenSince !== null) {
      this.hiddenMs += now - this.hiddenSince;
      this.hiddenSince = null;
    }
  }

  elapsed(now: number): number {
    const hidden = this.hiddenMs + (this.hiddenSince === null ? 0 : now - this.hiddenSince);
    return Math.max(0, now - this.startedAt - hidden);
  }
}

/** The stretches this document has spent hidden, for timing a hard load. */
export class HiddenSpans {
  private readonly closed: Span[];
  private hiddenSince: number | null;

  constructor(closed: Span[] = [], hiddenSince: number | null = null) {
    this.closed = [...closed];
    this.hiddenSince = hiddenSince;
  }

  visibilityChanged(now: number, hidden: boolean): void {
    if (hidden) {
      this.hiddenSince ??= now;
    } else if (this.hiddenSince !== null) {
      this.closed.push({ start: this.hiddenSince, end: now });
      this.hiddenSince = null;
    }
  }

  /** Hidden time inside `window`, read at `now`: a stretch still running counts up to it. */
  within(window: Span, now: number): number {
    return busyMs(this.spans(now), window);
  }

  /** Every hidden stretch, read at `now`: a stretch still running ends at it. */
  spans(now: number): Span[] {
    const open = this.hiddenSince === null ? [] : [{ start: this.hiddenSince, end: now }];
    return [...this.closed, ...open];
  }
}

/** A `visibility-state` performance entry, as far as the arithmetic reads it. */
export interface VisibilityStateEntry {
  name: string;
  startTime: number;
}

/**
 * How long the document had already spent hidden when timing registered. Where the browser keeps
 * `visibility-state` entries (Chromium) they are the timeline; elsewhere a document still hidden
 * when its scripts run is taken as hidden from its first byte.
 */
export function hiddenSpansAtRegistration(
  now: number,
  hidden: boolean,
  timeline: VisibilityStateEntry[] | null,
  firstByteAt: number
): HiddenSpans {
  if (timeline !== null && timeline.length > 0) {
    const closed: Span[] = [];
    let hiddenSince: number | null = null;
    for (const entry of [...timeline].sort((a, b) => a.startTime - b.startTime)) {
      if (entry.name === 'hidden') {
        hiddenSince ??= entry.startTime;
      } else if (hiddenSince !== null) {
        closed.push({ start: hiddenSince, end: entry.startTime });
        hiddenSince = null;
      }
    }
    const spans = new HiddenSpans(closed, hiddenSince);
    spans.visibilityChanged(now, hidden);
    return spans;
  }
  return new HiddenSpans([], hidden ? Math.min(firstByteAt, now) : null);
}

/** Total time covered by `spans` inside `window`, counting overlapping spans once. */
export function busyMs(spans: Span[], window: Span): number {
  const clipped = spans
    .map((s) => ({ start: Math.max(s.start, window.start), end: Math.min(s.end, window.end) }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start);

  let total = 0;
  let openedAt = 0;
  let closesAt = -1;
  for (const span of clipped) {
    if (span.start > closesAt) {
      if (closesAt > openedAt) total += closesAt - openedAt;
      openedAt = span.start;
      closesAt = span.end;
    } else if (span.end > closesAt) {
      closesAt = span.end;
    }
  }
  if (closesAt > openedAt) total += closesAt - openedAt;
  return Math.round(total);
}

/** A navigation entry, as far as the arithmetic reads it. */
export interface DocumentEntry {
  startTime: number;
  fetchStart: number;
  /** When a prerendered document was shown; 0 or absent for one that was not prerendered. */
  activationStart?: number;
}

/**
 * The time inside `window` nobody saw the document: the stretches it spent hidden and, for a
 * prerendered one, everything before its `activationStart`, counted once where they overlap. The
 * address bar prerenders a url it is confident will be entered, so a document can have fetched and
 * finished loading long before it is shown, and its LCP is the paint at activation; timed from its
 * own start it would bill the typing as the screen's render. ISS-192772
 */
export function unseenMs(nav: DocumentEntry, hidden: HiddenSpans | null, window: Span, now: number): number {
  const hiddenSpans = hidden?.spans(now) ?? [];
  const activation = nav.activationStart ?? 0;
  const prerendered = activation > nav.startTime ? [{ start: nav.startTime, end: activation }] : [];
  return busyMs([...hiddenSpans, ...prerendered], window);
}

/**
 * Where this document's own load begins: `fetchStart`, which the browser records before it fetches
 * the resource a redirect chain ends at. Everything before it (the redirecting requests, the
 * previous document's unload) is the cost of whatever led here, not of this document. A redirect's
 * own `redirectStart` and `redirectEnd` cannot say so: the browser zeroes both when any hop is
 * cross-origin, the very chain whose hops cost most. ISS-80761
 */
export function documentStart(nav: DocumentEntry): number {
  return nav.fetchStart > nav.startTime ? nav.fetchStart : nav.startTime;
}

/** A navigation entry's phase marks, as far as `loadPhases` reads them. */
export interface PhaseEntry extends DocumentEntry {
  domainLookupStart: number;
  connectEnd: number;
  requestStart: number;
  responseStart: number;
}

/**
 * Where a hard load's time went, so a slow one names its slow hop. Each is a visible duration in
 * milliseconds, null where the browser did not record both of its marks. Past the wait they cover
 * time to show, less the cache lookup and the gap before the request, which are next to nothing.
 *
 * - `wait_ms`: navigation start to `fetchStart`, the redirects and the previous document's unload
 *   that led here (`documentStart`), which time to show leaves out.
 * - `connect_ms`: DNS, TCP and TLS for the document (`domainLookupStart` to `connectEnd`); zero on
 *   a reused connection.
 * - `ttfb_ms`: the document request's wait for its first byte (`requestStart` to `responseStart`):
 *   the server's load and the round trip.
 * - `render_ms`: the first byte to the largest contentful paint, the document's download included,
 *   since a streamed page paints before its last byte; null with no LCP.
 */
export interface LoadPhases {
  wait_ms: number | null;
  connect_ms: number | null;
  ttfb_ms: number | null;
  render_ms: number | null;
}

/** A hard load's phases, each less the time inside it nobody saw the document (`unseenMs`). */
export function loadPhases(nav: PhaseEntry, lcpAt: number | null, hidden: HiddenSpans | null, now: number): LoadPhases {
  // A mark the browser did not record reads 0; the navigation start and `fetchStart` are always recorded.
  const recorded = (mark: number): number | null => (mark > 0 ? mark : null);
  const phase = (start: number | null, end: number | null): number | null =>
    start === null || end === null || end < start ? null : clamp(end - start - unseenMs(nav, hidden, { start, end }, now));
  return {
    wait_ms: phase(nav.startTime, nav.fetchStart),
    connect_ms: phase(recorded(nav.domainLookupStart), recorded(nav.connectEnd)),
    ttfb_ms: phase(recorded(nav.requestStart), recorded(nav.responseStart)),
    render_ms: phase(recorded(nav.responseStart), lcpAt)
  };
}

/**
 * A soft navigation's own data request (`__data.json`, or the preload SvelteKit reused as its load),
 * each mark on the `performance.now()` clock: when it went on the wire, its first byte and its last.
 * A mark is null where neither the request's resource entry nor the `fetch` that sent it recorded it.
 */
export interface DataRequestMarks {
  sentAt: number;
  responseStart: number | null;
  responseEnd: number | null;
}

/**
 * Where a soft navigation's time went, so a slow one names its slow hop as a hard load does
 * (`LoadPhases`). Each is a visible duration in milliseconds over `beforeNavigate` to
 * `afterNavigate`, a mark before the navigation began read as its start, so a preload that had
 * already answered puts the whole of it in render; null where a mark is missing.
 *
 * - `wait_ms`: `beforeNavigate` to the data request going on the wire: the browser's own work and
 *   its queue before the request left.
 * - `ttfb_ms`: the request to its first byte: the server's load and the round trip.
 * - `transfer_ms`: the first byte to the last: the response travelling back. Null where the last
 *   byte came after the view was entered, a response that streamed its later parts, since the
 *   navigation went on once its first part arrived.
 * - `render_ms`: the data in hand (the last byte, or the first for a streamed response) to
 *   `afterNavigate`: the universal loads and the swap of components.
 */
export interface SoftPhases {
  wait_ms: number | null;
  ttfb_ms: number | null;
  transfer_ms: number | null;
  render_ms: number | null;
}

/** A soft navigation's phases between `startedAt` and `enteredAt`, each less the time the document spent hidden inside it. */
export function softPhases(
  startedAt: number,
  request: DataRequestMarks,
  enteredAt: number,
  hidden: HiddenSpans | null,
  now: number
): SoftPhases {
  const within = (mark: number | null): number | null => (mark === null ? null : Math.min(Math.max(mark, startedAt), enteredAt));
  const phase = (start: number | null, end: number | null): number | null =>
    start === null || end === null || end < start ? null : clamp(end - start - (hidden?.within({ start, end }, now) ?? 0));
  const sent = within(request.sentAt);
  const first = within(request.responseStart);
  const streamed = request.responseEnd !== null && request.responseEnd > enteredAt;
  const last = streamed ? null : within(request.responseEnd);
  return {
    wait_ms: phase(startedAt, sent),
    ttfb_ms: phase(sent, first),
    transfer_ms: phase(first, last),
    render_ms: phase(last ?? first, enteredAt)
  };
}

/** A `Server-Timing` entry on the navigation entry (`PerformanceServerTiming`), as far as `serverTimings` reads it. */
export interface ServerTimingEntry {
  name: string;
  duration: number;
  description: string;
}

/**
 * The `Server-Timing` entries a hard load reports, and no other: what the server answered the
 * session from (`session`), the server's own time from its hook's entry to the response it returned
 * (`app`), and whether the request started a fresh isolate (`isolate`, `cold` or `warm`). The list
 * is bounded so a header nobody chose cannot widen the report.
 */
export const SERVER_TIMING_NAMES = ['session', 'app', 'isolate'] as const;

export type ServerTimingName = (typeof SERVER_TIMING_NAMES)[number];

/**
 * One reported entry: its duration in whole ms, null where the entry named none (the API reads an
 * absent `dur` as zero, so a zero is no reading), and its description, null where it named none or
 * one that is not a short token.
 */
export interface ServerTiming {
  ms: number | null;
  desc: string | null;
}

export type ServerTimings = Partial<Record<ServerTimingName, ServerTiming>>;

const SERVER_TIMING_DESC = /^[A-Za-z0-9_.-]{1,32}$/;

/** A reported entry's description: a short token, or null. */
export function serverTimingDesc(value: unknown): string | null {
  return typeof value === 'string' && SERVER_TIMING_DESC.test(value) ? value : null;
}

/** A reported entry's duration: whole ms above zero, or null. */
export function serverTimingMs(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : null;
}

/**
 * The allow-listed `Server-Timing` entries of a hard load's document response, the first of each
 * name; null where it sent none of them (a browser that keeps no `serverTiming`, a server that sends
 * none, a cross-origin document without `Timing-Allow-Origin`).
 */
export function serverTimings(entries: readonly ServerTimingEntry[] | undefined): ServerTimings | null {
  const kept: ServerTimings = {};
  for (const entry of entries ?? []) {
    const name = SERVER_TIMING_NAMES.find((allowed) => allowed === entry.name);
    if (name === undefined || kept[name] !== undefined) continue;
    kept[name] = { ms: serverTimingMs(entry.duration), desc: serverTimingDesc(entry.description) };
  }
  return Object.keys(kept).length === 0 ? null : kept;
}

/** A navigation entry, as far as time to show reads it. */
export interface ShowEntry extends DocumentEntry {
  responseStart: number;
}

/**
 * A hard load's time to show: its largest contentful paint, from the document's own start
 * (`documentStart`), less the time inside it nobody saw the document: hidden, or prerendering
 * before its activation (`unseenMs`). Null, an absent number and never a zero, where
 * the browser reported no LCP (Safari before 26, a page painting nothing contentful), and where it
 * recorded no `responseStart`: an entry without network marks (Safari, reached through a
 * cross-origin redirect) reads `fetchStart` 0 too, so the document's own start is unknown and timing
 * from navigation start would count the redirects that led here as this screen's cost. ISS-135686
 */
export function hardLoadShowMs(lcpAt: number | null, nav: ShowEntry, hidden: HiddenSpans | null, now: number): number | null {
  if (lcpAt === null || nav.responseStart <= 0) return null;
  const start = documentStart(nav);
  if (lcpAt < start) return null;
  return clamp(lcpAt - start - unseenMs(nav, hidden, { start, end: lcpAt }, now));
}

/**
 * A soft navigation's time to show: its visible time from `beforeNavigate` to `afterNavigate`. Null
 * where that rounds to nothing: a navigation that entered its view within the tick it began awaited
 * no request and no render (a form action's result applied to the page it was posted from), so it
 * loaded nothing to time, and a zero would count toward the screen's budget as a view shown at once.
 */
export function softNavigationShowMs(visibleMs: number): number | null {
  const ms = clamp(visibleMs);
  return ms > 0 ? ms : null;
}

/** An `event` timing entry, as far as INP reads it. */
export interface InteractionEntry {
  interactionId: number;
  duration: number;
}

/**
 * Interaction to Next Paint over one view: the longest interaction, where an interaction's latency
 * is its slowest event, skipping the single longest per fifty interactions. `interactionCount` is
 * how many interactions the view had in all, entries or not (an observer with a duration floor sees
 * only the slow ones); null where the browser keeps no count, and the entries are then the count.
 * Null with no entries.
 */
export function interactionToNextPaint(entries: InteractionEntry[], interactionCount: number | null = null): number | null {
  const longest = new Map<number, number>();
  for (const entry of entries) {
    if (entry.interactionId > 0) {
      longest.set(entry.interactionId, Math.max(longest.get(entry.interactionId) ?? 0, entry.duration));
    }
  }
  if (longest.size === 0) return null;
  const sorted = [...longest.values()].sort((a, b) => b - a);
  const total = Math.max(sorted.length, interactionCount ?? 0);
  const skip = Math.min(sorted.length - 1, Math.floor(total / 50));
  return clamp(sorted[skip] ?? 0);
}

export function clamp(ms: number): number {
  return Number.isFinite(ms) && ms > 0 ? Math.round(ms) : 0;
}
// dry-copy-end
