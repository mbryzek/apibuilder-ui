import { ctx } from '@mbryzek/sveltekit/telemetry/context';
import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { handleApiCall, isApiError } from '#lib/api/error-handler.ts';
import { actionFail } from '#lib/api/action-error.ts';
import { loadErrorFrom, type LoadError } from '#lib/api/load-error.ts';
import { batchClient, getSessionHeaders } from '#lib/api/clients.ts';
import { requireAuth, requireMemberForAction } from '#lib/server/auth.ts';
import { optionalString } from '#lib/server/form.ts';
import { BatchOperation, BatchStatus, type Batch } from '#generated/com-bryzek-apibuilder-batch.ts';
import { appKeyFromSpec, parseSpec } from './spec.ts';

/** The upload being followed, when the URL names one. */
interface UploadState {
  pending: boolean;
  errors: { message: string }[];
  loadError: LoadError | null;
}

/**
 * An upload is a batch the platform works through after the form is answered, so the page that
 * follows it is this one with `?batch=`: it is re-read until the batch ends, and a finished one
 * sends the reader to the version it created.
 */
export const load: PageServerLoad = async (event): Promise<{ upload: UploadState | null }> => {
  const session = requireAuth(event);
  const batchId = event.url.searchParams.get('batch');
  if (!batchId) return { upload: null };

  event.depends('app:upload');
  const client = batchClient({ headers: getSessionHeaders(session.id) });
  const response = await handleApiCall<Batch>(() => client.getBatchById(ctx(event, 'load'), batchId));
  if (isApiError(response)) {
    // An unanswered read says nothing about the upload, so the page keeps asking.
    const pending = response.status !== 404;
    return { upload: { pending, errors: [], loadError: loadErrorFrom(response) } };
  }

  const batch = response.data;
  const uploaded = batch.applications[0];
  if (batch.status === BatchStatus.Done && uploaded?.version) {
    redirect(303, `/${uploaded.organization_key}/${uploaded.application_key}/${uploaded.version}`);
  }
  const pending = batch.status === BatchStatus.Created || batch.status === BatchStatus.InProgress;
  return { upload: { pending, errors: batch.errors.map(({ message }) => ({ message })), loadError: null } };
};

export const actions: Actions = {
  /**
   * Membership is what this action requires, like every sibling `[orgKey]` write.
   *
   * Uploading creates or adds a version of an application under `params.orgKey`. The page's own
   * "+ Upload" link is gated on `data.isMember` (`[version]/+page.svelte`), and hiding a link is
   * not access control — a non-member can post the form directly, so the guard is here.
   */
  default: async (event) => {
    const { request, params, locals } = event;
    const session = await requireMemberForAction(ctx(event, 'form'), locals, params.orgKey);
    const formData = await request.formData();

    const appKey = optionalString(formData, 'app_key');

    // `formData.get` answers `File | string | null`, so a text field posted under this name is not
    // a file. Narrowing rather than casting is what makes the refusal below reachable: `.text()`
    // on a string is a 500 where "please select a file" is meant.
    const entry = formData.get('file');
    const file = typeof entry === 'string' ? null : entry;
    const refuse = (message: string) => fail(400, { errors: [{ message }], appKey });

    if (!file || file.size === 0) return refuse('Please select a file to upload');

    const data = await file.text();
    if (!data.trim()) return refuse('Uploaded file is empty');

    const original = parseSpec(data);
    if (!original) return refuse('The file must be an api.json specification: a JSON object');

    const targetAppKey = appKey || appKeyFromSpec(original);
    if (!targetAppKey) return refuse('Please provide an application key or ensure your spec includes a name');

    const client = batchClient({ headers: getSessionHeaders(session.id) });
    const response = await handleApiCall<Batch>(() =>
      client.createBatch(ctx(event, 'form'), {
        body: {
          operations: [BatchOperation.Upload],
          applications: [{ organization_key: params.orgKey, application_key: targetAppKey, original }]
        }
      })
    );

    if (isApiError(response)) {
      return actionFail(response, { appKey });
    }

    redirect(303, `/${params.orgKey}/upload?batch=${encodeURIComponent(response.data.id)}`);
  }
};
