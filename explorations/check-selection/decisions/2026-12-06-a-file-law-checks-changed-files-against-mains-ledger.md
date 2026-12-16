---
type: Decision
title: "A law that judges one file at a time checks the changed files against main's ledger"
date: 2026-12-06
state: answered
chose: benjamin
asked: dialog
decides: goals/check-selection#3
options:
  - "Changed files against main's ledger"
  - "Whole when touched, per file in the hook"
recommended: "Changed files against main's ledger"
answer: "Changed files against main's ledger"
---

# A law that judges one file at a time checks the changed files against main's ledger

## Question

How does a law that judges one file at a time and holds a ledger (22 laws in
[research 03](../research/03-what-each-law-reads.md)) check a change against `main`'s ledger?

## Answer

Benjamin chose "Changed files against main's ledger"; the agent recommended the same (dialog, 2026-12-06).

The named-files mode of a listed law is extended to compare the changed files with `main`'s ledger, so a count that
fell and a moved file are held per file. Each such law is first run both ways over history, as the
[decision on file laws](2026-12-05-a-law-runs-when-its-inputs-changed-and-file-laws-by-file.md) requires; one that
differs runs whole.

## Options

- **Changed files against main's ledger.** Brings the first stage to about a minute.
- **Whole when touched, per file in the hook.** Simpler; the seven-minute laws stay on every code change.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one.
