---
type: Decision
title: "a ledger may rise once, in the pull request that adds a rule to its law"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/ledger.ts
  - packages/tooling/tool/cli/test/LedgerReads.test.ts
---

`laws block-files` got its first ledger in step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) (pull
request 404: 96 files, a number a file). A ledger only falls: `Laws/internal/ledger.ts` refuses a file `main` does not
list and a number above `main`'s. Two more rules join the same law, the web state file's names and what each kind of
UI file holds, and each finds places in files the ledger lists and in files it does not, so neither could land.
Asked by dialog, the recommended option first. He chose the recommended option.

- Question: how does a later rule of a law add lines to that law's ledger?
- Answer: "May rise once per rule (Recommended)": the ledger records which rules its law reads, as
  `defaults-baseline.json` does with `reads`. A ledger written by a law that reads a rule `main`'s does not may rise
  in that pull request, and only falls again after it. One number a file stays.
- Rationale: it is the mechanism the defaults baseline already has, and the ledger keeps its form. The rise is seen
  in that pull request's diff and held by review. Rejected: "A ledger file for each rule" (nothing rises and nothing
  rests on review, but one law has three ledger files, and a file that moves carries a line in each); "A number for
  each rule in one file" (nothing rises, but the ledger's form and the helper's decoders change for one law).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, the `block-files-state` pull request,
  which adds the marker to `Laws/internal/ledger.ts`; `block-files-holds` uses it next.
- Reverse: give each rule its own ledger file and take the marker out.
