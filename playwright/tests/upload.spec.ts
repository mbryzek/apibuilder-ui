/**
 * Upload against a real platform: the unit tests mock the batch client, so only this says a spec
 * chosen in the browser becomes a version.
 */

import { test, expect } from '@playwright/test';
import { generateUUID, fillField, loadUrl, waitForNavigationAway, signupAndLogin, safeClick } from '../utils/test-helpers';

test('uploading a spec creates the application and lands on its new version', async ({ page }) => {
  await signupAndLogin(page);
  await loadUrl(page, '/org/create');
  const suffix = generateUUID().slice(0, 8);
  await fillField(page, 'input[name="name"]', `Upload Org ${suffix}`);
  await fillField(page, 'input[name="namespace"]', `com.test.u${suffix}`);
  await safeClick(page, 'Create Organization');
  await waitForNavigationAway(page, '/org/create');
  const orgKey = new URL(page.url()).pathname.split('/').filter(Boolean)[0]!;

  await loadUrl(page, `/${orgKey}/upload`);
  await page.setInputFiles('input[type="file"]', {
    name: 'api.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ name: 'upload-test', models: { user: { fields: [{ name: 'id', type: 'string' }] } } }))
  });
  await safeClick(page, 'Upload');

  await expect(page).toHaveURL(new RegExp(`/${orgKey}/upload-test/\\d{4}-`), { timeout: 60000 });
});
