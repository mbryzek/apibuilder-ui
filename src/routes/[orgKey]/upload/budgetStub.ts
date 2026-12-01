import type { ScreenStub } from '#lib/test-support/screenBudget.ts';

// With `batch` the page follows an upload that is still working, which is the read it makes.
export const stub: ScreenStub = { search: '?batch=bat-1', fields: { status: 'in_progress' } };
