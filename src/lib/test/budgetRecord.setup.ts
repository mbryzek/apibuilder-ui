/**
 * vitest's global setup (`vitest.config.ts`'s `test.globalSetup`): reads this app's screen budget record
 * from platform once, before the first spec, and hands it to every screen budget spec (DES-139972).
 * The read names the repository in full, since `dev budgets show` refuses a bare name (DES-53970);
 * each suite still keeps the rows of its app with `suiteRecord('apibuilder-ui')`.
 */
import { budgetRecordSetup } from '@mbryzek/sveltekit/testing/budgetRecord';

export default budgetRecordSetup('mbryzek/apibuilder-ui');
