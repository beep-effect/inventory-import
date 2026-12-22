---
type: Goal
title: Promise ledger
description: "Empty and delete ledgers/promises.json, so that no file is excused from the Promise ban: each of today's 203 places in 51 files rewritten as an Effect, or moved to a platform edge that promiseEntryPoints names, until promises:check holds every file with all three of its halves."
status: done
from: explorations/ideal-architecture
---

# Promise ledger

On 2026-11-29 Benjamin spotted Promise code in `packages/client/src/Tab.atoms.ts` and asked why it got past the
checks. It had not slipped past `promises:check`: `ledgers/promises.json` had excused the file at 4 places since the ban
landed (2026-11-23), so five later edits passed while its count held. The pull request that answered him rewrote the
Web Locks code on one edge module (`packages/client/src/Locks.browser.ts`), added a third half to the law (TypeScript's
checker), and opened this goal to end the excuse altogether, as shape-rules and idiom-rules ended theirs. His answers
are in [the decision](../../explorations/ideal-architecture/decisions/2026-11-29-promise-ledger-and-the-locks-edge.md).
[PLAN.md](PLAN.md) has the order and where each step stands.

## Objective

`packages/tooling/tool/cli/ledgers/promises.json` is deleted, and `promises:check` reads every file git would commit
(but `.agents/`, the scratchpad and `vendor/`) with its three halves: the names, oxlint's typed rules, and TypeScript's
checker. A Promise is then written only in a file `promiseEntryPoints` names, each with the platform that calls in.

## Non-goals

- No change to what a person sees or what the code does: each rewrite keeps its behaviour, proved by the tests that
  cover it and, for a screen, by looking at it.
- No new entry point without Benjamin's word: one is an exception to the law, and each is his.
- The `.mjs` scripts under `apps/inventory/scripts/` (31 places in 4 files) are not rewritten here: `goals/commands-only`
  ports each to an `effect/cli` command, and the port writes no Promise. This goal waits for those, or takes a script's
  places off when its port lands.

## Constraints

- A lane changes one package (one row of the plan), with its tests, and lowers that package's numbers in the ledger in
  the same commit. A number never rises.
- A Promise from a platform comes in through `Effect.tryPromise` (with a `catch` that returns a typed error) or
  `Effect.promise`; an Effect goes out as a Promise only in an entry point. A callback a library types to return a
  Promise is a slot that asks for one, which the checker passes.
- The vendored data-grid and table components (`packages/ui/src/components/`) are changed here like any other file;
  each change is marked "Local change" where it is made, as for the `try` law.

## Acceptance

- [x] `packages/tooling/tool/cli/ledgers/promises.json` does not exist, and `Promises.check.ts` reads no ledger
      (`bun run promises:check` passes; `rg -n "promisesLedger" packages/tooling` finds nothing).
- [x] The law's header and `docs/laws.md` say every file is read by all three halves, with no list but
      `promiseEntryPoints`.
- [x] `bun run check` and `bun run check:full` pass on current main. The new closing pull request passes the merge gate.
      The [closing note](history/2026-11-29-step-8-close.md#checked)
      explains three local failures. [PR #354 merged before CI failed](history/2026-12-21-closing-evidence.md).
- [x] Each screen a lane changed was looked at and its plan line says what was typed and read.

## Decisions

- [Accept only the historical merge gap for #354](decisions/2026-12-21-retain-the-failed-closing-run.md).

- [The Promise ledger: one Web Locks edge, a checker-backed typed half, and a goal to empty it](../../explorations/ideal-architecture/decisions/2026-11-29-promise-ledger-and-the-locks-edge.md)
- [Step 4: the buttons keep today's follow-ups through press, and the platform stand-ins wait for step 8](../../explorations/ideal-architecture/decisions/2026-11-29-promise-ledger-step-4-press-and-the-stand-ins.md)
- [Step 8: each platform stand-in in the tests is one listed entry point](../../explorations/ideal-architecture/decisions/2026-11-29-promise-ledger-the-test-stand-ins-are-entry-points.md)
