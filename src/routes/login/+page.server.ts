import { ctx } from '@mbryzek/sveltekit/telemetry/context';
import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { clients, getSessionHeaders } from '#lib/api/clients.ts';
import { handleApiCall } from '#lib/api/error-handler.ts';
import { config } from '#lib/config.ts';
import { completeSession } from '#lib/server/auth-completion.ts';
import type { SessionState } from '#generated/com-bryzek-platform.ts';
import { safeRedirectPath } from '#lib/server/safe-redirect.ts';
import { optionalString, requiredSecret, requiredString } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ locals, url }) => {
  if (locals.session) {
    throw redirect(303, '/');
  }
  return {
    redirectTo: url.searchParams.get('redirect') || '/'
  };
};

export const actions: Actions = {
  default: async (event) => {
    const { request, cookies, url } = event;
    const formData = await request.formData();
    const email = requiredString(formData, 'email');
    const password = requiredSecret(formData, 'password');
    const redirectTo = safeRedirectPath(optionalString(formData, 'redirectTo') ?? url.searchParams.get('redirect'));

    if (!email || !password) {
      return fail(400, { errors: [{ message: 'Email and password are required' }] });
    }

    const client = clients({ headers: getSessionHeaders() });
    const response = await handleApiCall<SessionState>(() =>
      client.platform.createTenantSessionLogins(ctx(event, 'form'), { tenantId: config.tenantId, body: { email, password } })
    );

    return completeSession(cookies, response, redirectTo, 'Welcome back!');
  }
};
