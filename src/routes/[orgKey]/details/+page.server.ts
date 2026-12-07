import { ctx } from '@mbryzek/sveltekit/telemetry/context';
import type { PageServerLoad, Actions } from './$types';
import { fail } from '@sveltejs/kit';
import { handleApiCall, isApiError } from '#lib/api/error-handler.ts';
import { actionFail } from '#lib/api/action-error.ts';
import { requireAuthLoad, adminClient } from '#lib/server/auth.ts';
import { readOrganizationForm } from '#lib/server/organization-form.ts';
import { redirectWithFlash } from '#lib/server/flash.ts';
import type { Organization } from '#generated/com-bryzek-apibuilder.ts';

export const load: PageServerLoad = requireAuthLoad;

export const actions: Actions = {
  update: async (event) => {
    const { request, params, locals, cookies } = event;
    const { client } = await adminClient(ctx(event, 'form'), locals, params.orgKey);
    const read = readOrganizationForm(await request.formData());
    if (!read.ok) {
      return fail(400, { errors: [{ message: read.refusal }], ...read.values });
    }
    const { form, values } = read;

    const response = await handleApiCall<Organization>(() =>
      client.updateOrganizationByKey(ctx(event, 'form'), { key: params.orgKey, body: form })
    );

    if (isApiError(response)) {
      return actionFail(response, values);
    }

    redirectWithFlash(cookies, `/${response.data.key}/details`, 'Organization updated');
  },

  delete: async (event) => {
    const { params, locals, cookies } = event;
    const { client } = await adminClient(ctx(event, 'form'), locals, params.orgKey);

    const response = await handleApiCall<void>(() => client.deleteOrganizationByKey(ctx(event, 'form'), params.orgKey));

    if (isApiError(response)) {
      return actionFail(response);
    }

    redirectWithFlash(cookies, '/', 'Organization deleted');
  }
};
