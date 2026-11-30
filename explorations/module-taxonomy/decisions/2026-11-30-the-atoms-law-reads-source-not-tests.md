---
type: Decision
title: "the law of where an atom is built reads source files, not tests"
date: 2026-11-30
state: answered
---

[Atoms are built only in an atoms file](2026-11-29-atoms-are-built-only-in-an-atoms-file.md), as
[refined after the dry run](2026-11-29-the-atoms-rule-refined-after-the-dry-run.md), does not say whether a test is
held to it. Counted on 2026-11-30 for step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md): the UI
packages' tests build 49 atoms in 20 files, for example `Atom.make(rows)` handed to `ListTable` as a case's input.
Asked by dialog, the recommended option first. He chose the recommended option.

- Question: does the `atom-builds` law read test files?
- Answer: "No, source only (Recommended)": the law leaves tests out, as the waits and block-files laws do. The 49
  stay as they are.
- Rationale: an atom a test builds is the case's input, not the application's state; the rule exists so that a
  screen or a component builds none. Rejected: "Yes, tests too" (test atoms move to `test/support/*.atoms.ts`; 49
  places in 20 files start in the ledger).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `atom-builds`.
- Reverse: let the law read tests, with those places as its ledger.
