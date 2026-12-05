---
type: Decision
title: "A law runs only when its inputs changed, and a law that judges one file checks only the changed files"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Only laws whose inputs changed; file laws by file"
  - "Only laws whose inputs changed, each run whole"
  - "Every law on every change"
recommended: "Only laws whose inputs changed; file laws by file"
answer: "Only laws whose inputs changed; file laws by file"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-11-29-change-classification-round-two-what-a-document-is-what-it#a documents-only change runs every root law"
---

# A law runs when its inputs changed, and file laws by file

## Question

The root laws run whole on every change: 7.5 minutes with 15% replayed, and the whole critical path of a
documents-only run, which takes 6 to 12 minutes against a decided 3. Of the law tasks, 58 name inputs no markdown
file can match ([research 02](../research/02-what-this-repository-runs-today.md), "Turbo and the root laws"). Which
laws does a change run?

## Answer

Benjamin chose "Only laws whose inputs changed; file laws by file"; the agent recommended the same (dialog,
2026-12-05).

- Each law declares what it reads and runs only when the diff touches it.
- A law that judges one file at a time (`dual`, `unions`, `readonly`, most of the 46 ledger laws) checks only the
  changed files, against `main`'s ledger.
- A law that reads the whole repository (`boundaries`, `cycles`, `lockfile`) runs whole when one of its inputs
  changed.
- The nightly forced run of everything on `main` is the backstop
  ([the merge group proves and main replays](2026-12-05-the-merge-group-proves-and-main-replays.md)).

"A documents-only change runs every root law", from change classification round two, is superseded in that part.
What a document is, and that no package task runs for one, stands.

## Options

- **Only laws whose inputs changed; file laws by file.**
- **Only laws whose inputs changed, each run whole.** Reaches the documents target; leaves the 7.5 minutes on code.
- **Every law on every change.** Round two stands; the 3 minutes must come from faster laws alone.

Recommended: the first.

## What a goal must settle before it builds this

Which laws are per file by proof and not by belief (a law whose verdict on one file depends on another file is not),
the 15 laws that name no inputs today, and how a ledger's count is compared for a file that was moved or deleted.

## Reversing it

A new answered decision that supersedes this one; a law's declared inputs stay useful to the cache either way.
