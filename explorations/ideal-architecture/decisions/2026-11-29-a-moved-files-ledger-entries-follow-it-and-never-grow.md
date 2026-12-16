---
type: Decision
title: "in the ui-grammar goal a moved or split file's ledger entries and exceptions follow it, and the count never grows"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/ledger.ts
  - packages/tooling/tool/cli/test/LedgerCarry.test.ts
---

Raised by the dry run of 2026-11-29. The laws keep ledgers and exceptions that name files by path: 30 UI source
files sit in four ledgers (fast-refresh 17 files with 50 places, promises 11, waits 4, unsafe-asserts 1) and five
laws hold 18 path-named exceptions. A move or a split makes the check refuse the file, since a split is not a
rename a ledger can follow, and an exception is Benjamin's to give. Asked by dialog, the recommended option first.
He chose the recommended option.

- Question: what happens to a file's ledger entries and exceptions when the grammar moves or splits it?
- Answer: "They follow the file, never growing (Recommended)": a standing rule for this goal. In the commit that
  moves or splits a file, its ledger entries and exceptions are carried to the new path or paths, and the total
  number of places never grows. The pull request's body lists each one carried. He is asked only where a move would
  need a new exception or a larger count.
- Rationale: the entries name the same code at a new address. Rejected: "Fix first, then move" (the grammar waits
  on other goals for 30 files, the largest screens among them); "Ask each time" (dozens of questions with one
  answer).
- Reach: the ui-grammar goal only. Any other goal still asks.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: ask of each carried entry again.
