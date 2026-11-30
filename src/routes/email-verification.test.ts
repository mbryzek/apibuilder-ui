import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApiClients } from '#lib/test-support/mocks.ts';

/**
 * The emailed verification link answers AT the link, and only once its button is pressed.
 *
 * Its recipient is normally signed out, so the page at `/email/verifications/<token>` is the only
 * place they can read whether it worked: every outcome — verified, a token the platform does not
 * hold, an outage — is data the page renders rather than a redirect.
 *
 * Opening the link spends nothing. A mail gateway's link scanner fetches the URL before its owner
 * reads the mail, and a verified address joins its user to the owner's account, so only the
 * button's POST spends the token.
 */

const client = {
  updateEmailVerificationByToken: vi.fn()
};

vi.mock('#lib/api/clients.ts', async (importOriginal) => mockApiClients(client, importOriginal));

const page = await import('./email/verifications/[token]/+page.server');

function confirm(token: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (page.actions.default as any)({
    params: { token },
    locals: {},
    cookies: {},
    url: new URL(`https://app.apibuilder.io/email/verifications/${token}`)
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  client.updateEmailVerificationByToken.mockResolvedValue(undefined);
});

describe('opening the emailed verification link', () => {
  it('spends nothing: there is no load, so a link scanner following the URL confirms no address', () => {
    expect('load' in page).toBe(false);
  });
});

describe('pressing Confirm', () => {
  it('spends the token and renders the success at the link rather than redirecting', async () => {
    expect(await confirm('good-token')).toEqual({ outcome: 'verified' });
    expect(client.updateEmailVerificationByToken).toHaveBeenCalledWith('good-token');
  });

  it('renders a token the platform does not hold as no longer valid, without redirecting', async () => {
    client.updateEmailVerificationByToken.mockRejectedValue(
      Object.assign(new Error('Not Found'), { status: 404, response: { status: 404 } })
    );

    expect(await confirm('probe-no-such-token')).toEqual({ outcome: 'invalid' });
  });

  it('does not call an outage a dead link, and offers the button again', async () => {
    client.updateEmailVerificationByToken.mockRejectedValue(new Error('fetch failed'));

    expect(await confirm('good-token')).toMatchObject({ status: 502, data: { outcome: 'unavailable' } });
  });

  it.each([500, 502, 503])('does not call a %i a dead link', async (status) => {
    client.updateEmailVerificationByToken.mockRejectedValue(Object.assign(new Error('boom'), { status, response: { status } }));

    expect(await confirm('good-token')).toMatchObject({ data: { outcome: 'unavailable' } });
  });
});
