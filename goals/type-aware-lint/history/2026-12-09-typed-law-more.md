---
type: History
title: type-aware-lint step 5, no-useless-default-assignment and no-implied-eval added to the typed law
description: The two rules added to bun run beep laws typed-lint, their twelve and two sites on the branch, app-map's Shapes.test.ts left out by name for no-implied-eval only, and the law's wall time and peak memory measured on tbk-worker.
---

# Two more rules in the typed law

Built on pull request B's branch (`type-aware-lint/typed-law` at `385a8096c`), which is not merged yet.

## What changed

- **Two rules more.** `typedLintRules` in `TypedLint.check.ts` and `.oxlintrc.typed-lint.jsonc` hold
  `typescript/no-useless-default-assignment` and `typescript/no-implied-eval` beside `typescript/no-base-to-string`,
  each `"error"`, in the one oxlint run
  ([one law for the three](../../../explorations/ideal-architecture/decisions/2026-12-09-the-three-typed-lint-rules-run-as-one-law.md)).
- **One file left out for one rule.** `packages/tooling/tool/app-map/test/Shapes.test.ts` runs the Effect Schema
  source `map shapes` printed, to prove it decodes every captured body; Benjamin exempted it
  ([decision](../../../explorations/ideal-architecture/decisions/2026-12-08-no-implied-eval-is-a-ci-law-with-app-map-shapes-test-exempt.md)).
  The law holds it as one named constant, `shapesTestRunsPrintedCode` (the file and the rule, with its reason and the
  decision's link), and drops that rule's findings in that file after the run. The other two rules' findings there
  still count, and a comment there that turns a rule off is still refused. The decision's text said "a file override
  in its package's config"; the law refuses `overrides` in its profile, and the step-3 decision put the rules in one
  law, so the exemption is the law's.
- **The passing line names it,** the way `deprecated-apis` names `.agents/`: `typed-lint:check OK
  typescript/no-base-to-string, typescript/no-useless-default-assignment, typescript/no-implied-eval found nothing
  (.agents/ is not read; packages/tooling/tool/app-map/test/Shapes.test.ts is not read for typescript/no-implied-eval)`.
- **The failing line** says what each rule asks: "a value is written by its own text, a field of it or
  JSON.stringify, never as [object Object]; a default is given only where a value can be missing; no code is run
  from text".
- **Tests** (`TypedLint.test.ts`): a default where the value is always there fails and one where it can be missing
  passes; `new Function(...)` fails in an ordinary file, passes at the exempt path, and fails in a file beside it
  (`Shapes.other.test.ts`); a `no-base-to-string` site in the exempt file still fails. The profile test now starts
  from the three rules.
- The law's help text names the two rules, so `docs/commands.md` was written again (`docs/map.md` was unchanged).

## The sites

### `no-useless-default-assignment`: 12

The step 1 count on `903eed91e` had 10. On this branch the rule found 12: the ten, and two in the UI kit
(`data-table-records.tsx`, `sonner.tsx`). Each was a default on a value that is always there at run time too, so each
was deleted and nothing else changed.

Eleven are the first element of `Str.split`. Effect's `String.split` returns a non-empty array and, at run time,
the whole text when JavaScript's split gives an empty array, so its first element is never `undefined`. With
`noUncheckedIndexedAccess` on, the later elements can be, and their defaults stay (`fraction = ""`, `slug = ""`
and the like): the rule did not flag them.

| Site | Was | Now |
| --- | --- | --- |
| `packages/foundation/ui-system/ui/src/components/data-table/data-table-records.tsx:74` | `[id = "", sorts]` | `[id, sorts]` |
| `packages/foundation/ui-system/ui/src/components/sonner.tsx:10` | `{ theme = "system" } = useTheme()` | `{ theme }`: `useTheme` maps the decoded theme atom through a total table, never `undefined` |
| `packages/tooling/tool/agent-record/src/ReplayCut.task.ts:288` | `[sha = ""]` | `[sha]` |
| `packages/tooling/tool/app-map/src/Stack.rules.ts:202` | `[source = "", ...tags]` | `[source, ...tags]` |
| `packages/tooling/tool/cli/src/commands/Alchemy/AlchemyPin.rules.ts:598` | `[whole = "0", fraction = ""]` | `[whole, fraction = ""]` |
| `packages/tooling/tool/cli/src/commands/Cache/TurboCache.rules.ts:91` | `[where = "", access = ""]` | `[where, access = ""]` |
| `packages/tooling/tool/cli/src/commands/Changes/Changes.schema.ts:231` | `[commit = "", day = "", ...rest]` | `[commit, day = "", ...rest]` |
| `packages/tooling/tool/cli/src/commands/EffectIdioms/EffectIdioms.schema.ts:413` | `[base = "", trailer = ""]` | `[base, trailer = ""]` |
| `packages/tooling/tool/cli/src/commands/Laws/Assertions.check.ts:1202` | `[mode = "", object = "", stage = ""]` | `[mode, object = "", stage = ""]` |
| `packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts:1000` | `[before = "", after]` | `[before, after]` |
| `packages/tooling/tool/cli/src/commands/Laws/internal/refCallbacksCode.ts:320` | `[start = "", end, ...more]` | `[start, end, ...more]` |
| `packages/tooling/tool/cli/src/commands/Pr/Provenance.schema.ts:587` | `[root = "", slug = ""]` | `[root, slug = ""]` |

### `no-implied-eval`: 2

| Site | Was | Now |
| --- | --- | --- |
| `packages/tooling/tool/app-map/test/EffectSchema.test.ts:51` | `new Function("S", ...)` over the printed declarations | the printed module written to a scoped temporary file, with `export const decode = S.decodeUnknownExit(<root>)` added, and imported: its `effect/Schema` import is pointed at the installed file, since the folder is outside the repository |
| `packages/tooling/tool/app-map/test/Shapes.test.ts:63` | `new Function(...)` | unchanged: left out by name |

The `EffectSchema.test.ts` test still runs the printed code: it now imports it as a module, the route the decision
named under "On, test rewritten". Turning its accepted value's expectation to `false` made the test fail, so the
module is really decoded.

## Time and memory

`/usr/bin/time -v bun run beep laws typed-lint` from the root, on tbk-worker, not a CI runner. Peak memory is
`time`'s maximum resident set size, the largest single process.

| Run | Wall | User CPU | Peak memory |
| --- | --- | --- | --- |
| 1 | 20.4 s | 56.4 s | 1.63 GB |
| 2 | 18.1 s | 56.2 s | 1.64 GB |

Step 4 measured 14.4 s and 12.5 s with one rule. The user CPU is about the same (54.7 s and 55.7 s then): the
three rules cost what one did, as the step-3 decision expected, and the wall times differ with the machine's load.
The cost on a CI runner is still to be measured.
