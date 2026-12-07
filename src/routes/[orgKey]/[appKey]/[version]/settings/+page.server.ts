import { ctx, later, type CallContext } from '@mbryzek/sveltekit/telemetry/context';
import type { PageServerLoad, Actions } from './$types';
import { fail } from '@sveltejs/kit';
import { apiBuilderClient, getSessionHeaders } from '#lib/api/clients.ts';
import { handleApiCall, isApiError } from '#lib/api/error-handler.ts';
import { actionFail, actionFailMissing } from '#lib/api/action-error.ts';
import { loadErrorFrom, type LoadError } from '#lib/api/load-error.ts';
import { requireAuth, adminClient } from '#lib/server/auth.ts';
import { requiredEnum } from '#lib/server/form.ts';
import { redirectWithFlash } from '#lib/server/flash.ts';
import type { Application } from '#generated/com-bryzek-apibuilder.ts';
import { OFFERED_VISIBILITIES } from '#lib/utils/visibility.ts';

/**
 * The application itself, not the org and not the spec.
 *
 * The visibility control edits `Application.visibility`, and `ApplicationForm` carries `name` and
 * `description` alongside it — so both the value the control starts on and the fields the update
 * must preserve come from this one lookup. Neither is reachable from the ancestor layouts: the
 * `[orgKey]` layout has the Organization and the `[version]` layout has the Version, whose
 * `service.name` is the spec's name rather than the application's.
 */
async function loadApplication(context: CallContext, orgKey: string, appKey: string, sessionId: string | undefined) {
  const client = apiBuilderClient({ headers: getSessionHeaders(sessionId) });
  return handleApiCall<Application>(() => client.getApplicationByAppKey(context, { orgKey, appKey }));
}

/** The application the visibility control edits, and why the control is missing when it could not be read. */
export interface ApplicationState {
  application: Application | null;
  // Without this the visibility control renders a value nobody read, and submitting it would
  // write that guess back over whatever the application actually has.
  loadError: LoadError | null;
}

async function loadApplicationState(context: CallContext, orgKey: string, appKey: string, sessionId: string): Promise<ApplicationState> {
  const response = await loadApplication(context, orgKey, appKey, sessionId);
  return { application: isApiError(response) ? null : response.data, loadError: loadErrorFrom(response) };
}

/**
 * The layouts above already spend the screen's load on the organization, the membership and the
 * version, so the application streams as `later:application`: only the visibility control needs
 * it, and the control appears once it answers.
 */
export const load: PageServerLoad = async (event) => {
  const session = requireAuth(event);
  const { orgKey, appKey } = event.params;
  return {
    application: later(ctx(event, 'load'), 'application', (context) => loadApplicationState(context, orgKey, appKey, session.id))
  };
};

export const actions: Actions = {
  updateVisibility: async (event) => {
    const { request, params, locals, cookies } = event;
    const { session, client } = await adminClient(ctx(event, 'form'), locals, params.orgKey);
    const formData = await request.formData();

    const visibility = requiredEnum(formData, 'visibility', OFFERED_VISIBILITIES);
    if (!visibility) {
      return fail(400, { errors: [{ message: 'Visibility is required' }] });
    }

    // Re-read rather than trusting a hidden field: `updateApplicationByAppKey` takes a whole
    // `ApplicationForm`, so `name` and `description` are rewritten by every submission. Taking
    // them from the form would let a stale page rename the application, and taking `name` from
    // the spec would rename it to the service name on every visibility change.
    const current = await loadApplication(ctx(event, 'form'), params.orgKey, params.appKey, session.id);
    if (isApiError(current)) {
      return actionFailMissing(current, 'Application not found');
    }

    // `description` is spread rather than set, because `exactOptionalPropertyTypes` makes an
    // explicit `undefined` a different thing from an absent key — and sending the key with no
    // value is what would clear a description this action has no business touching.
    const { name, description } = current.data;
    const response = await handleApiCall<Application>(() =>
      client.updateApplicationByAppKey(ctx(event, 'form'), {
        orgKey: params.orgKey,
        appKey: params.appKey,
        body: { name, visibility, ...(description === undefined ? {} : { description: description }) }
      })
    );

    if (isApiError(response)) {
      return actionFail(response);
    }

    redirectWithFlash(cookies, `/${params.orgKey}/${response.data.key}/${params.version}/settings`, 'Visibility updated');
  },

  deleteApp: async (event) => {
    const { params, locals, cookies } = event;
    const { client } = await adminClient(ctx(event, 'form'), locals, params.orgKey);

    const response = await handleApiCall<void>(() =>
      client.deleteApplicationByAppKey(ctx(event, 'form'), { orgKey: params.orgKey, appKey: params.appKey })
    );

    if (isApiError(response)) {
      return actionFail(response);
    }

    redirectWithFlash(cookies, `/${params.orgKey}`, 'Application deleted');
  }
};
