---
type: Decision
title: "The one hook records, for each law, how many places it fixed and refused, in a local file"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Record counts, local file"
  - "Record into agent-record now"
  - "No record"
recommended: "Record counts, local file"
answer: "Record counts, local file"
decides: goals/safe-fixes
---

# The hook records counts in a local file

## Question

Nothing records which laws agents trip on: the edit hooks leave no trace, and 16 of 20 sampled CI failures were one
red `main` ([research 01](../research/01-law-census.md#2-the-shortlist)). Should the one hook record what it fixed
and what it refused?

## Answer

Benjamin chose "Record counts, local file"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Record counts, local file.** One line a hook call, holding law names and counts and no code or path, appended to
  a git-ignored file in the checkout. The next ranking of fixes rests on refusals met. Nothing leaves the machine;
  the agent-record goal may read the file later.
- **Record into agent-record now.** The same counts in the agent-record store from the start; it ties this goal to
  one that is not built.
- **No record.** Later fixes are ranked by ledger sizes and judgement, as this round was.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one; the hook stops writing and the file is deleted.
