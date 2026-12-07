import { ctx } from '@mbryzek/sveltekit/telemetry/context';
import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { verificationOutcome } from 'ui/emailedLink/outcome.ts';
import { platformClient, getSessionHeaders } from '#lib/api/clients.ts';
import { handleApiCall } from '#lib/api/error-handler.ts';

/**
 * Where the "Verify your email" link the platform mails lands.
 *
 * THE PATH IS NOT OURS TO CHOOSE. `EmailVerificationProcessor` builds the link as
 * `<tenant frontend>/email/verifications/<token>` for every tenant, so this route has to sit at
 * exactly that path — a route at any other spelling is a 404 for everyone who clicks the link,
 * and nothing in the platform can see that it happened. `src/routes/emailedLinkRoutes.test.ts`
 * pins the whole set of paths mailed to this tenant.
 *
 * THE OUTCOME IS RENDERED AT THE LINK, NOT REDIRECTED AWAY FROM IT. The recipient is normally
 * signed out and has nowhere else to read the answer: a redirect to `/` drops the token from the
 * URL, and the platform's `CheckEmailedLinkRoutesProcessor` reads a redirect that does not carry
 * the token as a dead end — indistinguishable, from outside, from an auth gate swallowing the
 * link. So every answer, including a token the platform does not hold, is a page served here.
 *
 * The token in the path is the whole proof, so this route is public and the call carries whatever
 * session happens to exist rather than requiring one.
 *
 * OPENING THE LINK SPENDS NOTHING; THE BUTTON'S POST DOES. A verified address is an edge of the
 * account graph single sign-on reads, so the user it belongs to joins the address owner's account.
 * The address may have been typed by somebody else, and a mail gateway's link scanner fetches the
 * URL before its owner reads the mail: spending the token on GET would join a stranger's user to
 * the owner's account with nobody having pressed anything. ISS-207695
 *
 * Which failure means the link is dead is `ui/emailedLink/outcome.ts`: only a 404.
 */
export const actions = {
  default: async (event) => {
    const headers = getSessionHeaders(event.locals.session?.id);
    const outcome = verificationOutcome(
      await handleApiCall<void>(() => platformClient({ headers }).updateEmailVerificationByToken(ctx(event, 'form'), event.params.token))
    );

    // Anything but a 404 leaves the token good, so the page says so and offers the button again.
    if (outcome === 'unavailable') return fail(502, { outcome: 'unavailable' as const });
    return { outcome };
  }
} satisfies Actions;
