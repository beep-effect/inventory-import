---
type: Decision
title: "A defect is named at its place: no Effect.orDie, a caught error turned into Effect.die with an Invariant"
date: 2026-12-01
state: answered
governs:
  - packages/catalog/host/src/internal/ownValue.ts
---

With [which failures may be a defect](2026-12-01-a-failure-may-be-a-defect-only-where-right-code-or-a-good-deploy-rules-it-out.md)
settled, step 6 of [reference-grade](../../../goals/reference-grade/PLAN.md) needs a form a law can read. Benjamin
delegated this decision to the orchestrator (night of 2026-12-01); the orchestrator chose the recommendation. Benjamin
can supersede it.

- Question: how is an allowed defect written, so a law can read it?
- Answer: "Named at the place (Recommended)". `Effect.orDie` (and `Effect.orDieWith`) is refused everywhere. An
  allowed defect catches the named error and answers it with `Effect.die(Invariant.make({ message }))`, which
  `die:check` already reads, so every defect says what broke and which rule allows it (where the kernel is out of
  reach, the tooling and the drivers, a tagged error of the package named for what broke, as `die:check` says). The
  message says what broke, never the caught error's text, which can hold a row's content (`docs/standards/errors.md`). A ledger of today's `orDie`
  per file only falls, emptied a package a pull request. The orchestrator's reason: "The law has to see which error
  becomes a defect, and die:check already reads Invariant."
- Rejected: `orDie` allowed by kind of file (the CLI's checks and tasks, the stacks, codecs), refused elsewhere: less
  rewriting, but the law cannot see which error an `orDie` swallows, so a storage error in a listed file passes.
- Where: `docs/standards/errors.md`; `bun run or-die:check` (`Laws/OrDie.check.ts`), `ledgers/or-die.json` in each
  package.
- Reverse: let the law allow `orDie` in named kinds of file.
