---
type: Plan
title: Dual everywhere, plan
description: The order of the widened dual law's sweep, a package a lane, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the rule, the objective and the acceptance. Status is one of `todo`, `doing`, `done`. Progress
is `packages/tooling/tool/cli/ledgers/dual.json` shrinking; a package is done when the ledger names none of its files.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 1 | Benjamin's three answers written down ([dual, widened](../../explorations/ideal-architecture/decisions/2026-11-29-dual-every-named-helper.md)) | Benjamin | done |
| 2 | The law widened with its ledger, its tests, SH-3 and `docs/laws.md`; `App.layer.ts` fixed | agent | done |
| 3 | Lanes, a package each, largest first: `packages/tooling/tool` (335 places, 97 files), `packages/foundation/ui-system/ui` (186, 30), `packages/catalog/web` (127, 46), `packages/catalog/domain` (86, 37), `packages/foundation/modeling` (75, 22), `apps/inventory` (35, 19), `packages/ontology` (52, 9), `packages/review` (28, 15), `packages/client` (16, 7), and the rest together (43, 32) | volume pool, then agent | done |
| 4 | Close: the ledger empty and deleted, `dualPlainSpec.ledger` set to `O.none()`, `bun run check:full`, the closing note | agent | done |
| 5 | Reopened: the dual law reads a class's static functions ([decision](../../explorations/ideal-architecture/decisions/2026-11-30-dual-covers-class-statics.md)); `Csv` and `Xlsx` become module namespaces ([decision](../../explorations/ideal-architecture/decisions/2026-11-30-format-facades-are-module-namespaces.md)); the 44 places (18 in the two facades, 26 class statics) rewritten, one pull request, no ledger | agent | done |
| 6 | Reopened again: the law reads declared function types, functions inside another, own objects' members and instance members ([decision](../../explorations/ideal-architecture/decisions/2026-11-30-dual-covers-every-function-but-a-hook.md)); the 457 places rewritten in lanes by package, one pull request, no ledger | agent | done |

The counts are from 2026-11-29. A lane runs `bun run beep laws places <folder>`, rewrites each place in SH-3's form,
runs `bun run beep laws lower`, and commits the ledger with the code. `apps/inventory/scripts/*.mjs` (6 places) wait
for their port to commands (goals/commands-only) rather than being rewritten here.

## Lane progress

- Repository CLI is done. After the Laws commands landed, the remaining 65 source helpers and 92 test helpers were converted.
- Catalog domain is done. The ledger records zero places, the package type-check passed, and 293 focused tests passed.
- Access domain and host are done. The ledger records zero places, both package type-checks passed, and 23 focused tests passed.
- Review is done. The ledger records zero places, the package type-check passed, and the changed check passed all 151 review tests.
- Client is done. The ledger records zero places, the package type-check passed, and the changed check passed.
- Catalog contract is done. The ledger records zero places, the package type-check passed, and the changed check passed all 104 contract tests.
- Catalog host is done. The ledger records zero places, the package type-check passed, and the changed check passed.
- OpenRouter has zero places in the ledger, and its package type-check passed.

## Closing note

Closed 2026-11-29. The sweep ran in six pull requests: #245 (the repository CLI's Laws, 168 places), #257 (catalog
domain, access, `apps/inventory`), #264 (catalog web), #273 (ui-system), #278 (review, client, catalog contract,
catalog host, the drivers) and #284 (the rest of `packages/tooling/tool`, 157 places). After #284 the ledger held no
file, so the close-out deleted `ledgers/dual.json` and set `dualPlainSpec.ledger` to `O.none()`: `dual:check` now
refuses every plain function named at module scope with two values or more that is not `dual`, a React hook
excepted. Where a dual rewrite met another law (`promises:check`, `readonly:check`, `runs:check`), the lane named the
type once with a readonly alias rather than loosen that law. The six `apps/inventory/scripts/*.mjs` places left with
their port to commands (goals/commands-only).

Reopened and closed again 2026-11-30 (step 5). `dual:check` now also reads a class's static members: a static method,
or a static field holding a function (plain, or made by `Effect.fn`), of two values or more, on a class at module
scope. It found 44 places. The 18 in `Csv` and `Xlsx` went with the facades themselves, which are now modules of
dual functions imported as `import * as Csv` / `import * as Xlsx`. The other 26 became typed static fields written
`dual(…)`. Two vendored kit statics (`IdentityRegistry.fromBinding`, `Term.of`) are among the kit's hashed files the
law does not read, and are left to beep-effect. Passing a dual static as a callback needed its type arguments named
once (`Optimistic.atoms.test.ts`), since TypeScript infers from the last signature, the data-last one.

Reopened and closed a third time 2026-11-30 (step 6). Benjamin found `Holds.left(registry, member, held)` in
`packages/client/src/Api.atoms.ts`: a function type declared as an interface's member was read only on a service's
shape, an object's member only in a layer's `X.of({ … })`, a function inside another function's body and an instance
method not at all. `dual:check` now reads all four; a callback handed to a call, and an object a library types, stay
free (his choice). It found 457 places in 213 files, rewritten in seven lanes merged into one pull request (the
repository CLI, ui-system, catalog web, the domains, the hosts and the app, client and review, ontology and modeling).
A declared type became its two signatures, and the type-check then made every implementation `dual(…)`, across lanes
where a prop or an options type crossed a package. An optional value became a required options value or a value the
callers now pass. Where a library sets the order, the object names that library's type (`satisfies Pick<Storage, …>`,
`History["pushState"]`, floating-ui's `whileElementsMounted`, TanStack's `AccessorFn`). Web Locks' `request` fakes
are `dual(3)`: `LockManager`'s own type needs a `Promise.resolve` or an assertion, which the laws refuse, and the one
caller passes all three values. Two inner functions called with one value or two (`noTermFor`'s, `Budget.tick`) now
take one options value instead of becoming dual. The CSV machine's steps and the XLSX reader's members are dual
readonly fields; a throwaway benchmark on a 37 MB CSV and a 100k-row workbook found no slowdown it could tell from
noise on a loaded machine.

## Current blocker

None. The goal is closed.
