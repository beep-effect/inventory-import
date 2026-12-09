---
type: History
title: type-aware-lint step 1, the seven rules counted on main
description: One type-aware and one untyped oxlint run over apps and packages on main at 903eed91e, every site of the seven rules, and the time and memory of the typed run and of the two typed laws, measured on tbk-worker.
---

# The seven rules counted on `main`

- **Commit:** `main` at `903eed91e` (merge of #1425), which holds this goal's packet (merge `d683c25df`).
- **Versions:** oxlint 1.95.0, from the root `package.json`'s catalog.
- **Where:** tbk-worker, 12 threads, 2026-12-09. One command at a time.
- **Commands,** from the repository root, as the
  [audit's Method](../../../explorations/ideal-architecture/research/2026-12-05-type-aware-lint-audit.md) ran them:

  ```sh
  node_modules/.bin/oxlint --type-aware -f json apps packages
  node_modules/.bin/oxlint -f json apps packages
  ```

Both runs exited 0 and read 3,493 files. The typed run reported 25 diagnostics in all, the untyped run 3.

## Counts

| Rule | Reads types | Sites on `main` | Audit (`69818ec91`) | Sites |
| --- | --- | --- | --- | --- |
| `typescript/no-base-to-string` | yes | 10 | 10 | `apps/inventory/test/server/support/scim/migrations.ts:53`; `packages/access/host/test/HostSchemas.property.test.ts:165`; `packages/access/host/test/SignInCode.slow.test.ts:355`; `packages/foundation/modeling/utils/test/Struct.test.ts:124`; `packages/ontology/src/ReasonMachine.service.ts:121`; `packages/ontology/test/ReasonMachine.test.ts:576`; `packages/tooling/tool/app-map/src/EffectSchema.rules.ts:181`; `packages/tooling/tool/app-map/src/Har.task.ts:104` (two on the line); `packages/tooling/tool/cli/src/commands/Alchemy/AlchemyInstall.task.ts:122` |
| `typescript/no-useless-default-assignment` | yes | 10 | 9 | `packages/tooling/tool/agent-record/src/ReplayCut.task.ts:288`; `packages/tooling/tool/app-map/src/Stack.rules.ts:202`; `packages/tooling/tool/cli/src/commands/Alchemy/AlchemyPin.rules.ts:598`; `packages/tooling/tool/cli/src/commands/Cache/TurboCache.rules.ts:91`; `packages/tooling/tool/cli/src/commands/Changes/Changes.schema.ts:231`; `packages/tooling/tool/cli/src/commands/EffectIdioms/EffectIdioms.schema.ts:413`; `packages/tooling/tool/cli/src/commands/Laws/Assertions.check.ts:1202`; `packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts:1000`; `packages/tooling/tool/cli/src/commands/Laws/internal/refCallbacksCode.ts:320`; `packages/tooling/tool/cli/src/commands/Pr/Provenance.schema.ts:587` |
| `typescript/no-implied-eval` | yes | 2 | 2 | `packages/tooling/tool/app-map/test/EffectSchema.test.ts:51`; `packages/tooling/tool/app-map/test/Shapes.test.ts:63` (exempt) |
| `eslint/no-unused-vars` | no | 3 | 7 | `packages/foundation/modeling/utils/src/thunk.ts:269`, `:310`, `:330` (each a rest parameter `_`) |
| `eslint/no-useless-escape` | no | 0 | 6 | none |
| `eslint/no-loss-of-precision` | no | 0 | 1 | none |
| `eslint/no-extra-boolean-cast` | no | 0 | 1 | none |

`no-useless-default-assignment` has one site more than the audit's nine: tool/cli 8, agent-record 1, app-map 1.

The typed three found 22 sites. The untyped four found 3, against the audit's 15. Commit `a47d6d1de` ("chore: get
bun run lint green", 2026-12-05, on `main`) fixed eleven of the other twelve: the six needless escapes, the
`Boolean()` cast, the lossy literal in `SheetLayout.test.ts` and three unused names. A later commit on `main` removed
one more unused name. This was checked by running the untyped command over `git archive` copies of `a47d6d1de^`
(1 + 1 + 7 + 6) and `a47d6d1de` (4 `no-unused-vars`). The three left are `thunk.ts`'s rest parameters named `_`.
The `^_` ignore patterns of step 2 allow them, as the SPEC's constraint says.

## Timings

Measured with `/usr/bin/time -v` on **tbk-worker, not a CI runner**. Peak memory is `time`'s "maximum resident set
size", the largest single process in the run, not the sum over its processes.

| Command | Wall | User CPU | Peak memory |
| --- | --- | --- | --- |
| `oxlint --type-aware -f json apps packages` (every rule) | 13.0 s | 69.3 s (+4.3 s system) | 1.79 GB |
| `oxlint -f json apps packages` (untyped) | 0.4 s | | 0.23 GB |
| `bun run beep laws misused-spread` | 10.9 s | 50.8 s | 1.58 GB |
| `bun run beep laws deprecated-apis` | 28.0 s | 138.5 s | 3.17 GB |

The two laws passed (`misused-spread:check OK`, `deprecated:check OK`). The typed run took 13.0 s against the audit's
28.4 s on the same machine; why was not looked into. The laws' uncached cost on a CI runner is still unmeasured: this goal records it with the law in
step 4.
