/**
 * The Chromium worker ceiling of this app's browser suite when nobody set `CI`. The derivation (one
 * worker per four hardware threads, floored at 1) is `localWorkers` in `@mbryzek/sveltekit/playwright/workers`;
 * the ceiling is this suite's own, because each suite loads the backend differently.
 * `playwright.config.ts` passes both.
 */

/**
 * The ceiling, and the only measured number in this file.
 *
 * Measured with `dev e2e run --app platform --frontend apibuilder` on a Mac mini runner (M4, 10
 * cores, 24 GB, shared with other sessions' builds) against the emulated `platform:0.21.94`
 * container it stands up — all 39 tests, one worker count after another against the same live
 * backend, `--workers=N` with `CI` unset:
 *
 * - 20 (the constant this replaces): 3 failures, in 42s — the logout that revokes the session,
 *   and both domain specs. Every one reads as an assertion.
 * - 8: green, in 15s.
 * - 4: green twice, in 22s and 23s.
 * - 2: green, in 35s. This is what the derivation gives that runner.
 *
 * The first pass also failed `csp.spec.ts`'s hydration test at 8 and at 4. That one was never the
 * backend — the page it opens makes no API call — but a click that could beat hydration; it now
 * waits for the root layout's `data-hydrated` marker, and passed at every count above.
 *
 * 4 rather than 8, which also passed: one green at 8 is thin evidence against a backend that
 * fails at 20, and 22s against 15s buys nothing worth a suite whose red does not mean the code is
 * broken.
 */
export const MAX_LOCAL_WORKERS = 4;
