// dry-copy: sveltekit/screen-report/timing-test — every copy of this region must match; `dev repo copies` checks it (DES-65431)
import { describe, expect, it } from 'vitest';
import {
  HiddenSpans,
  VisibleStopwatch,
  documentStart,
  hardLoadShowMs,
  hiddenSpansAtRegistration,
  interactionToNextPaint,
  loadPhases,
  serverTimings,
  softNavigationShowMs,
  softPhases,
  unseenMs
} from './timing';

describe('time to show', () => {
  it("is a hard load's LCP from the document's own start, less the time it spent hidden", () => {
    const hidden = new HiddenSpans([{ start: 100, end: 400 }]);
    expect(hardLoadShowMs(900, { startTime: 0, fetchStart: 0, responseStart: 80 }, hidden, 1000)).toBe(600);
  });

  it('starts after the redirects that led to the document', () => {
    expect(documentStart({ startTime: 0, fetchStart: 250 })).toBe(250);
    expect(documentStart({ startTime: 0, fetchStart: 0 })).toBe(0);
  });

  it('starts after a cross-origin redirect chain, whose redirect marks the browser zeroes', () => {
    const nav = { startTime: 0, fetchStart: 18_700, redirectStart: 0, redirectEnd: 0, responseStart: 18_900 };
    expect(documentStart(nav)).toBe(18_700);
    expect(hardLoadShowMs(19_200, nav, null, 20_000)).toBe(500);
  });

  it('is absent, never the redirect that led here, when the browser recorded no network marks', () => {
    const unmarked = { startTime: 0, fetchStart: 0, domainLookupStart: 0, connectEnd: 0, requestStart: 0, responseStart: 0 };
    expect(hardLoadShowMs(3061, unmarked, null, 4000)).toBeNull();
  });

  it('is absent, never zero, when the browser reported no LCP', () => {
    expect(hardLoadShowMs(null, { startTime: 0, fetchStart: 0, responseStart: 80 }, null, 1000)).toBeNull();
  });

  it("is a soft navigation's visible time from beforeNavigate to afterNavigate", () => {
    const watch = new VisibleStopwatch();
    watch.start(1000, false);
    watch.visibilityChanged(1100, true);
    watch.visibilityChanged(5100, false);
    expect(watch.elapsed(5200)).toBe(200);
  });

  it('is absent, never zero, for a soft navigation that entered its view within the tick it began', () => {
    expect(softNavigationShowMs(0)).toBeNull();
    expect(softNavigationShowMs(0.4)).toBeNull();
    expect(softNavigationShowMs(6.6)).toBe(7);
  });

  it('is timed from activation for a prerendered document, which loaded before anybody asked for it', () => {
    const prerendered = { startTime: 0, fetchStart: 2, responseStart: 556, activationStart: 29_700 };
    expect(hardLoadShowMs(30_184, prerendered, null, 31_000)).toBe(484);
  });

  it('counts a hidden stretch inside the prerender once', () => {
    const hidden = new HiddenSpans([{ start: 0, end: 10_000 }]);
    const prerendered = { startTime: 0, fetchStart: 0, responseStart: 80, activationStart: 29_700 };
    expect(unseenMs(prerendered, hidden, { start: 0, end: 30_000 }, 31_000)).toBe(29_700);
    expect(unseenMs({ startTime: 0, fetchStart: 0, activationStart: 0 }, hidden, { start: 0, end: 30_000 }, 31_000)).toBe(10_000);
  });

  it('bills a document opened out of sight from its first byte as hidden', () => {
    expect(hiddenSpansAtRegistration(500, true, null, 80).within({ start: 0, end: 500 }, 500)).toBe(420);
  });
});

describe('loadPhases', () => {
  const nav = {
    startTime: 0,
    fetchStart: 18_700,
    domainLookupStart: 18_710,
    connectEnd: 18_950,
    requestStart: 18_960,
    responseStart: 19_072
  };

  it('names where a hard load reached through a redirect chain spent its time', () => {
    expect(loadPhases(nav, 19_452, null, 20_000)).toEqual({ wait_ms: 18_700, connect_ms: 240, ttfb_ms: 112, render_ms: 380 });
  });

  it('is zero for a navigation nothing led to, over a reused connection', () => {
    const direct = { startTime: 0, fetchStart: 0, domainLookupStart: 0, connectEnd: 0, requestStart: 4, responseStart: 90 };
    expect(loadPhases(direct, 300, null, 400)).toEqual({ wait_ms: 0, connect_ms: null, ttfb_ms: 86, render_ms: 210 });
  });

  it('puts nothing of a prerendered document before its activation in any phase', () => {
    const prerendered = { ...nav, activationStart: 29_700 };
    expect(loadPhases(prerendered, 30_184, null, 31_000)).toEqual({ wait_ms: 0, connect_ms: 0, ttfb_ms: 0, render_ms: 484 });
  });

  it('has no render phase without an LCP, and leaves out the time the document spent hidden', () => {
    const hidden = new HiddenSpans([{ start: 1000, end: 11_000 }]);
    expect(loadPhases(nav, null, hidden, 20_000)).toEqual({ wait_ms: 8700, connect_ms: 240, ttfb_ms: 112, render_ms: null });
  });
});

