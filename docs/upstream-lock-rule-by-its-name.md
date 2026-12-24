---
type: Note
title: "For the authors of @alchemy.run/domain: let a lock follow a rule's name to its declaration"
description: The text of a report for upstream with the repository's fourth patch, to the lock of Verify. What a lock keeps today for a rule an aggregate lists by name, what the patch makes it keep, what it still does not follow, and how the patch was tested.
tags: [tooling, dependencies, patches, verify]
---

# For the authors of `@alchemy.run/domain`: let a lock follow a rule's name to its declaration

**The library does this itself since https://github.com/alchemy-run/alchemy/pull/4654, so the patch is gone.** The
repository dropped it with the pin at `06c177d` (2026-12-23), and this page stays as the record of what it did.

The issue was https://github.com/alchemy-run/alchemy/issues/3859, opened on 2026-11-29: "Domain Verify: the lock keeps
a rule listed by name as its name, so a change where it is declared is never seen". This page is the note behind it;
the issue's own text was not compared with this page. The patch was a diff of `lib/Prove/internal/Lock.js` and
`src/Prove/internal/Lock.ts`, against the build pinned that day (`alchemy.run-domain-449ba5c.tgz`).

## What happened before

A lock keeps each rule as the text written at its place in the aggregate, the decision or the model
(`Paths.textOf(definition, node)`). For a rule written inline that is the rule. For a rule listed by name the text
is the name.

```ts
import * as TallyRules from "./Tally.rules.ts"
import { ACountNeverFalls } from "./Tally.rules.ts"

export class Tally extends Domain.Aggregate("Tally", {
  // ...
  invariants: { ACountIsNeverNegative: TallyRules.ACountIsNeverNegative },
  transitions: { ACountNeverFalls: ACountNeverFalls }
}) {}
```

Two things follow, and the second is the one that matters.

- **A rule moved to a file of its own is refused as changed.** The lock holds the function's text; the aggregate
  now holds `ACountNeverFalls`. Verify says "ACountNeverFalls changed from the rule locked", though it is the rule
  that was locked.
- **Once the lock is written again it holds the name, and a later change is never seen.** The rule's text can be
  loosened in `Tally.rules.ts` and the lock still compares `ACountNeverFalls` with `ACountNeverFalls`. A lock exists
  to notice that change.

A model of any size keeps its rules beside the aggregate, not inside it: this repository's catalog has a
`.transition.ts` file for each aggregate and decision, and each lists its rules by name.

## What the patch adds

One function, `ruleText(modules, definition, node)`, used in the four places `inspect` took `Paths.textOf`: an
aggregate's invariants and transitions, a decision's transitions, a model's rules and its relations.

| A rule written as | Is kept as |
| --- | --- |
| a function, inline | its text, as today |
| a name the file declares (`{ Rule }`, `Rule: Rule`) | the text of that `const`'s initializer |
| a name the file imports (`import { Rule } from "./Rules.ts"`) | the text of the `const` in the file that declares it, followed through re-imports for up to 16 hops |
| a member of a file read as a namespace (`Rule: Rules.Rule`, `import * as Rules`) | the same, in that file |

Where the name cannot be followed (it is no `const`, the file is not one the loader read, the import is a namespace
at a later hop) the text is what it was before: the name. Nothing is refused that was kept.

It uses only what `inspect` already holds: each module's `declarations`, `imports`, `resolved` and `source`.

## What it still does not follow

- **A rule built by a call** (`Rule: makeRule(3)`): the text is the call, as today. The function it calls can change
  unseen.
- **A name declared as anything but a `const` with an initializer**: a function declaration, a class member, a
  destructured binding.
- **A member of a member** (`Rules.Counts.Rule`), a computed member, and a namespace re-exported by another file.
- **What the rule itself calls.** A rule that calls a helper is kept as its own text; a change inside the helper is
  not a change to the lock. That is so for an inline rule today as well.

## How it was tested

The patch's own test had three aggregates, each with its lock:

- `Tally`: one invariant read through a namespace and one transition imported by name, both declared in
  `Tally.rules.ts`, locked as their text there. Verify keeps the lock and writes nothing again (`relocked` is empty).
  Without the patch this fails with "ACountNeverFalls changed from the rule locked".
- `Slipping`: the transition's text changed where it is declared. Verify refuses with "ACountNeverFalls changed from
  the rule locked".
- `Loosened`: the invariant, read through a namespace, says less than the locked one. Verify refuses with
  "ACountIsNeverNegative says less than the rule locked".

`bun run beep patches prove` ran the test with this patch alone left out and the others applied: one of its tests
failed. The patch has no mutants of its own.

The model it was written for: every aggregate and decision of this repository's three models lists its rules by
name from a `.transition.ts` file, and Verify holds each to its lock.
