---
type: History
title: The first four steps and the system browser
description: The merged guard and scrub checks, the browser trial exception and the installed Chrome lookup on the app and a loopback fixture.
---

# The first four steps and the system browser

Steps 1 to 4 merged in [PR 1216](https://github.com/beep-effect/inventory-import/pull/1216) at
`ed0a51afa2fa8a5d22b8e700bf42f5e09494cc75`. The [hosted package tests](https://github.com/beep-effect/inventory-import/actions/runs/47496231822/job/145599850759)
ran all 29 guard cases and eight scrub cases, including the process output check. The [root laws](https://github.com/beep-effect/inventory-import/actions/runs/47496231822/job/145599850701)
ran the boundary check with the redactor in its foundation package.

On December 5 Benjamin started the remaining steps and authorized the local browser and server work they require.
Routine validation runs on hosted CI. The Chrome lookup now lives in a foundation package. Both the app journey and
the local streaming fixture use it with the catalog pin of playwright-core 1.65.2.

With CHROME_PATH unset, the grid journey selected /usr/bin/chromium 158.0.8127.107. Running its CLI directly
on a fresh checkout produced HTTP 503 from the identity session endpoint. The package entry point
`bun run --cwd apps/inventory grid:keys` ran the local database migration first. Its result was
`grid:keys OK  every editor stored what was typed (96 cases)`.
