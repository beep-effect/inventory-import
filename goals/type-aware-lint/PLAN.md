---
type: Plan
title: type-aware-lint plan
description: Count the seven rules on main, make the untyped four errors, build the typed law in the shape Benjamin picks, fix every site, then close.
---

# Plan

| # | Step | Status |
| --- | --- | --- |
| 1 | Count the seven rules on `main` with one type-aware oxlint run on tbk-worker, and time `deprecated:check` and `misused-spread:check` uncached on a CI runner | todo |
| 2 | Pull request A: the untyped four `"error"` in all six configs, `_` allowed for `no-unused-vars`, their 15 sites fixed, and the throwaway commit's red lint run linked | todo |
| 3 | Benjamin picks how the typed three run (SPEC, "Open, Benjamin's") | todo |
| 4 | Pull request B: the typed law with `no-base-to-string`, its fixture tests, its 10 sites fixed (the `ReasonMachine.test.ts` defect among them), and its CI cost recorded | todo |
| 5 | Pull request C: `no-useless-default-assignment` and `no-implied-eval` added to the law, 9 sites and the one non-exempt site fixed, `Shapes.test.ts` left out by name | todo |
| 6 | Pull request D: `docs/laws.md`, the audit report's link to this goal, the SPEC's `status: done`, Acceptance checked, the closing note, and `bun run beep goals done type-aware-lint` | todo |

Every pull request names `goals/type-aware-lint` in its title or body, and its branch starts with `type-aware-lint/`.
Each merges through the gate, `bun run beep pr merge <n> --wait --head <sha>`.

## Blocker

The build waits until Benjamin has read this packet. Step 3 is his. Steps 1 and 2 do not depend on his answer and
may run first. Steps 4 and 5 wait for it.

## Why this order

- **Untyped first.** Those four rules add no runtime cost and need no new law, so pull request A lands on its own.
- **`no-base-to-string` next.** It is the one rule that found a real defect, so it comes with the law in pull
  request B, where its fix is reviewed alone.
- **Law with its first rule.** Pull request C then only adds rules to a law that already runs.
- **If Benjamin picks one law per rule,** B and C each add a law, and nothing else in the plan changes.
- **If Benjamin picks one law for every typed rule,** B also moves `no-deprecated` and `no-misused-spread` into the
  law, and their standards are rewritten there.
