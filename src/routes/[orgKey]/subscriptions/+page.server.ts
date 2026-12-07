import { ctx } from '@mbryzek/sveltekit/telemetry/context';
import type { PageServerLoad, Actions } from './$types';
import { fail } from '@sveltejs/kit';
import { apiBuilderClient, getSessionHeaders } from '#lib/api/clients.ts';
import { handleApiCall, isApiError } from '#lib/api/error-handler.ts';
import { actionFail } from '#lib/api/action-error.ts';
import { dataOr, loadErrorFrom } from '#lib/api/load-error.ts';
import { requireAuth, memberClient } from '#lib/server/auth.ts';
import { requiredEnum } from '#lib/server/form.ts';
import type { Subscription } from '#generated/com-bryzek-apibuilder.ts';
import { Publication } from '#generated/com-bryzek-apibuilder.ts';
import { SUBSCRIPTIONS_DEPENDENCY } from './dependency.ts';

export const load: PageServerLoad = async (event) => {
  const session = requireAuth(event);
  event.depends(SUBSCRIPTIONS_DEPENDENCY);
  const headers = getSessionHeaders(session.id);

  const response = await handleApiCall<Subscription[]>(() =>
    apiBuilderClient({ headers }).getSubscriptions(ctx(event, 'load'), {
      limit: 100,
      offset: 0,
      organizationKey: event.params.orgKey,
      userId: session.user.id
    })
  );

  return {
    subscriptions: dataOr(response, []),
    loadError: loadErrorFrom(response)
  };
};

export const actions: Actions = {
  /**
   * Subscribe or unsubscribe the caller from one publication of this org.
   *
   * The subscription to remove is resolved from the caller's own subscriptions to *this* org
   * rather than taken from a `subscription_id` form field, so there is no id to forge: the form
   * carries only the publication, which is validated against the enum. The toggle therefore flips
   * whatever the server actually has rather than what the browser last saw.
   *
   * Membership is what it requires: the platform resolves the org under the caller's own
   * authorization, so only a member can subscribe to it in the first place.
   */
  toggle: async (event) => {
    const { request, params, locals } = event;
    const { session, client } = await memberClient(ctx(event, 'form'), locals, params.orgKey);
    const formData = await request.formData();
    const publication = requiredEnum(formData, 'publication', Object.values(Publication));

    if (!publication) {
      return fail(400, { errors: [{ message: 'Invalid publication' }] });
    }

    const existing = await handleApiCall<Subscription[]>(() =>
      client.getSubscriptions(ctx(event, 'form'), {
        organizationKey: params.orgKey,
        userId: session.user.id,
        publication,
        limit: 100,
        offset: 0
      })
    );
    if (isApiError(existing)) {
      return actionFail(existing);
    }

    if (existing.data.length > 0) {
      for (const subscription of existing.data) {
        const response = await handleApiCall<void>(() => client.deleteSubscriptionById(ctx(event, 'form'), subscription.id));
        if (isApiError(response)) {
          return actionFail(response);
        }
      }
    } else {
      const response = await handleApiCall<Subscription>(() =>
        client.createSubscription(ctx(event, 'form'), {
          body: {
            organization_key: params.orgKey,
            user_id: session.user.id,
            publication
          }
        })
      );
      if (isApiError(response)) {
        return actionFail(response);
      }
    }

    return { success: true };
  }
};
