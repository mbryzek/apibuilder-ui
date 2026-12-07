import { ctx } from '@mbryzek/sveltekit/telemetry/context';
import type { RequestHandler } from './$types';
import { apiBuilderClient, getSessionHeaders } from '#lib/api/clients.ts';
import { handleApiCall } from '#lib/api/error-handler.ts';
import { dataOrThrow } from '#lib/api/load-error.ts';
import { attachmentHeader } from '#lib/server/download.ts';
import { assertSafePathParams } from '#lib/server/path-params.ts';
import type { Version } from '#generated/com-bryzek-apibuilder.ts';

export const GET: RequestHandler = async (event) => {
  const { params, locals } = event;
  assertSafePathParams(params);
  const headers = getSessionHeaders(locals.session?.id);
  const client = apiBuilderClient({ headers });

  const response = await handleApiCall<Version>(() =>
    client.getVersionByVersion(ctx(event, 'endpoint'), { orgKey: params.orgKey, appKey: params.appKey, version: params.version })
  );

  // The page on the same call already distinguishes these ([version]/+layout.server.ts:15); a flat
  // 404 here told a scripted consumer the spec was gone whenever the API was merely unreachable.
  const version = dataOrThrow(response, 'Version not found');

  const serviceJson = JSON.stringify(version.service, null, 2);

  return new Response(serviceJson, {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': attachmentHeader(`${params.appKey}-${params.version}-service.json`)
    }
  });
};
