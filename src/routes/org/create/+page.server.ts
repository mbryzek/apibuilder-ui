import { ctx } from '@mbryzek/sveltekit/telemetry/context';
import type { PageServerLoad, Actions } from './$types';
import { fail } from '@sveltejs/kit';
import { apiBuilderClient, getSessionHeaders } from '#lib/api/clients.ts';
import { handleApiCall, isApiError } from '#lib/api/error-handler.ts';
import { actionFail } from '#lib/api/action-error.ts';
import { requireAuthForAction, requireAuthLoad } from '#lib/server/auth.ts';
import { readOrganizationForm } from '#lib/server/organization-form.ts';
import { redirectWithFlash } from '#lib/server/flash.ts';
import type { Organization } from '#generated/com-bryzek-apibuilder.ts';
import { Visibility } from '#generated/com-bryzek-apibuilder.ts';

export const load: PageServerLoad = requireAuthLoad;

export const actions: Actions = {
  default: async (event) => {
    const { request, locals, cookies } = event;
    // The shared guard, not a hand-rolled `locals.session` check: a session lookup that got no
    // answer is a 503 there, where a redirect to /login would drop everything typed below.
    const session = requireAuthForAction(locals);

    // An absent visibility is the create default; one outside the offered set is refused.
    const read = readOrganizationForm(await request.formData(), { visibilityWhenAbsent: Visibility.Organization });
    if (!read.ok) {
      return fail(400, { errors: [{ message: read.refusal }], ...read.values });
    }
    const { form: body, values } = read;

    const headers = getSessionHeaders(session.id);
    const response = await handleApiCall<Organization>(() =>
      apiBuilderClient({ headers }).createOrganization(ctx(event, 'form'), { body })
    );

    if (isApiError(response)) {
      return actionFail(response, values);
    }

    redirectWithFlash(cookies, '/' + response.data.key, 'Organization created successfully');
  }
};
