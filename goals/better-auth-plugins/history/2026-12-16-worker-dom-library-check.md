---
type: History
title: "The Worker compiles load no DOM library, and a check holds it"
description: "Closes step 13's follow-up: samlify's typings stopped bringing the DOM library in with version 2.15.1, the model Worker's test project got it from Vitest's configuration, and laws configs now refuses both."
---

# The Worker compiles load no DOM library, and a check holds it

[The follow-up of step 13](2026-12-09-sso-dom-library.md) asked to contain the DOM library that samlify's typings pull
into the Worker compile, and to check that the compile has none ([#1747](https://github.com/beep-effect/inventory-import/issues/1747)).

## samlify's route was already closed

[PR #1764](https://github.com/beep-effect/inventory-import/pull/1764) moved samlify from 2.13.1 to 2.15.1, and with it
`@xmldom/xmldom` from 0.8.15 to 0.9.12, whose typings no longer open with `/// <reference lib="dom" />`. On December 16
`apps/inventory/tsconfig.worker.json`, its test project and `packages/access/host` each loaded samlify's typings and no
`lib.dom.d.ts`. A copy of the Worker project pointed back at samlify 2.13.1 loaded it again and still type-checked, and a file
that used `document` and `window` passed there and failed with the installed version. So no stub or patch was written:
nothing was left for one to contain.

`xpath`'s typings still carry the reference. No typing of samlify 2.15.1 imports them, so a later version could bring the
library back without an error.

## A second route, through the test runner

`apps/model/tsconfig.test.json` included the Worker's `vitest.config.ts` beside its source and tests. Vitest's
configuration typings import jsdom's, and `@types/jsdom` references the DOM library, so the model Worker's source was
type-checked with the browser's globals. `tsconfig.config.json` now compiles that file, as it does each package's Vitest
configuration.

## The check

`bun run beep laws configs` lists what every project compiles and refuses one that reads `@cloudflare/workers-types` and
loads `lib.dom.d.ts` without declaring DOM in its own `lib`. It names the project and the file that asks for the library.
`tsconfig.config.json` is exempted by name: Node runs its files.

Over this repository's projects on December 16 the new step refused one, `apps/model/tsconfig.test.json: node_modules/@types/jsdom/index.d.ts`,
and passed once the model's Vitest configuration had moved. Listing the projects one at a time took 43 to 48 seconds on
a shared machine. Both runs were of this step alone, with the law's Effect diagnostics answered as clean: the whole law
stopped earlier on this machine, where the scratchpad's own libraries were not installed. The fixtures in
`packages/tooling/tool/cli/test/EffectProjects.test.ts` hold the refusal and the four kinds of project that pass.

Three projects that Node alone runs load the library undeclared and are left as they are, since they read no Worker typings:
`apps/inventory/tsconfig.node.json`, `packages/catalog/domain/tsconfig.test.json` and
`packages/tooling/tool/cli/tsconfig.test.json`.
