---
type: Plan
title: type-aware-lint plan
description: Count the seven rules on main, make the untyped four errors, build the typed law in the shape Benjamin picks, fix every site, then close.
---

# Plan

| # | Step | Status |
| --- | --- | --- |
| 1 | Count the seven rules on `main` with one type-aware oxlint run on tbk-worker, and time `deprecated:check` and `misused-spread:check` uncached on a CI runner | done [count on main](history/2026-12-09-count-on-main.md) |
| 2 | Pull request A: the untyped four `"error"` in all six configs, `_` allowed for `no-unused-vars`, their 15 sites fixed, and the throwaway commit's red lint run linked | done [CI proof](history/2026-12-09-ci-proof-and-cost.md) |
| 3 | Benjamin picks how the typed three run | done [one law for the three](../../explorations/ideal-architecture/decisions/2026-12-09-the-three-typed-lint-rules-run-as-one-law.md) |
| 4 | Pull request B: the one typed law with `no-base-to-string`, its fixture tests, its 10 sites fixed (the `ReasonMachine.test.ts` defect among them), and its CI cost recorded | done [typed law](history/2026-12-09-typed-law.md) |
| 5 | Pull request C: `no-useless-default-assignment` and `no-implied-eval` added to the law, 9 sites and the one non-exempt site fixed, `Shapes.test.ts` left out by name | done [two more rules](history/2026-12-09-typed-law-more.md) |
| 6 | Pull request D: `docs/laws.md`, the audit report's link to this goal, the SPEC's `status: done`, Acceptance checked, the closing note, and `bun run beep goals done type-aware-lint` | done |

Every pull request names `goals/type-aware-lint` in its title or body, and its branch starts with `type-aware-lint/`.
Each merges through the gate, `bun run beep pr merge <n> --wait --head <sha>`.

## Blocker

None: the goal is closed.

## Why this order

- **Untyped first.** Those four rules add no runtime cost and need no new law, so pull request A lands on its own.
- **`no-base-to-string` next.** It is the one rule that found a real defect, so it comes with the law in pull
  request B, where its fix is reviewed alone.
- **Law with its first rule.** Pull request C then only adds rules to a law that already runs.

## Closing note

The seven rules Benjamin answered "on" are errors CI runs, with no site silenced and one file exempt by name.

- **The untyped four needed no fix.** Twelve of the audit's fifteen sites had been fixed on `main` before the build,
  and the other three are names starting `_`, which the rule allows. A draft that planted one of each failed CI's lint
  on all four ([CI proof](history/2026-12-09-ci-proof-and-cost.md)).
- **The typed three found more than the audit counted.** `no-base-to-string` had 11 sites, not 10, and
  `no-useless-default-assignment` 12, not 9: code written after the audit. One was a real defect: a refused launch in
  the ontology's reason machine stopped with the reason `[object Object]`, and its test pinned that text. A sign-in test
  compared against `[object Object]` and so tested nothing.
- **One law costs one typed run.** The law took 58.2 s uncached on a CI runner beside the two older typed laws (59.4 s
  and 94.2 s), and 12.5 to 20.4 s alone on tbk-worker, at 1.6 to 1.8 GB. Adding two rules to it cost no measurable CPU.
- **The exemption lives in the law, not the profile.** The decision said "a file override in its package's config";
  the one-law profile refuses any `overrides`, so the law names the file and rule, drops that rule's findings there
  after the run, and says so in its passing line. The decision's `governs:` names that constant.
- **What a merge of `main` does to `docs/commands.md`** caught this goal twice: the merge kept the branch's rows and
  dropped `main`'s, with no conflict. Rebuilding the page from `main` with the branch's own rows fixed it each time.
