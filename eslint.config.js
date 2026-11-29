import js from '@eslint/js';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import sveltePlugin from 'eslint-plugin-svelte';
import svelteParser from 'svelte-eslint-parser';
import globals from 'globals';
import prettier from 'eslint-config-prettier';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// The config skeleton and the Power-of-Ten rules, read from the devops release this machine runs
// (ISS-186580). They live once, in devops `templates/eslint/eslint.base.js` and the
// `eslint.p10.js` beside it, and `dev ci template` prints that file's path in the release on
// PATH, so a rule change is one devops release and no pull request here. `dev` on PATH is required
// to lint: without it this throws rather than linting with no shared rules.
const basePath = execFileSync('dev', ['ci', 'template', 'eslint/eslint.base.js'], { encoding: 'utf8' }).trim();
const { config } = await import(pathToFileURL(basePath).href);

/** @type {import('eslint').Linter.Config[]} */
export default [
  ...config({ js, tsPlugin, tsParser, sveltePlugin, svelteParser, globals, prettier }, { playwright: true }),

  // The Playwright specs import types the same way src does.
  {
    files: ['playwright/**/*.ts'],
    rules: { '@typescript-eslint/consistent-type-imports': 'error' }
  },

  // The only file allowed to use {@html}: the api.json reference, whose every injection is a static
  // template literal of hand-written code samples, with field types and links as markup, no
  // interpolation and no request data in it. Anything rendering a value - an organization name, an
  // application key, a service description - must be rendered as data, so adding a file here is a
  // decision to be argued for in review rather than a default.
  {
    files: ['src/routes/doc/apiJson/+page.svelte'],
    rules: {
      'svelte/no-at-html-tags': 'off'
    }
  }
];
