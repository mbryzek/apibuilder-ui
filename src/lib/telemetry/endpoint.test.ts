// dry-copy: sveltekit/screen-report/endpoint-test — every copy of this region must match; `dev repo copies` checks it (DES-65431)
import { describe, expect, it, vi } from 'vitest';
import { MAX_REPORT_BYTES, PostLimiter, telemetryHandler } from './endpoint';
import { decodeLogs } from './otlp.test.decode';

const VIEW = 'sv_0123456789abcdef0123456789abcdef';
const half = {
  half: 'browser',
  view: VIEW,
  route: '/issues/[id]',
  calls: [],
  dropped_calls: 0,
  polls: {},
  timing: { navigation: 'hard', show_ms: 640, inp_ms: 80, finished_ms: 900 }
};

function post(body: string, headers: Record<string, string> = {}): { request: Request; getClientAddress: () => string } {
  return {
    request: new Request('https://admin.test/_telemetry', {
      method: 'POST',
      body,
      headers: { 'sec-fetch-site': 'same-origin', ...headers }
    }),
    getClientAddress: () => '203.0.113.9'
  };
}

function door(fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(null, { status: 204 }))) {
  return {
    fetch,
    config: {
      app: 'idempotent',
      repo: 'mbryzek/idempotent',
      token: () => 'tok',
      fetch: fetch as unknown as typeof globalThis.fetch
    }
  };
}

