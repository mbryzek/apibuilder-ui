import { ctx } from '@mbryzek/sveltekit/telemetry/context';
import type { PageServerLoad, Actions } from './$types';
import { fail } from '@sveltejs/kit';
import { apiBuilderClient, getSessionHeaders } from '#lib/api/clients.ts';
import { handleApiCall, isApiError } from '#lib/api/error-handler.ts';
import { actionFail } from '#lib/api/action-error.ts';
import { dataOr, loadErrorFrom } from '#lib/api/load-error.ts';
import { requireAuth, requireAuthForAction } from '#lib/server/auth.ts';
import { optionalString, requiredString } from '#lib/server/form.ts';
import { redirectWithFlash } from '#lib/server/flash.ts';
import type { User, UserForm } from '#generated/com-bryzek-apibuilder.ts';

export const load: PageServerLoad = async (event) => {
  const session = requireAuth(event);
  const headers = getSessionHeaders(session.id);
  const response = await handleApiCall<User>(() => apiBuilderClient({ headers }).getUserById(ctx(event, 'load'), session.user.id));
  // Never invent a profile: a blank nickname prefilled into the form is one honest
  // Save away from being written back over the real one.
  return { user: dataOr<User | null>(response, null), loadError: loadErrorFrom(response) };
};

export const actions: Actions = {
  default: async (event) => {
    const { request, locals, cookies } = event;
    const session = requireAuthForAction(locals);

    const formData = await request.formData();
    const email = requiredString(formData, 'email');
    const nickname = requiredString(formData, 'nickname');
    const name = optionalString(formData, 'name');

    // Every refusal carries the submitted values back: SvelteKit re-runs `load` after an action, so
    // a page re-rendered from `data.user` alone would silently restore the stored profile over the
    // edit that was just rejected.
    if (!email || !nickname) {
      return fail(400, { errors: [{ message: 'Email and nickname are required' }], email, nickname, name });
    }

    const body: UserForm = { email, nickname };
    if (name) {
      body.name = name;
    }

    const headers = getSessionHeaders(session.id);
    const response = await handleApiCall<User>(() =>
      apiBuilderClient({ headers }).updateUserById(ctx(event, 'form'), { id: session.user.id, body })
    );

    if (isApiError(response)) {
      return actionFail(response, { email, nickname, name });
    }

    redirectWithFlash(cookies, '/account/profile', 'Profile updated successfully');
  }
};
