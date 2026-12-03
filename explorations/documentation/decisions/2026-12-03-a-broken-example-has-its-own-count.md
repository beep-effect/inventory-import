---
type: Decision
title: "A failing example is marked ts broken and has its own count"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "ts broken, own count"
  - "ts broken, shared count"
  - "No mark, a list outside"
  - "Fix or mark ts check now"
recommended: "ts broken, own count"
answer: "ts broken, own count"
governs:
  - packages/tooling/tool/cli/src/commands/Laws/UnrunExamples.check.ts
---

The first example ledger gave a failing fence and a fence that needs a service the same allowance. That let a file
turn a broken fence into a type-check-only fence while its total stayed the same. This adds to
[the decision to run titled fences](2026-12-03-an-example-is-a-titled-fence-run-as-a-test.md) and
[the service exception](2026-12-03-a-fence-that-needs-a-service-is-type-checked-only.md). Benjamin settled how
to track the failures found by the runner. He was asked by dialog, with the recommended option first, and chose it.

- Question: How should the runner mark and count a fence that fails today?
- Answer: "ts broken, own count (Recommended)". The mark stays on the fence. Each file has separate counts for
  `ts broken` and `ts check`, and each count may only fall. The doc-migration goal takes the broken count to zero,
  after which the law refuses the mark.
- Rationale: "ts broken, shared count" lets fixing a broken fence increase the service allowance. "No mark, a list
  outside" separates the exception from the example a reader sees. "Fix or mark ts check now" would either bring
  migration into the runner work or classify an existing failure as a service dependency.
- Reverse: Change the law and its ledgers together and update the fence rules in the documentation standard.
