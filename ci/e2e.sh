#!/usr/bin/env bash
#
# What CI runs for apibuilder-ui's BROWSER suite. THIS IS A SECOND, SEPARATE ENROLMENT FROM
# `ci/build.slow.sh`: that one produces the `ci` status the merge lane gates on; this produces the
# `e2e` status, so a red here files an issue and holds nothing (devops docs/ci.md).
#
# `--frontend apibuilder` names the TENANT ID this repo serves (a key of platform's
# `ProductHosts.DefaultDevFrontendUrls`). The setup, the browser install and the `dev e2e run`
# lifecycle are `@mbryzek/sveltekit`'s `sveltekit-e2e`, which this file only installs for.
set -euo pipefail

npm ci || { [ -z "${E2E_ARTIFACT_DIR:-}" ] || { mkdir -p "$E2E_ARTIFACT_DIR" && echo 'tooling: setup step `npm ci` failed before the suite ran' >"$E2E_ARTIFACT_DIR/fault"; }; exit 75; }
exec node_modules/.bin/sveltekit-e2e --repo apibuilder-ui --frontend apibuilder
