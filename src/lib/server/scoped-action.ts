import type { CallContext } from '@mbryzek/sveltekit/telemetry/context';
import { fail } from '@sveltejs/kit';
import { handleApiCall, isApiError } from '#lib/api/error-handler.ts';
import { actionFail } from '#lib/api/action-error.ts';
import { adminClient, type AuthorizedClient } from '#lib/server/auth.ts';
import { requiredString } from '#lib/server/form.ts';
import { findScopedById, outOfScope, type FetchPage } from '#lib/server/scoped-id.ts';

/**
 * An org-admin form action that acts on ONE row named by a hidden `guid` field.
 *
 * Every such action is the confused-deputy guard from `#lib/server/scoped-id.ts` plus one API call:
 * authorize `params.orgKey`, read the guid, resolve it within that org's listing, act on the row
 * that came back. Written once so the scope lookup is not something a new action can forget —
 * an action built on this cannot reach `act` with an id the org listing did not return.
 *
 * Order is part of the contract: authorization comes before the body is read, so a non-admin is
 * refused without anything about their submission being looked at; a blank guid is refused with
 * 400 before any listing is scanned; a guid outside the org is `outOfScope()`'s 404.
 */

/** The refusal for a missing or blank `guid`. The field is hidden, so nobody filling in the form can fix it. */
export const INVALID_REQUEST = 'Invalid request';

export type AdminActionEvent = {
  request: Request;
  locals: App.Locals;
  params: { orgKey: string };
};

/** The listing that defines the scope, for the org that was authorized. */
export type OrgScope<T> = (context: CallContext, client: AuthorizedClient['client'], orgKey: string) => FetchPage<T>;

/**
 * `answer` is what a success says besides `success: true`, built from the row and what `act`
 * returned: a page that applies the change itself (the row it now holds, the id it dropped) needs
 * to re-run no load to show it.
 */
export async function adminGuidAction<T extends { id: string }, R = unknown, A extends object = object>(
  context: CallContext,
  { request, locals, params }: AdminActionEvent,
  scope: OrgScope<T>,
  act: (row: T, client: AuthorizedClient['client']) => Promise<R>,
  answer?: (row: T, result: R) => A
) {
  const { client } = await adminClient(context, locals, params.orgKey);
  const guid = requiredString(await request.formData(), 'guid');

  if (!guid) {
    return fail(400, { errors: [{ message: INVALID_REQUEST }] });
  }

  const row = await findScopedById(guid, scope(context, client, params.orgKey));
  if (!row) {
    return outOfScope();
  }

  const response = await handleApiCall<R>(() => act(row, client));

  if (isApiError(response)) {
    return actionFail(response);
  }

  return { success: true as const, ...answer?.(row, response.data) };
}
