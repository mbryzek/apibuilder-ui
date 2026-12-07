/**
 * This repository held to the checks every SvelteKit app runs over itself: its SvelteKit runtime
 * dependencies, its lint scripts and eslint config, and its declared Node version.
 */
import { frameworkDepsSuite } from '@mbryzek/sveltekit/testing/frameworkDeps';
import { lintScriptSuite } from '@mbryzek/sveltekit/testing/lintScript';
import { nodeVersionSuite } from '@mbryzek/sveltekit/testing/nodeVersion';

const root = new URL('../', import.meta.url);

frameworkDepsSuite(root);
lintScriptSuite(root);
nodeVersionSuite(root);