describe('/_telemetry', () => {
  it('forwards a browser half with no budget of its own, whatever the client sent', async () => {
    const { fetch, config } = door();
    const response = await telemetryHandler(config)(post(JSON.stringify({ ...half, budget: { showMs: 1 } })));
    expect(response.status).toBe(204);
    const record = decodeLogs(fetch.mock.calls[0]![1]?.body as Uint8Array);
    expect(Object.keys(record.attributes).filter((key) => key.startsWith('screen.budget.'))).toEqual([]);
    expect(record.attributes['screen.show_ms']).toBe(640);
    expect(record.attributes['screen.report']).toBe('browser');
  });

  it("stamps the post's own client round trip, never one the body claims", async () => {
    const { fetch, config } = door();
    const forged = JSON.stringify({ ...half, client_rtt_ms: 1 });
    await telemetryHandler(config)({ ...post(forged), platform: { cf: { clientTcpRtt: 0, clientQuicRtt: 753 } } });
    expect(decodeLogs(fetch.mock.calls[0]![1]?.body as Uint8Array).attributes['screen.client_rtt_ms']).toBe(753);
    await telemetryHandler(config)(post(forged));
    expect(decodeLogs(fetch.mock.calls[1]![1]?.body as Uint8Array).attributes).not.toHaveProperty('screen.client_rtt_ms');
  });

  it('stamps the network the post itself came from, never one the body claims', async () => {
    const { fetch, config } = door();
    const forged = JSON.stringify({ ...half, asn: 7922, as_org: 'Comcast Cable Communications, LLC' });
    await telemetryHandler(config)({ ...post(forged), platform: { cf: { asn: 396982, asOrganization: 'Google LLC' } } });
    const attributes = decodeLogs(fetch.mock.calls[0]![1]?.body as Uint8Array).attributes;
    expect(attributes['screen.client.asn']).toBe(396982);
    expect(attributes['screen.client.as_org']).toBe('Google LLC');
    await telemetryHandler(config)(post(forged));
    expect(decodeLogs(fetch.mock.calls[1]![1]?.body as Uint8Array).attributes).not.toHaveProperty('screen.client.asn');
  });

  it("marks a client automated from the post's own user agent or the browser's webdriver claim, never a mark the body claims", async () => {
    const { fetch, config } = door();
    const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';
    const headless = chrome.replace('Chrome/', 'HeadlessChrome/');
    const attributes = (i: number) => decodeLogs(fetch.mock.calls[i]![1]?.body as Uint8Array).attributes;
    const forged = JSON.stringify({ ...half, automated: 'user-agent', agent: 'deadbeef' });
    await telemetryHandler(config)(post(forged, { 'user-agent': chrome }));
    await telemetryHandler(config)(post(JSON.stringify(half), { 'user-agent': headless }));
    await telemetryHandler(config)(post(JSON.stringify({ ...half, webdriver: true }), { 'user-agent': chrome }));
    await telemetryHandler(config)(post(JSON.stringify(half)));
    expect(attributes(0)).not.toHaveProperty('screen.client.automated');
    expect(attributes(0)['screen.client.agent']).toMatch(/^[0-9a-f]{8}$/);
    expect(attributes(0)['screen.client.agent']).not.toBe('deadbeef');
    expect(attributes(1)['screen.client.automated']).toBe('user-agent');
    expect(attributes(1)['screen.client.agent']).not.toBe(attributes(0)['screen.client.agent']);
    expect(attributes(2)['screen.client.automated']).toBe('webdriver');
    expect(attributes(2)['screen.client.agent']).toBe(attributes(0)['screen.client.agent']);
    expect(attributes(3)['screen.client.automated']).toBe('user-agent');
    expect(attributes(3)).not.toHaveProperty('screen.client.agent');
  });

  it('forwards nothing for a half of a page no route matched', async () => {
    const { fetch, config } = door();
    expect((await telemetryHandler(config)(post(JSON.stringify({ ...half, route: null })))).status).toBe(204);
    expect((await telemetryHandler(config)(post(JSON.stringify({ ...half, route: '' })))).status).toBe(204);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('answers 413 over 64 KB, declared or not', async () => {
    const { config } = door();
    const big = JSON.stringify({ ...half, pad: 'x'.repeat(MAX_REPORT_BYTES) });
    expect((await telemetryHandler(config)(post(big))).status).toBe(413);
    expect((await telemetryHandler(config)(post('{}', { 'content-length': String(MAX_REPORT_BYTES + 1) }))).status).toBe(413);
  });

  it('answers 429 past 60 posts a minute from one address, and admits it again a minute later', async () => {
    const { config } = door();
    let now = 0;
    const handler = telemetryHandler(config, new PostLimiter(60, 60_000, () => now));
    const statuses: number[] = [];
    for (let i = 0; i < 61; i += 1) statuses.push((await handler(post(JSON.stringify(half)))).status);
    expect(statuses.filter((s) => s === 204)).toHaveLength(60);
    expect(statuses.at(-1)).toBe(429);
    now = 60_000;
    expect((await handler(post(JSON.stringify(half)))).status).toBe(204);
  });

  it('answers 400 to a body that is not a browser half, and 403 to a cross-site post', async () => {
    const { fetch, config } = door();
    expect((await telemetryHandler(config)(post('not json'))).status).toBe(400);
    expect((await telemetryHandler(config)(post(JSON.stringify({ ...half, view: 'x' })))).status).toBe(400);
    expect((await telemetryHandler(config)(post(JSON.stringify(half), { 'sec-fetch-site': 'cross-site' }))).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('refuses a post carrying no sec-fetch-site header', async () => {
    const { fetch, config } = door();
    const event = post(JSON.stringify(half));
    event.request.headers.delete('sec-fetch-site');
    expect((await telemetryHandler(config)(event)).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps the newest windows when the table is full, rather than forgetting every address', () => {
    const limiter = new PostLimiter(1, 60_000, () => 0);
    for (let i = 0; i < 10_000; i++) limiter.admit(`a${i}`);
    limiter.admit('fresh');
    expect(limiter.admit('a9999')).toBe(false);
  });

  it('hands the post to waitUntil where the platform has one', async () => {
    const { config } = door();
    const waitUntil = vi.fn();
    const response = await telemetryHandler(config)({ ...post(JSON.stringify(half)), platform: { ctx: { waitUntil } } });
    expect(response.status).toBe(204);
    expect(waitUntil).toHaveBeenCalledTimes(1);
  });
});
// dry-copy-end
