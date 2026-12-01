---
type: Decision
title: "a carried ledger line names sources in its own law's ledger only"
date: 2026-11-30
state: answered
---

[A moved file's ledger entries follow it and never grow](2026-11-29-a-moved-files-ledger-entries-follow-it-and-never-grow.md),
and step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) built the form that carries a split: a line may
name the files on `main` it came from. A split can also change which law reads the code: a screen split into a
`.component.tsx` and an `.atoms.ts` hands places from one law to another. Asked by dialog, the recommended option
first. He chose the recommended option.

- Question: may a line in one law's ledger name a source in another law's ledger?
- Answer: "No, same law only (Recommended)": as built. A place that a split hands to a different law is a new
  place to that law: it is fixed in that commit, or named for him in the pull request.
- Rationale: no law's total can be traded against another's, and a reviewer follows one ledger at a time.
  Rejected: "Yes, held to the other law's count" (two laws' totals mix); "Ask at each such split" (the same in
  code, the question made explicit each time).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `ledger-carry`; it binds steps 8 to 13.
- Reverse: let the ledger read a source across laws, held to that law's count on `main`.
