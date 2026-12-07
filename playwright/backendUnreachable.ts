/**
 * WHAT A DEAD BACKEND LOOKS LIKE IN THE REPORT, said out loud instead of left as `fetch failed`.
 *
 * `ci/e2e.sh` runs `dev e2e run`, which stands up ONE platform container for the whole suite, and
 * `global-setup.ts` polls its healthcheck before a single spec runs, so a transport failure on a
 * fixture call means the backend was answering and has since stopped. The explainer itself is the
 * package's (`createBackendExplainer`); this file names this suite's backend url and passes the
 * one clause that is its own. `csp.spec.ts` asserts headers the frontend serves on its own, so it
 * keeps passing whatever happened to the backend.
 */

import { createBackendExplainer } from '@mbryzek/sveltekit/playwright/backendUnreachable';
import { config } from './config';

/** The url a reader of the failure has to go and look at, under this repo's own config key. */
export const BACKEND_BASE_URL = config.API_BASE_URL;

export const { backendUnreachable, explainingFetch } = createBackendExplainer({
  baseUrl: BACKEND_BASE_URL,
  alsoReportedAs: ''
});
