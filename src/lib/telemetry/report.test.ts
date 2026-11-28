// dry-copy: sveltekit/screen-report/report-test — every copy of this region must match; `dev repo copies` checks it (DES-65431)
import { describe, expect, it, vi } from 'vitest';
import { decodeLogs } from './otlp.test.decode';
import { MAX_CALLS, type RecordedCall } from './recorder';
import { LostHalves, peaksOfCalls, postReport, reportAttributes, sanitizeBrowserHalf, type ReportHalf } from './report';

const VIEW = 'sv_0123456789abcdef0123456789abcdef';

function call(part: string, overrides: Partial<RecordedCall> = {}): RecordedCall {
  return { operation: 'op', part, start_ms: 1, end_ms: 2, status: 200, bytes: 10, waited: false, queries_counted: true, ...overrides };
}

const browserHalf = {
  half: 'browser',
  view: VIEW,
  route: '/issues/[id]',
  calls: [call('poll:status'), call('poll:status')],
  dropped_calls: 0,
  polls: { status: 2 },
  poll_peaks: { status: 1 },
  timing: { navigation: 'soft', show_ms: 120, inp_ms: null, finished_ms: 300 },
  release: '0.3.96'
};

describe('sanitizeBrowserHalf', () => {
  it('keeps a well-formed half', () => {
    expect(sanitizeBrowserHalf(browserHalf)).toEqual(browserHalf);
  });

  it('refuses a half that is not a browser half of a minted view', () => {
    expect(sanitizeBrowserHalf({ ...browserHalf, half: 'server' })).toBeNull();
    expect(sanitizeBrowserHalf({ ...browserHalf, view: 'mine' })).toBeNull();
    expect(sanitizeBrowserHalf({ ...browserHalf, timing: { navigation: 'teleport' } })).toBeNull();
    expect(sanitizeBrowserHalf('[]')).toBeNull();
  });

  it('copies field by field, so nothing a client adds survives', () => {
    const half = sanitizeBrowserHalf({ ...browserHalf, app: 'forged', budget: { showMs: 99999 }, calls: [{ ...call('load'), extra: 1 }] });
    expect(half).not.toHaveProperty('app');
    expect(half).not.toHaveProperty('budget');
    expect(half?.calls[0]).not.toHaveProperty('extra');
  });

  it("keeps the browser's webdriver claim only as true, and never a mark the server stamps", () => {
    expect(sanitizeBrowserHalf({ ...browserHalf, webdriver: true })?.webdriver).toBe(true);
    expect(sanitizeBrowserHalf({ ...browserHalf, webdriver: 'yes' })).not.toHaveProperty('webdriver');
    const forged = sanitizeBrowserHalf({ ...browserHalf, automated: 'user-agent', agent: 'deadbeef', asn: 7922, as_org: 'Comcast' });
    expect(forged).not.toHaveProperty('automated');
    expect(forged).not.toHaveProperty('agent');
    expect(forged).not.toHaveProperty('asn');
    expect(forged).not.toHaveProperty('as_org');
  });

  it('drops a call that names no operation and turns nonsense numbers into nulls', () => {
    const half = sanitizeBrowserHalf({
      ...browserHalf,
      calls: [{ part: 'load', start_ms: 1 }, call('load', { status: 42, end_ms: -5 })]
    });
    expect(half?.calls).toEqual([call('load', { status: null, end_ms: null })]);
  });

  it("keeps a hard load's phases and a soft navigation's, each its own navigation's fields alone", () => {
    const phases = { wait_ms: 18_700, connect_ms: 240, ttfb_ms: 112, transfer_ms: 90, render_ms: 380 };
    const hard = { ...browserHalf, timing: { ...browserHalf.timing, navigation: 'hard', phases: { ...phases, render_ms: -1, extra: 1 } } };
    expect(sanitizeBrowserHalf(hard)?.timing?.phases).toEqual({ wait_ms: 18_700, connect_ms: 240, ttfb_ms: 112, render_ms: null });
    const soft = sanitizeBrowserHalf({ ...browserHalf, timing: { ...browserHalf.timing, phases: { ...phases, extra: 1 } } });
    expect(soft?.timing?.phases).toEqual({ wait_ms: 18_700, ttfb_ms: 112, transfer_ms: 90, render_ms: 380 });
    expect(sanitizeBrowserHalf({ ...hard, timing: { ...hard.timing, phases: undefined } })?.timing).not.toHaveProperty('phases');
    expect(sanitizeBrowserHalf(browserHalf)?.timing).not.toHaveProperty('phases');
  });

  it("keeps a hard load's allow-listed server timings, field by field, and none a soft navigation posts", () => {
    const server = { session: { ms: 16, desc: 'platform' }, app: { ms: 42, desc: null }, isolate: { ms: null, desc: 'cold' } };
    const posted = {
      session: { ms: 16.4, desc: 'platform', extra: 1 },
      app: { ms: 42, desc: 'has space' },
      isolate: { ms: -3, desc: 'cold' },
      db: { ms: 9, desc: 'pg' }
    };
    const hard = { ...browserHalf, timing: { ...browserHalf.timing, navigation: 'hard', server: posted } };
    expect(sanitizeBrowserHalf(hard)?.timing?.server).toEqual(server);
    expect(sanitizeBrowserHalf({ ...browserHalf, timing: { ...browserHalf.timing, server } })?.timing).not.toHaveProperty('server');
    expect(sanitizeBrowserHalf({ ...hard, timing: { ...hard.timing, server: { db: { ms: 9 } } } })?.timing).not.toHaveProperty('server');
  });

  it('keeps at most MAX_CALLS and counts the rest as dropped', () => {
    const half = sanitizeBrowserHalf({ ...browserHalf, calls: Array.from({ length: MAX_CALLS + 7 }, () => call('load')) });
    expect(half?.calls).toHaveLength(MAX_CALLS);
    expect(half?.dropped_calls).toBe(7);
  });
});

