---
type: Decision
title: "config-sync holds the exact pins, in step 3"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/ConfigSync/ConfigSync.task.ts#heldTogether
  - packages/tooling/tool/cli/test/ConfigSync.test.ts
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), after step 1's review
([history](../../../goals/drizzle/history/2026-12-03-step-1-pins.md), "After review"). The SPEC's first acceptance line
asks `bun run check` to hold `drizzle-orm` and `drizzle-kit` exact, and nothing did: the `semverGroups` entry of
`.syncpackrc.json` that pins them is read only by `bun run deps:lint`, which no check runs (it already fails on main,
on `@types/compression` and the root's missing `version`), and nothing held the pair at one version or the adapter at
`better-auth`'s. No step of the plan built that check. He was asked by dialog, with the recommended option first, and
chose it.

- Question: what holds the exact pins and the two pairs in `bun run check`?
- Answer: "config-sync, in step 3 (Recommended)". `config-sync:check`, already in `bun run check`, refuses an entry of
  the root's catalog written with a range where an exact `semverGroups` entry of `.syncpackrc.json` covers it, and
  holds two equalities: `drizzle-orm` equals `drizzle-kit`, and `@better-auth/drizzle-adapter` equals `better-auth`'s
  version. Each refusal has a test. Built in step 3 beside the kind and the laws.
- Rationale: `config-sync` already reads the catalog and `.syncpackrc.json` and runs in every check, so the rule costs
  no new task. Rejected: "syncpack lint in the gate" (`deps:lint` fails on main today for reasons outside this goal,
  and would have to be made green first), and "leave it to review" (the acceptance line asks `bun run check`, and a
  widened pin installs another release candidate without a word).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), step 3.
- Reverse: drop config-sync's rule pins and `heldTogether`, and hold the pins by review.
