---
type: Goal
title: "type-aware-lint"
description: The seven oxlint rules Benjamin answered "on" after the type-aware lint audit become errors CI runs, each with every site it flags fixed; the three that read types run as a typed law, the four that do not in the lint CI already runs.
status: done
from: explorations/ideal-architecture
---

# `type-aware-lint`

Opened by Benjamin's dialog answer "Scope a goal packet now" (2026-12-09, relayed by the orchestrator), after he
answered the [type-aware lint audit](../../explorations/ideal-architecture/research/2026-12-05-type-aware-lint-audit.md)
one rule at a time. His twelve "off" answers are already on `main` (#1420). This goal carries the seven "on" answers.
The build starts once he has read this packet.

## Objective

Today the seven rules are at oxlint's default `warn`. CI lints each package with `oxlint --quiet`, which shows errors
only, so none of the seven can fail a run, and three of them never run at all, since they read types and CI lints
untyped. The counts below are the audit's, taken on `69818ec91` with #1368 merged (2026-12-05); step 1 counts again on
`main`.

| Rule | Reads types | Sites | Where | Example |
| --- | --- | --- | --- | --- |
| `typescript/no-base-to-string` | yes | 10 | 7 packages (tool/app-map 3, access/host 2, ontology 2, …) | `packages/ontology/test/ReasonMachine.test.ts:573` pins a stop reason to `"[object Object]"`: a real defect |
| `typescript/no-useless-default-assignment` | yes | 9 | tool/cli 7, tool/agent-record 1, tool/app-map 1 | `Provenance.schema.ts:587`, `const [root = "", slug = ""] = …` |
| `typescript/no-implied-eval` | yes | 2 | tool/app-map tests | `packages/tooling/tool/app-map/test/Shapes.test.ts:62` runs generated schema source; that file is exempt |
| `eslint/no-unused-vars` | no | 7 | 5 packages (modeling/utils 3, …) | `thunk.ts:269`, a rest parameter `_`: names starting `_` stay allowed |
| `eslint/no-useless-escape` | no | 6 | tool/cli 5, cli-help 1 | `DiagnosticPath.rules.ts:63`, `\[` in a character class |
| `eslint/no-loss-of-precision` | no | 1 | catalog/domain | `SheetLayout.test.ts:61` becomes `Number("123456789012345678")` |
| `eslint/no-extra-boolean-cast` | no | 1 | access/host | `Authenticator.config.ts:149` becomes `!member.user.twoFactorEnabled` |

That is 21 sites for the typed three (one of them exempt) and 15 for the untyped four.

When the goal is done:

1. **The untyped four are errors** in the six configs that turned the twelve rules off (the root `.oxlintrc.json`,
   `.oxlintrc.web.jsonc`, and the csv, xlsx, infra and tool/cli configs). The package lint CI already runs then fails
   on them, at no added cost.
2. **The typed three run as a law** in `bun run check` and CI's root laws job, the way `laws deprecated-apis` and
   `laws misused-spread` hold their rules (`packages/tooling/tool/cli/src/commands/Laws/internal/typedRule.ts`): one
   profile, each rule an error, a comment that turns a rule off refused. One law holds the three, in one typed run
   (Benjamin, 2026-12-09, below).
3. **Every site is fixed**, not silenced, except `Shapes.test.ts` for `no-implied-eval`, which the law leaves out by
   name and says so each time it passes, as `deprecated-apis` does for `.agents/`.

## How CI lints with types, and what it costs

The audit measured one type-aware run of every rule over `apps` and `packages` on tbk-worker: **28.4 s wall, 79 s
CPU, 1.66 GB peak**, 3,385 files; the untyped run took 1.4 s. Building the type information is the cost, not the
number of rules, so a typed run of one rule costs about the same as a run of three.

CI already runs two typed oxlint passes, one per law (`deprecated:check`, `misused-spread:check`, in "The root laws",
at `--concurrency=10`). Turbo replays each when its inputs are unchanged: both were cache hits on `main`'s run
48245333222. Their uncached cost on a CI runner is not measured: turbo prints a task's log only when it ends, so the
log has no start time. Step 1 measures it.

The estimate for this goal, until step 1 measures it, is about 30 s and 1.7 GB per added typed run, paid only on a
run whose inputs changed. Benjamin chose the first shape:

| Shape | Added typed runs | Added wall time, uncached | Peak memory if they run at once |
| --- | --- | --- | --- |
| **One law holding the three rules (chosen)** | 1 | about 30 s | about 1.7 GB |
| One law per rule | 3 | about 90 s of task time | about 5 GB |
| One law for every typed rule (the three, plus `no-deprecated` and `no-misused-spread`) | 1, and 2 removed | about 30 s less than today | about 1.7 GB |

The untyped four add nothing: they run in the lint CI already runs.

## Non-goals

- No rule beyond the seven. The twelve answered "off" stay off; `unbound-method` stays off.
- No `oxlint-disable` comment for any of the seven, and no exemption but `Shapes.test.ts`.
- No change to how CI lints untyped (`oxlint --quiet` per package), beyond the four rules' level.
- No editor setting changed: the editor's type-aware lint already shows all seven.

## Constraints

- **Each fix keeps behaviour**, except the `ReasonMachine.test.ts` defect, whose test then pins the real stop reason.
- **`_` stays allowed** for `no-unused-vars`, for arguments and variables alike.
- **Anything run is a command** ([commands-only](../../docs/standards/commands-only.md)): the law is an `effect/cli`
  command of the repository's CLI.
- **Counts are measured on `main`**, never carried from the audit into an acceptance line.
- **No local lint or test on DankStation**: proof is a hosted CI run, or a run on tbk-worker.

## Acceptance

- [x] Step 1's count of the seven rules on `main`, with the commit, is in this goal's `history/`:
      [count on main](history/2026-12-09-count-on-main.md).
- [x] The untyped four are `"error"` in all six configs (`no-unused-vars` with `_` allowed), and CI's lint passes on
      `main`. A throwaway commit that adds one site of each fails CI's lint on all four, its run linked in history:
      [CI proof](history/2026-12-09-ci-proof-and-cost.md#the-untyped-four-fail-cis-lint).
- [x] `bun run beep laws <name>` holds the typed three and runs in `bun run check` and in CI's root laws job. It
      passes on `main` and fails a fixture of each rule in the CLI's tests:
      `laws typed-lint`, [typed law](history/2026-12-09-typed-law.md), [two more rules](history/2026-12-09-typed-law-more.md).
- [x] The law refuses an `oxlint-disable` comment naming any of the three, and a profile that turns one off.
- [x] `Shapes.test.ts` is the one file the law leaves out, by name, and the law's passing line says so.
- [x] `ReasonMachine.test.ts` pins the stop reason's own text, not `"[object Object]"`.
- [x] The law's uncached time and peak memory on a CI runner are in history, against the estimate above:
      58.2 s uncached on a runner. The peak memory was measured on tbk-worker, not on a runner: 1.6 to 1.8 GB against
      the 1.7 GB estimate, since CI records memory per job only (13.6 GiB across 54 processes)
      ([cost](history/2026-12-09-ci-proof-and-cost.md#the-typed-laws-cost-on-a-ci-runner);
      [accepted so](../../explorations/ideal-architecture/decisions/2026-12-09-the-typed-laws-memory-is-measured-on-tbk-worker.md)).
- [x] `docs/laws.md` names the law and the four untyped rules, and the audit report links this goal.
- [x] `bun run beep goals done type-aware-lint` prints `goals/type-aware-lint: complete`.

## Decisions

- [Type-aware lint is audited before CI runs it](../../explorations/ideal-architecture/decisions/2026-12-05-type-aware-lint-is-audited-before-ci-runs-it.md)
- [`no-base-to-string` is a CI law](../../explorations/ideal-architecture/decisions/2026-12-08-no-base-to-string-is-a-ci-law.md)
- [`no-useless-default-assignment` is a CI law](../../explorations/ideal-architecture/decisions/2026-12-08-no-useless-default-assignment-is-a-ci-law.md)
- [`no-implied-eval` is a CI law, with app-map's `Shapes.test.ts` exempt](../../explorations/ideal-architecture/decisions/2026-12-08-no-implied-eval-is-a-ci-law-with-app-map-shapes-test-exempt.md)
- [`no-unused-vars` is a CI law](../../explorations/ideal-architecture/decisions/2026-12-08-no-unused-vars-is-a-ci-law.md)
- [`no-useless-escape` is a CI law](../../explorations/ideal-architecture/decisions/2026-12-08-no-useless-escape-is-a-ci-law.md)
- [`no-loss-of-precision` is a CI law](../../explorations/ideal-architecture/decisions/2026-12-08-no-loss-of-precision-is-a-ci-law.md)
- [`no-extra-boolean-cast` is a CI law](../../explorations/ideal-architecture/decisions/2026-12-08-no-extra-boolean-cast-is-a-ci-law.md)

Answered as the packet was scoped:

- [The three typed lint rules run as one law](../../explorations/ideal-architecture/decisions/2026-12-09-the-three-typed-lint-rules-run-as-one-law.md)
- [The typed law's peak memory is measured on tbk-worker](../../explorations/ideal-architecture/decisions/2026-12-09-the-typed-laws-memory-is-measured-on-tbk-worker.md)