describe('the record monitoring reads', () => {
  const server: ReportHalf = {
    half: 'server',
    view: VIEW,
    route: '/issues/[id]',
    calls: [call('load'), call('load', { waited: true }), call('later:comments'), call('later:comments'), call('later:users')],
    dropped_calls: 1,
    polls: {},
    request: 'document'
  };

  it('carries the keys its rules read, each half only what it made', () => {
    const attributes = Object.fromEntries(
      reportAttributes({ ...server, app: 'idempotent', repo: 'mbryzek/idempotent' }, peaksOfCalls(server)).map((a) => [a.key, a.value])
    );
    expect(attributes).toEqual({
      'screen.report': 'server',
      'screen.repo': 'mbryzek/idempotent',
      'screen.app': 'idempotent',
      'screen.route': '/issues/[id]',
      'screen.view': VIEW,
      'screen.navigation': 'hard',
      'screen.load.calls': 2,
      'screen.load.waits': 1,
      'screen.later.max_calls': 2,
      'screen.poll.max_calls': 0,
      'screen.poll.count': 0,
      'screen.poll.refresh.count': 0,
      'screen.calls': 6
    });
  });

  it("carries the refresh's ticks apart, and every poll's ticks as one array a rule unrolls", () => {
    const polled = {
      ...server,
      polls: { refresh: 2, status: 40, idle: 0 },
      app: 'idempotent',
      repo: 'mbryzek/idempotent'
    };
    const attributes = Object.fromEntries(reportAttributes(polled, peaksOfCalls(polled)).map((a) => [a.key, a.value]));
    expect(attributes['screen.poll.count']).toBe(42);
    expect(attributes['screen.poll.refresh.count']).toBe(2);
    expect(JSON.parse(String(attributes['screen.polls']))).toEqual([
      { poll: 'refresh', ticks: 2 },
      { poll: 'status', ticks: 40 }
    ]);
    const quiet = { ...polled, polls: {} };
    expect(reportAttributes(quiet, peaksOfCalls(quiet)).map((a) => a.key)).not.toContain('screen.polls');
  });

  it('carries the client round trip only where one was measured', () => {
    const stamped = { ...server, app: 'idempotent', repo: 'mbryzek/idempotent' };
    const keys = (half: typeof stamped) => reportAttributes(half, peaksOfCalls(half)).map((a) => a.key);
    expect(keys(stamped)).not.toContain('screen.client_rtt_ms');
    const far = reportAttributes({ ...stamped, client_rtt_ms: 753 }, peaksOfCalls(stamped));
    expect(far.find((a) => a.key === 'screen.client_rtt_ms')?.value).toBe(753);
  });

  it("carries the client's marks only where the server stamped them", () => {
    const stamped = { ...server, app: 'idempotent', repo: 'mbryzek/idempotent' };
    const keys = (half: typeof stamped) => reportAttributes(half, peaksOfCalls(half)).map((a) => a.key);
    expect(keys(stamped)).not.toContain('screen.client.automated');
    expect(keys(stamped)).not.toContain('screen.client.agent');
    const marked = Object.fromEntries(
      reportAttributes({ ...stamped, automated: 'webdriver', agent: '0a1b2c3d', webdriver: true }, peaksOfCalls(stamped)).map((a) => [
        a.key,
        a.value
      ])
    );
    expect(marked['screen.client.automated']).toBe('webdriver');
    expect(marked['screen.client.agent']).toBe('0a1b2c3d');
    expect(Object.keys(marked)).not.toContain('screen.webdriver');
    expect(keys(stamped)).not.toContain('screen.client.asn');
    const network = Object.fromEntries(
      reportAttributes({ ...stamped, asn: 16509, as_org: 'Amazon.com, Inc.' }, peaksOfCalls(stamped)).map((a) => [a.key, a.value])
    );
    expect(network['screen.client.asn']).toBe(16509);
    expect(network['screen.client.as_org']).toBe('Amazon.com, Inc.');
  });

  it("carries a hard load's phases, each only where the browser recorded it", () => {
    const browser: ReportHalf = {
      half: 'browser',
      view: VIEW,
      route: '/login',
      calls: [],
      dropped_calls: 0,
      polls: {},
      timing: {
        navigation: 'hard',
        show_ms: 900,
        inp_ms: null,
        finished_ms: null,
        phases: { wait_ms: 18_700, connect_ms: 240, ttfb_ms: 112, render_ms: null }
      }
    };
    const attributes = reportAttributes({ ...browser, app: 'account', repo: 'playbook-systems/account' }, peaksOfCalls(browser));
    const phases = Object.fromEntries(attributes.filter((a) => a.key.startsWith('screen.phase.')).map((a) => [a.key, a.value]));
    expect(phases).toEqual({ 'screen.phase.wait_ms': 18_700, 'screen.phase.connect_ms': 240, 'screen.phase.ttfb_ms': 112 });
  });

  it("carries a soft navigation's phases, transfer in place of connect", () => {
    const browser: ReportHalf = {
      half: 'browser',
      view: VIEW,
      route: '/videos/[id]',
      calls: [],
      dropped_calls: 0,
      polls: {},
      timing: {
        navigation: 'soft',
        show_ms: 1955,
        inp_ms: null,
        finished_ms: null,
        phases: { wait_ms: 30, ttfb_ms: 245, transfer_ms: 1_525, render_ms: 155 }
      }
    };
    const attributes = reportAttributes({ ...browser, app: 'smrt', repo: 'playbook-systems/smrt' }, peaksOfCalls(browser));
    const phases = Object.fromEntries(attributes.filter((a) => a.key.startsWith('screen.phase.')).map((a) => [a.key, a.value]));
    expect(phases).toEqual({
      'screen.phase.wait_ms': 30,
      'screen.phase.ttfb_ms': 245,
      'screen.phase.transfer_ms': 1_525,
      'screen.phase.render_ms': 155
    });
  });

  it("carries a hard load's server timings as screen.server attributes, each only where the entry carried it", () => {
    const browser: ReportHalf = {
      half: 'browser',
      view: VIEW,
      route: '/login',
      calls: [],
      dropped_calls: 0,
      polls: {},
      timing: {
        navigation: 'hard',
        show_ms: 900,
        inp_ms: null,
        finished_ms: null,
        server: { session: { ms: 16, desc: 'platform' }, app: { ms: 42, desc: null }, isolate: { ms: null, desc: 'cold' } }
      }
    };
    const attributes = reportAttributes({ ...browser, app: 'build', repo: 'mbryzek/build' }, peaksOfCalls(browser));
    const server = Object.fromEntries(attributes.filter((a) => a.key.startsWith('screen.server.')).map((a) => [a.key, a.value]));
    expect(server).toEqual({
      'screen.server.session_ms': 16,
      'screen.server.session': 'platform',
      'screen.server.app_ms': 42,
      'screen.server.isolate': 'cold'
    });
  });

  it('names the release the half was built as, and nothing for a build no release made', () => {
    const stamped = { ...server, app: 'idempotent', repo: 'mbryzek/idempotent' };
    const release = (half: typeof stamped) => reportAttributes(half, peaksOfCalls(half)).find((a) => a.key === 'screen.release');
    expect(release(stamped)).toBeUndefined();
    expect(release({ ...stamped, release: '0.3.96' })?.value).toBe('0.3.96');
  });

  it('keeps the release a browser half names, and drops one that is not a name', () => {
    expect(sanitizeBrowserHalf(browserHalf)?.release).toBe('0.3.96');
    expect(sanitizeBrowserHalf({ ...browserHalf, release: '' })).not.toHaveProperty('release');
    expect(sanitizeBrowserHalf({ ...browserHalf, release: 96 })).not.toHaveProperty('release');
    expect(sanitizeBrowserHalf({ ...browserHalf, release: undefined })).not.toHaveProperty('release');
  });

  it('reads a poll per tick', () => {
    const half = sanitizeBrowserHalf(browserHalf);
    expect(half === null ? null : peaksOfCalls(half)).toEqual({ later: 0, poll: 1 });
  });
});

