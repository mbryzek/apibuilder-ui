/**
 * Test double for `$app/navigation`, aliased over the real module in vitest.config.ts.
 *
 * Navigation needs SvelteKit's client router, which a mounted component does not have. A spec that
 * mounts a page still renders the components that import from here (LoadErrorBanner's Try again,
 * a menu's close on navigation), so each export is a stand-in. `invalidate` records the
 * dependency it was handed in `invalidated`, so a spec can tell which loads a form re-runs,
 * `refreshAll` counts itself in `refreshes`, and `afterNavigate` keeps its callback so a spec can
 * fire a navigation with `navigated`.
 */

/** Every resource `invalidate` was handed, in order; a spec clears it. */
export const invalidated: unknown[] = [];

export async function invalidate(resource: unknown, _keepState?: boolean): Promise<void> {
  invalidated.push(resource);
}

export async function goto(_url: string | URL, _opts?: unknown): Promise<void> {}

/** How many times `refreshAll` ran; a spec resets it. */
export const refreshes = { all: 0 };

export async function refreshAll(_opts?: unknown): Promise<void> {
  refreshes.all += 1;
}

type AfterNavigate = (navigation: { type: string; shallow: boolean }) => void;

/** Every `afterNavigate` callback registered since the spec last cleared it. */
export const afterNavigateCallbacks: AfterNavigate[] = [];

export function afterNavigate(callback: AfterNavigate): void {
  afterNavigateCallbacks.push(callback);
}

/** Runs every registered `afterNavigate` callback, as a navigation by a link would. */
export function navigated(navigation: { type: string; shallow: boolean } = { type: 'link', shallow: false }): void {
  for (const callback of afterNavigateCallbacks) callback(navigation);
}