describe('softPhases', () => {
  it("names where a soft navigation's time went: before its request left, its server, the response's travel, the render", () => {
    const request = { sentAt: 1_030, responseStart: 1_275, responseEnd: 2_800 };
    expect(softPhases(1_000, request, 2_955, null, 3_000)).toEqual({ wait_ms: 30, ttfb_ms: 245, transfer_ms: 1_525, render_ms: 155 });
  });

  it('puts the whole of a navigation in render when the preload it adopted had already answered', () => {
    const preload = { sentAt: 400, responseStart: 520, responseEnd: 560 };
    expect(softPhases(1_000, preload, 1_090, null, 1_100)).toEqual({ wait_ms: 0, ttfb_ms: 0, transfer_ms: 0, render_ms: 90 });
  });

  it('times a preload still in flight from the navigation it became', () => {
    const preload = { sentAt: 900, responseStart: 1_200, responseEnd: 1_210 };
    expect(softPhases(1_000, preload, 1_300, null, 1_400)).toEqual({ wait_ms: 0, ttfb_ms: 200, transfer_ms: 10, render_ms: 90 });
  });

  it('has no transfer for a response that streamed past the view entering, and renders from its first byte', () => {
    const streamed = { sentAt: 1_010, responseStart: 1_200, responseEnd: 4_000 };
    expect(softPhases(1_000, streamed, 1_350, null, 5_000)).toEqual({ wait_ms: 10, ttfb_ms: 190, transfer_ms: null, render_ms: 150 });
  });

  it('has no transfer without a last byte, and leaves out the time the document spent hidden', () => {
    const hidden = new HiddenSpans([{ start: 1_100, end: 1_150 }]);
    const request = { sentAt: 1_010, responseStart: 1_300, responseEnd: null };
    expect(softPhases(1_000, request, 1_400, hidden, 1_500)).toEqual({ wait_ms: 10, ttfb_ms: 240, transfer_ms: null, render_ms: 100 });
  });

  it('has neither ttfb nor transfer where no response mark was recorded', () => {
    const request = { sentAt: 1_010, responseStart: null, responseEnd: null };
    expect(softPhases(1_000, request, 1_400, null, 1_500)).toEqual({ wait_ms: 10, ttfb_ms: null, transfer_ms: null, render_ms: null });
  });
});

describe('serverTimings', () => {
  const entry = (name: string, duration = 0, description = '') => ({ name, duration, description });

  it('keeps the allow-listed entries a document sent, each with its duration and description', () => {
    const entries = [entry('session', 16.4, 'platform'), entry('app', 41.6), entry('isolate', 0, 'cold'), entry('db', 9, 'pg')];
    expect(serverTimings(entries)).toEqual({
      session: { ms: 16, desc: 'platform' },
      app: { ms: 42, desc: null },
      isolate: { ms: null, desc: 'cold' }
    });
  });

  it('keeps the first of a repeated name, and no description that is not a short token', () => {
    const entries = [
      entry('session', 3, 'memory'),
      entry('session', 90, 'platform'),
      entry('app', 5, 'a b'),
      entry('isolate', 0, 'x'.repeat(33))
    ];
    expect(serverTimings(entries)).toEqual({
      session: { ms: 3, desc: 'memory' },
      app: { ms: 5, desc: null },
      isolate: { ms: null, desc: null }
    });
  });

  it('is null where the document sent none of them, or the browser keeps no list', () => {
    expect(serverTimings([entry('cfRequestDuration', 12)])).toBeNull();
    expect(serverTimings([])).toBeNull();
    expect(serverTimings(undefined)).toBeNull();
  });
});

describe('interactionToNextPaint', () => {
  it('is the slowest interaction, each read at its slowest event', () => {
    expect(
      interactionToNextPaint([
        { interactionId: 1, duration: 40 },
        { interactionId: 1, duration: 120 },
        { interactionId: 2, duration: 80 },
        { interactionId: 0, duration: 900 }
      ])
    ).toBe(120);
  });

  it('skips the single slowest per fifty interactions', () => {
    const entries = Array.from({ length: 50 }, (_, i) => ({ interactionId: i + 1, duration: i === 0 ? 2000 : 100 }));
    expect(interactionToNextPaint(entries)).toBe(100);
  });

  it('counts every interaction the browser counted toward the fifty, not only the slow ones observed', () => {
    const slow = [300, 200, 100].map((duration, i) => ({ interactionId: i + 1, duration }));
    expect(interactionToNextPaint(slow)).toBe(300);
    expect(interactionToNextPaint(slow, 120)).toBe(100);
    expect(interactionToNextPaint(slow, 1)).toBe(300);
  });

  it('is absent with no interaction', () => {
    expect(interactionToNextPaint([])).toBeNull();
  });
});
// dry-copy-end
