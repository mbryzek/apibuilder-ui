import { beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '#lib/test-support/fixtures.ts';
import { invokeAction } from '#lib/test-support/invoke-action.ts';
import { mockApiClients } from '#lib/test-support/mocks.ts';
import { caughtAsync } from '#lib/test-support/throws.ts';
import { ApiException } from '#generated/generated-util.ts';

/**
 * What an upload sends, and what following it answers.
 *
 * An upload is a batch: the version endpoint only replaces a version that already exists, so
 * writing through it can create neither an application nor a version.
 */

const client = {
  getMemberships: vi.fn(),
  createBatch: vi.fn(),
  getBatchById: vi.fn()
};

vi.mock('#lib/api/clients.ts', async (importOriginal) => mockApiClients(client, importOriginal));

const { actions, load } = await import('./[orgKey]/upload/+page.server');

const SPEC = '{"name":"My API"}';

function upload(fields: Record<string, string> = {}, spec: string = SPEC) {
  return invokeAction(actions['default'], {
    form: { file: new File([spec], 'api.json', { type: 'application/json' }), ...fields },
    locals: { session: session() },
    params: { orgKey: 'acme' }
  });
}

async function follow() {
  const event = {
    locals: { session: session() },
    params: { orgKey: 'acme' },
    url: new URL('http://localhost/acme/upload?batch=bat-1'),
    depends: vi.fn()
  };
  return load(event as unknown as Parameters<typeof load>[0]);
}

function batch(status: string, extra: Record<string, unknown> = {}) {
  return {
    id: 'bat-1',
    status,
    errors: [],
    applications: [{ organization_key: 'acme', application_key: 'my-api' }],
    ...extra
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  client.getMemberships.mockResolvedValue([{ id: 'membership-1' }]);
  client.createBatch.mockResolvedValue(batch('created'));
});

describe('submitting an upload', () => {
  it('creates an upload batch and follows it', async () => {
    const thrown = await caughtAsync(() => upload());

    expect(thrown).toMatchObject({ status: 303, location: '/acme/upload?batch=bat-1' });
    expect(client.createBatch).toHaveBeenCalledWith({
      body: {
        operations: ['upload'],
        applications: [{ organization_key: 'acme', application_key: 'my-api', original: { name: 'My API' } }]
      }
    });
  });

  it('uploads to the application key typed over the spec name', async () => {
    await caughtAsync(() => upload({ app_key: 'other' }));

    expect(JSON.stringify(client.createBatch.mock.calls[0])).toContain('"application_key":"other"');
  });

  it('refuses a file that is not a JSON object, sending nothing', async () => {
    for (const spec of ['not json', '[1]']) {
      expect(await upload({}, spec)).toMatchObject({ status: 400 });
    }
    expect(client.createBatch).not.toHaveBeenCalled();
  });
});

describe('following an upload', () => {
  it('goes to the version a finished batch created', async () => {
    client.getBatchById.mockResolvedValue(
      batch('done', { applications: [{ organization_key: 'acme', application_key: 'my-api', version: '2026-01-02T03:04:05.000Z' }] })
    );

    expect(await caughtAsync(follow)).toMatchObject({ status: 303, location: '/acme/my-api/2026-01-02T03:04:05.000Z' });
  });

  it('keeps asking while the batch is working', async () => {
    client.getBatchById.mockResolvedValue(batch('in_progress'));

    expect(await follow()).toMatchObject({ upload: { pending: true, errors: [] } });
  });

  it('says why a batch failed', async () => {
    client.getBatchById.mockResolvedValue(batch('error', { errors: [{ message: 'Missing field[name]' }] }));

    expect(await follow()).toMatchObject({ upload: { pending: false, errors: [{ message: 'Missing field[name]' }] } });
  });

  it('keeps asking through an outage, and stops for a batch that is not there', async () => {
    client.getBatchById.mockRejectedValueOnce(new ApiException(new Response(null, { status: 503 }), 'down'));
    expect(await follow()).toMatchObject({ upload: { pending: true, loadError: { status: 503 } } });

    client.getBatchById.mockRejectedValueOnce(new ApiException(new Response(null, { status: 404 }), 'gone'));
    expect(await follow()).toMatchObject({ upload: { pending: false, loadError: { status: 404 } } });
  });
});