describe('peaksOfCalls', () => {
  const half = sanitizeBrowserHalf(browserHalf);
  if (half === null) throw new Error('fixture refused');

  it("reads a poll's peak from the per-tick count its recorder carried, which the call cap cannot shrink", () => {
    // 1000 ticks of two calls each: the cap kept 500 calls, which divided by the ticks reads 1.
    const capped: ReportHalf = {
      ...half,
      calls: Array.from({ length: MAX_CALLS }, () => call('poll:status')),
      dropped_calls: 1500,
      polls: { status: 1000 },
      poll_peaks: { status: 2 }
    };
    expect(peaksOfCalls(capped).poll).toBe(2);
  });

  it('divides the carried calls by the ticks for a half that names no peak', () => {
    const old = sanitizeBrowserHalf({ ...browserHalf, poll_peaks: undefined, calls: [1, 2, 3].map(() => call('poll:status')) });
    expect(old?.poll_peaks).toEqual({});
    expect(old === null ? null : peaksOfCalls(old).poll).toBe(2);
  });
});

describe('postReport', () => {
  const half = sanitizeBrowserHalf(browserHalf)!;

  it('posts one protobuf record with the writer token', async () => {
    const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(null, { status: 204 }));
    const sent = await postReport(half, {
      app: 'idempotent',
      repo: 'mbryzek/idempotent',
      token: () => 'tok',
      fetch: fetch as unknown as typeof globalThis.fetch
    });
    expect(sent).toBe(true);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://obs-report.idempotent.io/insert/opentelemetry/v1/logs');
    expect(init?.headers).toEqual({ 'content-type': 'application/x-protobuf', authorization: 'Bearer tok' });
    const record = decodeLogs(init?.body as Uint8Array);
    expect(record.resource).toEqual({ 'service.name': 'idempotent' });
    expect(record.attributes['screen.show_ms']).toBe(120);
    expect(record.attributes['screen.release']).toBe('0.3.96');
    expect(JSON.parse(record.body)).toEqual(half.calls);
  });

  it('posts nothing without a token, and drops a refused or failed send', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 400 }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const door = { app: 'a', repo: 'mbryzek/a', fetch: fetch as unknown as typeof globalThis.fetch };
    expect(await postReport(half, { ...door, token: () => undefined })).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    expect(await postReport(half, { ...door, token: () => 'tok' })).toBe(false);
    expect(warn).toHaveBeenCalledWith('screen report: the report door answered 400');
    const throwing = vi.fn(async () => {
      throw new Error('offline');
    });
    expect(await postReport(half, { ...door, token: () => 'tok', fetch: throwing as unknown as typeof globalThis.fetch })).toBe(false);
    warn.mockRestore();
  });

  it('counts each lost half on the next half delivered, and only once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const lost = new LostHalves();
    const answers = [400, 503, 204, 204];
    const fetch = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) => new Response(null, { status: answers.shift() ?? 204 })
    );
    const door = { app: 'a', repo: 'mbryzek/a', token: () => 'tok', fetch: fetch as unknown as typeof globalThis.fetch, lost };
    lost.lose();
    for (let i = 0; i < 4; i += 1) await postReport(half, door);
    const lostOf = (n: number) => decodeLogs(fetch.mock.calls[n]![1]?.body as Uint8Array).attributes['screen.report.lost'];
    expect(lostOf(0)).toBe(1);
    expect(lostOf(1)).toBe(2);
    expect(lostOf(2)).toBe(3);
    expect(lostOf(3)).toBeUndefined();
    expect(lost.pending()).toBe(0);
    warn.mockRestore();
  });
});
// dry-copy-end
