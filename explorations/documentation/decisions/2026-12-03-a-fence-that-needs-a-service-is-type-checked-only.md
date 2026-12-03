---
type: Decision
title: "a fence that needs a service is marked `ts check`: type-checked, not run, and counted"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/UnrunExamples.check.ts
---

Raised by the brief's rabbit hole "Examples that need services" and held as the question of `doc-standard`, step 9:
a fence that needs D1 or a signed-in session cannot run as written. He was asked by dialog, with the recommended
option first, and chose it.

- Question: what does a `ts` fence in a doc block do when its code needs a service a test cannot give it?
- Answer: "Type-check only, marked (Recommended)". The fence is opened as `ts check`. It is type-checked and not
  run, so its types cannot go stale. A ledger counts these fences, so they stay visible and rare. Every other `ts`
  fence is type-checked and run, as
  [an example is a titled fence run as a test](2026-12-03-an-example-is-a-titled-fence-run-as-a-test.md) says.
- Rationale: the simplest rule, with no test layer to keep for the sake of examples. Rejected: "Run against the
  package's test layer" (each package would keep a layer that satisfies its examples); "Refuse such examples" (the
  service modules would lose their most useful examples).
- Reverse: give the runner a layer per package and remove the mark.
